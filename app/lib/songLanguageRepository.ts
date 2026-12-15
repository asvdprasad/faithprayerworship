import "server-only";

import { getDatabase } from "./db";

export type SongLanguage = {
  id: string;
  label: string;
};

export async function listSongLanguages(): Promise<SongLanguage[]> {
  const result = await getDatabase().query<SongLanguage>(
    "SELECT id, label FROM song_languages ORDER BY label, id"
  );
  return result.rows;
}

export async function insertSongLanguage(
  language: SongLanguage
): Promise<"inserted" | "duplicate-id" | "duplicate-label" | "duplicate"> {
  const database = getDatabase();
  const result = await database.query(
    `INSERT INTO song_languages (id, label)
     VALUES ($1, $2)
     ON CONFLICT DO NOTHING
     RETURNING id`,
    [language.id, language.label]
  );
  if (result.rowCount === 1) {
    return "inserted";
  }

  const existing = await database.query<SongLanguage>(
    "SELECT id, label FROM song_languages WHERE id = $1 OR label = $2",
    [language.id, language.label]
  );
  if (existing.rows.some((row) => row.id === language.id)) {
    return "duplicate-id";
  }
  if (existing.rows.some((row) => row.label === language.label)) {
    return "duplicate-label";
  }
  return "duplicate";
}
