import { redirect } from "next/navigation";
import { getAuthenticatedUser } from "@/app/lib/serverAuth";
import YouTubeChannelForm from "./YouTubeChannelForm";

export default async function YouTubeChannelSettingsPage() {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login");
  }
  if (user.role !== "owner") {
    redirect("/");
  }

  return <YouTubeChannelForm initialUrl={user.youtubeChannelUrl ?? ""} />;
}
