"use server";

import { revalidatePath } from "next/cache";
import { writeChurchUrl } from "@/app/lib/churchSettings";
import { normalizeChurchUrl } from "@/app/lib/churchUrl";
import { getAuthenticatedUser } from "@/app/lib/serverAuth";

export async function updateChurchUrl(value: unknown) {
  const user = await getAuthenticatedUser();
  if (user?.role !== "admin") {
    return { success: false, message: "Only administrators can change My Church." };
  }

  const url = typeof value === "string" ? normalizeChurchUrl(value) : null;
  if (!url) {
    return { success: false, message: "Enter a valid HTTPS website URL." };
  }

  await writeChurchUrl(url);
  revalidatePath("/", "layout");
  return { success: true, message: "My Church URL updated." };
}
