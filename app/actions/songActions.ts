"use server";

import { revalidatePath } from "next/cache";
import {
  canAddOrEditSongsSession,
  getWritableOwnerGroupId,
  hasWriteAccessSession,
  isAdminSession,
} from "@/app/lib/serverAuth";
import {
  appendOwnerGroupCurrentWeek,
  appendOwnerGroupFutureWeek,
  clearOwnerGroupCurrentWeek,
  clearOwnerGroupFutureWeek,
  isValidPlanDate,
} from "@/app/lib/sharedWorshipPlans";
import {
  getLanguageLabel,
  splitLyrics,
  toWorshipSongSlug,
  toTextSongSlug,
  normalizeImportedWorshipSongRecord,
  type ImportedWorshipSongRecord,
  type UploadedSongDeletionTarget,
} from "@/app/lib/worshipSongsJson";
import { deleteDatabaseSongs, insertSongs } from "@/app/lib/songRepository";
import { getAllSongs } from "@/app/lib/worshipService";
import { readWorshipSongLanguageConfig } from "@/app/lib/worshipSongLanguages";
import {
  MAX_BULK_SONG_COUNT,
  MAX_BULK_SONG_FILE_BYTES,
  MAX_BULK_SONG_RECORD_COUNT,
  MAX_BULK_UPLOAD_BYTES,
} from "@/app/lib/bulkSongUploadLimits";
const MAX_SONGS_PER_DELETE = 500;

