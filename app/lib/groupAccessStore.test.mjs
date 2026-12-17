import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import fs from "node:fs";
import test from "node:test";
import pg from "pg";

const {
  getGroupAccessSession,
  manageGroupAccessCode,
  redeemGroupAccessCode,
  revokeGroupAccessSession,
} = await import("./groupAccessStore.ts");

const connectionString = process.env.TEST_DATABASE_URL;
const secret = "test-only-secret-that-is-at-least-32-bytes";

test("group codes isolate access, rotate, revoke sessions, and limit attempts", {
  skip: connectionString ? false : "Set TEST_DATABASE_URL to run the PostgreSQL integration test.",
}, async () => {
  const schema = `group_access_test_${randomBytes(8).toString("hex")}`;
  const control = new pg.Pool({ connectionString, max: 1 });
  let pool;
  let created = false;
  try {
    await control.query(`CREATE SCHEMA "${schema}"`);
    created = true;
    pool = new pg.Pool({ connectionString, max: 3, options: `-c search_path=${schema}` });
    await pool.query(fs.readFileSync(new URL("../../data/TableScripts.txt", import.meta.url), "utf8"));
    await pool.query(fs.readFileSync(new URL("../../data/group-access-schema.sql", import.meta.url), "utf8"));
    const failureLimits = fs.readFileSync(new URL("../../data/group-access-failure-limits.sql", import.meta.url), "utf8");
    await pool.query(failureLimits);
    await pool.query(failureLimits);
    await pool.query(`
      INSERT INTO owner_groups (id, name) VALUES ('a', 'Alpha'), ('b', 'Beta'), ('c', 'Legacy');
      INSERT INTO app_users (username, password_hash, role, owner_group_id) VALUES
        ('admin', 'test', 'admin', NULL), ('owner-a', 'test', 'owner', 'a'),
        ('owner-b', 'test', 'owner', 'b'), ('owner-c', 'test', 'owner', 'c'),
        ('viewer-a', 'test', 'viewer', 'a');
    `);
    const ownerA = { username: "owner-a", role: "owner", ownerGroupId: "a" };
    const ownerB = { username: "owner-b", role: "owner", ownerGroupId: "b" };
    const admin = { username: "admin", role: "admin" };
    const manage = (actor, group, reset = false) => manageGroupAccessCode(pool, secret, actor, group, reset);
    const redeem = (code, address = null) => redeemGroupAccessCode(pool, secret, code, address);

    await assert.rejects(manage(ownerA, "b"), /permission/i);
    await assert.rejects(manage({ username: "viewer-a", role: "owner", ownerGroupId: "a" }, "a"), /permission/i);
    const [a, concurrentA] = await Promise.all([manage(ownerA, "a"), manage(ownerA, "a")]);
    assert.equal(a.code, concurrentA.code);
    const b = await manage(ownerB, "b");
    assert.match(a.code, /^[0-9]{16}$/);
    assert.notEqual(a.code, b.code);
    assert.equal((await manage(ownerA, "a")).code, a.code);
    const raw = await pool.query("SELECT encrypted_code, code_digest FROM group_access_codes WHERE group_id = 'a'");
    assert.notEqual(raw.rows[0].encrypted_code, a.code);
    assert.notEqual(raw.rows[0].code_digest, a.code);
    assert.equal((await redeem("123456")).status, "invalid");

    const oldToken = randomBytes(32).toString("base64url");
    const oldVersion = randomUUID();
    await pool.query("INSERT INTO group_access_code_history (code_digest) VALUES ('legacy-digest')");
    await pool.query(
      `INSERT INTO group_access_codes (group_id, owner_username, code_digest, encrypted_code, version)
       VALUES ('c', 'owner-c', 'legacy-digest', 'legacy', $1)`,
      [oldVersion]
    );
    await pool.query(
      `INSERT INTO group_access_sessions (token_digest, group_id, code_version, expires_at)
       VALUES ($1, 'c', $2, NOW() + INTERVAL '1 day')`,
      [createHash("sha256").update(oldToken).digest("hex"), oldVersion]
    );
    assert.equal(await getGroupAccessSession(pool, secret, oldToken), null);
    const upgraded = await manage({ username: "owner-c", role: "owner", ownerGroupId: "c" }, "c");
    assert.match(upgraded.code, /^[0-9]{16}$/);

    const session = await redeem(a.code);
    assert.equal(session.status, "ok");
    assert.deepEqual(await getGroupAccessSession(pool, secret, session.token), { groupId: "a" });
    const reset = await manage(admin, "a", true);
    assert.notEqual(reset.code, a.code);
    assert.equal(await getGroupAccessSession(pool, secret, session.token), null);
    assert.equal((await redeem(a.code)).status, "invalid");

    const newSession = await redeem(reset.code);
    assert.equal(newSession.status, "ok");
    await pool.query("UPDATE group_access_sessions SET expires_at = NOW() - INTERVAL '1 second'");
    assert.equal(await getGroupAccessSession(pool, secret, newSession.token), null);
    const beforeExpiry = await redeem(reset.code);
    await pool.query("UPDATE group_access_codes SET created_at = NOW() - INTERVAL '90 days' WHERE group_id = 'a'");
    assert.equal(await getGroupAccessSession(pool, secret, beforeExpiry.token), null);
    const rotated = await manage(ownerA, "a");
    assert.notEqual(rotated.code, reset.code);
    assert.equal(rotated.rotated, true);
    assert.equal((await redeem(reset.code)).status, "invalid");

    const revoked = await redeem(rotated.code);
    await revokeGroupAccessSession(pool, revoked.token);
    assert.equal(await getGroupAccessSession(pool, secret, revoked.token), null);

    await pool.query("UPDATE group_access_codes SET created_at = NOW() - INTERVAL '90 days' WHERE group_id = 'b'");
    assert.equal((await redeem(b.code)).status, "invalid");
    assert.notEqual((await manage(ownerB, "b")).code, b.code);

    await pool.query("DELETE FROM group_access_failure_limits");
    for (let i = 0; i < 25; i++) assert.equal((await redeem(rotated.code, "192.0.2.1")).status, "ok");
    for (const seconds of [120, 300, 900, 3600, 3600]) {
      await pool.query("DELETE FROM group_access_failure_limits WHERE bucket = 'global'");
      for (let i = 0; i < 2; i++) assert.equal((await redeem("invalid", "192.0.2.1")).status, "invalid");
      const limited = await redeem("invalid", "192.0.2.1");
      assert.equal(limited.status, "limited");
      assert.equal(limited.retryAfterSeconds, seconds);
      assert.equal((await redeem(rotated.code, "192.0.2.1")).status, "limited");
      await pool.query("UPDATE group_access_failure_limits SET locked_until = NOW() - INTERVAL '1 second' WHERE bucket <> 'global'");
    }
    assert.equal((await redeem(rotated.code, "192.0.2.1")).status, "ok");
    await pool.query("DELETE FROM group_access_failure_limits WHERE bucket = 'global'");
    for (let i = 0; i < 2; i++) assert.equal((await redeem("invalid", "192.0.2.1")).status, "invalid");
    const resetLimit = await redeem("invalid", "192.0.2.1");
    assert.equal(resetLimit.status, "limited");
    assert.equal(resetLimit.retryAfterSeconds, 120);
    await pool.query("UPDATE group_access_failure_limits SET updated_at = NOW() - INTERVAL '3 days' WHERE bucket <> 'global'");
    assert.equal((await redeem(rotated.code, "192.0.2.1")).status, "ok");

    await pool.query("DELETE FROM group_access_failure_limits");
    for (let i = 0; i < 19; i++) {
      assert.equal((await redeem("invalid", `192.0.2.${i}`)).status, "invalid");
    }
    assert.equal((await redeem(rotated.code, "192.0.2.1")).status, "ok");
    assert.equal((await redeem("invalid", "192.0.2.20")).status, "limited");
    assert.equal((await redeem(rotated.code, "192.0.2.1")).status, "limited");
    await pool.query("UPDATE group_access_failure_limits SET updated_at = NOW() - INTERVAL '15 minutes', locked_until = NOW() - INTERVAL '1 second'");
    assert.equal((await redeem(rotated.code)).status, "ok");
    assert.equal((await redeem("invalid")).status, "invalid");

    await pool.query("DELETE FROM group_access_failure_limits");
    const retainedSession = await redeem(rotated.code);
    await pool.query(`
      INSERT INTO owner_groups (id, name) VALUES ('d', 'Legacy migration');
      INSERT INTO app_users (username, password_hash, role, owner_group_id)
        VALUES ('owner-d', 'test', 'owner', 'd');
      INSERT INTO group_access_code_history (code_digest) VALUES ('legacy-migration');
      INSERT INTO group_access_codes (group_id, owner_username, code_digest, encrypted_code, version)
        VALUES ('d', 'owner-d', 'legacy-migration', 'legacy', '00000000-0000-4000-8000-000000000001');
      INSERT INTO group_access_sessions (token_digest, group_id, code_version, expires_at)
        VALUES ('legacy-session', 'd', '00000000-0000-4000-8000-000000000001', NOW() + INTERVAL '1 day');
    `);
    const upgrade = fs.readFileSync(new URL("../../data/group-access-qr-upgrade.sql", import.meta.url), "utf8");
    await pool.query(upgrade);
    await pool.query(upgrade);
    assert.equal((await pool.query("SELECT count(*)::int AS n FROM group_access_codes WHERE group_id = 'd'")).rows[0].n, 0);
    assert.equal((await pool.query("SELECT count(*)::int AS n FROM group_access_sessions WHERE group_id = 'd'")).rows[0].n, 0);
    assert.deepEqual(await getGroupAccessSession(pool, secret, retainedSession.token), { groupId: "a" });
    await assert.rejects(pool.query(
      `INSERT INTO group_access_codes (group_id, owner_username, code_digest, encrypted_code, version)
       VALUES ('d', 'owner-d', 'legacy-migration', 'legacy', $1)`, [randomUUID()]
    ), /group_access_codes_strong_digest_check/);

    await pool.query("DELETE FROM app_users WHERE username = 'owner-a'");
    assert.equal((await redeem(rotated.code)).status, "invalid");
  } finally {
    if (pool) await pool.end();
    if (created) await control.query(`DROP SCHEMA "${schema}" CASCADE`);
    await control.end();
  }
});
