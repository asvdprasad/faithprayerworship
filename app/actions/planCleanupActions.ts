"use server";

import { getReadOnlyGroupAccess } from "@/app/lib/groupAccess";
import { getAuthenticatedUser } from "@/app/lib/serverAuth";
import { deleteOwnerGroupExpiredPlans } from "@/app/lib/sharedWorshipPlans";

export async function cleanupExpiredPlans(groupId: string): Promise<void> {
  if (typeof groupId !== "string" || !groupId) {
    throw new Error("A valid Owner Group is required.");
  }

  const readOnly = await getReadOnlyGroupAccess();
  const user = await getAuthenticatedUser();
  const allowed = readOnly
    ? readOnly.groupId === groupId
    : user?.role === "admin" || user?.ownerGroupId === groupId;
  if (!allowed) throw new Error("You do not have access to this Owner Group.");

  await deleteOwnerGroupExpiredPlans(groupId);
}
