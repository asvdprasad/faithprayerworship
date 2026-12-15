import { getAllSongs } from "../lib/worshipService";
import WorshipSongsSelector from "./WorshipSongsSelector";
import { getAuthenticatedUser } from "@/app/lib/serverAuth";
import { readWorshipSongLanguageConfig } from "@/app/lib/worshipSongLanguages";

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
      <h1 className="text-2xl font-bold tracking-tight text-[#243d33] md:text-3xl">
        Worship Songs
      </h1>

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