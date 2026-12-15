import type { Pool, PoolClient } from "pg";
import { normalizeChurchUrl } from "./churchUrl";

type Database = Pool | PoolClient;

export async function readChurchUrlFromDatabase(database: Database): Promise<string> {
  const result = await database.query<{ url: string }>(
    "SELECT url FROM church_settings WHERE singleton = TRUE"
  );
  if (!result.rows[0]) {
    throw new Error("My Church settings are missing; run the My Church migration.");
  }
  const url = normalizeChurchUrl(result.rows[0].url);
  if (!url) {
    throw new Error("My Church settings contain an invalid URL.");
  }
  return url;
}

export async function writeChurchUrlToDatabase(database: Database, value: string): Promise<void> {
  const url = normalizeChurchUrl(value);
  if (!url) {
    throw new Error("Enter a valid HTTPS website URL.");
  }
  const result = await database.query(
    "UPDATE church_settings SET url = $1 WHERE singleton = TRUE",
    [url]
  );
  if (!result.rowCount) {
    throw new Error("My Church settings are missing; run the My Church migration.");
  }
}
