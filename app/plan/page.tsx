import Link from "next/link";
import GroupPlanCard from "@/app/components/GroupPlanCard";
import { getAuthenticatedUser } from "@/app/lib/serverAuth";
import { readOwnerGroups } from "@/app/lib/ownerGroups";
import { getOwnerGroupPlan } from "@/app/lib/sharedWorshipPlans";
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
  if (!user) {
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
    user.role === "admin"
      ? allGroups
      : allGroups.filter((group) => group.id === user.ownerGroupId);
  const titles = new Map((await getAllSongs()).map((song) => [song.slug, song.title]));
  const today = getTodayUtcDate();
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
          {user.role === "admin"
            ? "You can view every Owner Group's plans."
            : "You can view your Owner Group's plans."}
        </p>
      </header>

      {groups.length === 0 ? (
        <p className="text-gray-600">No Owner Group is assigned to this account.</p>
      ) : (
        groups.map((group, index) => {
          const futureWeeks = groupPlans[index].futureWeeks;
          const planEntries = Object.entries(futureWeeks).sort(([first], [second]) =>
            first.localeCompare(second)
          );
          const upcomingPlans = planEntries.filter(([date]) => date >= today);
          const pastPlans = planEntries.filter(([date]) => date < today);

          const renderPlan = ([date, selectedSongs]: [string, string[]]) => (
            <section key={date} className="rounded border p-4">
              <h3 className="font-semibold text-blue-900">
                {new Date(`${date}T00:00:00.000Z`).toLocaleDateString("en-US", {
                  timeZone: "UTC",
                  dateStyle: "long",
                })}
              </h3>
              <ul className="mt-3 space-y-2 text-gray-700">
                {selectedSongs.map((slug) => (
                  <li key={slug}>
                    <Link
                      href={`/worship/${encodeURIComponent(slug)}`}
                      className="text-blue-700 hover:underline"
                    >
                      {titles.get(slug) ?? slug}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );

          return (
            <GroupPlanCard
              key={group.id}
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
          );
        })
      )}
    </div>
  );
}
