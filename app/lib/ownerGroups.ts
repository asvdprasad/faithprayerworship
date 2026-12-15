import "server-only";

import { getDatabase } from "./db";
import { deleteManagedGroup, renameManagedGroup } from "./ownerGroupManagementStore";
import { withUserManagementTransaction } from "./userManagementStore";

export const INITIAL_OWNER_GROUP_ID = "main-worship-team";

export type OwnerGroup = {
  id: string;
  name: string;
};

type OwnerGroupRow = {
  id: string;
  name: string;
};

export async function readOwnerGroups(): Promise<OwnerGroup[]> {
  const result = await getDatabase().query<OwnerGroupRow>(
    "SELECT id, name FROM owner_groups ORDER BY name, id"
  );
  return result.rows;
}

export async function getOwnerGroupById(
  groupId: string
): Promise<OwnerGroup | null> {
  const result = await getDatabase().query<OwnerGroupRow>(
    "SELECT id, name FROM owner_groups WHERE id = $1",
    [groupId]
  );
  return result.rows[0] ?? null;
}

export async function insertOwnerGroup(group: OwnerGroup): Promise<void> {
  await getDatabase().query(
    "INSERT INTO owner_groups (id, name) VALUES ($1, $2)",
    [group.id, group.name]
  );
}

export async function renameStoredOwnerGroup(actor: string, groupId: string, name: string) {
  return withUserManagementTransaction(
    getDatabase(),
    (client) => renameManagedGroup(client, actor, groupId, name)
  );
}

export async function deleteStoredOwnerGroup(actor: string, groupId: string) {
  return withUserManagementTransaction(
    getDatabase(),
    (client) => deleteManagedGroup(client, actor, groupId)
  );
}

export function createOwnerGroupId(name: string, groups: OwnerGroup[]) {
  const baseId = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  if (!baseId) {
    return null;
  }

  const existingIds = new Set(groups.map((group) => group.id));
  let groupId = baseId;
  let suffix = 2;
  while (existingIds.has(groupId)) {
    groupId = `${baseId}-${suffix}`;
    suffix += 1;
  }

  return groupId;
}
