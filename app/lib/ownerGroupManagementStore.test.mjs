import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import pg from "pg";
import { deleteManagedGroup, renameManagedGroup } from "./ownerGroupManagementStore.ts";
import { lockUserManagement } from "./userManagementStore.ts";
import { appendCurrentWeek } from "./worshipPlanStore.ts";

const connectionString = process.env.TEST_DATABASE_URL;

test("renames without changing membership or plans and blocks nonempty group deletion", {
  skip: connectionString ? false : "Set TEST_DATABASE_URL to run the PostgreSQL integration test.",
}, async () => {
  const pool = new pg.Pool({ connectionString, max: 1 });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`
      CREATE TEMP TABLE owner_groups (id TEXT PRIMARY KEY, name TEXT NOT NULL) ON COMMIT DROP;
      CREATE TEMP TABLE app_users (
        username TEXT PRIMARY KEY, role TEXT NOT NULL, owner_group_id TEXT REFERENCES owner_groups(id)
      ) ON COMMIT DROP;
      CREATE TEMP TABLE worship_group_plans (
        group_id TEXT PRIMARY KEY REFERENCES owner_groups(id) ON DELETE CASCADE,
        current_week TEXT[] NOT NULL, future_weeks JSONB NOT NULL
      ) ON COMMIT DROP;
      INSERT INTO owner_groups VALUES ('alpha', 'Alpha');
      INSERT INTO app_users VALUES ('admin', 'admin', NULL), ('owner', 'owner', 'alpha');
      INSERT INTO worship_group_plans VALUES ('alpha', ARRAY['saved'], '{}'::jsonb);
    `);
    await lockUserManagement(client);
    assert.equal((await renameManagedGroup(client, "owner", "alpha", "Changed")).success, false);
    assert.equal((await deleteManagedGroup(client, "owner", "alpha")).success, false);
    assert.equal((await renameManagedGroup(client, "admin", "alpha", "Renamed")).success, true);
    assert.equal((await client.query("SELECT name FROM owner_groups WHERE id = 'alpha'")).rows[0].name, "Renamed");
    assert.equal((await client.query("SELECT owner_group_id FROM app_users WHERE username = 'owner'")).rows[0].owner_group_id, "alpha");
    assert.deepEqual((await client.query("SELECT current_week FROM worship_group_plans WHERE group_id = 'alpha'")).rows[0].current_week, ["saved"]);
    assert.match((await deleteManagedGroup(client, "admin", "alpha")).message, /users/i);
    await client.query("DELETE FROM app_users WHERE username = 'owner'");
    assert.match((await deleteManagedGroup(client, "admin", "alpha")).message, /plans/i);
    await client.query("UPDATE worship_group_plans SET current_week = ARRAY[]::TEXT[], future_weeks = '{\"2020-01-01\":[]}'::jsonb");
    assert.match((await deleteManagedGroup(client, "admin", "alpha")).message, /plans/i);
    await client.query("UPDATE worship_group_plans SET future_weeks = '{}'::jsonb");
    assert.equal((await deleteManagedGroup(client, "admin", "alpha")).success, true);
    assert.equal((await client.query("SELECT count(*)::int AS n FROM worship_group_plans")).rows[0].n, 0);
    assert.equal((await deleteManagedGroup(client, "admin", "alpha")).success, false);
  } finally {
    await client.query("ROLLBACK");
    client.release();
    await pool.end();
  }
});

test("serializes group deletion against plan edits and user assignments", {
  skip: connectionString ? false : "Set TEST_DATABASE_URL to run the PostgreSQL integration test.",
}, async () => {
  const schema = `group_test_${randomBytes(8).toString("hex")}`;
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
      CREATE TABLE owner_groups (id TEXT PRIMARY KEY, name TEXT NOT NULL);
      CREATE TABLE app_users (username TEXT PRIMARY KEY, role TEXT NOT NULL, owner_group_id TEXT REFERENCES owner_groups(id));
      CREATE TABLE worship_group_plans (
        group_id TEXT PRIMARY KEY REFERENCES owner_groups(id) ON DELETE CASCADE,
        current_week TEXT[] NOT NULL, future_weeks JSONB NOT NULL
      );
      INSERT INTO owner_groups VALUES ('alpha', 'Alpha'), ('beta', 'Beta');
      INSERT INTO app_users VALUES ('admin', 'admin', NULL);
    `);
    await first.query("BEGIN");
    await appendCurrentWeek(first, "alpha", ["saved"]);
    await second.query("BEGIN");
    await lockUserManagement(second);
    const deleteWithPlan = deleteManagedGroup(second, "admin", "alpha");
    await first.query("COMMIT");
    assert.match((await deleteWithPlan).message, /plans/i);
    await second.query("COMMIT");

    await first.query("BEGIN");
    await lockUserManagement(first);
    await first.query("INSERT INTO app_users VALUES ('owner', 'owner', 'beta')");
    await second.query("BEGIN");
    const deleteWithUser = (async () => {
      await lockUserManagement(second);
      return deleteManagedGroup(second, "admin", "beta");
    })();
    await first.query("COMMIT");
    assert.match((await deleteWithUser).message, /users/i);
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
