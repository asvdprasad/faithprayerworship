import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") {
      return { url: "data:text/javascript,export%20%7B%7D", shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
const { getDatabase } = await import("./db.ts");

async function withEnvironment(environment, run) {
  const keys = ["NODE_ENV", "VERCEL_ENV", "DATABASE_URL", "LOCAL_DATABASE_URL",
    "PREVIEW_DATABASE_TARGET", "PREPROD_DATABASE_URL"];
  const original = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  const originalPool = globalThis.postgresPool;
  try {
    delete globalThis.postgresPool;
    for (const key of keys) {
      if (environment[key] === undefined) delete process.env[key];
      else process.env[key] = environment[key];
    }
    await run();
  } finally {
    if (globalThis.postgresPool) await globalThis.postgresPool.end();
    globalThis.postgresPool = originalPool;
    for (const key of keys) {
      if (original[key] === undefined) delete process.env[key];
      else process.env[key] = original[key];
    }
  }
}

test("an opted-in preview uses the pre-production database instead of the injected URL", async () => {
  await withEnvironment({
    NODE_ENV: "production",
    VERCEL_ENV: "preview",
    DATABASE_URL: "postgresql://localhost/injected",
    PREVIEW_DATABASE_TARGET: "preprod",
    PREPROD_DATABASE_URL: "postgresql://localhost/preprod",
  }, () => {
    assert.equal(getDatabase().options.connectionString, "postgresql://localhost/preprod");
  });
});

test("an opted-in preview fails for a missing URL or invalid target", async () => {
  const preview = { NODE_ENV: "production", VERCEL_ENV: "preview", DATABASE_URL: "postgresql://localhost/injected" };
  await withEnvironment({ ...preview, PREVIEW_DATABASE_TARGET: "preprod" }, () => {
    assert.throws(() => getDatabase(), /PREPROD_DATABASE_URL/);
  });
  await withEnvironment({ ...preview, PREVIEW_DATABASE_TARGET: "other" }, () => {
    assert.throws(() => getDatabase(), /PREVIEW_DATABASE_TARGET/);
  });
  await withEnvironment({
    NODE_ENV: "production",
    DATABASE_URL: "postgresql://localhost/injected",
    PREVIEW_DATABASE_TARGET: "preprod",
    PREPROD_DATABASE_URL: "postgresql://localhost/preprod",
  }, () => {
    assert.throws(() => getDatabase(), /system environment variables/);
  });
});

test("other previews, production and local development retain their existing database selection", async () => {
  for (const [environment, expected] of [
    [{ NODE_ENV: "production", VERCEL_ENV: "preview" }, "postgresql://localhost/injected"],
    [{ NODE_ENV: "production", VERCEL_ENV: "production", PREVIEW_DATABASE_TARGET: "preprod" }, "postgresql://localhost/injected"],
    [{ NODE_ENV: "development", VERCEL_ENV: "preview", PREVIEW_DATABASE_TARGET: "preprod" }, "postgresql://localhost/local"],
  ]) {
    await withEnvironment({
      ...environment,
      DATABASE_URL: "postgresql://localhost/injected",
      LOCAL_DATABASE_URL: "postgresql://localhost/local",
      PREPROD_DATABASE_URL: "postgresql://localhost/preprod",
    }, () => {
      assert.equal(getDatabase().options.connectionString, expected);
    });
  }
});
