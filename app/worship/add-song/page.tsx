import { readWorshipSongLanguageConfig } from "@/app/lib/worshipSongLanguages";
import AddSongForm from "./AddSongForm";
import { redirect } from "next/navigation";
import { getAuthenticatedUser } from "@/app/lib/serverAuth";
import { canUserAddOrEditSongs } from "@/app/lib/songPermissions";

export default async function AddSongPage() {
  const user = await getAuthenticatedUser();
  if (!canUserAddOrEditSongs(user)) {
    redirect(user ? "/worship" : "/login");
  }
  const languageConfig = await readWorshipSongLanguageConfig();
  return (
    <AddSongForm
      languageConfig={languageConfig}
      canBulkUpload={user?.role === "admin" || user?.role === "owner"}
    />
  );
}