function sanitizeFileName(name: string) {
  return name.replace(/[\\/:*?"<>|]/g, "").trim();
}

function isUploadedFile(value: FormDataEntryValue): value is File {
  return (
    typeof value !== "string" &&
    typeof value.name === "string" &&
    typeof value.size === "number" &&
    typeof value.text === "function"
  );
}

export async function addSong(formData: FormData) {
  if (!(await canAddOrEditSongsSession())) {
    return {
      success: false,
      message: "You do not have permission to add songs.",
    };
  }

  const rawName = formData.get("songName");
  const rawLyrics = formData.get("lyrics");
  const name = typeof rawName === "string" ? rawName.trim() : "";
  const lyrics = typeof rawLyrics === "string" ? rawLyrics.trim() : "";
  const chordNotes = formData.get("chordNotes");
  const languageId = formData.get("languageId");

  if (!name || !lyrics || (chordNotes !== null && typeof chordNotes !== "string")) {
    return { success: false, message: "Song name and lyrics are required." };
  }

  if (typeof languageId !== "string") {
    return { success: false, message: "Please select a language." };
  }

  const languageConfig = await readWorshipSongLanguageConfig();
  if (!languageConfig.languages.some((language) => language.id === languageId)) {
    return { success: false, message: "Please select a valid language." };
  }

  const safeName = sanitizeFileName(name);
  if (!safeName) {
    return { success: false, message: "Please provide a valid song name." };
  }

  const songSlug = toWorshipSongSlug(safeName);
  if (!songSlug) {
    return { success: false, message: "Please provide a valid song name." };
  }
  if (
    (await getAllSongs()).some(
      (song) =>
        song.slug === songSlug ||
        toWorshipSongSlug(song.title) === songSlug ||
        toTextSongSlug(song.title) === toTextSongSlug(safeName)
    )
  ) {
    return { success: false, message: "Song already exists." };
  }

  const language = getLanguageLabel(languageConfig, languageId);
  const sections = splitLyrics(lyrics);
  const addedSlugs = await insertSongs([{
    songName: safeName, language, script: "", categories: [], author: "",
    lyrics: sections.lyrics, songOrder: sections.songOrder,
    copyrightStatus: "", sourceUrl: "", isActive: true,
    chordNotes: typeof chordNotes === "string" ? chordNotes : "",
  }], languageConfig.languages);
  if (!addedSlugs.includes(songSlug)) {
    return { success: false, message: "Song already exists." };
  }

  revalidatePath("/worship");

  return { success: true, message: "Song added successfully!" };
}

export async function addSongs(formData: FormData) {
  if (!(await hasWriteAccessSession())) {
    return {
      status: "error" as const,
      message: "Only Owners or Administrators can upload songs.",
      added: [],
      skipped: [],
      errors: [],
    };
  }

  const fileEntries = formData.getAll("songFiles");

  if (fileEntries.length === 0) {
    return {
      status: "error" as const,
      message: "Choose at least one .json song database file.",
      added: [],
      skipped: [],
      errors: [],
    };
  }

  if (fileEntries.length > MAX_BULK_SONG_COUNT) {
    return {
      status: "error" as const,
      message: `Choose no more than ${MAX_BULK_SONG_COUNT} JSON files per upload.`,
      added: [],
      skipped: [],
      errors: [],
    };
  }

  if (!fileEntries.every(isUploadedFile)) {
    return {
      status: "error" as const,
      message: "The upload contains an invalid file entry.",
      added: [],
      skipped: [],
      errors: [],
    };
  }

  const files = fileEntries.filter(isUploadedFile);
  const oversizedFile = files.find(
    (file) => file.size > MAX_BULK_SONG_FILE_BYTES
  );

  if (oversizedFile) {
    return {
      status: "error" as const,
      message: `${oversizedFile.name} is larger than the 1 MB per-file limit.`,
      added: [],
      skipped: [],
      errors: [],
    };
  }

  const totalSize = files.reduce((total, file) => total + file.size, 0);
  if (totalSize > MAX_BULK_UPLOAD_BYTES) {
    return {
      status: "error" as const,
      message: "The total upload size must be 5 MB or less.",
      added: [],
      skipped: [],
      errors: [],
    };
  }

  const languageConfig = await readWorshipSongLanguageConfig();
  const candidates: {
    record: ImportedWorshipSongRecord;
    slug: string;
    fileName: string;
  }[] = [];
  const errors: string[] = [];
  let recordCount = 0;

  for (const file of files) {
    if (!file.name.toLowerCase().endsWith(".json")) {
      errors.push(`${file.name}: only .json files are supported.`);
      continue;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(await file.text());
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      errors.push(`${file.name}: invalid JSON (${detail}).`);
      continue;
    }

    if (!Array.isArray(parsed)) {
      errors.push(`${file.name}: the JSON root must be an array of song records.`);
      continue;
    }

    if (parsed.length === 0) {
      errors.push(`${file.name}: the JSON array contains no songs.`);
      continue;
    }

    if (recordCount + parsed.length > MAX_BULK_SONG_RECORD_COUNT) {
      errors.push(
        `${file.name}: uploading these records would exceed the ${MAX_BULK_SONG_RECORD_COUNT}-song limit.`
      );
      continue;
    }
    recordCount += parsed.length;

    for (let index = 0; index < parsed.length; index += 1) {
      try {
        const record = normalizeImportedWorshipSongRecord(
          parsed[index],
          languageConfig
        );
        const slug = toWorshipSongSlug(record.songName);
        if (!slug) {
          throw new Error("songName must produce a valid song title.");
        }
        candidates.push({ record, slug, fileName: file.name });
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        errors.push(`${file.name}: record ${index + 1}: ${detail}`);
      }
    }
  }

  const existingSlugs = new Set(
    (await getAllSongs()).flatMap((song) => [
      song.slug,
      toWorshipSongSlug(song.title),
      toTextSongSlug(song.title),
    ])
  );
  const added: string[] = [];
  const skipped: string[] = [];
  const candidatesToAdd: typeof candidates = [];
  let duplicateCount = 0;

  for (const candidate of candidates) {
    const legacySlug = toTextSongSlug(candidate.record.songName);
    if (existingSlugs.has(candidate.slug) || existingSlugs.has(legacySlug)) {
      duplicateCount += 1;
      if (skipped.length < 20) {
        skipped.push(candidate.record.songName);
      }
      continue;
    }

    existingSlugs.add(candidate.slug);
    existingSlugs.add(legacySlug);
    candidatesToAdd.push(candidate);
  }

  const addedSlugs = new Set(
    await insertSongs(
      candidatesToAdd.map((candidate) => candidate.record),
      languageConfig.languages
    )
  );
  let addedCount = 0;
  let skippedCount = duplicateCount;

  for (const candidate of candidatesToAdd) {
    if (addedSlugs.has(candidate.slug)) {
      addedCount += 1;
      if (added.length < 20) {
        added.push(candidate.record.songName);
      }
    } else {
      skippedCount += 1;
      if (skipped.length < 20) {
        skipped.push(candidate.record.songName);
      }
    }
  }

  if (addedCount > 0) {
    revalidatePath("/worship");
  }

  const status: "success" | "warning" | "error" =
    errors.length > 0
      ? addedCount > 0 || skippedCount > 0
        ? "warning"
        : "error"
      : skippedCount > 0
        ? "warning"
        : "success";
  const messageParts = [
    `Added ${addedCount} song${addedCount === 1 ? "" : "s"}`,
  ];

  if (skippedCount > 0) {
    messageParts.push(
      `skipped ${skippedCount} duplicate${skippedCount === 1 ? "" : "s"}`
    );
  }
  if (errors.length > 0) {
    messageParts.push(
      `${errors.length} record${errors.length === 1 ? "" : "s"} need attention`
    );
  }

  return {
    status,
    message: `${messageParts.join("; ")}.`,
    added,
    skipped,
    errors: errors.slice(0, 20),
  };
}

export async function deleteSongsFromJson(
  targets: UploadedSongDeletionTarget[]
) {
  if (!(await isAdminSession())) {
    return {
      success: false as const,
      message: "Only administrators can delete songs.",
      deleted: [],
    };
  }

  if (
    !Array.isArray(targets) ||
    targets.length === 0 ||
    targets.length > MAX_SONGS_PER_DELETE ||
    !targets.every(
      (target) =>
        typeof target === "object" &&
        target !== null &&
        typeof target.storageKey === "string" &&
        typeof target.songId === "string" &&
        target.songId.trim().length > 0
    )
  ) {
    return {
      success: false as const,
      message: `Select between 1 and ${MAX_SONGS_PER_DELETE} valid songs to delete.`,
      deleted: [],
    };
  }

  const deleted = await deleteDatabaseSongs(targets);
  if (deleted.length > 0) {
    revalidatePath("/worship");
    revalidatePath("/worship/add-song");
    revalidatePath("/admin/songs");
  }

  return {
    success: true as const,
    message:
      deleted.length > 0
        ? `Deleted ${deleted.length} song${deleted.length === 1 ? "" : "s"}.`
        : "None of the selected songs were found.",
    deleted,
  };
}

async function validatePlanSongs(value: unknown): Promise<string[] | null> {
  if (!Array.isArray(value) || value.length === 0) {
    return null;
  }

  const validSlugs = new Set(
    (await getAllSongs()).flatMap((song) => [song.slug, toTextSongSlug(song.title)])
  );
  const songs = value.filter(
    (song): song is string => typeof song === "string"
  );
  if (
    songs.length !== value.length ||
    songs.some((song) => !validSlugs.has(song.trim()))
  ) {
    return null;
  }

  return [...new Set(songs.map((song) => song.trim()))];
}

function revalidateSharedPlanPages() {
  revalidatePath("/worship");
  revalidatePath("/worship/current-week");
  revalidatePath("/plan");
  revalidatePath("/admin/current-week");
  revalidatePath("/admin/plan");
}

export async function appendCurrentWeekSongs(
  requestedGroupId: unknown,
  songs: unknown
) {
  const groupId = await getWritableOwnerGroupId(requestedGroupId);
  if (!groupId) {
    return {
      success: false as const,
      message: "You do not have permission to manage that Owner Group's plan.",
    };
  }

  const validSongs = await validatePlanSongs(songs);
  if (!validSongs) {
    return {
      success: false as const,
      message: "Select one or more valid songs.",
    };
  }

  await appendOwnerGroupCurrentWeek(groupId, validSongs);
  revalidateSharedPlanPages();
  return {
    success: true as const,
    message: "Songs added to the Owner Group's current-week plan.",
  };
}

export async function appendMultiWeekSongs(
  requestedGroupId: unknown,
  week: string,
  songs: unknown
) {
  const groupId = await getWritableOwnerGroupId(requestedGroupId);
  if (!groupId) {
    return {
      success: false as const,
      message: "You do not have permission to manage that Owner Group's plan.",
    };
  }

  if (typeof week !== "string" || !isValidPlanDate(week)) {
    return {
      success: false as const,
      message: "Please select a valid date.",
    };
  }

  const validSongs = await validatePlanSongs(songs);
  if (!validSongs) {
    return {
      success: false as const,
      message: "Select one or more valid songs.",
    };
  }

  const result = await appendOwnerGroupFutureWeek(groupId, week, validSongs);
  if (result.success) {
    revalidateSharedPlanPages();
  }
  return result;
}

export async function clearCurrentWeek(requestedGroupId: unknown) {
  const groupId = await getWritableOwnerGroupId(requestedGroupId);
  if (!groupId) {
    return {
      success: false as const,
      message: "You do not have permission to manage that Owner Group's plan.",
    };
  }

  await clearOwnerGroupCurrentWeek(groupId);
  revalidateSharedPlanPages();
  return {
    success: true as const,
    message: "Owner Group's current-week plan deleted.",
  };
}

export async function clearMultiWeekForWeek(
  requestedGroupId: unknown,
  week: string
) {
  const groupId = await getWritableOwnerGroupId(requestedGroupId);
  if (!groupId) {
    return {
      success: false as const,
      message: "You do not have permission to manage that Owner Group's plan.",
    };
  }

  if (typeof week !== "string" || !isValidPlanDate(week)) {
    return { success: false as const, message: "Please select a valid date." };
  }

  const result = await clearOwnerGroupFutureWeek(groupId, week);
  if (result.success) {
    revalidateSharedPlanPages();
  }
  return result;
}

export async function getSongTitleMap() {
  const map: Record<string, string> = {};

  for (const song of await getAllSongs()) {
    map[song.slug] = song.title;
    map[toTextSongSlug(song.title)] = song.title;
  }

  return map;
}
