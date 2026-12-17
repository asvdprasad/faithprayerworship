import type { PoolClient } from "pg";

export type OwnerGroupPlan = {
  currentWeek: string[];
  futureWeeks: Record<string, string[]>;
};

type PlanRow = {
  current_week: string[] | null;
  future_weeks: unknown;
};

const MAX_FUTURE_DATES = 3;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeSongList(value: unknown, label: string): string[] {
  if (!Array.isArray(value) || !value.every(
    (song) => typeof song === "string" && song.trim().length > 0
  )) {
    throw new Error(`The worship plan has an invalid ${label} list.`);
  }
  return [...new Set(value.map((song: string) => song.trim()))];
}

export function isValidPlanDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

function normalizePlan(row: PlanRow): OwnerGroupPlan {
  if (row.current_week === null && row.future_weeks === null) {
    return { currentWeek: [], futureWeeks: {} };
  }
  if (!isRecord(row.future_weeks)) {
    throw new Error("The worship plan has invalid future dates.");
  }
  const futureWeeks: Record<string, string[]> = {};
  for (const [date, songs] of Object.entries(row.future_weeks)) {
    if (!isValidPlanDate(date)) {
      throw new Error(`The worship plan contains an invalid date: ${date}.`);
    }
    futureWeeks[date] = normalizeSongList(songs, `future plan for ${date}`);
  }
  return { currentWeek: normalizeSongList(row.current_week, "current week"), futureWeeks };
}

export async function readGroupPlan(client: PoolClient, groupId: string): Promise<OwnerGroupPlan> {
  const result = await client.query<PlanRow>(
    `SELECT p.current_week, p.future_weeks
     FROM owner_groups g LEFT JOIN worship_group_plans p ON p.group_id = g.id
     WHERE g.id = $1`,
    [groupId]
  );
  if (!result.rowCount) throw new Error("The selected Owner Group does not exist.");
  return normalizePlan(result.rows[0]);
}

export async function readAllGroupPlans(client: PoolClient) {
  const result = await client.query<PlanRow & { group_id: string }>(
    `SELECT g.id AS group_id, p.current_week, p.future_weeks
     FROM owner_groups g LEFT JOIN worship_group_plans p ON p.group_id = g.id`
  );
  const groups: Record<string, OwnerGroupPlan> = {};
  for (const row of result.rows) groups[row.group_id] = normalizePlan(row);
  return { groups };
}

async function lockGroupPlan(client: PoolClient, groupId: string) {
  const group = await client.query("SELECT id FROM owner_groups WHERE id = $1 FOR UPDATE", [groupId]);
  if (!group.rowCount) throw new Error("The selected Owner Group does not exist.");
  return readGroupPlan(client, groupId);
}

async function writeGroupPlan(client: PoolClient, groupId: string, plan: OwnerGroupPlan) {
  await client.query(
    `INSERT INTO worship_group_plans (group_id, current_week, future_weeks)
     VALUES ($1, $2, $3::jsonb)
     ON CONFLICT (group_id) DO UPDATE SET
       current_week = EXCLUDED.current_week, future_weeks = EXCLUDED.future_weeks`,
    [groupId, plan.currentWeek, JSON.stringify(plan.futureWeeks)]
  );
}

export async function deleteExpiredFuturePlans(client: PoolClient, groupId: string, cutoff: string) {
  const plan = await lockGroupPlan(client, groupId);
  const expiredDates = Object.keys(plan.futureWeeks).filter((date) => date <= cutoff);
  if (expiredDates.length === 0) return;
  for (const date of expiredDates) delete plan.futureWeeks[date];
  await writeGroupPlan(client, groupId, plan);
}

export async function appendCurrentWeek(client: PoolClient, groupId: string, songs: string[]) {
  const plan = await lockGroupPlan(client, groupId);
  plan.currentWeek = [...new Set([...plan.currentWeek, ...songs])];
  await writeGroupPlan(client, groupId, plan);
}

export async function clearCurrentWeekPlan(client: PoolClient, groupId: string) {
  const plan = await lockGroupPlan(client, groupId);
  plan.currentWeek = [];
  await writeGroupPlan(client, groupId, plan);
}

export async function appendFutureWeek(
  client: PoolClient, groupId: string, date: string, songs: string[], today: string
) {
  if (!isValidPlanDate(date)) return { success: false, message: "Please select a valid date." };
  if (date < today) return { success: false, message: "Please select today or a future date." };
  const plan = await lockGroupPlan(client, groupId);
  const count = Object.keys(plan.futureWeeks).filter((planDate) => planDate >= today).length;
  if (!plan.futureWeeks[date] && count >= MAX_FUTURE_DATES) {
    return { success: false, message: `You can plan a maximum of ${MAX_FUTURE_DATES} future dates.` };
  }
  plan.futureWeeks[date] = [...new Set([...(plan.futureWeeks[date] ?? []), ...songs])];
  await writeGroupPlan(client, groupId, plan);
  return { success: true, message: "Songs added to the Owner Group's future plan." };
}

export async function clearFutureWeek(client: PoolClient, groupId: string, date: string) {
  if (!isValidPlanDate(date)) return { success: false, message: "Please select a valid date." };
  const plan = await lockGroupPlan(client, groupId);
  if (!plan.futureWeeks[date]) return { success: false, message: "No plan exists for that date." };
  delete plan.futureWeeks[date];
  await writeGroupPlan(client, groupId, plan);
  return { success: true, message: "Future plan deleted." };
}
