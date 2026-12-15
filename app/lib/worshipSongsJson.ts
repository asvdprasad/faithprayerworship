import "server-only";

import { createHash } from "crypto";
import fs from "fs";
import path from "path";
import type { WorshipSongLanguageConfig } from "@/app/lib/worshipSongLanguages";

const worshipSongsDirectory = path.join(process.cwd(), "data", "WorshipSongs");
const englishSongsFilePath = path.join(
  worshipSongsDirectory,
  "english_songs_worshipcommons.json"
);
const uploadedSongsFilePath = path.join(
  worshipSongsDirectory,
  "uploaded_worship_songs.json"
);

export type WorshipSongJsonRecord = {
  songId: string;
  songName: string;
  language: string;
  script: string;
  categories: string[];
  author: string;
  lyrics: Record<string, string[]>;
  songOrder: string[];
  copyrightStatus: string;
  sourceUrl: string;
  isActive: boolean;
};

export type NewWorshipSong = {
  title: string;
  lyrics: string;
  language: string;
};

export type ImportedWorshipSongRecord = Omit<
  WorshipSongJsonRecord,
  "songId"
> & {
  songId?: string;
  chordNotes?: string;
};

export type UploadedSongDeletionTarget = {
  storageKey: string;
  songId: string;
};

export type DeletableSongRecord = UploadedSongDeletionTarget & {
  songName: string;
  language: string;
};

