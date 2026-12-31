import type { PoolClient } from "pg";

type SongContentRow = {
  song_id: string;
  lyrics: Record<string, string[]>;
  song_order: string[];
  chord_notes: string;
  chord_sheet: string;
  revision: number;
};

export type SongEdit = {
  slug: string;
  title: string;
  language: string;
  lyrics: Record<string, string[]>;
  songOrder: string[];
  chordNotes: string;
  chordSheet: string | null;
  script: string;
  author: string;
  categories: string[];
  copyrightStatus: string;
  sourceUrl: string;
  expectedRevision: number;
};

export async function saveSongEdit(client: PoolClient, edit: SongEdit) {
  const locked = await client.query<{ song_id: string; revision: number }>(
    "SELECT song_id, revision FROM songs WHERE slug = $1 FOR UPDATE",
    [edit.slug]
  );
  if (!locked.rowCount) return "not-found" as const;
  if (locked.rows[0].revision !== edit.expectedRevision) {
    return "conflict" as const;
  }

  await client.query(
    `INSERT INTO song_previous_versions
       (song_id, lyrics, song_order, chord_notes, chord_sheet, saved_at)
     SELECT song_id, lyrics, song_order, chord_notes, chord_sheet, NOW()
     FROM songs
     WHERE slug = $1 AND (
       lyrics IS DISTINCT FROM $2::jsonb OR
       song_order IS DISTINCT FROM $3::text[] OR
       replace(chord_notes, E'\\r\\n', E'\\n') IS DISTINCT FROM replace($4::text, E'\\r\\n', E'\\n') OR
       ($5::text IS NOT NULL AND replace(chord_sheet, E'\\r\\n', E'\\n') IS DISTINCT FROM replace($5::text, E'\\r\\n', E'\\n'))
     )
     ON CONFLICT (song_id) DO UPDATE SET
       lyrics = EXCLUDED.lyrics, song_order = EXCLUDED.song_order,
       chord_notes = EXCLUDED.chord_notes, chord_sheet = EXCLUDED.chord_sheet,
       saved_at = EXCLUDED.saved_at`,
    [edit.slug, JSON.stringify(edit.lyrics), edit.songOrder, edit.chordNotes, edit.chordSheet]
  );
  await client.query(
    `UPDATE songs SET song_name = $2, language = $3, lyrics = $4, song_order = $5,
       chord_notes = CASE WHEN replace(chord_notes, E'\\r\\n', E'\\n') = replace($6::text, E'\\r\\n', E'\\n')
         THEN chord_notes ELSE $6 END,
       script = $7, author = $8, categories = $9, copyright_status = $10, source_url = $11,
       chord_sheet = CASE WHEN $12::text IS NULL OR replace(chord_sheet, E'\\r\\n', E'\\n') = replace($12::text, E'\\r\\n', E'\\n')
         THEN chord_sheet ELSE $12 END,
       revision = revision + 1
     WHERE slug = $1`,
    [edit.slug, edit.title, edit.language, JSON.stringify(edit.lyrics), edit.songOrder,
      edit.chordNotes, edit.script, edit.author, edit.categories,
      edit.copyrightStatus, edit.sourceUrl, edit.chordSheet]
  );
  return "saved" as const;
}

export async function restorePreviousSongVersion(
  client: PoolClient,
  slug: string,
  expectedRevision: number
) {
  const current = await client.query<SongContentRow>(
    `SELECT song_id, lyrics, song_order, chord_notes, chord_sheet, revision
     FROM songs WHERE slug = $1 FOR UPDATE`,
    [slug]
  );
  if (!current.rowCount) return "not-found" as const;
  if (current.rows[0].revision !== expectedRevision) {
    return "conflict" as const;
  }
  const previous = await client.query<SongContentRow>(
    `SELECT song_id, lyrics, song_order, chord_notes, chord_sheet
     FROM song_previous_versions WHERE song_id = $1`,
    [current.rows[0].song_id]
  );
  if (!previous.rowCount) return "no-previous" as const;

  const old = current.rows[0];
  const saved = previous.rows[0];
  await client.query(
    `UPDATE songs SET lyrics = $2, song_order = $3, chord_notes = $4, chord_sheet = $5,
       revision = revision + 1
     WHERE song_id = $1`,
    [old.song_id, JSON.stringify(saved.lyrics), saved.song_order, saved.chord_notes, saved.chord_sheet]
  );
  await client.query(
    `UPDATE song_previous_versions SET lyrics = $2, song_order = $3,
       chord_notes = $4, chord_sheet = $5, saved_at = NOW()
     WHERE song_id = $1`,
    [old.song_id, JSON.stringify(old.lyrics), old.song_order, old.chord_notes, old.chord_sheet]
  );
  return "restored" as const;
}
