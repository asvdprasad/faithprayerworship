import assert from "node:assert/strict";
import test from "node:test";
import { canUserAddOrEditSongs } from "./songPermissions.ts";

test("song add and edit permission is limited to authorized accounts", () => {
  assert.equal(canUserAddOrEditSongs(null), false);
  assert.equal(canUserAddOrEditSongs({ role: "viewer" }), false);
  assert.equal(
    canUserAddOrEditSongs({ role: "viewer", canEditSongs: false }),
    false
  );
  assert.equal(
    canUserAddOrEditSongs({ role: "viewer", canEditSongs: true }),
    true
  );
  assert.equal(canUserAddOrEditSongs({ role: "owner" }), true);
  assert.equal(canUserAddOrEditSongs({ role: "admin" }), true);
});
