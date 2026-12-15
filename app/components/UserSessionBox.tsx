"use client";

import { useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { logoutUser as clearServerSession } from "@/app/actions/userActions";
import { getUser, logoutUser as clearLocalUser } from "@/app/lib/auth";
import { getUserRoleLabel } from "@/app/lib/roles";

const STORAGE_KEY = "fpw_user";

function subscribeToUser(callback: () => void) {
  window.addEventListener("auth-changed", callback);
  window.addEventListener("storage", callback);

  return () => {
    window.removeEventListener("auth-changed", callback);
    window.removeEventListener("storage", callback);
  };
}

function getUserSnapshot() {
  return window.localStorage.getItem(STORAGE_KEY);
}

export default function UserSessionBox() {
  const router = useRouter();
  const userSnapshot = useSyncExternalStore(
    subscribeToUser,
    getUserSnapshot,
    () => null
  );
  const user = userSnapshot ? getUser() : null;

  async function handleLogout() {
    await clearServerSession();
    clearLocalUser();
    router.push("/login");
  }

  if (!user) {
    return (
      <Link
        href="/login"
        className="inline-flex min-h-10 shrink-0 items-center justify-center whitespace-nowrap rounded-xl bg-[#315d4d] px-3 py-2 text-sm font-semibold text-white transition hover:bg-[#254c3e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315d4d]"
      >
        Sign in
      </Link>
    );
  }

  return (
    <div className="flex items-center gap-2 rounded-xl border border-[#e2e5dc] bg-white px-2 py-1.5 text-sm text-[#40544a] sm:gap-3 sm:px-3">
      <Link
        href={user.role === "admin" ? "/admin/dashboard" : "/dashboard"}
        className="max-w-28 truncate font-medium hover:text-[#315d4d] sm:max-w-40"
      >
        {user.username} ({getUserRoleLabel(user.role)})
      </Link>
      <button
        onClick={handleLogout}
        className="shrink-0 whitespace-nowrap rounded-lg px-2 py-1.5 font-medium text-[#68756d] transition hover:bg-[#f1f5ef] hover:text-[#315d4d]"
      >
        Sign out
      </button>
    </div>
  );
}