import { readWorshipSongLanguageConfig } from "@/app/lib/worshipSongLanguages";
import AddSongForm from "./AddSongForm";

export default async function AddSongPage() {
  const languageConfig = await readWorshipSongLanguageConfig();
  return <AddSongForm languageConfig={languageConfig} />;
}
