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
  throw new Error(`Set ${local ? "LOCAL_DATABASE_URL" : "DATABASE_URL"} before migrating My Church settings.`);
}

const dataDirectory = path.join(process.cwd(), "data");
const schema = fs.readFileSync(path.join(dataDirectory, "church-settings-schema.sql"), "utf8");
const pool = new Pool({ connectionString, max: 1 });
try {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(schema);
    const existing = await client.query("SELECT 1 FROM church_settings WHERE singleton = TRUE");
    let imported = false;
    if (!existing.rowCount) {
      const legacy = JSON.parse(fs.readFileSync(path.join(dataDirectory, "churchSettings.json"), "utf8"));
      if (!legacy || typeof legacy !== "object" || typeof legacy.url !== "string") {
        throw new Error("My Church settings have an invalid structure.");
      }
      let url;
      try {
        url = new URL(legacy.url.trim());
      } catch {
        throw new Error("My Church settings contain an invalid URL.");
      }
      if (url.protocol !== "https:" || url.username || url.password) {
        throw new Error("My Church settings contain an invalid URL.");
      }
      const result = await client.query(
        "INSERT INTO church_settings (singleton, url) VALUES (TRUE, $1) ON CONFLICT (singleton) DO NOTHING",
        [url.href]
      );
      imported = result.rowCount === 1;
    }
    await client.query("COMMIT");
    console.log(imported ? "My Church settings imported." : "Existing My Church settings preserved.");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
} finally {
  await pool.end();
}
