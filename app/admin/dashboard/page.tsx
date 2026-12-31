"use client";

import AuthGuard from "@/app/components/AuthGuard";
import AccountOverview from "@/app/admin/dashboard/AccountOverview";
import MessageSettings from "@/app/admin/dashboard/MessageSettings";
import Link from "next/link";

export default function AdminDashboardPage() {
  return (
    <AuthGuard requiredRole="admin">
      <div className="space-y-8">
        <section className="rounded-3xl border border-[#e5e3d9] bg-white p-6 shadow-sm sm:p-8">
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#66806e]">
            Workspace
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-[#243d33]">
            Admin dashboard
          </h1>
          <p className="mt-3 max-w-2xl leading-7 text-[#68756d]">
            Manage worship selections, keep future plans organized, and update
            the song library and user access.
          </p>
        </section>

        <AccountOverview />

        <MessageSettings />

        <section aria-labelledby="admin-actions-heading">
          <div className="mb-4">
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#66806e]">
              Quick actions
            </p>
            <h2
              id="admin-actions-heading"
              className="mt-1 text-2xl font-bold tracking-tight text-[#243d33]"
            >
              What needs your attention?
            </h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Link
              href="/admin/current-week"
              className="group rounded-2xl border border-[#e5e3d9] bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-[#cbd8cb] hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315d4d]"
            >
              <span className="text-sm font-semibold text-[#9a7941]">
                Worship planning
              </span>
              <h3 className="mt-2 text-lg font-bold text-[#315d4d]">
                Current week
              </h3>
              <p className="mt-2 text-sm leading-6 text-[#68756d]">
                Review or clear the songs selected for this week.
              </p>
              <span className="mt-4 inline-block text-sm font-semibold text-[#315d4d] group-hover:underline">
                Manage this week
              </span>
            </Link>

            <Link
              href="/admin/plan"
              className="group rounded-2xl border border-[#e5e3d9] bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-[#cbd8cb] hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315d4d]"
            >
              <span className="text-sm font-semibold text-[#9a7941]">
                Look ahead
              </span>
              <h3 className="mt-2 text-lg font-bold text-[#315d4d]">
                Future Worship Plans
              </h3>
              <p className="mt-2 text-sm leading-6 text-[#68756d]">
                Review upcoming worship dates and their selected songs.
              </p>
              <span className="mt-4 inline-block text-sm font-semibold text-[#315d4d] group-hover:underline">
                Manage future plans
              </span>
            </Link>

            <Link
              href="/worship/add-song"
              className="group rounded-2xl border border-[#e5e3d9] bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-[#cbd8cb] hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315d4d]"
            >
              <span className="text-sm font-semibold text-[#9a7941]">
                Song library
              </span>
              <h3 className="mt-2 text-lg font-bold text-[#315d4d]">
                Add a worship song
              </h3>
              <p className="mt-2 text-sm leading-6 text-[#68756d]">
                Add a song and its lyrics to the shared library.
              </p>
              <span className="mt-4 inline-block text-sm font-semibold text-[#315d4d] group-hover:underline">
                Add a song
              </span>
            </Link>

            <Link
              href="/admin/users"
              className="group rounded-2xl border border-[#e5e3d9] bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-[#cbd8cb] hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315d4d]"
            >
              <span className="text-sm font-semibold text-[#9a7941]">
                People
              </span>
              <h3 className="mt-2 text-lg font-bold text-[#315d4d]">
                Manage users
              </h3>
              <p className="mt-2 text-sm leading-6 text-[#68756d]">
                Review existing accounts or add a new user.
              </p>
              <span className="mt-4 inline-block text-sm font-semibold text-[#315d4d] group-hover:underline">
                Open user management
              </span>
            </Link>
          </div>
        </section>
      </div>
    </AuthGuard>
  );
}
