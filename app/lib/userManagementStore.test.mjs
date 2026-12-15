import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import pg from "pg";
import {
  deleteManagedAccount,
  lockUserManagement,
  OwnerGroupHasViewersError,
  OwnerGroupNeedsOwnerError,
  requireOwnerCanChange,
  requireOwnerForNewViewer,
} from "./userManagementStore.ts";

const connectionString = process.env.TEST_DATABASE_URL;

test("deletes only permitted accounts and preserves the Owner Group and plan", {
  skip: connectionString ? false : "Set TEST_DATABASE_URL to run the PostgreSQL integration test.",
}, async () => {
  const pool = new pg.Pool({ connectionString, max: 1 });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`
      CREATE TEMP TABLE owner_groups (id TEXT PRIMARY KEY) ON COMMIT DROP;
      CREATE TEMP TABLE worship_group_plans (
        group_id TEXT PRIMARY KEY REFERENCES owner_groups(id), current_week TEXT[]
      ) ON COMMIT DROP;
      CREATE TEMP TABLE app_users (
        username TEXT PRIMARY KEY, role TEXT NOT NULL, owner_group_id TEXT REFERENCES owner_groups(id)
      ) ON COMMIT DROP;
      INSERT INTO owner_groups VALUES ('alpha'), ('beta');
      INSERT INTO worship_group_plans VALUES ('alpha', ARRAY['saved-song']);
      INSERT INTO app_users VALUES
        ('admin', 'admin', NULL), ('owner', 'owner', 'alpha'), ('viewer', 'viewer', 'alpha'),
        ('other-owner', 'owner', 'beta'), ('other-viewer', 'viewer', 'beta');
    `);
    await lockUserManagement(client);
    assert.equal((await deleteManagedAccount(client, "viewer", "other-viewer")).success, false);
    assert.equal((await deleteManagedAccount(client, "owner", "other-viewer")).success, false);
    assert.equal((await deleteManagedAccount(client, "owner", "owner")).success, false);
    assert.equal((await deleteManagedAccount(client, "admin", "admin")).success, false);
    assert.match((await deleteManagedAccount(client, "admin", "owner")).message, /Viewers/);
    await assert.rejects(requireOwnerCanChange(client, "owner", "admin", undefined), OwnerGroupHasViewersError);
    await assert.rejects(requireOwnerCanChange(client, "owner", "owner", "beta"), OwnerGroupHasViewersError);
    await requireOwnerCanChange(client, "owner", "owner", "alpha");
    assert.equal((await deleteManagedAccount(client, "owner", "viewer")).success, true);
    assert.equal((await deleteManagedAccount(client, "admin", "owner")).success, true);
    assert.equal((await deleteManagedAccount(client, "admin", "missing")).success, false);
    assert.equal((await client.query("SELECT count(*)::int AS n FROM owner_groups WHERE id = 'alpha'")).rows[0].n, 1);
    assert.deepEqual((await client.query("SELECT current_week FROM worship_group_plans WHERE group_id = 'alpha'")).rows[0].current_week, ["saved-song"]);
    await assert.rejects(
      requireOwnerForNewViewer(client, "new-viewer", "viewer", "alpha"),
      OwnerGroupNeedsOwnerError
    );
    await requireOwnerForNewViewer(client, "other-viewer", "viewer", "beta");
  } finally {
    await client.query("ROLLBACK");
    client.release();
    await pool.end();
  }
});

test("serializes Owner deletion against a concurrent Viewer creation", {
  skip: connectionString ? false : "Set TEST_DATABASE_URL to run the PostgreSQL integration test.",
}, async () => {
  const schema = `user_test_${randomBytes(8).toString("hex")}`;
  const pool = new pg.Pool({ connectionString, max: 2 });
  const first = await pool.connect();
  const second = await pool.connect();
  let created = false;
  try {
    await first.query(`CREATE SCHEMA "${schema}"`);
    created = true;
    await first.query(`SET search_path TO "${schema}"`);
    await second.query(`SET search_path TO "${schema}"`);
    await first.query(`
      CREATE TABLE app_users (username TEXT PRIMARY KEY, role TEXT NOT NULL, owner_group_id TEXT);
      INSERT INTO app_users VALUES ('admin', 'admin', NULL), ('owner', 'owner', 'alpha');
    `);
    await first.query("BEGIN");
    await lockUserManagement(first);
    assert.equal((await deleteManagedAccount(first, "admin", "owner")).success, true);
    await second.query("BEGIN");
    const createViewer = (async () => {
      await lockUserManagement(second);
      await requireOwnerForNewViewer(second, "new-viewer", "viewer", "alpha");
      await second.query("INSERT INTO app_users VALUES ('new-viewer', 'viewer', 'alpha')");
    })();
    await first.query("COMMIT");
    await assert.rejects(createViewer, OwnerGroupNeedsOwnerError);
    await second.query("ROLLBACK");
    assert.equal((await first.query("SELECT count(*)::int AS n FROM app_users WHERE role = 'viewer'")).rows[0].n, 0);

    await first.query("INSERT INTO app_users VALUES ('owner', 'owner', 'alpha')");
    await first.query("BEGIN");
    await lockUserManagement(first);
    await requireOwnerForNewViewer(first, "new-viewer", "viewer", "alpha");
    await first.query("INSERT INTO app_users VALUES ('new-viewer', 'viewer', 'alpha')");
    await second.query("BEGIN");
    const deleteOwner = (async () => {
      await lockUserManagement(second);
      return deleteManagedAccount(second, "admin", "owner");
    })();
    await first.query("COMMIT");
    assert.equal((await deleteOwner).success, false);
    await second.query("COMMIT");
  } finally {
    await first.query("ROLLBACK");
    await second.query("ROLLBACK");
    if (created) await first.query(`DROP SCHEMA "${schema}" CASCADE`);
    first.release();
    second.release();
    await pool.end();
  }
});
