import nextEnv from "@next/env";
import { Pool } from "pg";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

nextEnv.loadEnvConfig(process.cwd());
const targets = process.argv.filter((value) => value.startsWith("--target="));
if (targets.length !== 1 || !["--target=local", "--target=production"].includes(targets[0])) {
  throw new Error("Specify exactly one target: --target=local or --target=production.");
}
const local = targets[0] === "--target=local";
const connectionString = local ? process.env.LOCAL_DATABASE_URL : process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error(`Set ${local ? "LOCAL_DATABASE_URL" : "DATABASE_URL"} before importing songs.`);
}

const dataDirectory = path.join(process.cwd(), "data");
const songsDirectory = path.join(dataDirectory, "WorshipSongs");
const config = JSON.parse(fs.readFileSync(path.join(dataDirectory, "worshipSongLanguages.json"), "utf8"));
if (!Array.isArray(config.languages) || !config.languages.length ||
    !config.languages.every((item) => typeof item.id === "string" && typeof item.label === "string")) {
  throw new Error("Invalid song language configuration.");
}

function songSlug(title) {
  const normalized = title.trim().toLowerCase();
  const base = normalized.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (!/[^\u0000-\u007f]/.test(normalized)) return base;
  return `${base || "song"}-${createHash("sha256").update(normalized.normalize("NFC")).digest("hex").slice(0, 12)}`;
}
function textSlug(title) {
  return title.trim().toLowerCase().replace(/\s+/g, "-");
}
function fileLanguage(label) {
  return label.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
}
function strings(value) {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}
const sources = [
  ...config.languages.map((language) => ({
    key: language.id,
    file: path.join(songsDirectory, `${fileLanguage(language.label)}_songs_worshipcommons.json`),
    expected: language.label,
  })),
  { key: "legacy", file: path.join(songsDirectory, "uploaded_worship_songs.json") },
];
const records = [];
const slugs = new Set();
const ids = new Set();
for (const source of sources) {
  if (!fs.existsSync(source.file)) continue;
  const data = JSON.parse(fs.readFileSync(source.file, "utf8"));
  if (!Array.isArray(data)) throw new Error(`Expected an array in ${source.file}.`);
  for (const song of data) {
    const language = config.languages.find((item) =>
      typeof song.language === "string" && item.label.toLowerCase() === song.language.trim().toLowerCase()
    );
    if (!language || (source.expected && source.expected.toLowerCase() !== language.label.toLowerCase()) ||
        typeof song.songId !== "string" || !song.songId.trim() ||
        typeof song.songName !== "string" || !song.songName.trim() ||
        typeof song.script !== "string" || !strings(song.categories) ||
        typeof song.author !== "string" || !song.lyrics || typeof song.lyrics !== "object" ||
        Array.isArray(song.lyrics) || !Object.values(song.lyrics).every(strings) ||
        !strings(song.songOrder) || !song.songOrder.every((key) => Object.hasOwn(song.lyrics, key)) ||
        typeof song.copyrightStatus !== "string" || typeof song.sourceUrl !== "string" ||
        (song.chordNotes !== undefined && typeof song.chordNotes !== "string") ||
        typeof song.isActive !== "boolean") {
      throw new Error(`Invalid song record in ${source.file}.`);
    }
    const slug = songSlug(song.songName);
    if (!slug || slugs.has(slug) || ids.has(song.songId)) {
      throw new Error(`Duplicate song ID or title in ${source.file}: ${song.songName}`);
    }
    slugs.add(slug);
    ids.add(song.songId);
    records.push({ ...song, language: language.label, storageKey: source.key, slug });
  }
}

for (const name of fs.readdirSync(songsDirectory).filter((file) => file.toLowerCase().endsWith(".txt"))) {
  const title = name.slice(0, -4);
  const slug = textSlug(title);
  const languageId = config.songLanguages[slug] ?? config.defaultLanguageId;
  const language = config.languages.find((item) => item.id === languageId);
  if (!language) throw new Error(`Unknown language for legacy song ${name}.`);
  if (language.label.toLowerCase() === "english" || slugs.has(slug)) continue;
  const lyrics = fs.readFileSync(path.join(songsDirectory, name), "utf8").split(/\r?\n/);
  records.push({
    songId: `TXT-${createHash("sha256").update(name).digest("hex")}`, songName: title,
    language: language.label, storageKey: language.id, slug, script: "", categories: [],
    author: "", lyrics: { verse1: lyrics }, songOrder: ["verse1"], copyrightStatus: "",
    sourceUrl: "", isActive: true,
  });
  slugs.add(slug);
}

const schema = fs.readFileSync(path.join(dataDirectory, "TableScripts.txt"), "utf8");
const pool = new Pool({ connectionString, max: 1 });
const client = await pool.connect();
try {
  await client.query("BEGIN");
  await client.query(schema);
  await client.query("SELECT pg_advisory_xact_lock(hashtext('song-catalog-import-v1'))");
  const prior = await client.query("SELECT 1 FROM app_migrations WHERE name = $1", ["song-catalog-import-v1"]);
  if (prior.rowCount) {
    console.log("Song migration was already applied; existing database songs were not changed.");
  } else {
    const existing = await client.query("SELECT count(*)::int AS count FROM songs");
    if (existing.rows[0].count !== 0) {
      throw new Error("The songs table is not empty. Resolve existing records before importing.");
    }
    for (const language of config.languages) {
      await client.query("INSERT INTO song_languages (id, label) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING", [language.id, language.label]);
      const saved = await client.query("SELECT label FROM song_languages WHERE id = $1", [language.id]);
      if (saved.rows[0]?.label !== language.label) throw new Error(`Conflicting language: ${language.id}`);
    }
    for (const song of records) {
      await client.query(
        `INSERT INTO songs (storage_key, song_id, song_name, language, script, categories,
          author, lyrics, song_order, copyright_status, source_url, is_active, slug, chord_notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
        [song.storageKey, song.songId, song.songName, song.language, song.script, song.categories,
          song.author, JSON.stringify(song.lyrics), song.songOrder, song.copyrightStatus,
          song.sourceUrl, song.isActive, song.slug, song.chordNotes ?? ""]
      );
    }
    await client.query("INSERT INTO app_migrations (name) VALUES ($1)", ["song-catalog-import-v1"]);
    console.log(`Imported ${records.length} songs and ${config.languages.length} languages.`);
  }
  await client.query("COMMIT");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  client.release();
  await pool.end();
}
