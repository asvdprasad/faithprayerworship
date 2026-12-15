"use server";

import { revalidatePath } from "next/cache";
import { insertSongLanguage } from "@/app/lib/songLanguageRepository";
import { isAdminSession } from "@/app/lib/serverAuth";

export async function addSongLanguage(formData: FormData) {
  if (!(await isAdminSession())) {
    return { success: false, message: "Only administrators can add song languages." };
  }

  const rawId = formData.get("id");
  const rawLabel = formData.get("label");
  const id = typeof rawId === "string" ? rawId.trim() : "";
  const label = typeof rawLabel === "string" ? rawLabel.trim() : "";

  if (id.length > 64 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
    return {
      success: false,
      message: "Enter an ID of up to 64 lowercase letters or numbers, separated by single hyphens.",
    };
  }
  if (
    label.length > 100 ||
    !/[\p{L}\p{N}]/u.test(label) ||
    /[\p{Cc}\p{Zl}\p{Zp}]/u.test(label)
  ) {
    return {
      success: false,
      message: "Enter a readable language label of up to 100 characters.",
    };
  }

  const result = await insertSongLanguage({ id, label });
  if (result !== "inserted") {
    return {
      success: false,
      message:
        result === "duplicate-id"
          ? "A song language with this ID already exists."
          : result === "duplicate-label"
            ? "A song language with this label already exists."
            : "This song language already exists.",
    };
  }

  revalidatePath("/admin/songs/languages");
  revalidatePath("/", "layout");
  revalidatePath("/admin/songs");
  revalidatePath("/worship");
  revalidatePath("/worship/add-song");
  return { success: true, message: "Song language added." };
}
