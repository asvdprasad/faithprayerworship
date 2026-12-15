"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getAllUsers, getManagedOwnerGroups } from "@/app/actions/userActions";
import { summarizeAccounts } from "@/app/lib/accountOverview";

type Overview = ReturnType<typeof summarizeAccounts>;

export default function AccountOverview() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    async function loadOverview() {
      try {
        const [groups, accounts] = await Promise.all([
          getManagedOwnerGroups(),
          getAllUsers(),
        ]);
        if (active) setOverview(summarizeAccounts(groups, accounts));
      } catch (cause: unknown) {
        console.error("Unable to load account overview:", cause);
        if (active) setError(true);
      }
    }
    void loadOverview();
    return () => {
      active = false;
    };
  }, [attempt]);

  const stats = overview
    ? [
        { label: "Owner Groups", value: overview.groups.length },
        { label: "Total accounts", value: overview.totalAccounts },
        { label: "Administrators", value: overview.roleCounts.admin },
        { label: "Owners", value: overview.roleCounts.owner },
        { label: "Viewers", value: overview.roleCounts.viewer },
      ]
    : [];

  return (
    <section aria-labelledby="account-overview-heading" className="space-y-4">
      <div>
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#66806e]">
          People and groups
        </p>
        <h2 id="account-overview-heading" className="mt-1 text-2xl font-bold tracking-tight text-[#243d33]">
          Account overview
        </h2>
      </div>
      {error ? (
        <div role="alert" className="rounded-2xl border border-red-200 bg-white p-5 text-sm text-red-700">
          <p>Unable to load the account overview. Please try again.</p>
          <button
            type="button"
            className="mt-2 font-semibold underline"
            onClick={() => {
              setError(false);
              setAttempt((value) => value + 1);
            }}
          >
            Retry
          </button>
        </div>
      ) : !overview ? (
        <p role="status" className="rounded-2xl bg-white p-5 text-sm text-[#68756d] shadow-sm">
          Loading account overview...
        </p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
            {stats.map((stat) => (
              <div key={stat.label} className="flex min-w-0 flex-col rounded-2xl border border-[#e5e3d9] bg-white p-4 shadow-sm">
                <p className="text-sm font-medium text-[#68756d]">{stat.label}</p>
                <p className="mt-auto pt-1 text-2xl font-bold tabular-nums text-[#315d4d]">{stat.value}</p>
              </div>
            ))}
          </div>
          <div className="rounded-2xl border border-[#e5e3d9] bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 id="group-account-counts" className="text-lg font-bold text-[#243d33]">
                Accounts by Owner Group
              </h3>
              <Link href="/admin/groups" className="text-sm font-semibold text-[#315d4d] underline">
                Manage groups
              </Link>
            </div>
            <p className="mt-1 text-sm text-[#68756d]">
              Group totals include Owners and Viewers. Administrators are not assigned to a group.
            </p>
            {overview.groups.length > 5 ? (
              <p className="mt-1 text-xs text-[#68756d]">
                Scroll to see all {overview.groups.length} groups.
              </p>
            ) : null}
            {overview.groups.length === 0 ? (
              <p className="mt-4 text-sm text-[#68756d]">No Owner Groups exist yet.</p>
            ) : (
              <div
                role="region"
                aria-labelledby="group-account-counts"
                tabIndex={0}
                className={`mt-4 overflow-auto rounded-xl border border-[#e5e7df] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426f5c] ${
                  overview.groups.length > 5 ? "max-h-[17rem]" : ""
                }`}
              >
                <table aria-labelledby="group-account-counts" className="w-full min-w-[400px] text-left text-sm">
                  <thead className="sticky top-0 z-10 bg-[#f5f7f3] text-[#526b5c]">
                    <tr>
                      <th scope="col" className="px-4 py-3 font-semibold">Owner Group</th>
                      <th scope="col" className="px-4 py-3 text-right font-semibold">Owners</th>
                      <th scope="col" className="px-4 py-3 text-right font-semibold">Viewers</th>
                      <th scope="col" className="px-4 py-3 text-right font-semibold">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e5e7df]">
                    {overview.groups.map((group) => (
                      <tr key={group.id} className="even:bg-[#fafbf8]">
                        <th scope="row" className="break-words px-4 py-3 font-semibold text-[#315d4d]">
                          {group.name}
                        </th>
                        <td className="px-4 py-3 text-right text-[#526b5c]">{group.owners}</td>
                        <td className="px-4 py-3 text-right text-[#526b5c]">{group.viewers}</td>
                        <td className="px-4 py-3 text-right font-semibold text-[#243d33]">
                          {group.owners + group.viewers}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
