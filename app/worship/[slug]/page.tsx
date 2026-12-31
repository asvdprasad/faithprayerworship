import { notFound } from "next/navigation";
import { getSongContent } from "../../lib/worshipService";
import { getAuthenticatedUser } from "@/app/lib/serverAuth";
import SongLyrics from "@/app/components/SongLyrics";
import Link from "next/link";
import { canUserAddOrEditSongs } from "@/app/lib/songPermissions";

export default async function WorshipSongPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const song = await getSongContent(slug);

  if (!song) {
    notFound();
  }

  const user = await getAuthenticatedUser();
  return (
    <div className="rounded-xl bg-white p-6 shadow">
      <h1 className="mb-4 text-2xl font-bold">{song.title}</h1>
      {canUserAddOrEditSongs(user) && (
        <Link className="mb-4 inline-block text-blue-700 underline" href={`/worship/edit/${encodeURIComponent(song.slug)}`}>
          Edit song
        </Link>
      )}
      <SongLyrics lyrics={song.lyrics} chordNotes={song.chordNotes} chordSheet={song.chordSheet} />
    </div>
  );
}