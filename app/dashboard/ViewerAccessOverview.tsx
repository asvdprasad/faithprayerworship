"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getViewerAccessOverview } from "@/app/actions/userActions";

type Overview = Awaited<ReturnType<typeof getViewerAccessOverview>>;

export default function ViewerAccessOverview() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    getViewerAccessOverview()
      .then((result) => {
        if (active) {
          setOverview(result);
        }
      })
      .catch((cause: unknown) => {
        console.error("Unable to load Viewer access overview:", cause);
        if (active) {
          setError(true);
        }
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  const stats = overview
    ? [
        { label: "Total Viewers", value: overview.total },
        { label: "View only", value: overview.viewOnly },
        { label: "Add and Edit Songs", value: overview.canEditSongs },
      ]
    : [];

  return (
    <section
      aria-labelledby="viewer-access-overview-heading"
      className="rounded-2xl border border-[#e5e3d9] bg-white p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.14em] text-[#66806e]">
            Prayer Group
          </p>
          <h2
            id="viewer-access-overview-heading"
            className="mt-1 text-xl font-bold text-[#243d33]"
          >
            Viewer access overview
          </h2>
          <p className="mt-1 text-sm text-[#68756d]">
            Viewers assigned to your Prayer Group and their song permissions.
          </p>
        </div>
        <Link
          href="/admin/users"
          className="text-sm font-semibold text-[#315d4d] underline"
        >
          Manage Viewers
        </Link>
      </div>

      {error ? (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          <p>Unable to load the Viewer access overview.</p>
          <button
            type="button"
            className="mt-1 font-semibold underline"
            onClick={() => {
              setError(false);
              setAttempt((value) => value + 1);
            }}
          >
            Retry
          </button>
        </div>
      ) : !overview ? (
        <p role="status" className="mt-4 text-sm text-[#68756d]">
          Loading Viewer access...
        </p>
      ) : (
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {stats.map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl border border-[#dce9df] bg-[#f5faf6] p-4"
            >
              <p className="text-sm font-medium text-[#526b5c]">{stat.label}</p>
              <p className="mt-1 text-3xl font-bold tabular-nums text-[#315d4d]">
                {stat.value}
              </p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
