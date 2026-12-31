import "server-only";

import { getDatabase } from "./db";
import { normalizeUserRole, type UserRole } from "./roles";
import { lockGroupAccess } from "./groupAccessStore";
import {
  deleteManagedAccount,
  requireOwnerCanChange,
  requireOwnerForNewViewer,
  withUserManagementTransaction,
} from "./userManagementStore";

export type StoredUser = {
  username: string;
  password: string;
  role: UserRole;
  ownerGroupId?: string;
  youtubeChannelUrl?: string;
  canEditSongs?: boolean;
};

type UserRow = {
  username: string;
  password_hash: string;
  role: string;
  owner_group_id: string | null;
  youtube_channel_url: string | null;
  can_edit_songs: boolean;
};

function mapUserRow(row: UserRow): StoredUser {
  const role = normalizeUserRole(row.role);
  if (!role) {
    throw new Error(`The user "${row.username}" has an invalid role.`);
  }

  return {
    username: row.username,
    password: row.password_hash,
    role,
    ...(row.can_edit_songs ? { canEditSongs: true } : {}),
    ...(row.owner_group_id ? { ownerGroupId: row.owner_group_id } : {}),
    ...(row.youtube_channel_url
      ? { youtubeChannelUrl: row.youtube_channel_url }
      : {}),
  };
}

export async function getStoredUser(
  username: string
): Promise<StoredUser | null> {
  const result = await getDatabase().query<UserRow>(
    `SELECT username, password_hash, role, owner_group_id, youtube_channel_url,
            can_edit_songs
     FROM app_users
     WHERE username = $1`,
    [username]
  );
  return result.rows[0] ? mapUserRow(result.rows[0]) : null;
}

export async function getStoredUsers(): Promise<Record<string, StoredUser>> {
  const result = await getDatabase().query<UserRow>(
    `SELECT username, password_hash, role, owner_group_id, youtube_channel_url,
            can_edit_songs
     FROM app_users
     ORDER BY username`
  );
  return Object.fromEntries(
    result.rows.map((row) => [row.username, mapUserRow(row)])
  );
}

export async function insertStoredUser(user: StoredUser): Promise<void> {
  await withUserManagementTransaction(getDatabase(), async (client) => {
    await requireOwnerForNewViewer(client, user.username, user.role, user.ownerGroupId);
    await client.query(
      `INSERT INTO app_users
         (username, password_hash, role, owner_group_id, youtube_channel_url,
          can_edit_songs)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        user.username,
        user.password,
        user.role,
        user.ownerGroupId ?? null,
        user.youtubeChannelUrl ?? null,
        user.role === "viewer" && user.canEditSongs === true,
      ]
    );
  });
}

export async function updateStoredUser(user: StoredUser): Promise<void> {
  await withUserManagementTransaction(getDatabase(), async (client) => {
    await lockGroupAccess(client);
    await requireOwnerCanChange(client, user.username, user.role, user.ownerGroupId);
    await requireOwnerForNewViewer(client, user.username, user.role, user.ownerGroupId);
    const result = await client.query(
      `UPDATE app_users
       SET password_hash = $2, role = $3, owner_group_id = $4,
           youtube_channel_url = $5, can_edit_songs = $6
       WHERE username = $1`,
      [
        user.username,
        user.password,
        user.role,
        user.ownerGroupId ?? null,
        user.youtubeChannelUrl ?? null,
        user.role === "viewer" && user.canEditSongs === true,
      ]
    );
    if (result.rowCount !== 1) {
      throw new Error(`The user "${user.username}" could not be updated.`);
    }
    await client.query(
      `DELETE FROM group_access_codes
       WHERE owner_username = $1 AND ($2 <> 'owner' OR group_id IS DISTINCT FROM $3)`,
      [user.username, user.role, user.ownerGroupId ?? null]
    );
  });
}

export async function deleteStoredUser(actorUsername: string, username: string) {
  return withUserManagementTransaction(
    getDatabase(),
    async (client) => {
      await lockGroupAccess(client);
      return deleteManagedAccount(client, actorUsername, username);
    }
  );
}
