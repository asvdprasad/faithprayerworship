import nextEnv from "@next/env";
import { Pool } from "pg";
import fs from "node:fs";
import path from "node:path";

nextEnv.loadEnvConfig(process.cwd());
const targets = process.argv.filter((value) => value.startsWith("--target="));
if (targets.length !== 1 || !["--target=local", "--target=production"].includes(targets[0])) {
  throw new Error("Specify exactly one target: --target=local or --target=production.");
}
const local = targets[0] === "--target=local";
const connectionString = local ? process.env.LOCAL_DATABASE_URL : process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error(`Set ${local ? "LOCAL_DATABASE_URL" : "DATABASE_URL"} before importing plans.`);
}

const dataDirectory = path.join(process.cwd(), "data");
const source = JSON.parse(fs.readFileSync(path.join(dataDirectory, "sharedWorshipPlans.json"), "utf8"));
const isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
function songList(value, label) {
  if (!Array.isArray(value) || !value.every((song) => typeof song === "string" && song.trim())) {
    throw new Error(`Invalid song list in ${label}.`);
  }
  return [...new Set(value.map((song) => song.trim()))];
}
function validDate(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}
function normalizePlan(plan, groupId) {
  if (!isRecord(plan) || !isRecord(plan.futureWeeks)) {
    throw new Error(`Invalid worship plan for group ${groupId}.`);
  }
  const futureWeeks = {};
  for (const [date, songs] of Object.entries(plan.futureWeeks)) {
    if (!validDate(date)) throw new Error(`Invalid plan date ${date} for group ${groupId}.`);
    futureWeeks[date] = songList(songs, `${groupId}, ${date}`);
  }
  return { currentWeek: songList(plan.currentWeek, `${groupId}, current week`), futureWeeks };
}
if (!isRecord(source)) throw new Error("Invalid shared worship plan file.");
const sourceGroups = "groups" in source ? source.groups : { "main-worship-team": source };
if (!isRecord(sourceGroups)) throw new Error("Invalid worship plan groups.");
const plans = Object.entries(sourceGroups).map(([groupId, plan]) => {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(groupId)) {
    throw new Error(`Invalid worship plan group: ${groupId}.`);
  }
  return [groupId, normalizePlan(plan, groupId)];
});

const schema = fs.readFileSync(path.join(dataDirectory, "TableScripts.txt"), "utf8");
const pool = new Pool({ connectionString, max: 1 });
const client = await pool.connect();
try {
  await client.query("BEGIN");
  await client.query(schema);
  await client.query("SELECT pg_advisory_xact_lock(hashtext('worship-plans-import-v1'))");
  const prior = await client.query("SELECT 1 FROM app_migrations WHERE name = $1", ["worship-plans-import-v1"]);
  if (prior.rowCount) {
    console.log("Worship plan migration was already applied; existing plans were not changed.");
  } else {
    await client.query("LOCK TABLE worship_group_plans IN EXCLUSIVE MODE");
    const existing = await client.query("SELECT count(*)::int AS count FROM worship_group_plans");
    if (existing.rows[0].count !== 0) {
      throw new Error("The worship plans table is not empty. Resolve existing records before importing.");
    }
    for (const [groupId, plan] of plans) {
      const group = await client.query("SELECT id FROM owner_groups WHERE id = $1 FOR UPDATE", [groupId]);
      if (!group.rowCount) throw new Error(`Owner Group ${groupId} does not exist. Import groups first.`);
      await client.query(
        "INSERT INTO worship_group_plans (group_id, current_week, future_weeks) VALUES ($1, $2, $3::jsonb)",
        [groupId, plan.currentWeek, JSON.stringify(plan.futureWeeks)]
      );
    }
    await client.query("INSERT INTO app_migrations (name) VALUES ($1)", ["worship-plans-import-v1"]);
    console.log(`Imported plans for ${plans.length} Owner Groups.`);
  }
  await client.query("COMMIT");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  client.release();
  await pool.end();
}
