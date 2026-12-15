import type { Pool, PoolClient } from "pg";

type Account = {
  username: string;
  role: "admin" | "owner" | "viewer";
  owner_group_id: string | null;
};

export class OwnerGroupNeedsOwnerError extends Error {
  constructor() {
    super("Assign an Owner to that group before adding Viewers.");
  }
}

export class OwnerGroupHasViewersError extends Error {
  constructor() {
    super("Delete or reassign this Owner Group's Viewers before changing or deleting its Owner.");
  }
}

export async function lockUserManagement(client: PoolClient) {
  await client.query("SELECT pg_advisory_xact_lock(hashtext('user-management-v1'))");
}

export async function withUserManagementTransaction<T>(
  pool: Pool,
  action: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    try {
      await lockUserManagement(client);
      const result = await action(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  } finally {
    client.release();
  }
}

export async function requireOwnerForNewViewer(
  client: PoolClient,
  username: string,
  role: string,
  groupId: string | undefined
) {
  if (role !== "viewer") return;
  const existing = await client.query<Account>(
    "SELECT username, role, owner_group_id FROM app_users WHERE username = $1",
    [username]
  );
  if (existing.rows[0]?.role === "viewer" && existing.rows[0].owner_group_id === groupId) {
    return;
  }
  const owner = await client.query(
    "SELECT 1 FROM app_users WHERE role = 'owner' AND owner_group_id = $1",
    [groupId]
  );
  if (!owner.rowCount) throw new OwnerGroupNeedsOwnerError();
}

async function groupHasViewers(client: PoolClient, groupId: string | null) {
  const viewers = await client.query(
    "SELECT 1 FROM app_users WHERE role = 'viewer' AND owner_group_id = $1 LIMIT 1",
    [groupId]
  );
  return Boolean(viewers.rowCount);
}

export async function requireOwnerCanChange(
  client: PoolClient,
  username: string,
  role: string,
  groupId: string | undefined
) {
  const existing = await client.query<Account>(
    "SELECT username, role, owner_group_id FROM app_users WHERE username = $1",
    [username]
  );
  const account = existing.rows[0];
  if (account?.role === "owner" &&
      (role !== "owner" || groupId !== account.owner_group_id) &&
      await groupHasViewers(client, account.owner_group_id)) {
    throw new OwnerGroupHasViewersError();
  }
}

export async function deleteManagedAccount(
  client: PoolClient,
  actorUsername: string,
  targetUsername: string
): Promise<{ success: boolean; message: string }> {
  const result = await client.query<Account>(
    "SELECT username, role, owner_group_id FROM app_users WHERE username = ANY($1::text[])",
    [[actorUsername, targetUsername]]
  );
  const actor = result.rows.find((row) => row.username === actorUsername);
  const target = result.rows.find((row) => row.username === targetUsername);
  if (!actor || (actor.role !== "admin" && actor.role !== "owner")) {
    return { success: false, message: "You do not have permission to delete users." };
  }
  if (!target) return { success: false, message: "User not found." };
  if (target.role === "admin") {
    return { success: false, message: "Administrator accounts cannot be deleted." };
  }
  if (actor.role === "owner" &&
      (target.role !== "viewer" || target.owner_group_id !== actor.owner_group_id)) {
    return { success: false, message: "Owners can delete only Viewers in their own group." };
  }
  if (target.role === "owner") {
    if (await groupHasViewers(client, target.owner_group_id)) {
      return {
        success: false,
        message: "Delete or reassign this Owner Group's Viewers before deleting its Owner.",
      };
    }
  }
  await client.query("DELETE FROM app_users WHERE username = $1", [targetUsername]);
  return { success: true, message: `Account ${targetUsername} deleted.` };
}
