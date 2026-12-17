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
  throw new Error(`Set ${local ? "LOCAL_DATABASE_URL" : "DATABASE_URL"} before upgrading group access.`);
}

const schema = fs.readFileSync(path.join(process.cwd(), "data", "group-access-qr-upgrade.sql"), "utf8");
const pool = new Pool({ connectionString, max: 1 });
try {
  await pool.query(schema);
  console.log("Group access upgraded; six-digit codes and their sessions were retired.");
} finally {
  await pool.end();
}
