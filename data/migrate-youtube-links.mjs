import nextEnv from "@next/env";
import { Pool } from "pg";

nextEnv.loadEnvConfig(process.cwd());

const args = process.argv.slice(2);
if (args.length > 1 || (args.length === 1 && args[0] !== "--apply")) {
  throw new Error("Run without arguments for a preview, or use --apply to copy links.");
}

const sourceUrl = process.env.LOCAL_DATABASE_URL;
const targetUrl = process.env.PREPROD_DATABASE_URL;
if (!sourceUrl || !targetUrl) {
  throw new Error("Set LOCAL_DATABASE_URL and PREPROD_DATABASE_URL before migrating YouTube links.");
}
if (sourceUrl === targetUrl) {
  throw new Error("The source and pre-production database URLs must be different.");
}

const source = new Pool({ connectionString: sourceUrl, max: 1 });
const target = new Pool({ connectionString: targetUrl, max: 1 });
try {
  const links = await source.query(
    `SELECT username, youtube_channel_url FROM app_users
     WHERE role = 'owner' AND youtube_channel_url IS NOT NULL
       AND btrim(youtube_channel_url) <> ''`
  );
  for (const { username, youtube_channel_url: value } of links.rows) {
    let url;
    try {
      url = new URL(value.trim());
    } catch {
      throw new Error(`The local YouTube URL for "${username}" is invalid.`);
    }
    if (
      url.protocol !== "https:" ||
      (url.hostname !== "youtube.com" && url.hostname !== "www.youtube.com") ||
      url.port || url.username || url.password ||
      !/^\/(?:@[^/]+|(?:channel|c|user)\/[^/]+)\/?$/.test(url.pathname)
    ) {
      throw new Error(`The local YouTube URL for "${username}" is invalid.`);
    }
  }

  const client = await target.connect();
  try {
    await client.query("BEGIN");
    let copied = 0;
    let preserved = 0;
    let unmatched = 0;
    for (const { username, youtube_channel_url: url } of links.rows) {
      if (!args.length) {
        const existing = await client.query(
          "SELECT youtube_channel_url FROM app_users WHERE username = $1 AND role = 'owner'",
          [username]
        );
        if (!existing.rowCount) unmatched++;
        else if (!existing.rows[0].youtube_channel_url?.trim()) copied++;
        else preserved++;
        continue;
      }
      const result = await client.query(
        `UPDATE app_users SET youtube_channel_url = $2
         WHERE username = $1 AND role = 'owner'
           AND (youtube_channel_url IS NULL OR btrim(youtube_channel_url) = '')`,
        [username, url.trim()]
      );
      if (result.rowCount === 1) {
        copied++;
      } else {
        const existing = await client.query(
          "SELECT 1 FROM app_users WHERE username = $1 AND role = 'owner'",
          [username]
        );
        if (existing.rowCount) preserved++;
        else unmatched++;
      }
    }
    await client.query(args[0] === "--apply" ? "COMMIT" : "ROLLBACK");
    console.log(
      `${args[0] === "--apply" ? "Copied" : "Would copy"} ${copied} link(s); ` +
      `preserved ${preserved} existing link(s); ${unmatched} local Owner(s) not matched.`
    );
    if (!args.length) console.log("Preview only; run with --apply to save changes.");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
} finally {
  await Promise.all([source.end(), target.end()]);
}
