import { notFound, redirect } from "next/navigation";
import { getAuthenticatedUser } from "@/app/lib/serverAuth";
import { listSongLanguages } from "@/app/lib/songLanguageRepository";
import { getEditableSong, getPreviousSongVersion } from "@/app/lib/songRepository";
import SongEditor from "./SongEditor";

export default async function EditSongPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const user = await getAuthenticatedUser();
  if (user?.role !== "admin" && user?.role !== "owner") {
    redirect(user ? "/" : "/login");
  }

  const { slug } = await params;
  const [song, languages, previousVersion] = await Promise.all([
    getEditableSong(slug),
    listSongLanguages(),
    getPreviousSongVersion(slug),
  ]);
  if (!song) {
    notFound();
  }

  return <SongEditor song={song} languages={languages} previousVersion={previousVersion} />;
}
