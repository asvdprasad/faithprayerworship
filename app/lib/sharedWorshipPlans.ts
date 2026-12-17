import "server-only";

import type { PoolClient } from "pg";
import { getDatabase } from "@/app/lib/db";
import { getPlanExpiryCutoff } from "@/app/lib/worshipPlanDates";
import {
  appendCurrentWeek,
  appendFutureWeek,
  clearCurrentWeekPlan,
  clearFutureWeek,
  deleteExpiredFuturePlans,
  readAllGroupPlans,
  readGroupPlan,
} from "@/app/lib/worshipPlanStore";
import type { OwnerGroupPlan } from "@/app/lib/worshipPlanStore";

export { isValidPlanDate } from "@/app/lib/worshipPlanStore";
export type { OwnerGroupPlan } from "@/app/lib/worshipPlanStore";

export type AllOwnerGroupPlans = {
  groups: Record<string, OwnerGroupPlan>;
};

async function withClient<T>(action: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getDatabase().connect();
  try {
    return await action(client);
  } finally {
    client.release();
  }
}

async function withTransaction<T>(action: (client: PoolClient) => Promise<T>): Promise<T> {
  return withClient(async (client) => {
    await client.query("BEGIN");
    try {
      const result = await action(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  });
}

export async function getOwnerGroupPlan(groupId: string): Promise<OwnerGroupPlan> {
  return withClient((client) => readGroupPlan(client, groupId));
}

export async function getAllOwnerGroupPlans(): Promise<AllOwnerGroupPlans> {
  return withClient(readAllGroupPlans);
}

export async function deleteOwnerGroupExpiredPlans(groupId: string): Promise<void> {
  const today = new Date().toISOString().slice(0, 10);
  await withTransaction((client) => deleteExpiredFuturePlans(client, groupId, getPlanExpiryCutoff(today)));
}

export async function appendOwnerGroupCurrentWeek(groupId: string, songs: string[]): Promise<void> {
  await withTransaction((client) => appendCurrentWeek(client, groupId, songs));
}

export async function clearOwnerGroupCurrentWeek(groupId: string): Promise<void> {
  await withTransaction((client) => clearCurrentWeekPlan(client, groupId));
}

export async function appendOwnerGroupFutureWeek(groupId: string, date: string, songs: string[]) {
  const today = new Date().toISOString().slice(0, 10);
  return withTransaction((client) => appendFutureWeek(client, groupId, date, songs, today));
}

export async function clearOwnerGroupFutureWeek(groupId: string, date: string) {
  return withTransaction((client) => clearFutureWeek(client, groupId, date));
}
