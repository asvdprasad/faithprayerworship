export const PLAN_RETENTION_DAYS = 15;

export function getPlanExpiryCutoff(today: string): string {
  const date = new Date(`${today}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() - PLAN_RETENTION_DAYS);
  return date.toISOString().slice(0, 10);
}

export function comparePlanDatesNewestFirst([first]: [string, unknown], [second]: [string, unknown]) {
  return second.localeCompare(first);
}
