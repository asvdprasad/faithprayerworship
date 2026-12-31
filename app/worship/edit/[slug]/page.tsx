import { notFound, redirect } from "next/navigation";
import { getAuthenticatedUser } from "@/app/lib/serverAuth";
import { listSongLanguages } from "@/app/lib/songLanguageRepository";
import { getEditableSong, getPreviousSongVersion } from "@/app/lib/songRepository";
import SongEditor from "./SongEditor";
import { canUserAddOrEditSongs } from "@/app/lib/songPermissions";

export default async function EditSongPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const user = await getAuthenticatedUser();
  if (!canUserAddOrEditSongs(user)) {
    redirect(user ? "/" : "/login");
  }

  const { slug } = await params;
  const canRestore = user?.role === "admin" || user?.role === "owner";
  const [song, languages, previousVersion] = await Promise.all([
    getEditableSong(slug),
    listSongLanguages(),
    canRestore ? getPreviousSongVersion(slug) : Promise.resolve(null),
  ]);
  if (!song) {
    notFound();
  }

  return (
    <SongEditor
      song={song}
      languages={languages}
      previousVersion={previousVersion}
      canRestore={canRestore}
    />
  );
}
