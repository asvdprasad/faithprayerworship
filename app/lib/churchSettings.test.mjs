import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import { registerHooks } from "node:module";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { normalizeChurchUrl } from "./churchUrl.ts";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "./churchUrl" && context.parentURL?.endsWith("/churchSettingsStore.ts")) {
      return nextResolve("./churchUrl.ts", context);
    }
    return nextResolve(specifier, context);
  },
});
const { readChurchUrlFromDatabase, writeChurchUrlToDatabase } =
  await import("./churchSettingsStore.ts");

test("accepts and normalizes HTTPS church website URLs", () => {
  assert.equal(normalizeChurchUrl("  https://mycalvary.life  "), "https://mycalvary.life/");
  assert.equal(normalizeChurchUrl("https://example.org/church"), "https://example.org/church");
});

test("rejects invalid and unsafe church website URLs", () => {
  for (const url of ["", "not a url", "http://example.org", "javascript:alert(1)", "https://user:pass@example.org"]) {
    assert.equal(normalizeChurchUrl(url), null);
  }
});

const connectionString = process.env.TEST_DATABASE_URL;

test("migrates the URL once and persists subsequent changes", {
  skip: connectionString ? false : "Set TEST_DATABASE_URL to run the PostgreSQL integration test.",
}, async () => {
  const schema = `church_test_${randomBytes(8).toString("hex")}`;
  const control = new pg.Pool({ connectionString, max: 1 });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "church-settings-test-"));
  const migration = fileURLToPath(new URL("../../data/migrate-church-settings.mjs", import.meta.url));
  const schemaFile = fileURLToPath(new URL("../../data/church-settings-schema.sql", import.meta.url));
  const url = new URL(connectionString);
  url.searchParams.set("options", `-c search_path=${schema}`);
  const scopedUrl = url.href;
  const pool = new pg.Pool({ connectionString: scopedUrl, max: 1 });
  let created = false;
  try {
    await control.query(`CREATE SCHEMA "${schema}"`);
    created = true;
    fs.mkdirSync(path.join(dir, "data"));
    fs.copyFileSync(schemaFile, path.join(dir, "data", "church-settings-schema.sql"));
    const settingsPath = path.join(dir, "data", "churchSettings.json");
    const migrate = () => spawnSync(process.execPath, [migration, "--target=local"], {
      cwd: dir,
      env: { ...process.env, LOCAL_DATABASE_URL: scopedUrl },
      encoding: "utf8",
    });

    fs.writeFileSync(settingsPath, JSON.stringify({ url: " https://example.org/church " }));
    let result = migrate();
    assert.equal(result.status, 0, result.stderr);
    assert.equal(await readChurchUrlFromDatabase(pool), "https://example.org/church");

    await writeChurchUrlToDatabase(pool, "https://example.net");
    assert.equal(await readChurchUrlFromDatabase(pool), "https://example.net/");
    result = migrate();
    assert.equal(result.status, 0, result.stderr);
    assert.equal(await readChurchUrlFromDatabase(pool), "https://example.net/");
    await assert.rejects(writeChurchUrlToDatabase(pool, "http://example.org"), /valid HTTPS/);

    fs.writeFileSync(settingsPath, JSON.stringify({ url: "http://example.org" }));
    result = migrate();
    assert.equal(result.status, 0, result.stderr);
    assert.equal(await readChurchUrlFromDatabase(pool), "https://example.net/");
    await pool.query("DELETE FROM church_settings");
    result = migrate();
    assert.notEqual(result.status, 0);
    await assert.rejects(readChurchUrlFromDatabase(pool), /missing/);
    await assert.rejects(writeChurchUrlToDatabase(pool, "https://example.org"), /missing/);
  } finally {
    await pool.end();
    if (created) await control.query(`DROP SCHEMA "${schema}" CASCADE`);
    await control.end();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
