import assert from "node:assert/strict";
import test from "node:test";
import { hideSongChords } from "./songChords.ts";

test("hides embedded chords without changing song text or section labels", () => {
  assert.equal(
    hideSongChords("[Verse 1]\n[C]Amazing [F#m7]grace [G/B]how [Cadd9]sweet"),
    "[Verse 1]\nAmazing grace how sweet"
  );
});

test("preserves bracketed text that is not chord notation", () => {
  assert.equal(hideSongChords("[Chorus]\n[Repeat twice] [H7]"), "[Chorus]\n[Repeat twice] [H7]");
});

test("hides standalone chord rows without removing ordinary lyric lines", () => {
  assert.equal(
    hideSongChords("C#m   G#   C#m\nA lyric line\nA\nF G/B Cadd9"),
    "A lyric line\nA"
  );
});
