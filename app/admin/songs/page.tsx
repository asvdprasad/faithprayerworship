import { redirect } from "next/navigation";
import { getAllSongs } from "@/app/lib/worshipService";
import { getAuthenticatedUser } from "@/app/lib/serverAuth";
import { readWorshipSongLanguageConfig } from "@/app/lib/worshipSongLanguages";
import WorshipSongsSelector from "@/app/worship/WorshipSongsSelector";
import Link from "next/link";

type ManageSongsPageProps = {
  searchParams: Promise<{ language?: string | string[] }>;
};

export default async function ManageSongsPage({
  searchParams,
}: ManageSongsPageProps) {
  const user = await getAuthenticatedUser();
  if (user?.role !== "admin") {
    redirect(user ? "/" : "/login");
  }

  const query = await searchParams;
  const languageConfig = await readWorshipSongLanguageConfig();
  const languageById = new Set(
    languageConfig.languages.map((language) => language.id)
  );
  const fallbackLanguageId = languageById.has(
    languageConfig.defaultLanguageId
  )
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

  return (
    <div className="space-y-4">
      <header className="rounded-2xl bg-white p-6 shadow">
        <h1 className="text-2xl font-bold text-blue-900">
          Manage Song Library
        </h1>
        <p className="mt-2 text-sm text-gray-600">
          Filter by language and remove incorrect or duplicate songs.
        </p>
        <Link className="mt-3 inline-block text-blue-700 underline" href="/admin/songs/languages">
          Manage song languages
        </Link>
      </header>
      <WorshipSongsSelector
        songs={await getAllSongs()}
        languages={languageConfig.languages}
        selectedLanguageId={selectedLanguageId}
        mode="manage-songs"
        isAdmin
      />
    </div>
  );
}
