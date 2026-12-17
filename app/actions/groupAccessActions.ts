"use server";

import { revalidatePath } from "next/cache";
import { enterGroupAccess, leaveGroupAccess, manageAccessCode } from "@/app/lib/groupAccess";

export async function enterReadOnlyGroup(code: unknown) {
  return enterGroupAccess(code);
}

export async function leaveReadOnlyGroup() {
  await leaveGroupAccess();
}

export async function getManagedGroupAccessCode(groupId?: string) {
  return manageAccessCode(groupId, false);
}

export async function resetManagedGroupAccessCode(groupId?: string) {
  const result = await manageAccessCode(groupId, true);
  revalidatePath("/dashboard");
  return result;
}
