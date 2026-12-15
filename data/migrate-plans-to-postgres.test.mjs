import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";
import pg from "pg";
import { appendCurrentWeek, appendFutureWeek, readGroupPlan } from "../app/lib/worshipPlanStore.ts";

const connectionString = process.env.TEST_DATABASE_URL;
const script = fileURLToPath(new URL("./migrate-plans-to-postgres.mjs", import.meta.url));
const schemaFile = fileURLToPath(new URL("./TableScripts.txt", import.meta.url));

test("imports once, rejects conflicts, supports legacy plans and serializes edits", {
  skip: connectionString ? false : "Set TEST_DATABASE_URL to run the PostgreSQL integration test.",
}, async () => {
  const schema = `plan_test_${randomBytes(8).toString("hex")}`;
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "worship-plan-test-"));
  const data = path.join(directory, "data");
  const source = path.join(data, "sharedWorshipPlans.json");
  const schemaCopy = path.join(data, "TableScripts.txt");
  const pool = new pg.Pool({ connectionString, max: 3 });
  const client = await pool.connect();
  let created = false;
  try {
    fs.mkdirSync(data);
    fs.copyFileSync(schemaFile, schemaCopy);
    await client.query(`CREATE SCHEMA "${schema}"`);
    created = true;
    await client.query(`SET search_path TO "${schema}"`);
    await client.query(fs.readFileSync(schemaFile, "utf8"));
    await client.query("INSERT INTO owner_groups VALUES ('first', 'First'), ('main-worship-team', 'Main')");
    const run = () => spawnSync(process.execPath, [script, "--target=local"], {
      cwd: directory,
      encoding: "utf8",
      env: { ...process.env, LOCAL_DATABASE_URL: connectionString, PGOPTIONS: `-c search_path=${schema}` },
    });
    const write = (value) => fs.writeFileSync(source, JSON.stringify(value));
    write({ groups: {
      first: { currentWeek: ["old", "missing-song", "old"], futureWeeks: { "2020-01-01": [], "2030-01-01": ["song"] } },
      "main-worship-team": { currentWeek: [], futureWeeks: {} },
    } });
    let result = run();
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(await readGroupPlan(client, "first"), {
      currentWeek: ["old", "missing-song"], futureWeeks: { "2020-01-01": [], "2030-01-01": ["song"] },
    });
    await client.query("DELETE FROM worship_group_plans WHERE group_id = 'first'");
    result = run();
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(await readGroupPlan(client, "first"), { currentWeek: [], futureWeeks: {} });

    await client.query("DELETE FROM app_migrations WHERE name = 'worship-plans-import-v1'");
    result = run();
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /not empty/);
    await client.query("DELETE FROM worship_group_plans");
    write({ groups: { missing: { currentWeek: [], futureWeeks: {} } } });
    result = run();
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /does not exist/);
    assert.equal((await client.query("SELECT count(*)::int AS count FROM worship_group_plans")).rows[0].count, 0);

    write({ currentWeek: ["legacy"], futureWeeks: { "2020-01-01": [] } });
    result = run();
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(await readGroupPlan(client, "main-worship-team"), {
      currentWeek: ["legacy"], futureWeeks: { "2020-01-01": [] },
    });

    const other = await pool.connect();
    try {
      await other.query(`SET search_path TO "${schema}"`);
      await client.query("BEGIN");
      await other.query("BEGIN");
      await appendCurrentWeek(client, "first", ["one"]);
      const competing = appendCurrentWeek(other, "first", ["two"]);
      await client.query("COMMIT");
      await competing;
      await other.query("COMMIT");
      assert.deepEqual((await readGroupPlan(client, "first")).currentWeek, ["one", "two"]);

      const today = "2029-01-01";
      await client.query("BEGIN");
      await appendFutureWeek(client, "first", "2030-01-01", [], today);
      await appendFutureWeek(client, "first", "2030-02-01", [], today);
      await client.query("COMMIT");
      await client.query("BEGIN");
      await other.query("BEGIN");
      assert.equal((await appendFutureWeek(client, "first", "2030-03-01", [], today)).success, true);
      const competingDate = appendFutureWeek(other, "first", "2030-04-01", [], today);
      await client.query("COMMIT");
      assert.equal((await competingDate).success, false);
      await other.query("COMMIT");
    } finally {
      await other.query("ROLLBACK");
      other.release();
    }
  } finally {
    await client.query("ROLLBACK");
    if (created) await client.query(`DROP SCHEMA "${schema}" CASCADE`);
    client.release();
    await pool.end();
    if (fs.existsSync(source)) fs.unlinkSync(source);
    if (fs.existsSync(schemaCopy)) fs.unlinkSync(schemaCopy);
    if (fs.existsSync(data)) fs.rmdirSync(data);
    fs.rmdirSync(directory);
  }
});
