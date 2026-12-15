import assert from "node:assert/strict";
import test from "node:test";
import pg from "pg";
import {
  appendCurrentWeek,
  appendFutureWeek,
  clearCurrentWeekPlan,
  clearFutureWeek,
  readAllGroupPlans,
  readGroupPlan,
} from "./worshipPlanStore.ts";

const connectionString = process.env.TEST_DATABASE_URL;

test("isolates plans, preserves order and enforces the future-date limit", {
  skip: connectionString ? false : "Set TEST_DATABASE_URL to run the PostgreSQL integration test.",
}, async () => {
  const pool = new pg.Pool({ connectionString, max: 1 });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`
      CREATE TEMP TABLE owner_groups (id TEXT PRIMARY KEY) ON COMMIT DROP;
      CREATE TEMP TABLE worship_group_plans (
        group_id TEXT PRIMARY KEY REFERENCES owner_groups(id),
        current_week TEXT[] NOT NULL,
        future_weeks JSONB NOT NULL
      ) ON COMMIT DROP;
      INSERT INTO owner_groups VALUES ('first'), ('second');
      INSERT INTO worship_group_plans VALUES
        ('first', ARRAY['old', 'missing-song'], '{"2020-01-01":["past"],"2030-01-01":[]}'::jsonb);
    `);
    assert.deepEqual(await readGroupPlan(client, "second"), { currentWeek: [], futureWeeks: {} });
    await assert.rejects(readGroupPlan(client, "unknown"), /does not exist/);
    await appendCurrentWeek(client, "first", ["missing-song", "new", "new"]);
    assert.deepEqual((await readGroupPlan(client, "first")).currentWeek, ["old", "missing-song", "new"]);
    const today = "2029-01-01";
    assert.equal((await appendFutureWeek(client, "first", "2030-02-30", ["x"], today)).success, false);
    assert.equal((await appendFutureWeek(client, "first", "2028-12-31", ["x"], today)).success, false);
    assert.equal((await appendFutureWeek(client, "first", "2030-02-01", ["a"], today)).success, true);
    assert.equal((await appendFutureWeek(client, "first", "2030-03-01", ["b"], today)).success, true);
    assert.equal((await appendFutureWeek(client, "first", "2030-04-01", ["c"], today)).success, false);
    assert.equal((await appendFutureWeek(client, "first", "2030-01-01", ["x", "x", "y"], today)).success, true);
    const plan = await readGroupPlan(client, "first");
    assert.deepEqual(plan.futureWeeks["2030-01-01"], ["x", "y"]);
    assert.deepEqual(plan.futureWeeks["2020-01-01"], ["past"]);
    assert.equal(plan.futureWeeks["2030-04-01"], undefined);
    assert.equal((await clearFutureWeek(client, "first", "2030-03-01")).success, true);
    assert.equal((await clearFutureWeek(client, "first", "2030-03-01")).success, false);
    assert.equal((await clearFutureWeek(client, "first", "bad")).success, false);
    await clearCurrentWeekPlan(client, "first");
    const all = await readAllGroupPlans(client);
    assert.deepEqual(all.groups.first.currentWeek, []);
    assert.deepEqual(all.groups.second, { currentWeek: [], futureWeeks: {} });
  } finally {
    await client.query("ROLLBACK");
    client.release();
    await pool.end();
  }
});
