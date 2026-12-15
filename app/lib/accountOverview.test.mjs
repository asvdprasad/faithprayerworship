import assert from "node:assert/strict";
import test from "node:test";
import { summarizeAccounts } from "./accountOverview.ts";

test("counts all roles and includes empty Owner Groups", () => {
  const result = summarizeAccounts(
    [{ id: "a", name: "Alpha" }, { id: "b", name: "Beta" }, { id: "c", name: "Empty" }],
    [
      { role: "admin" },
      { role: "admin" },
      { role: "owner", ownerGroupId: "a" },
      { role: "viewer", ownerGroupId: "a" },
      { role: "viewer", ownerGroupId: "a" },
      { role: "viewer", ownerGroupId: "b" },
    ]
  );
  assert.deepEqual(result, {
    totalAccounts: 6,
    roleCounts: { admin: 2, owner: 1, viewer: 3 },
    groups: [
      { id: "a", name: "Alpha", owners: 1, viewers: 2 },
      { id: "b", name: "Beta", owners: 0, viewers: 1 },
      { id: "c", name: "Empty", owners: 0, viewers: 0 },
    ],
  });
});

test("handles an empty account and group list", () => {
  assert.deepEqual(summarizeAccounts([], []), {
    totalAccounts: 0,
    roleCounts: { admin: 0, owner: 0, viewer: 0 },
    groups: [],
  });
});
