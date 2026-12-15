import { listSongLanguages } from "@/app/lib/songLanguageRepository";

export type WorshipLanguage = {
  id: string;
  label: string;
};

export type WorshipSongLanguageConfig = {
  defaultLanguageId: string;
  languages: WorshipLanguage[];
  songLanguages: Record<string, string>;
};

export async function readWorshipSongLanguageConfig(): Promise<WorshipSongLanguageConfig> {
  const languages = await listSongLanguages();
  const english = languages.find((language) => language.id === "english");
  if (!english) throw new Error("English must be configured as a song language.");
  return { defaultLanguageId: english.id, languages, songLanguages: {} };
}
