import type { PoolClient } from "pg";

type GroupResult = { success: boolean; message: string };

async function lockGroupForAdmin(client: PoolClient, actor: string, groupId: string) {
  const admin = await client.query(
    "SELECT 1 FROM app_users WHERE username = $1 AND role = 'admin'",
    [actor]
  );
  if (!admin.rowCount) return { error: "Only administrators can manage Owner Groups." };
  const group = await client.query<{ name: string }>(
    "SELECT name FROM owner_groups WHERE id = $1 FOR UPDATE",
    [groupId]
  );
  if (!group.rowCount) return { error: "Owner Group not found." };
  return { name: group.rows[0].name };
}

export async function renameManagedGroup(
  client: PoolClient, actor: string, groupId: string, name: string
): Promise<GroupResult> {
  const group = await lockGroupForAdmin(client, actor, groupId);
  if (group.error) return { success: false, message: group.error };
  await client.query("UPDATE owner_groups SET name = $2 WHERE id = $1", [groupId, name]);
  return { success: true, message: `Owner Group renamed to "${name}".` };
}

export async function deleteManagedGroup(
  client: PoolClient, actor: string, groupId: string
): Promise<GroupResult> {
  const group = await lockGroupForAdmin(client, actor, groupId);
  if (group.error) return { success: false, message: group.error };
  const users = await client.query(
    "SELECT 1 FROM app_users WHERE owner_group_id = $1 LIMIT 1",
    [groupId]
  );
  if (users.rowCount) {
    return { success: false, message: "Delete or reassign all users in this Owner Group first." };
  }
  const plans = await client.query(
    `SELECT 1 FROM worship_group_plans WHERE group_id = $1
     AND (cardinality(current_week) > 0 OR future_weeks <> '{}'::jsonb)`,
    [groupId]
  );
  if (plans.rowCount) {
    return { success: false, message: "Delete all current and dated plans for this Owner Group first." };
  }
  await client.query("DELETE FROM owner_groups WHERE id = $1", [groupId]);
  return { success: true, message: `Owner Group "${group.name}" deleted.` };
}
