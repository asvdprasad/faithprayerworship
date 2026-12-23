import "server-only";

import {
  getDatabaseSongContent,
  listDatabaseSongs,
  searchDatabaseSongs,
} from "@/app/lib/songRepository";
import { toTextSongSlug } from "@/app/lib/worshipSongsJson";
import { getOwnerGroupPlan } from "@/app/lib/sharedWorshipPlans";

function toWorshipSongRecord(song: Awaited<ReturnType<typeof getDatabaseSongContent>>) {
  if (!song) return null;
  return {
    slug: song.slug,
    title: song.title,
    languageId: song.languageId,
    lyrics: song.formattedLyrics,
    chordNotes: song.chordNotes,
    chordSheet: song.chordSheet,
    deletionTarget: song.deletionTarget,
  };
}

export async function getAllSongs() {
  return (await listDatabaseSongs()).filter((song) => song.isActive);
}

export async function getSongContent(slug: string) {
  const song = toWorshipSongRecord(await getDatabaseSongContent(slug));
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
  if (!normalizedQuery || groupIds.length === 0) return [];
  const plans = await Promise.all(groupIds.map((groupId) => getOwnerGroupPlan(groupId)));
  const selectedSlugs = [...new Set(plans.flatMap((plan) => plan.currentWeek))];
  if (selectedSlugs.length === 0) return [];
  const songsBySlug = new Map<string, NonNullable<ReturnType<typeof toWorshipSongRecord>>>();
  for (const databaseSong of await searchDatabaseSongs(normalizedQuery, selectedSlugs)) {
    const song = toWorshipSongRecord(databaseSong);
    if (!song) continue;
    songsBySlug.set(song.slug, song);
    songsBySlug.set(toTextSongSlug(song.title), song);
  }
  return plans.flatMap((plan, index) =>
    plan.currentWeek.flatMap((slug) => {
      const song = songsBySlug.get(slug);
      if (!song) return [];
      return [{ ...song, groupId: groupIds[index] }];
    })
  );
}

export async function searchSongs(query: string) {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) return [];
  return (await searchDatabaseSongs(normalizedQuery))
    .map(toWorshipSongRecord)
    .filter((song): song is NonNullable<typeof song> => song !== null);
}
