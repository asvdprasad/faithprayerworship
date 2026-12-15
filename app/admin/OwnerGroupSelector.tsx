"use client";

import { useRouter } from "next/navigation";
import type { OwnerGroup } from "@/app/lib/ownerGroups";

type Props = {
  groups: OwnerGroup[];
  selectedGroupId: string;
  selectedLanguageId: string;
  path: "/admin/current-week" | "/admin/plan";
};

export default function OwnerGroupSelector({
  groups,
  selectedGroupId,
  selectedLanguageId,
  path,
}: Props) {
  const router = useRouter();

  return (
    <div className="rounded-2xl bg-white p-4 shadow sm:p-5">
      <label
        htmlFor="plan-owner-group"
        className="mb-2 block text-sm font-semibold text-blue-900"
      >
        Owner Group
      </label>
      <select
        id="plan-owner-group"
        value={selectedGroupId}
        onChange={(event) => {
          const query = new URLSearchParams({
            group: event.target.value,
            language: selectedLanguageId,
          });
          router.push(`${path}?${query}`);
        }}
        className="min-h-11 w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-blue-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-200 sm:max-w-md"
      >
        {groups.map((group) => (
          <option key={group.id} value={group.id}>
            {group.name}
          </option>
        ))}
      </select>
    </div>
  );
}
