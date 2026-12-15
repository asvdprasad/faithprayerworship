import assert from "node:assert/strict";
import test from "node:test";
import { normalizeChurchUrl } from "./churchUrl.ts";

test("accepts and normalizes HTTPS church website URLs", () => {
  assert.equal(normalizeChurchUrl("  https://mycalvary.life  "), "https://mycalvary.life/");
  assert.equal(normalizeChurchUrl("https://example.org/church"), "https://example.org/church");
});

test("rejects invalid and unsafe church website URLs", () => {
  for (const url of ["", "not a url", "http://example.org", "javascript:alert(1)", "https://user:pass@example.org"]) {
    assert.equal(normalizeChurchUrl(url), null);
  }
});
