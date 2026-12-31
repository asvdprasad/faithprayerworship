import "server-only";

import { randomUUID } from "crypto";
import { getDatabase } from "@/app/lib/db";
import {
  formatWorshipSongLyrics,
  toWorshipSongSlug,
  type ImportedWorshipSongRecord,
  type UploadedSongDeletionTarget,
  type WorshipSongJsonRecord,
} from "@/app/lib/worshipSongsJson";

type SongRow = {
  storage_key: string;
  song_id: string;
  song_name: string;
  language: string;
  script: string;
  categories: string[];
  author: string;
  lyrics: Record<string, string[]>;
  song_order: string[];
  copyright_status: string;
  source_url: string;
  is_active: boolean;
  slug: string;
  chord_notes: string;
  chord_sheet: string;
  language_id: string;
  revision: number;
};

type SongSummaryRow = Pick<
  SongRow,
  "storage_key" | "song_id" | "song_name" | "is_active" | "slug" | "language_id"
>;

const songSelect = `
  SELECT s.*, l.id AS language_id
  FROM songs s
  LEFT JOIN song_languages l ON lower(l.label) = lower(s.language)
`;

const songSummarySelect = `
  SELECT s.storage_key, s.song_id, s.song_name, s.is_active, s.slug, l.id AS language_id
  FROM songs s
  LEFT JOIN song_languages l ON lower(l.label) = lower(s.language)
`;

function mapSongSummary(row: SongSummaryRow) {
  if (!row.slug || !row.language_id) {
    throw new Error(`Song "${row.song_name}" has no valid slug or configured language.`);
  }
  return {
    slug: row.slug,
    title: row.song_name,
    languageId: row.language_id,
    isActive: row.is_active,
    deletionTarget: { storageKey: row.storage_key, songId: row.song_id },
  };
}

function mapSong(row: SongRow) {
  if (!row.slug || !row.language_id) {
    throw new Error(`Song "${row.song_name}" has no valid slug or configured language.`);
  }
  const record: WorshipSongJsonRecord = {
    songId: row.song_id,
    songName: row.song_name,
    language: row.language,
    script: row.script,
    categories: row.categories,
    author: row.author,
    lyrics: row.lyrics,
    songOrder: row.song_order,
    copyrightStatus: row.copyright_status,
    sourceUrl: row.source_url,
    isActive: row.is_active,
  };
  return {
    slug: row.slug,
    title: row.song_name,
    languageId: row.language_id,
    lyrics: row.lyrics,
    songOrder: row.song_order,
    formattedLyrics: formatWorshipSongLyrics(record),
    chordNotes: row.chord_notes,
    chordSheet: row.chord_sheet,
    script: row.script,
    author: row.author,
    categories: row.categories,
    copyrightStatus: row.copyright_status,
    sourceUrl: row.source_url,
    isActive: row.is_active,
    revision: row.revision,
    deletionTarget: { storageKey: row.storage_key, songId: row.song_id },
  };
}

export async function listDatabaseSongs() {
  const result = await getDatabase().query<SongSummaryRow>(
    `${songSummarySelect} ORDER BY lower(s.song_name), s.song_id`
  );
  return result.rows.map(mapSongSummary);
}

export async function getDatabaseSongContent(slug: string) {
  const result = await getDatabase().query<SongRow>(
    `${songSelect}
     WHERE s.is_active = TRUE
       AND (
         s.slug = $1
         OR lower(regexp_replace(trim(s.song_name), '\\s+', '-', 'g')) = lower($1)
       )
     LIMIT 1`,
    [slug]
  );
  return result.rows[0] ? mapSong(result.rows[0]) : null;
}

export async function searchDatabaseSongs(query: string, slugs?: string[], limit = 50) {
  const normalizedQuery = query.trim();
  if (!normalizedQuery) return [];

  const filters = ["s.is_active = TRUE"];
  const values: unknown[] = [normalizedQuery];
  if (slugs) {
    values.push(slugs);
    filters.push(`(
      s.slug = ANY($${values.length}::text[])
      OR lower(regexp_replace(trim(s.song_name), '\\s+', '-', 'g')) = ANY($${values.length}::text[])
    )`);
  }
  values.push(limit);

  const result = await getDatabase().query<SongRow>(
    `${songSelect}
     WHERE ${filters.join(" AND ")}
       AND (
         position(lower($1) in lower(s.song_name)) > 0
         OR EXISTS (
           SELECT 1
           FROM jsonb_each(s.lyrics) AS section
           CROSS JOIN LATERAL jsonb_array_elements_text(section.value) AS lyrics(line)
           WHERE position(lower($1) in lower(lyrics.line)) > 0
         )
       )
     ORDER BY
       CASE WHEN position(lower($1) in lower(s.song_name)) > 0 THEN 0 ELSE 1 END,
       lower(s.song_name)
     LIMIT $${values.length}`,
    values
  );
  return result.rows.map(mapSong);
}

export async function getEditableSong(slug: string) {
  const result = await getDatabase().query<SongRow>(
    `${songSelect} WHERE s.slug = $1`,
    [slug]
  );
  return result.rows[0] ? mapSong(result.rows[0]) : null;
}

export async function getPreviousSongVersion(slug: string) {
  const result = await getDatabase().query<{
    lyrics: Record<string, string[]>;
    song_order: string[];
    chord_notes: string;
    chord_sheet: string;
    saved_at: Date;
  }>(
    `SELECT v.lyrics, v.song_order, v.chord_notes, v.chord_sheet, v.saved_at
     FROM song_previous_versions v JOIN songs s ON s.song_id = v.song_id
     WHERE s.slug = $1`,
    [slug]
  );
  const row = result.rows[0];
  return row ? {
    lyrics: row.lyrics,
    songOrder: row.song_order,
    chordNotes: row.chord_notes,
    chordSheet: row.chord_sheet,
    savedAt: row.saved_at.toISOString(),
  } : null;
}

export async function insertSongs(
  records: ImportedWorshipSongRecord[],
  languages: { id: string; label: string }[]
) {
  const client = await getDatabase().connect();
  const added: string[] = [];
  try {
    await client.query("BEGIN");
    for (const record of records) {
      const language = languages.find(
        (item) => item.label.toLowerCase() === record.language.toLowerCase()
      );
      if (!language) throw new Error(`Unknown language "${record.language}".`);
      const slug = toWorshipSongSlug(record.songName);
      const result = await client.query(
        `INSERT INTO songs
          (storage_key, song_id, song_name, language, script, categories, author,
           lyrics, song_order, copyright_status, source_url, is_active, slug, chord_notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
         ON CONFLICT DO NOTHING RETURNING slug`,
        [
          language.id, record.songId ?? randomUUID(), record.songName,
          language.label, record.script, record.categories, record.author,
          JSON.stringify(record.lyrics), record.songOrder, record.copyrightStatus,
          record.sourceUrl, record.isActive, slug, record.chordNotes ?? "",
        ]
      );
      if (result.rowCount) added.push(slug);
    }
    await client.query("COMMIT");
    return added;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function deleteDatabaseSongs(targets: UploadedSongDeletionTarget[]) {
  const client = await getDatabase().connect();
  const deleted: UploadedSongDeletionTarget[] = [];
  try {
    await client.query("BEGIN");
    for (const target of targets) {
      const result = await client.query(
        "DELETE FROM songs WHERE storage_key = $1 AND song_id = $2",
        [target.storageKey, target.songId]
      );
      if (result.rowCount) deleted.push(target);
    }
    await client.query("COMMIT");
    return deleted;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
