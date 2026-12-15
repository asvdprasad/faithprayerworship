import "server-only";

import { listDatabaseSongs } from "@/app/lib/songRepository";
import { toTextSongSlug } from "@/app/lib/worshipSongsJson";
import { getOwnerGroupPlan } from "@/app/lib/sharedWorshipPlans";

async function getWorshipSongRecords() {
  return (await listDatabaseSongs()).filter((song) => song.isActive).map((song) => ({
    slug: song.slug,
    title: song.title,
    languageId: song.languageId,
    lyrics: song.formattedLyrics,
    chordNotes: song.chordNotes,
    chordSheet: song.chordSheet,
    deletionTarget: song.deletionTarget,
  }));
}

export async function getAllSongs() {
  return (await getWorshipSongRecords()).map(
    ({ slug, title, languageId, deletionTarget }) => ({
      slug, title, languageId, deletionTarget,
    })
  );
}

export async function getSongContent(slug: string) {
  const songs = await getWorshipSongRecords();
  const song = songs.find((record) => record.slug === slug) ??
    songs.find((record) => toTextSongSlug(record.title) === slug);
  return song ? {
    slug: song.slug,
    title: song.title,
    lyrics: song.lyrics,
    chordNotes: song.chordNotes,
    chordSheet: song.chordSheet,
  } : null;
}

export async function getCurrentWeekSelection(groupId: string): Promise<string[]> {
  return (await getOwnerGroupPlan(groupId)).currentWeek;
}

export async function getCurrentWeekSongContent(slug: string, groupId: string) {
  const selected = await getCurrentWeekSelection(groupId);
  const song = await getSongContent(slug);
  if (!song || !selected.some((selectedSlug) =>
    selectedSlug === slug || selectedSlug === song.slug ||
    selectedSlug === toTextSongSlug(song.title)
  )) return null;
  return song;
}

export async function searchCurrentWeekSongs(query: string, groupIds: string[]) {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) return [];
  const songsBySlug = new Map<string, Awaited<ReturnType<typeof getWorshipSongRecords>>[number]>();
  for (const song of await getWorshipSongRecords()) {
    songsBySlug.set(song.slug, song);
    songsBySlug.set(toTextSongSlug(song.title), song);
  }
  const plans = await Promise.all(groupIds.map((groupId) => getOwnerGroupPlan(groupId)));
  return plans.flatMap((plan, index) =>
    plan.currentWeek.flatMap((slug) => {
      const song = songsBySlug.get(slug);
      if (!song || (!song.title.toLowerCase().includes(normalizedQuery) &&
          !song.lyrics.toLowerCase().includes(normalizedQuery))) return [];
      return [{ ...song, groupId: groupIds[index] }];
    })
  );
}

export async function searchSongs(query: string) {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) return [];
  return (await getWorshipSongRecords()).filter((song) =>
    song.title.toLowerCase().includes(normalizedQuery) ||
    song.lyrics.toLowerCase().includes(normalizedQuery)
  );
}
