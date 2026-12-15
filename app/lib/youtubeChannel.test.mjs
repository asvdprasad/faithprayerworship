import assert from "node:assert/strict";
import test from "node:test";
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
