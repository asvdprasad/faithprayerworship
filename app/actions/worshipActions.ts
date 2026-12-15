"use server";

import { revalidatePath } from "next/cache";
import {
  appendCurrentWeekSongs,
  clearCurrentWeek,
} from "./songActions";

export async function setCurrentWeekSongs(formData: FormData): Promise<void> {
  const result = await appendCurrentWeekSongs(
    formData.get("groupId"),
    formData.getAll("selectedSongs")
  );
  if (!result.success) {
    throw new Error(result.message);
  }

  revalidatePath("/worship");
  revalidatePath("/worship/current-week");
}

export async function clearCurrentWeekSongs(groupId: string): Promise<void> {
  const result = await clearCurrentWeek(groupId);
  if (!result.success) {
    throw new Error(result.message);
  }

  revalidatePath("/worship");
  revalidatePath("/worship/current-week");
}