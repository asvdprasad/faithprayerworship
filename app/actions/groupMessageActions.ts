"use server";

import { getDatabase } from "@/app/lib/db";
import { getAuthenticatedUser } from "@/app/lib/serverAuth";
import {
  deleteExpiredMessages,
  getAdminMessageSettings,
  getMessageOverview,
  openGroupMessages,
  postGroupMessage,
  updateMessageSettings,
  withMessageActor,
} from "@/app/lib/groupMessageStore";
import type { UserRole } from "@/app/lib/roles";

async function withAuthorizedActor<T>(
  roles: UserRole[],
  callback: Parameters<typeof withMessageActor<T>>[3]
): Promise<T> {
  const user = await getAuthenticatedUser();
  if (!user || !roles.includes(user.role)) {
    throw new Error("You do not have permission to access these messages.");
  }
  return withMessageActor(getDatabase(), user.username, [user.role], async (client, actor) => {
    if (actor.groupId !== (user.ownerGroupId ?? null)) {
      throw new Error("Your account changed. Please sign in again.");
    }
    return callback(client, actor);
  });
}

export async function getGroupMessageOverview() {
  return withAuthorizedActor(["owner", "viewer"], getMessageOverview);
}

export async function readGroupMessages() {
  return withAuthorizedActor(["owner", "viewer"], openGroupMessages);
}

export async function createGroupMessage(body: unknown) {
  return withAuthorizedActor(["owner"], async (client, actor) => {
    await postGroupMessage(client, actor, body);
    return { success: true };
  });
}

export async function getGroupMessageSettings() {
  return withAuthorizedActor(["admin"], (client) => getAdminMessageSettings(client));
}

export async function saveGroupMessageSettings(wordLimit: unknown, retentionDays: unknown) {
  return withAuthorizedActor(["admin"], async (client) => {
    await updateMessageSettings(client, wordLimit, retentionDays);
    return getAdminMessageSettings(client);
  });
}

export async function removeExpiredGroupMessages() {
  return withAuthorizedActor(["admin"], async (client) => {
    const deleted = await deleteExpiredMessages(client);
    return { deleted, settings: await getAdminMessageSettings(client) };
  });
}
