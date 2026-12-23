import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "./roles" && context.parentURL?.endsWith("/auth.ts")) {
      return nextResolve("./roles.ts", context);
    }
    return nextResolve(specifier, context);
  },
});

const {
  getLastUserActivity,
  getUser,
  getUserSnapshot,
  logoutUser,
  recordUserActivity,
  setLoggedInUser,
  subscribeToUser,
} = await import("./auth.ts");

test("user subscribers see login, cross-tab changes and logout", () => {
  const originalWindow = globalThis.window;
  const originalStorage = globalThis.localStorage;
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
  const window = new EventTarget();
  window.localStorage = storage;
  globalThis.window = window;
  globalThis.localStorage = storage;
  try {
    const seen = [];
    const unsubscribe = subscribeToUser(() => seen.push(getUser()));
    assert.equal(getUserSnapshot(), null);

    setLoggedInUser({ username: "admin", role: "admin" });
    assert.deepEqual(seen.at(-1), { username: "admin", role: "admin" });
    assert.equal(getUserSnapshot(), getUserSnapshot());
    assert.equal(typeof getLastUserActivity(), "number");

    const previousActivity = getLastUserActivity();
    recordUserActivity();
    assert.ok(getLastUserActivity() >= previousActivity);

    storage.setItem("fpw_user", JSON.stringify({ username: "viewer", role: "viewer", ownerGroupId: "group" }));
    window.dispatchEvent(new Event("storage"));
    assert.deepEqual(seen.at(-1), { username: "viewer", role: "viewer", ownerGroupId: "group" });

    logoutUser();
    assert.equal(getUserSnapshot(), null);
    assert.equal(getLastUserActivity(), null);
    assert.equal(seen.at(-1), null);
    unsubscribe();
    window.dispatchEvent(new Event("auth-changed"));
    assert.equal(seen.length, 3);
  } finally {
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
    if (originalStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = originalStorage;
  }
});
