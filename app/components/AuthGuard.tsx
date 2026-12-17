"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { getUser, getUserSnapshot, subscribeToUser, type UserRole } from "@/app/lib/auth";

type AuthGuardProps = {
  children: React.ReactNode;
  requiredRole?: UserRole | UserRole[];
};

export default function AuthGuard({
  children,
  requiredRole,
}: AuthGuardProps) {
  const userSnapshot = useSyncExternalStore(
    subscribeToUser,
    getUserSnapshot,
    () => undefined
  );
  if (userSnapshot === undefined) {
    return <div className="rounded-xl bg-white p-4 shadow">Loading...</div>;
  }

  const user = userSnapshot ? getUser() : null;
  if (!user) {
    return (
      <div className="rounded-2xl bg-white p-6 shadow">
        <h1 className="text-2xl font-bold text-red-700">Access Denied</h1>
        <p className="mt-2 text-gray-700">Please log in first.</p>
        <Link
          href="/login"
          className="mt-4 inline-block rounded-lg bg-blue-600 px-4 py-2 text-white"
        >
          Go to Login
        </Link>
      </div>
    );
  }

  const allowedRoles = Array.isArray(requiredRole)
    ? requiredRole
    : requiredRole
      ? [requiredRole]
      : [];

  if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    return (
      <div className="rounded-2xl bg-white p-6 shadow">
        <h1 className="text-2xl font-bold text-red-700">Access Denied</h1>
        <p className="mt-2 text-gray-700">
          You do not have permission to view this page.
        </p>
      </div>
    );
  }

  return <>{children}</>;
}