import { notFound } from "next/navigation";
import { getAuthenticatedUser } from "@/app/lib/serverAuth";
import { readOwnerGroups } from "@/app/lib/ownerGroups";
import { getCurrentWeekSongContent } from "../../../lib/worshipService";
import SongLyrics from "@/app/components/SongLyrics";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function CurrentWeekWorshipSongPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ group?: string | string[] }>;
}) {
  const { slug } = await params;
  const user = await getAuthenticatedUser();
  if (!user) {
    notFound();
  }

  const query = await searchParams;
  const requestedGroupId = Array.isArray(query.group)
    ? query.group[0]
    : query.group;
  const groups = await readOwnerGroups();
  const groupIds =
    user.role === "admin"
      ? requestedGroupId && groups.some((group) => group.id === requestedGroupId)
        ? [requestedGroupId]
        : groups.map((group) => group.id)
      : user.ownerGroupId
        ? [user.ownerGroupId]
        : [];
  let song: Awaited<ReturnType<typeof getCurrentWeekSongContent>> = null;
  for (const groupId of groupIds) {
    song = await getCurrentWeekSongContent(slug, groupId);
    if (song) {
      break;
    }
  }

  if (!song) {
    notFound();
  }

  return (
    <div className="rounded-xl bg-white p-6 shadow">
      <h1 className="mb-4 text-2xl font-bold">{song.title}</h1>
      {(user.role === "admin" || user.role === "owner") && (
        <Link className="mb-4 inline-block text-blue-700 underline" href={`/worship/edit/${encodeURIComponent(song.slug)}`}>
          Edit song
        </Link>
      )}
      <SongLyrics lyrics={song.lyrics} chordNotes={song.chordNotes} chordSheet={song.chordSheet} />
    </div>
  );
}