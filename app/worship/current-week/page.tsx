import Link from "next/link";
import GroupPlanCard from "@/app/components/GroupPlanCard";
import PlanSongList from "@/app/components/PlanSongList";
import { getAuthenticatedUser } from "@/app/lib/serverAuth";
import { getReadOnlyGroupAccess } from "@/app/lib/groupAccess";
import { readOwnerGroups } from "@/app/lib/ownerGroups";
import { getOwnerGroupPlan } from "@/app/lib/sharedWorshipPlans";
import { getAllSongs } from "@/app/lib/worshipService";

export default async function CurrentWeekPage() {
  const user = await getAuthenticatedUser();
  const readOnly = await getReadOnlyGroupAccess();
  if (!user && !readOnly) {
    return (
      <section className="rounded-2xl bg-white p-6 shadow">
        <h1 className="mb-2 text-2xl font-bold">Current Week Worship Plans</h1>
        <p className="text-gray-700">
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
  const songs = await getAllSongs();
  const titles = new Map(songs.map((song) => [song.slug, song.title]));
  const groupPlans = await Promise.all(
    groups.map((group) => getOwnerGroupPlan(group.id))
  );

  return (
    <div className="space-y-5">
      <header className="rounded-2xl bg-white p-6 shadow">
        <h1 className="text-2xl font-bold">Current Week Worship Plans</h1>
        <p className="mt-2 text-sm text-gray-600">
          {!readOnly && user?.role === "admin"
            ? "You can view every Owner Group's plan."
            : "You can view your Owner Group's plan."}
        </p>
      </header>

      {groups.length === 0 ? (
        <p className="rounded-2xl bg-white p-6 text-gray-600 shadow">
          No Owner Group is assigned to this account.
        </p>
      ) : (
        groups.map((group, index) => {
          const currentWeek = groupPlans[index].currentWeek;
          return (
            <GroupPlanCard
              key={group.id}
              name={group.name}
              summary={`${currentWeek.length} ${currentWeek.length === 1 ? "song" : "songs"}`}
              defaultOpen={groups.length === 1}
              index={index}
            >
              {currentWeek.length === 0 ? (
                <p className="text-gray-500">
                  No songs are selected for this week.
                </p>
              ) : (
                <PlanSongList
                  songs={currentWeek.map((slug) => ({
                    slug,
                    title: titles.get(slug) ?? slug,
                    href: `/worship/current-week/${encodeURIComponent(slug)}?group=${encodeURIComponent(group.id)}`,
                  }))}
                />
              )}
            </GroupPlanCard>
          );
        })
      )}
    </div>
  );
}
