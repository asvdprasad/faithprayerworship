import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { normalizeYouTubeChannelUrl } from "./youtubeChannel.ts";

test("accepts YouTube channel URLs", () => {
  assert.equal(
    normalizeYouTubeChannelUrl("  https://www.youtube.com/@RakeshPeerubandi  "),
    "https://www.youtube.com/@RakeshPeerubandi"
  );
  assert.equal(
    normalizeYouTubeChannelUrl("https://youtube.com/channel/UC123"),
    "https://youtube.com/channel/UC123"
  );
});

test("rejects non-channel and unsafe URLs", () => {
  for (const url of [
    "",
    "http://youtube.com/@channel",
    "https://youtube.com.example.org/@channel",
    "https://youtube.com@evil.example/@channel",
    "https://youtube.com/watch?v=123",
    "https://youtube.com/@channel/extra",
  ]) {
    assert.equal(normalizeYouTubeChannelUrl(url), null);
  }
});

test("copies only missing links for matching Owners, with a safe preview", {
  skip: process.env.TEST_DATABASE_URL ? false : "Set TEST_DATABASE_URL to run the PostgreSQL integration test.",
}, async () => {
  const connectionString = process.env.TEST_DATABASE_URL;
  const suffix = randomBytes(8).toString("hex");
  const sourceSchema = `youtube_source_${suffix}`;
  const targetSchema = `youtube_target_${suffix}`;
  const control = new pg.Pool({ connectionString, max: 1 });
  const scopedUrl = (schema) => {
    const url = new URL(connectionString);
    url.searchParams.set("options", `-c search_path=${schema}`);
    return url.href;
  };
  const sourceUrl = scopedUrl(sourceSchema);
  const targetUrl = scopedUrl(targetSchema);
  const source = new pg.Pool({ connectionString: sourceUrl, max: 1 });
  const target = new pg.Pool({ connectionString: targetUrl, max: 1 });
  const migration = fileURLToPath(new URL("../../data/migrate-youtube-links.mjs", import.meta.url));
  const run = (...args) => spawnSync(process.execPath, [migration, ...args], {
    env: { ...process.env, LOCAL_DATABASE_URL: sourceUrl, PREPROD_DATABASE_URL: targetUrl },
    encoding: "utf8",
  });
  const links = async () => (await target.query(
    "SELECT username, youtube_channel_url FROM app_users ORDER BY username"
  )).rows;

  try {
    await control.query(`CREATE SCHEMA "${sourceSchema}"`);
    await control.query(`CREATE SCHEMA "${targetSchema}"`);
    for (const pool of [source, target]) {
      await pool.query("CREATE TABLE app_users (username text PRIMARY KEY, role text NOT NULL, youtube_channel_url text)");
    }
    await source.query(`INSERT INTO app_users VALUES
      ('copy', 'owner', 'https://youtube.com/@copy'),
      ('existing', 'owner', 'https://youtube.com/@local'),
      ('unmatched', 'owner', 'https://youtube.com/@unmatched'),
      ('viewer', 'viewer', 'https://youtube.com/@viewer')`);
    await target.query(`INSERT INTO app_users VALUES
      ('copy', 'owner', NULL),
      ('existing', 'owner', 'https://youtube.com/@preprod'),
      ('viewer', 'viewer', NULL)`);

    await target.query(`CREATE FUNCTION reject_preview_updates() RETURNS trigger AS $$
      BEGIN RAISE EXCEPTION 'preview attempted an update'; END;
      $$ LANGUAGE plpgsql`);
    await target.query(`CREATE TRIGGER reject_preview_updates BEFORE UPDATE ON app_users
      FOR EACH ROW EXECUTE FUNCTION reject_preview_updates()`);
    let result = run();
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Would copy 1 link\(s\); preserved 1 existing link\(s\); 1 local Owner\(s\) not matched/);
    assert.equal((await links())[0].youtube_channel_url, null);

    await target.query("DROP TRIGGER reject_preview_updates ON app_users");
    result = run("--apply");
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(await links(), [
      { username: "copy", youtube_channel_url: "https://youtube.com/@copy" },
      { username: "existing", youtube_channel_url: "https://youtube.com/@preprod" },
      { username: "viewer", youtube_channel_url: null },
    ]);
    result = run("--apply");
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Copied 0 link\(s\); preserved 2 existing link\(s\)/);

    await source.query("UPDATE app_users SET youtube_channel_url = 'http://example.org' WHERE username = 'copy'");
    result = run("--apply");
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /YouTube URL.*invalid/);
    assert.equal((await links())[0].youtube_channel_url, "https://youtube.com/@copy");
  } finally {
    await source.end();
    await target.end();
    await control.query(`DROP SCHEMA IF EXISTS "${sourceSchema}" CASCADE`);
    await control.query(`DROP SCHEMA IF EXISTS "${targetSchema}" CASCADE`);
    await control.end();
  }
});
