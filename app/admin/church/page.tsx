import { redirect } from "next/navigation";
import { readChurchUrl } from "@/app/lib/churchSettings";
import { getAuthenticatedUser } from "@/app/lib/serverAuth";
import ChurchSettingsForm from "./ChurchSettingsForm";

export default async function ChurchSettingsPage() {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login");
  }
  if (user.role !== "admin") {
    redirect("/");
  }

  return <ChurchSettingsForm initialUrl={await readChurchUrl()} />;
}
