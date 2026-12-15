import type { UserRole } from "./roles";

type Group = { id: string; name: string };
type Account = { role: UserRole; ownerGroupId?: string };

export function summarizeAccounts(groups: Group[], accounts: Account[]) {
  const roleCounts: Record<UserRole, number> = { admin: 0, owner: 0, viewer: 0 };
  const groupCounts = groups.map((group) => ({
    ...group,
    owners: 0,
    viewers: 0,
  }));
  const groupById = new Map(groupCounts.map((group) => [group.id, group]));

  for (const account of accounts) {
    roleCounts[account.role]++;
    const group = account.ownerGroupId
      ? groupById.get(account.ownerGroupId)
      : undefined;
    if (group && account.role === "owner") group.owners++;
    if (group && account.role === "viewer") group.viewers++;
  }

  return { totalAccounts: accounts.length, roleCounts, groups: groupCounts };
}
