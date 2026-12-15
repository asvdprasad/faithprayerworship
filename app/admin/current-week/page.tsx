import { redirect } from "next/navigation";
import OwnerGroupSelector from "@/app/admin/OwnerGroupSelector";
import PlanNavigation from "@/app/admin/PlanNavigation";
import { getAllSongs } from "@/app/lib/worshipService";
import { getAuthenticatedUser } from "@/app/lib/serverAuth";
import { readOwnerGroups } from "@/app/lib/ownerGroups";
import { getOwnerGroupPlan } from "@/app/lib/sharedWorshipPlans";
import { readWorshipSongLanguageConfig } from "@/app/lib/worshipSongLanguages";
import WorshipSongsSelector from "@/app/worship/WorshipSongsSelector";

type AdminCurrentWeekPageProps = {
  searchParams: Promise<{
    language?: string | string[];
    group?: string | string[];
  }>;
};

function firstValue(value?: string | string[]) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function AdminCurrentWeekPage({
  searchParams,
}: AdminCurrentWeekPageProps) {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login");
  }
  if (user.role === "viewer") {
    redirect("/worship/current-week");
  }

  const query = await searchParams;
  const groups = await readOwnerGroups();
  const requestedGroupId = firstValue(query.group);
  const selectedGroup =
    user.role === "admin"
      ? groups.find((group) => group.id === requestedGroupId) ?? groups[0]
      : groups.find((group) => group.id === user.ownerGroupId);

  if (!selectedGroup) {
    return (
      <p className="rounded-2xl bg-white p-6 text-gray-700 shadow">
        No Owner Group is available yet.
      </p>
    );
  }

  const languageConfig = await readWorshipSongLanguageConfig();
  const languageById = new Set(
    languageConfig.languages.map((language) => language.id)
  );
  const fallbackLanguageId = languageById.has(
    languageConfig.defaultLanguageId
  )
    ? languageConfig.defaultLanguageId
    : languageConfig.languages[0]?.id;
  const requestedLanguageId = firstValue(query.language);
  const selectedLanguageId =
    requestedLanguageId === "all"
      ? "all"
      : requestedLanguageId && languageById.has(requestedLanguageId)
        ? requestedLanguageId
        : fallbackLanguageId ?? "all";
  const groupPlan = await getOwnerGroupPlan(selectedGroup.id);

  return (
    <div className="space-y-4">
      <header className="rounded-2xl bg-white p-6 shadow">
        <h1 className="text-2xl font-bold text-blue-900">
          {user.role === "admin"
            ? "Manage Worship Plans"
            : `Manage ${selectedGroup.name} Worship Plans`}
        </h1>
        <p className="mt-2 text-sm text-gray-600">
          {user.role === "admin"
            ? "Choose an Owner Group to add or delete its current-week plan."
            : "Add songs to your group's private current-week plan."}
        </p>
      </header>

      <PlanNavigation
        activePlan="current"
        groupId={selectedGroup.id}
        languageId={selectedLanguageId}
      />

      {user.role === "admin" ? (
        <OwnerGroupSelector
          groups={groups}
          selectedGroupId={selectedGroup.id}
          selectedLanguageId={selectedLanguageId}
          path="/admin/current-week"
        />
      ) : null}

      <WorshipSongsSelector
        songs={await getAllSongs()}
        languages={languageConfig.languages}
        selectedLanguageId={selectedLanguageId}
        mode="manage-current"
        groupId={selectedGroup.id}
        groupName={selectedGroup.name}
        isAdmin={user.role === "admin"}
        currentWeekSongs={groupPlan.currentWeek}
      />
    </div>
  );
}
