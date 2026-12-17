import Link from "next/link";
import GroupPlanCard from "@/app/components/GroupPlanCard";
import ExpiredPlanCleanup from "@/app/components/ExpiredPlanCleanup";
import PlanSongList from "@/app/components/PlanSongList";
import PlanRetentionNotice from "@/app/components/PlanRetentionNotice";
import { getAuthenticatedUser } from "@/app/lib/serverAuth";
import { getReadOnlyGroupAccess } from "@/app/lib/groupAccess";
import { readOwnerGroups } from "@/app/lib/ownerGroups";
import { getOwnerGroupPlan } from "@/app/lib/sharedWorshipPlans";
import { comparePlanDatesNewestFirst, getPlanExpiryCutoff } from "@/app/lib/worshipPlanDates";
import { getAllSongs } from "@/app/lib/worshipService";

function getTodayUtcDate() {
  const today = new Date();
  return new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
  )
    .toISOString()
    .slice(0, 10);
}

export default async function MultiWeekPlanPage() {
  const user = await getAuthenticatedUser();
  const readOnly = await getReadOnlyGroupAccess();
  if (!user && !readOnly) {
    return (
      <section className="rounded-2xl bg-white p-6 shadow">
        <h1 className="text-2xl font-bold text-blue-900">
          Future Worship Plans
        </h1>
        <p className="mt-2 text-gray-700">
          Owner Group plans are private. Sign in with an assigned account to
          view them.
        </p>
        <Link
          href="/login"
          className="mt-4 inline-block rounded-lg bg-blue-900 px-4 py-2 text-white"
        >
          Sign in
        </Link>
      </section>
    );
  }

  const allGroups = await readOwnerGroups();
  const groups =
    !readOnly && user?.role === "admin"
      ? allGroups
      : allGroups.filter((group) => group.id === (readOnly?.groupId ?? user?.ownerGroupId));
  const titles = new Map((await getAllSongs()).map((song) => [song.slug, song.title]));
  const today = getTodayUtcDate();
  const cutoff = getPlanExpiryCutoff(today);
  const groupPlans = await Promise.all(
    groups.map((group) => getOwnerGroupPlan(group.id))
  );

  return (
    <div className="space-y-6 rounded-2xl bg-white p-6 shadow">
      <header>
        <h1 className="text-2xl font-bold text-blue-900">
          Future Worship Plans
        </h1>
        <p className="mt-2 text-sm text-gray-600">
          {!readOnly && user?.role === "admin"
            ? "You can view every Owner Group's plans."
            : "You can view your Owner Group's plans."}
        </p>
        <PlanRetentionNotice />
      </header>

      {groups.length === 0 ? (
        <p className="text-gray-600">No Owner Group is assigned to this account.</p>
      ) : (
        groups.map((group, index) => {
          const futureWeeks = groupPlans[index].futureWeeks;
          const allEntries = Object.entries(futureWeeks);
          const planEntries = allEntries
            .filter(([date]) => date > cutoff)
            .sort(comparePlanDatesNewestFirst);
          const upcomingPlans = planEntries.filter(([date]) => date >= today);
          const pastPlans = readOnly ? [] : planEntries.filter(([date]) => date < today);

          const renderPlan = ([date, selectedSongs]: [string, string[]]) => (
            <section key={date} className="rounded border p-4">
              <h3 className="font-semibold text-blue-900">
                {new Date(`${date}T00:00:00.000Z`).toLocaleDateString("en-US", {
                  timeZone: "UTC",
                  dateStyle: "long",
                })}
              </h3>
              <PlanSongList
                className="mt-3"
                songs={selectedSongs.map((slug) => ({
                  slug,
                  title: titles.get(slug) ?? slug,
                  href: `/worship/${encodeURIComponent(slug)}`,
                }))}
              />
            </section>
          );

          return (
            <div key={group.id}>
              {allEntries.some(([date]) => date <= cutoff) ? (
                <ExpiredPlanCleanup groupId={group.id} />
              ) : null}
              <GroupPlanCard
                name={group.name}
                summary={`${upcomingPlans.length} upcoming ${upcomingPlans.length === 1 ? "plan" : "plans"}${pastPlans.length > 0 ? ` · ${pastPlans.length} past ${pastPlans.length === 1 ? "plan" : "plans"}` : ""}`}
                defaultOpen={groups.length === 1}
                index={index}
              >
                <div className="space-y-3">
                  <h3 className="font-semibold">Upcoming plans</h3>
                  {upcomingPlans.length > 0 ? (
                    upcomingPlans.map(renderPlan)
                  ) : (
                    <p className="text-gray-600">No upcoming plans yet.</p>
                  )}
                </div>
                {pastPlans.length > 0 ? (
                  <div className="space-y-3">
                    <h3 className="font-semibold">Past plans</h3>
                    {pastPlans.map(renderPlan)}
                  </div>
                ) : null}
              </GroupPlanCard>
            </div>
          );
        })
      )}
    </div>
  );
}
