"use server";

import { revalidatePath } from "next/cache";
import { getDatabase } from "@/app/lib/db";
import { canAddOrEditSongsSession, hasWriteAccessSession } from "@/app/lib/serverAuth";
import { listDatabaseSongs } from "@/app/lib/songRepository";
import { listSongLanguages } from "@/app/lib/songLanguageRepository";
import { toTextSongSlug, toWorshipSongSlug } from "@/app/lib/worshipSongsJson";
import { getChordSheetError } from "@/app/lib/chordSheet";
import { restorePreviousSongVersion, saveSongEdit } from "@/app/lib/songVersions";

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isLyrics(value: unknown): value is Record<string, string[]> {
  return typeof value === "object" && value !== null && !Array.isArray(value) &&
    Object.values(value).every(isStringArray);
}

function revalidateSongPages(slug: string) {
  for (const path of ["/worship", `/worship/${slug}`, `/worship/edit/${slug}`, `/worship/current-week/${slug}`, "/admin/songs", "/plan", "/worship/current-week"]) {
    revalidatePath(path);
  }
}

export async function updateSong(formData: FormData) {
  if (!(await canAddOrEditSongsSession())) {
    return { success: false, message: "You do not have permission to edit songs." };
  }
  const field = (name: string) => {
    const value = formData.get(name);
    return typeof value === "string" ? value : "";
  };
  const slug = field("slug");
  const title = field("title").trim();
  const languageId = field("languageId");
  const chordSheet = formData.get("chordSheet");
  const revisionValue = formData.get("revision");
  const revision =
    typeof revisionValue === "string" && /^\d+$/.test(revisionValue)
      ? Number(revisionValue)
      : Number.NaN;
  if (!Number.isSafeInteger(revision) || revision < 1) {
    return { success: false, message: "The song revision is invalid. Reload the page and try again." };
  }
  if (chordSheet !== null && typeof chordSheet !== "string") {
    return { success: false, message: "Chord sheet must contain text only." };
  }
  const chordSheetError = chordSheet === null ? null : getChordSheetError(chordSheet);
  if (chordSheetError) return { success: false, message: chordSheetError };
  let lyrics: unknown;
  let songOrder: unknown;
  let categories: unknown;
  try {
    lyrics = JSON.parse(field("lyrics"));
    songOrder = JSON.parse(field("songOrder"));
    categories = JSON.parse(field("categories"));
  } catch {
    return { success: false, message: "Song sections or categories are invalid." };
  }
  if (
    !slug || !title || !toWorshipSongSlug(title) ||
    !isLyrics(lyrics) || !isStringArray(songOrder) ||
    !songOrder.length ||
    !songOrder.every((section) => Object.hasOwn(lyrics, section)) ||
    !Object.values(lyrics).some((lines) => isStringArray(lines) && lines.some((line) => line.trim())) ||
    !isStringArray(categories)
  ) {
    return { success: false, message: "Provide a title, language and valid song sections with lyrics." };
  }
  const languages = await listSongLanguages();
  const language = languages.find((item) => item.id === languageId);
  if (!language) return { success: false, message: "Select a valid language." };

  const songs = await listDatabaseSongs();
  const song = songs.find((item) => item.slug === slug);
  if (!song) return { success: false, message: "Song not found." };
  const titleSlug = toWorshipSongSlug(title);
  const legacySlug = toTextSongSlug(title);
  if (songs.some((item) => item.slug !== slug && (
    item.slug === titleSlug || item.slug === legacySlug ||
    toWorshipSongSlug(item.title) === titleSlug ||
    toTextSongSlug(item.title) === legacySlug
  ))) return { success: false, message: "Another song already has that title." };

  const client = await getDatabase().connect();
  try {
    await client.query("BEGIN");
    const updated = await saveSongEdit(client, {
      slug, title, language: language.label, lyrics, songOrder,
      chordNotes: field("chordNotes"), chordSheet, script: field("script"),
      author: field("author"), categories, copyrightStatus: field("copyrightStatus"),
      sourceUrl: field("sourceUrl"), expectedRevision: revision,
    });
    await client.query("COMMIT");
    if (updated === "not-found") return { success: false, message: "Song not found." };
    if (updated === "conflict") {
      return {
        success: false,
        message: "This song was changed by another user. Reload the latest version before saving.",
      };
    }
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  revalidateSongPages(slug);
  return { success: true, message: "Song updated." };
}

export async function restoreSongVersion(slug: unknown, revisionValue?: unknown) {
  if (!(await hasWriteAccessSession())) {
    return { success: false, message: "Only Owners or Administrators can restore songs." };
  }
  if (typeof slug !== "string" || !slug.trim()) {
    return { success: false, message: "Invalid song." };
  }
  const revision =
    typeof revisionValue === "number" &&
    Number.isSafeInteger(revisionValue) &&
    revisionValue >= 1
      ? revisionValue
      : Number.NaN;
  if (!Number.isSafeInteger(revision)) {
    return { success: false, message: "The song revision is invalid. Reload the page and try again." };
  }
  const client = await getDatabase().connect();
  let result: Awaited<ReturnType<typeof restorePreviousSongVersion>>;
  try {
    await client.query("BEGIN");
    result = await restorePreviousSongVersion(client, slug, revision);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  if (result === "not-found") return { success: false, message: "Song not found." };
  if (result === "no-previous") return { success: false, message: "No previous version is available." };
  if (result === "conflict") {
    return {
      success: false,
      message: "This song was changed by another user. Reload the latest version before restoring.",
    };
  }
  revalidateSongPages(slug);
  return { success: true, message: "Previous version restored." };
}
