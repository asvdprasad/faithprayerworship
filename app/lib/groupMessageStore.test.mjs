import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import fs from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import pg from "pg";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "./groupMessageLimits" && context.parentURL?.endsWith("/groupMessageStore.ts")) {
      return nextResolve("./groupMessageLimits.ts", context);
    }
    return nextResolve(specifier, context);
  },
});
const {
  withMessageActor, getMessageOverview, postGroupMessage, openGroupMessages,
  getAdminMessageSettings, updateMessageSettings, deleteExpiredMessages,
} = await import("./groupMessageStore.ts");

const connectionString = process.env.TEST_DATABASE_URL;

test("group messages enforce permissions, per-viewer reads, limits, and manual expiry", {
  skip: connectionString ? false : "Set TEST_DATABASE_URL to run the PostgreSQL integration test.",
}, async () => {
  const schema = `message_test_${randomBytes(8).toString("hex")}`;
  const control = new pg.Pool({ connectionString, max: 1 });
  let pool;
  let created = false;
  try {
    await control.query(`CREATE SCHEMA "${schema}"`);
    created = true;
    pool = new pg.Pool({ connectionString, max: 1, options: `-c search_path=${schema}` });
    await pool.query(fs.readFileSync(new URL("../../data/TableScripts.txt", import.meta.url), "utf8"));
    await pool.query(`
      INSERT INTO owner_groups (id, name) VALUES ('a', 'Alpha'), ('b', 'Beta'), ('empty', 'Empty');
      INSERT INTO app_users (username, password_hash, role, owner_group_id) VALUES
        ('admin', 'test', 'admin', NULL), ('owner-a', 'test', 'owner', 'a'),
        ('owner-b', 'test', 'owner', 'b'), ('viewer-a', 'test', 'viewer', 'a'),
        ('viewer-a2', 'test', 'viewer', 'a'), ('viewer-b', 'test', 'viewer', 'b');
    `);
    const as = (username, roles, fn) => withMessageActor(pool, username, roles, fn);
    const overview = (name) => as(name, ["viewer"], getMessageOverview);
    const open = (name) => as(name, ["viewer"], openGroupMessages);
    const post = (name, body) => as(name, ["owner"], (client, actor) => postGroupMessage(client, actor, body));
    const admin = (fn) => as("admin", ["admin"], fn);

    await assert.rejects(post("viewer-a", "not allowed"), /permission/i);
    await assert.rejects(as("owner-a", ["admin"], getAdminMessageSettings), /permission/i);
    await assert.rejects(post("owner-a", "word ".repeat(1001)), /1000 words/);
    await assert.rejects(post("owner-a", "x".repeat(262145)), /too large/);
    await post("owner-a", "word ".repeat(1000));
    assert.equal((await overview("viewer-a")).unread, 1);
    await pool.query("DELETE FROM group_messages");
    await post("owner-a", "First group announcement");
    await post("owner-b", "Private beta announcement");
    await post("owner-a", "Latest announcement");
    assert.deepEqual(await overview("viewer-a"), { total: 2, unread: 2, wordLimit: 1000 });
    assert.equal((await overview("viewer-b")).unread, 1);
    const firstRead = await open("viewer-a");
    assert.deepEqual(firstRead.map((message) => message.body), ["Latest announcement", "First group announcement"]);
    assert.equal((await overview("viewer-a")).unread, 0);
    assert.equal((await overview("viewer-a2")).unread, 2);
    assert.deepEqual((await open("viewer-b")).map((message) => message.body), ["Private beta announcement"]);
    assert.equal((await open("viewer-a")).length, 2);

    await assert.rejects(admin((client) => updateMessageSettings(client, 0, 90)), /Word limit/);
    await assert.rejects(admin((client) => updateMessageSettings(client, 2, 0)), /Retention/);
    await admin((client) => updateMessageSettings(client, 2, 90));
    await assert.rejects(post("owner-a", "one two three"), /2 words/);
    await post("owner-a", "one two");
    const expiredId = randomUUID();
    await pool.query(
      `INSERT INTO group_messages (id, group_id, author, body, created_at)
       VALUES ($1, 'a', 'owner-a', 'Expired', NOW() - INTERVAL '91 days')`,
      [expiredId]
    );
    assert.equal((await overview("viewer-a")).total, 3);
    assert.equal((await admin(getAdminMessageSettings)).expiredCount, 1);
    assert.equal((await pool.query("SELECT count(*)::int AS n FROM group_messages WHERE id = $1", [expiredId])).rows[0].n, 1);
    assert.equal(await admin(deleteExpiredMessages), 1);
    assert.equal((await admin(getAdminMessageSettings)).expiredCount, 0);

    const groupMessage = randomUUID();
    await pool.query("INSERT INTO group_messages (id, group_id, author, body) VALUES ($1, 'empty', 'former-owner', 'test')", [groupMessage]);
    await pool.query("DELETE FROM owner_groups WHERE id = 'empty'");
    assert.equal((await pool.query("SELECT count(*)::int AS n FROM group_messages WHERE id = $1", [groupMessage])).rows[0].n, 0);
  } finally {
    if (pool) await pool.end();
    if (created) await control.query(`DROP SCHEMA "${schema}" CASCADE`);
    await control.end();
  }
});
