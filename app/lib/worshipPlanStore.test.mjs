import assert from "node:assert/strict";
import test from "node:test";
import pg from "pg";
import {
  appendCurrentWeek,
  appendFutureWeek,
  clearCurrentWeekPlan,
  clearFutureWeek,
  deleteExpiredFuturePlans,
  readAllGroupPlans,
  readGroupPlan,
} from "./worshipPlanStore.ts";
import { comparePlanDatesNewestFirst, getPlanExpiryCutoff } from "./worshipPlanDates.ts";

const connectionString = process.env.TEST_DATABASE_URL;

test("dated plans use UTC day boundaries and show latest dates first", () => {
  assert.equal(getPlanExpiryCutoff("2026-12-16"), "2026-12-01");
  assert.equal(getPlanExpiryCutoff("2027-01-05"), "2026-12-21");
  const entries = [["2026-12-20", []], ["2027-01-03", []], ["2026-12-25", []]];
  assert.deepEqual(entries.sort(comparePlanDatesNewestFirst).map(([date]) => date), [
    "2027-01-03", "2026-12-25", "2026-12-20",
  ]);
});

test("deletes only the accessed group's plans at least 15 days old", {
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
        ('first', ARRAY['current'], '{"2026-11-30":["older"],"2026-12-01":["boundary"],"2026-12-02":["retained"],"2026-12-20":["future"]}'::jsonb),
        ('second', ARRAY['other'], '{"2026-12-01":["other-group"]}'::jsonb);
    `);
    const cutoff = getPlanExpiryCutoff("2026-12-16");
    await deleteExpiredFuturePlans(client, "first", cutoff);
    assert.deepEqual(await readGroupPlan(client, "first"), {
      currentWeek: ["current"],
      futureWeeks: { "2026-12-02": ["retained"], "2026-12-20": ["future"] },
    });
    assert.deepEqual((await readGroupPlan(client, "second")).futureWeeks, {
      "2026-12-01": ["other-group"],
    });
    await deleteExpiredFuturePlans(client, "first", cutoff);
    assert.deepEqual((await readGroupPlan(client, "first")).currentWeek, ["current"]);
  } finally {
    await client.query("ROLLBACK");
    client.release();
    await pool.end();
  }
});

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
