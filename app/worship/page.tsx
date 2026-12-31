import { getAllSongs } from "../lib/worshipService";
import Link from "next/link";
import WorshipSongsSelector from "./WorshipSongsSelector";
import { getAuthenticatedUser } from "@/app/lib/serverAuth";
import { readWorshipSongLanguageConfig } from "@/app/lib/worshipSongLanguages";
import { canUserAddOrEditSongs } from "@/app/lib/songPermissions";

type WorshipPageProps = {
  searchParams: Promise<{ language?: string | string[] }>;
};

export default async function WorshipPage({
  searchParams,
}: WorshipPageProps) {
  const query = await searchParams;
  const languageConfig = await readWorshipSongLanguageConfig();
  const languageById = new Set(languageConfig.languages.map(({ id }) => id));
  const fallbackLanguageId = languageById.has(languageConfig.defaultLanguageId)
    ? languageConfig.defaultLanguageId
    : languageConfig.languages[0]?.id;
  const requestedLanguageId = Array.isArray(query.language)
    ? query.language[0]
    : query.language;
  const selectedLanguageId =
    requestedLanguageId === "all"
      ? "all"
      : requestedLanguageId && languageById.has(requestedLanguageId)
        ? requestedLanguageId
        : fallbackLanguageId ?? "all";

  const songs = await getAllSongs();
  const user = await getAuthenticatedUser();

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight text-[#243d33] md:text-3xl">
          Worship Songs
        </h1>
        {canUserAddOrEditSongs(user) ? (
          <Link
            href="/worship/add-song"
            className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[#315d4d] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#254c3e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315d4d]"
          >
            + Add song
          </Link>
        ) : null}
      </div>

      <p className="mb-5 text-sm leading-6 text-[#68756d] md:text-base">
        Browse the song library and view songs selected for upcoming worship.
      </p>

      <WorshipSongsSelector
        songs={songs}
        languages={languageConfig.languages}
        selectedLanguageId={selectedLanguageId}
        mode="browse"
        isAdmin={user?.role === "admin"}
      />
    </div>
  );
}