type UploadedSongDatabaseSource = {
  storageKey: string;
  filePath: string;
  expectedLanguage: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isLyricsRecord(value: unknown): value is Record<string, string[]> {
  return isRecord(value) && Object.values(value).every(isStringArray);
}

function isWorshipSongJsonRecord(
  value: unknown
): value is WorshipSongJsonRecord {
  if (!isRecord(value) || !isLyricsRecord(value.lyrics)) {
    return false;
  }

  return (
    typeof value.songId === "string" &&
    typeof value.songName === "string" &&
    typeof value.language === "string" &&
    typeof value.script === "string" &&
    isStringArray(value.categories) &&
    typeof value.author === "string" &&
    isStringArray(value.songOrder) &&
    value.songOrder.every((section) =>
      Object.prototype.hasOwnProperty.call(value.lyrics, section)
    ) &&
    typeof value.copyrightStatus === "string" &&
    typeof value.sourceUrl === "string" &&
    typeof value.isActive === "boolean"
  );
}

function readSongDatabase(
  filePath: string,
  expectedLanguage: "English" | "non-English" | string,
  allowMissing = false
): WorshipSongJsonRecord[] {
  if (allowMissing && !fs.existsSync(filePath)) {
    return [];
  }

  const contents = fs.readFileSync(filePath, "utf8");
  let parsed: unknown;

  try {
    parsed = JSON.parse(contents);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Unable to parse worship song database: ${detail}`);
  }

  if (!Array.isArray(parsed)) {
    throw new Error(`The worship song database at ${filePath} must be an array.`);
  }

  const songs = parsed.map((song, index) => {
    if (!isWorshipSongJsonRecord(song)) {
      throw new Error(
        `The worship song database contains an invalid record at index ${index}.`
      );
    }

    const songLanguage = song.language.trim().toLowerCase();
    const expectedLanguageLabel = expectedLanguage.trim().toLowerCase();
    if (
      (expectedLanguageLabel === "english" && songLanguage !== "english") ||
      (expectedLanguageLabel === "non-english" &&
        songLanguage === "english") ||
      (expectedLanguageLabel !== "english" &&
        expectedLanguageLabel !== "non-english" &&
        songLanguage !== expectedLanguageLabel)
    ) {
      throw new Error(
        `The worship song database at ${filePath} contains a record with an unexpected language.`
      );
    }

    return song;
  });

  const songIds = new Set<string>();
  const songSlugs = new Set<string>();

  for (const song of songs) {
    const slug = toWorshipSongSlug(song.songName);
    if (!slug || songIds.has(song.songId) || songSlugs.has(slug)) {
      throw new Error(
        `The worship song database contains a duplicate or empty ID/title for "${song.songName}".`
      );
    }
    songIds.add(song.songId);
    songSlugs.add(slug);
  }

  return songs;
}

export function splitLyrics(lyrics: string) {
  const sections = lyrics
    .split(/\r?\n\s*\r?\n+/)
    .map((section) =>
      section
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
    )
    .filter((section) => section.length > 0);

  if (sections.length === 0) {
    throw new Error("Song lyrics cannot be empty.");
  }

  const songOrder = sections.map((_, index) => `verse${index + 1}`);
  return {
    lyrics: Object.fromEntries(
      sections.map((section, index) => [songOrder[index], section])
    ),
    songOrder,
  };
}

function makeSongRecord(
  title: string,
  lyrics: string,
  language: string,
  songId: string
): WorshipSongJsonRecord {
  const verses = splitLyrics(lyrics);
  return {
    songId,
    songName: title,
    language,
    script: "",
    categories: [],
    author: "",
    lyrics: verses.lyrics,
    songOrder: verses.songOrder,
    copyrightStatus: "",
    sourceUrl: "",
    isActive: true,
  };
}

function nextSongNumber(songs: WorshipSongJsonRecord[], prefix: string) {
  return songs.reduce((maximum, song) => {
    const match = new RegExp(`^${prefix}(\\d+)$`, "i").exec(song.songId);
    return match ? Math.max(maximum, Number(match[1])) : maximum;
  }, 0);
}

function languagePrefix(language: string) {
  return language
    .replace(/[^a-z]/gi, "")
    .slice(0, 3)
    .toUpperCase()
    .padEnd(3, "X");
}

function getLanguageSongDatabasePath(language: string) {
  const fileLanguage = language
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");

  if (!fileLanguage || fileLanguage === "english") {
    throw new Error(`Unsupported song database language "${language}".`);
  }

  return path.join(
    worshipSongsDirectory,
    `${fileLanguage}_songs_worshipcommons.json`
  );
}

function getSongDatabaseSources(
  config: WorshipSongLanguageConfig,
  includeEnglish: boolean
): UploadedSongDatabaseSource[] {
  return [
    ...(includeEnglish
      ? [
          {
            storageKey: "english",
            filePath: englishSongsFilePath,
            expectedLanguage: "English",
          },
        ]
      : []),
    {
      storageKey: "legacy",
      filePath: uploadedSongsFilePath,
      expectedLanguage: "non-English",
    },
    ...config.languages
      .filter((language) => language.label.trim().toLowerCase() !== "english")
      .map((language) => ({
        storageKey: language.id,
        filePath: getLanguageSongDatabasePath(language.label),
        expectedLanguage: language.label,
      })),
  ];
}

export function toWorshipSongSlug(title: string) {
  const normalizedTitle = title.trim().toLowerCase();
  const asciiTitle = normalizedTitle
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "");
  const baseSlug = asciiTitle
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  if (!/[^\u0000-\u007f]/.test(normalizedTitle)) {
    return baseSlug;
  }

  const suffix = createHash("sha256")
    .update(normalizedTitle.normalize("NFC"))
    .digest("hex")
    .slice(0, 12);
  return `${baseSlug || "song"}-${suffix}`;
}

export function toTextSongSlug(title: string) {
  return title.trim().toLowerCase().replace(/\s+/g, "-");
}

export function getEnglishLanguageId(config: WorshipSongLanguageConfig) {
  const englishLanguage = config.languages.find(
    (language) => language.label.trim().toLowerCase() === "english"
  );

  if (!englishLanguage) {
    throw new Error("English must be configured as a worship song language.");
  }

  return englishLanguage.id;
}

export function getLanguageLabel(
  config: WorshipSongLanguageConfig,
  languageId: string
) {
  const language = config.languages.find(
    (configuredLanguage) => configuredLanguage.id === languageId
  );
  if (!language) {
    throw new Error(`Unknown worship song language ID "${languageId}".`);
  }

  return language.label;
}

export function readEnglishSongDatabase() {
  return readSongDatabase(englishSongsFilePath, "English");
}

export function readUploadedSongDatabase(
  config: WorshipSongLanguageConfig
) {
  const songsById = new Map<string, WorshipSongJsonRecord>();

  for (const source of getSongDatabaseSources(config, false)) {
    const songs = readSongDatabase(
      source.filePath,
      source.expectedLanguage,
      true
    );
    for (const song of songs) {
      songsById.set(song.songId, song);
    }
  }

  return [...songsById.values()];
}

export function listDeletableSongRecords(
  config: WorshipSongLanguageConfig
): DeletableSongRecord[] {
  return getSongDatabaseSources(config, true).flatMap((source) =>
    readSongDatabase(source.filePath, source.expectedLanguage, true).map(
      ({ songId, songName, language }) => ({
        storageKey: source.storageKey,
        songId,
        songName,
        language,
      })
    )
  );
}

export function deleteSongRecords(
  targets: UploadedSongDeletionTarget[],
  config: WorshipSongLanguageConfig
): UploadedSongDeletionTarget[] {
  const targetsBySource = new Map<string, Set<string>>();
  for (const target of targets) {
    const songIds = targetsBySource.get(target.storageKey) ?? new Set<string>();
    songIds.add(target.songId);
    targetsBySource.set(target.storageKey, songIds);
  }

  const deletedTargets: UploadedSongDeletionTarget[] = [];
  for (const source of getSongDatabaseSources(config, true)) {
    const songIds = targetsBySource.get(source.storageKey);
    if (!songIds?.size) {
      continue;
    }

    const songs = readSongDatabase(
      source.filePath,
      source.expectedLanguage,
      true
    );
    const remainingSongs = songs.filter((song) => {
      if (!songIds.has(song.songId)) {
        return true;
      }

      deletedTargets.push({
        storageKey: source.storageKey,
        songId: song.songId,
      });
      return false;
    });

    if (remainingSongs.length !== songs.length) {
      fs.writeFileSync(
        source.filePath,
        JSON.stringify(remainingSongs, null, 2),
        "utf8"
      );
    }
  }

  return deletedTargets;
}

export function formatWorshipSongLyrics(song: WorshipSongJsonRecord) {
  return song.songOrder
    .map((section) => song.lyrics[section].join("\n"))
    .join("\n\n");
}

export function normalizeImportedWorshipSongRecord(
  value: unknown,
  config: WorshipSongLanguageConfig
): ImportedWorshipSongRecord {
  if (!isRecord(value)) {
    throw new Error("record must be a JSON object.");
  }

  const songName =
    typeof value.songName === "string" ? value.songName.trim() : "";
  if (!songName) {
    throw new Error("songName is required.");
  }

  if (typeof value.language !== "string" || !value.language.trim()) {
    throw new Error("language is required.");
  }
  const languageValue = value.language;
  const language = config.languages.find(
    (configuredLanguage) =>
      configuredLanguage.label.trim().toLowerCase() ===
      languageValue.trim().toLowerCase()
  );
  if (!language) {
    throw new Error(`language "${languageValue}" is not configured.`);
  }

  if (!isLyricsRecord(value.lyrics)) {
    throw new Error("lyrics must be an object of string arrays.");
  }
  const lyrics = value.lyrics;
  const songOrder =
    value.songOrder === undefined
      ? Object.keys(lyrics)
      : isStringArray(value.songOrder)
        ? value.songOrder
        : null;
  const songSections = songOrder ? new Set(songOrder) : null;
  if (
    !songOrder ||
    songOrder.length === 0 ||
    songSections?.size !== songOrder.length ||
    Object.keys(lyrics).some((section) => !songSections?.has(section)) ||
    songOrder.some(
      (section) => !Object.prototype.hasOwnProperty.call(lyrics, section)
    ) ||
    !songOrder.some((section) =>
      lyrics[section].some((line) => line.trim().length > 0)
    )
  ) {
    throw new Error("lyrics and songOrder must contain at least one lyric line.");
  }

  const optionalString = (field: string) => {
    const fieldValue = value[field];
    if (fieldValue === undefined || fieldValue === null) {
      return "";
    }
    if (typeof fieldValue !== "string") {
      throw new Error(`${field} must be a string when provided.`);
    }
    return fieldValue;
  };
  const songIdValue = value.songId;
  if (
    songIdValue !== undefined &&
    songIdValue !== null &&
    typeof songIdValue !== "string"
  ) {
    throw new Error("songId must be a string when provided.");
  }
  if (
    value.categories !== undefined &&
    value.categories !== null &&
    !isStringArray(value.categories)
  ) {
    throw new Error("categories must be an array of strings when provided.");
  }
  if (
    value.isActive !== undefined &&
    value.isActive !== null &&
    typeof value.isActive !== "boolean"
  ) {
    throw new Error("isActive must be a boolean when provided.");
  }

  const songId =
    typeof songIdValue === "string" && songIdValue.trim()
      ? songIdValue.trim()
      : undefined;

  return {
    ...(songId ? { songId } : {}),
    songName,
    language: language.label,
    script: optionalString("script"),
    categories: isStringArray(value.categories) ? value.categories : [],
    author: optionalString("author"),
    lyrics,
    songOrder,
    copyrightStatus: optionalString("copyrightStatus"),
    sourceUrl: optionalString("sourceUrl"),
    chordNotes: optionalString("chordNotes"),
    isActive: typeof value.isActive === "boolean" ? value.isActive : true,
  };
}

export function appendEnglishSongs(
  songsToAdd: Omit<NewWorshipSong, "language">[]
) {
  if (songsToAdd.length === 0) {
    return [];
  }

  const songs = readEnglishSongDatabase();
  const existingSlugs = new Set(
    songs.map((song) => toWorshipSongSlug(song.songName))
  );
  const addedSlugs: string[] = [];
  let songNumber = nextSongNumber(songs, "ENG");

  for (const song of songsToAdd) {
    const slug = toWorshipSongSlug(song.title);
    if (!slug || existingSlugs.has(slug)) {
      continue;
    }

    songNumber += 1;
    songs.push(
      makeSongRecord(
        song.title,
        song.lyrics,
        "English",
        `ENG${String(songNumber).padStart(6, "0")}`
      )
    );
    existingSlugs.add(slug);
    addedSlugs.push(slug);
  }

  if (addedSlugs.length > 0) {
    fs.writeFileSync(
      englishSongsFilePath,
      JSON.stringify(songs, null, 2),
      "utf8"
    );
  }

  return addedSlugs;
}

export function appendImportedSongRecords(
  songsToAdd: ImportedWorshipSongRecord[],
  config: WorshipSongLanguageConfig
) {
  if (songsToAdd.length === 0) {
    return [];
  }

  const existingSongs = [
    ...readEnglishSongDatabase(),
    ...readUploadedSongDatabase(config),
  ];
  const existingIds = new Set(existingSongs.map((song) => song.songId));
  const existingSlugs = new Set(
    existingSongs.map((song) => toWorshipSongSlug(song.songName))
  );
  const numbersByPrefix = new Map<string, number>();
  const recordsByStorageKey = new Map<
    string,
    { filePath: string; songs: WorshipSongJsonRecord[] }
  >();
  const addedSlugs: string[] = [];

  for (const song of songsToAdd) {
    const language = config.languages.find(
      (configuredLanguage) =>
        configuredLanguage.label.trim().toLowerCase() ===
        song.language.trim().toLowerCase()
    );
    if (!language) {
      throw new Error(`Cannot import unconfigured language "${song.language}".`);
    }

    const slug = toWorshipSongSlug(song.songName);
    if (
      !slug ||
      existingSlugs.has(slug) ||
      (song.songId !== undefined && existingIds.has(song.songId))
    ) {
      continue;
    }

    const storageKey =
      language.label.trim().toLowerCase() === "english"
        ? "english"
        : language.id;
    let target = recordsByStorageKey.get(storageKey);
    if (!target) {
      const filePath =
        storageKey === "english"
          ? englishSongsFilePath
          : getLanguageSongDatabasePath(language.label);
      target = {
        filePath,
        songs: readSongDatabase(filePath, language.label, true),
      };
      recordsByStorageKey.set(storageKey, target);
    }

    const prefix = languagePrefix(language.label);
    let songId = song.songId;
    if (!songId) {
      let songNumber =
        numbersByPrefix.get(prefix) ?? nextSongNumber(existingSongs, prefix);
      do {
        songNumber += 1;
        songId = `${prefix}${String(songNumber).padStart(6, "0")}`;
      } while (existingIds.has(songId));
      numbersByPrefix.set(prefix, songNumber);
    }

    const record: WorshipSongJsonRecord = { ...song, songId };
    target.songs.push(record);
    existingIds.add(songId);
    existingSlugs.add(slug);
    addedSlugs.push(slug);
  }

  for (const target of recordsByStorageKey.values()) {
    fs.writeFileSync(
      target.filePath,
      JSON.stringify(target.songs, null, 2),
      "utf8"
    );
  }

  return addedSlugs;
}

export function appendUploadedSongs(
  songsToAdd: NewWorshipSong[],
  config: WorshipSongLanguageConfig
) {
  if (songsToAdd.length === 0) {
    return [];
  }

  const existingSongs = readUploadedSongDatabase(config);
  const existingSlugs = new Set(
    existingSongs.map((song) => toWorshipSongSlug(song.songName))
  );
  const songsByLanguage = new Map<string, NewWorshipSong[]>();
  const addedSlugs: string[] = [];

  for (const song of songsToAdd) {
    if (song.language.trim().toLowerCase() === "english") {
      throw new Error("English songs must be saved in the English database.");
    }

    const configuredLanguage = config.languages.find(
      (language) =>
        language.label.trim().toLowerCase() ===
        song.language.trim().toLowerCase()
    );
    if (!configuredLanguage) {
      throw new Error(
        `Cannot save a song for unconfigured language "${song.language}".`
      );
    }

    const slug = toWorshipSongSlug(song.title);
    if (!slug || existingSlugs.has(slug)) {
      continue;
    }

    existingSlugs.add(slug);
    const languageSongs = songsByLanguage.get(configuredLanguage.label) ?? [];
    languageSongs.push({ ...song, language: configuredLanguage.label });
    songsByLanguage.set(configuredLanguage.label, languageSongs);
  }

  for (const [language, languageSongsToAdd] of songsByLanguage) {
    const filePath = getLanguageSongDatabasePath(language);
    const songs = readSongDatabase(filePath, language, true);
    const prefix = languagePrefix(language);
    let songNumber = nextSongNumber(existingSongs, prefix);

    for (const song of languageSongsToAdd) {
      songNumber += 1;
      const slug = toWorshipSongSlug(song.title);
      songs.push(
        makeSongRecord(
          song.title,
          song.lyrics,
          language,
          `${prefix}${String(songNumber).padStart(6, "0")}`
        )
      );
      addedSlugs.push(slug);
    }

    fs.writeFileSync(
      filePath,
      JSON.stringify(songs, null, 2),
      "utf8"
    );
  }

  return addedSlugs;
}
