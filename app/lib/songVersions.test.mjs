import assert from "node:assert/strict";
import test from "node:test";
import pg from "pg";
import { restorePreviousSongVersion, saveSongEdit } from "./songVersions.ts";

const connectionString = process.env.TEST_DATABASE_URL;

test("keeps and swaps only the previous lyric and chord version", {
  skip: connectionString ? false : "Set TEST_DATABASE_URL to run the PostgreSQL integration test.",
}, async () => {
  const pool = new pg.Pool({ connectionString, max: 1 });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`
      CREATE TEMP TABLE songs (
        song_id TEXT PRIMARY KEY, slug TEXT UNIQUE NOT NULL, song_name TEXT NOT NULL,
        language TEXT NOT NULL, lyrics JSONB NOT NULL, song_order TEXT[] NOT NULL,
        chord_notes TEXT NOT NULL, chord_sheet TEXT NOT NULL, script TEXT NOT NULL,
        author TEXT NOT NULL, categories TEXT[] NOT NULL, copyright_status TEXT NOT NULL,
        source_url TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1
      ) ON COMMIT DROP;
      CREATE TEMP TABLE song_previous_versions (
        song_id TEXT PRIMARY KEY REFERENCES songs(song_id) ON DELETE CASCADE,
        lyrics JSONB NOT NULL, song_order TEXT[] NOT NULL, chord_notes TEXT NOT NULL,
        chord_sheet TEXT NOT NULL, saved_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      ) ON COMMIT DROP;
    `);
    await client.query(
      `INSERT INTO songs VALUES
       ('test-id', 'test-song', 'Original title', 'English', $1, $2, $3, $4, '', '', $5, '', '', 1)`,
      [JSON.stringify({ verse1: ["Original lyrics"] }), ["verse1"], "Original notes", "Original sheet", []]
    );
    const edit = {
      slug: "test-song", title: "Original title", language: "English",
      lyrics: { verse1: ["First edit"] }, songOrder: ["verse1"],
      chordNotes: "First notes\nSecond line", chordSheet: "First sheet\nText",
      script: "", author: "", categories: [], copyrightStatus: "", sourceUrl: "",
      expectedRevision: 1,
    };
    const snapshot = async () => {
      const current = (await client.query(
        "SELECT song_name, lyrics, song_order, chord_notes, chord_sheet, revision FROM songs WHERE slug = 'test-song'"
      )).rows[0];
      const previous = (await client.query(
        "SELECT lyrics, song_order, chord_notes, chord_sheet FROM song_previous_versions WHERE song_id = 'test-id'"
      )).rows;
      return { current, previous };
    };

    assert.equal(
      await saveSongEdit(client, { ...edit, slug: "missing" }),
      "not-found"
    );
    assert.equal(
      await restorePreviousSongVersion(client, "test-song", 1),
      "no-previous"
    );
    assert.equal(await saveSongEdit(client, edit), "saved");
    let state = await snapshot();
    assert.equal(state.current.lyrics.verse1[0], "First edit");
    assert.equal(state.previous[0].lyrics.verse1[0], "Original lyrics");
    assert.equal(state.previous[0].chord_sheet, "Original sheet");
    assert.equal(state.current.revision, 2);

    assert.equal(
      await saveSongEdit(client, { ...edit, title: "Stale edit" }),
      "conflict"
    );
    await saveSongEdit(client, {
      ...edit, expectedRevision: 2, title: "Updated title", chordSheet: null,
    });
    state = await snapshot();
    assert.equal(state.previous[0].lyrics.verse1[0], "Original lyrics");
    assert.equal(state.current.song_name, "Updated title");
    await saveSongEdit(client, {
      ...edit, expectedRevision: 3, title: "Updated title", chordNotes: "First notes\r\nSecond line",
      chordSheet: "First sheet\r\nText",
    });
    state = await snapshot();
    assert.equal(state.previous[0].lyrics.verse1[0], "Original lyrics");
    assert.equal(state.current.chord_sheet, "First sheet\nText");

    await saveSongEdit(client, {
      ...edit, expectedRevision: 4, title: "Updated title", lyrics: { verse1: ["Second edit"], chorus: ["Chorus"] },
      songOrder: ["chorus", "verse1", "chorus"],
      chordSheet: "Second sheet", chordNotes: "Second notes",
    });
    state = await snapshot();
    assert.equal(state.previous.length, 1);
    assert.equal(state.previous[0].lyrics.verse1[0], "First edit");
    assert.equal(state.previous[0].chord_notes, "First notes\nSecond line");

    assert.equal(
      await restorePreviousSongVersion(client, "test-song", 4),
      "conflict"
    );
    assert.equal(
      await restorePreviousSongVersion(client, "test-song", 5),
      "restored"
    );
    state = await snapshot();
    assert.equal(state.current.lyrics.verse1[0], "First edit");
    assert.equal(state.current.chord_sheet, "First sheet\nText");
    assert.deepEqual(state.current.song_order, ["verse1"]);
    assert.equal(state.current.song_name, "Updated title");
    assert.equal(state.previous[0].lyrics.verse1[0], "Second edit");
    assert.equal(state.previous[0].chord_sheet, "Second sheet");
    assert.deepEqual(state.previous[0].song_order, ["chorus", "verse1", "chorus"]);

    assert.equal(
      await restorePreviousSongVersion(client, "test-song", 6),
      "restored"
    );
    state = await snapshot();
    assert.equal(state.current.lyrics.verse1[0], "Second edit");
    assert.equal(state.previous[0].lyrics.verse1[0], "First edit");

    await client.query("DELETE FROM songs WHERE song_id = $1", ["test-id"]);
    assert.equal((await client.query("SELECT count(*)::int AS n FROM song_previous_versions")).rows[0].n, 0);
    assert.equal(
      await restorePreviousSongVersion(client, "test-song", 7),
      "not-found"
    );
  } finally {
    await client.query("ROLLBACK");
    client.release();
    await pool.end();
  }
});
