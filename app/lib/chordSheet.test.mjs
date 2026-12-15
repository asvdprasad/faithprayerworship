import assert from "node:assert/strict";
import test from "node:test";
import { getChordSheetError, MAX_CHORD_SHEET_BYTES } from "./chordSheet.ts";

test("accepts empty sheets and formatted multilingual chord sheets", () => {
  assert.equal(getChordSheetError(""), null);
  assert.equal(getChordSheetError("C       G\nపాట lyrics\n"), null);
});

test("rejects binary content and measures the upload limit in UTF-8 bytes", () => {
  assert.match(getChordSheetError("C\0G"), /text only/);
  assert.equal(getChordSheetError("a".repeat(MAX_CHORD_SHEET_BYTES)), null);
  assert.match(getChordSheetError("é".repeat(MAX_CHORD_SHEET_BYTES / 2 + 1)), /256 KB/);
});
