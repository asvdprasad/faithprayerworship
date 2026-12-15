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
  throw new Error(`Set ${local ? "LOCAL_DATABASE_URL" : "DATABASE_URL"} before migrating messages.`);
}

const schema = fs.readFileSync(path.join(process.cwd(), "data", "TableScripts.txt"), "utf8");
const pool = new Pool({ connectionString, max: 1 });
const client = await pool.connect();
try {
  await client.query("BEGIN");
  await client.query(schema);
  await client.query("COMMIT");
  console.log("Group message schema is ready; existing data and settings were preserved.");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  client.release();
  await pool.end();
}
