"use client";

import Link from "next/link";
import { Fragment, useEffect, useState, useTransition, type ReactNode } from "react";
import AuthGuard from "@/app/components/AuthGuard";
import {
  addUser,
  deleteUser,
  getManagedOwnerGroups,
  getManagedUsers,
  resetUserPassword,
  updateUserRole,
  updateViewerSongAccess,
} from "@/app/actions/userActions";
import { getUser, type AppUser } from "@/app/lib/auth";
import { getUserRoleLabel, type UserRole } from "@/app/lib/roles";

type UserSummary = {
  username: string;
  role: UserRole;
  ownerGroupId?: string;
  canEditSongs?: boolean;
};

type OwnerGroupSummary = {
  id: string;
  name: string;
};

export default function AdminUsersPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<UserRole>("viewer");
  const [selectedGroupId, setSelectedGroupId] = useState("");
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"success" | "error" | "">("");
  const [messageUser, setMessageUser] = useState<string | null>(null);
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [groups, setGroups] = useState<OwnerGroupSummary[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [passwordResets, setPasswordResets] = useState<Record<string, string>>(
    {}
  );
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);
  const [isPending, startTransition] = useTransition();
  const [expandedUsers, setExpandedUsers] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    const loadUsersAndGroups = async () => {
      try {
        const [managedUsers, ownerGroups] = await Promise.all([
          getManagedUsers(),
          getManagedOwnerGroups(),
        ]);
        const signedInUser = getUser();
        if (!active) {
          return;
        }
        setCurrentUser(signedInUser);
        setUsers(managedUsers);
        setGroups(ownerGroups);
        setSelectedGroupId(signedInUser?.ownerGroupId ?? "");
      } catch (error: unknown) {
        if (!active) {
          return;
        }
        setLoadFailed(true);
        setMessage(
          error instanceof Error
            ? error.message
            : "Unable to load users and Owner Groups."
        );
        setMessageType("error");
      } finally {
        if (active) setLoadingUsers(false);
      }
    };
    void loadUsersAndGroups();
    return () => {
      active = false;
    };
  }, []);

  const refreshUsers = async () => {
    const data = await getManagedUsers();
    setUsers(data);
  };

  const handleAddUser = () => {
    setMessage("");
    setMessageType("");
    setMessageUser(null);
    const assignedGroupId =
      role === "admin"
        ? undefined
        : currentUser?.role === "owner"
          ? currentUser.ownerGroupId
          : selectedGroupId;

    startTransition(async () => {
      const result = await addUser(username, password, role, assignedGroupId);

      setMessage(result.message);
      setMessageType(result.success ? "success" : "error");

      if (result.success) {
        setUsername("");
        setPassword("");
        setRole("viewer");
        setSelectedGroupId("");
        await refreshUsers();
      }
    });
  };

  const handleUpdateRole = (
    targetUsername: string,
    nextRole: UserRole,
    nextGroupId?: string
  ) => {
    setMessage("");
    setMessageUser(targetUsername);
    startTransition(async () => {
      const result = await updateUserRole(
        targetUsername,
        nextRole,
        nextGroupId
      );
      setMessage(result.message);
      setMessageType(result.success ? "success" : "error");
      if (result.success) {
        setMessageUser(null);
        await refreshUsers();
      }
    });
  };

  const handleResetPassword = (targetUsername: string) => {
    setMessage("");
    setMessageUser(targetUsername);
    const newPassword = passwordResets[targetUsername] ?? "";
    if (!newPassword.trim()) {
      setMessage("Enter a new password first.");
      setMessageType("error");
      return;
    }

    startTransition(async () => {
      const result = await resetUserPassword(targetUsername, newPassword);
      setMessage(result.message);
      setMessageType(result.success ? "success" : "error");
      if (result.success) {
        setPasswordResets((previous) => ({
          ...previous,
          [targetUsername]: "",
        }));
      }
    });
  };

  const handleSongAccess = (targetUsername: string, canEditSongs: boolean) => {
    setMessage("");
    setMessageUser(targetUsername);
    startTransition(async () => {
      const result = await updateViewerSongAccess(targetUsername, canEditSongs);
      setMessage(result.message);
      setMessageType(result.success ? "success" : "error");
      if (result.success) {
        setMessageUser(null);
        await refreshUsers();
      }
    });
  };

  const handleDeleteUser = (user: UserSummary) => {
    const ownerNotice = user.role === "owner"
      ? " The Owner Group and its plans will remain. Delete or reassign its Viewers first."
      : "";
    if (!window.confirm(`Delete ${user.role} account "${user.username}"?${ownerNotice}`)) {
      return;
    }
    setMessage("");
    setMessageUser(user.username);
    startTransition(async () => {
      const result = await deleteUser(user.username);
      setMessage(result.message);
      setMessageType(result.success ? "success" : "error");
      if (result.success) {
        setMessageUser(null);
        await refreshUsers();
      }
    });
  };

  const isAdmin = currentUser?.role === "admin";
  const isOwner = currentUser?.role === "owner";
  const groupsWithoutOwner = groups.filter(
    (group) =>
      !users.some(
        (user) =>
          user.role === "owner" && user.ownerGroupId === group.id
      )
  );
  const availableOwnerGroupIds = new Set(groupsWithoutOwner.map((group) => group.id));
  const ownerGroupIds = new Set(
    users.flatMap((user) => user.role === "owner" && user.ownerGroupId ? [user.ownerGroupId] : [])
  );
  const topLevelUsers = isAdmin
    ? users.filter((user) => user.role !== "viewer")
    : users;
  const unassignedViewers = isAdmin
    ? users.filter((user) =>
        user.role === "viewer" && (!user.ownerGroupId || !ownerGroupIds.has(user.ownerGroupId))
      )
    : [];

  const renderAccount = (user: UserSummary, index: number): ReactNode => {
    const groupName = groups.find((group) => group.id === user.ownerGroupId)?.name;
    const isCurrentAccount = user.username === currentUser?.username;
    const expanded = expandedUsers.includes(user.username);
    const canResetPassword =
      user.role === "viewer" || (isAdmin && user.role === "owner");
    const canDelete = user.role === "viewer" || (isAdmin && user.role === "owner");
    const viewers = isAdmin && user.role === "owner" && user.ownerGroupId
      ? users.filter((account) =>
          account.role === "viewer" && account.ownerGroupId === user.ownerGroupId
        )
      : [];

    return (
      <Fragment key={user.username}>
        <tr className={index % 2 === 0 ? "bg-white" : "bg-slate-50/80"}>
          <td className="px-3 py-3 align-top">
            <div className="break-all font-semibold text-slate-900">
              {user.username}
              {isCurrentAccount ? <span className="ml-1 text-xs font-normal text-slate-500">(you)</span> : null}
            </div>
            {isAdmin && user.role === "owner" ? (
              <div className="mt-1 text-xs text-slate-500">
                {viewers.length} Viewer{viewers.length === 1 ? "" : "s"}
              </div>
            ) : null}
          </td>
          <td className="px-3 py-3 align-top">
            <span className="rounded-full bg-blue-100 px-2 py-1 text-xs font-semibold text-blue-900">
              {getUserRoleLabel(user.role)}
            </span>
          </td>
          <td className="px-3 py-3 align-top text-sm text-slate-700">
            {groupName ?? "—"}
          </td>
          <td className="px-3 py-3 align-top">
            {user.role === "viewer" ? (
              <select
                value={user.canEditSongs ? "edit" : "view"}
                disabled={isPending}
                onChange={(event) =>
                  handleSongAccess(user.username, event.target.value === "edit")
                }
                className="w-40 max-w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"
                aria-label={`Song access for ${user.username}`}
              >
                <option value="view">View songs only</option>
                <option value="edit">Add and edit songs</option>
              </select>
            ) : <span className="text-sm text-slate-500">Full song access</span>}
          </td>
          <td className="whitespace-nowrap px-3 py-3 text-right align-top">
            <button
              type="button"
              onClick={() =>
                setExpandedUsers((current) =>
                  current.includes(user.username)
                    ? current.filter((username) => username !== user.username)
                    : [...current, user.username]
                )
              }
              className="text-sm font-semibold text-blue-800 underline"
              aria-expanded={expanded}
              aria-controls={`account-${encodeURIComponent(user.username)}`}
            >
              {expanded ? "Hide" : "Manage"}
            </button>
          </td>
        </tr>
        <tr id={`account-${encodeURIComponent(user.username)}`} hidden={!expanded}>
          <td colSpan={5} className="border-t border-slate-200 bg-slate-50 px-4 py-4">
            <div className="grid gap-4 md:grid-cols-2">
          {isAdmin && !isCurrentAccount ? (
            <div>
              <p className="text-sm font-semibold text-slate-800">Account settings</p>
              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                <label className="space-y-1 text-sm text-slate-600">
                  <span className="block">Role</span>
                  <select
                    value={user.role}
                    disabled={isPending}
                    onChange={(event) => {
                      const nextRole = event.target.value as UserRole;
                      const nextGroupId =
                        nextRole === "admin"
                          ? undefined
                          : user.ownerGroupId ?? (selectedGroupId || groups[0]?.id);
                      handleUpdateRole(user.username, nextRole, nextGroupId);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                    aria-label={`Role for ${user.username}`}
                  >
                    <option value="admin">Administrator</option>
                    <option value="owner">Owner</option>
                    <option value="viewer">Viewer</option>
                  </select>
                </label>
                {user.role !== "admin" ? (
                  <label className="space-y-1 text-sm text-slate-600">
                    <span className="block">Owner Group</span>
                    <select
                      value={user.ownerGroupId ?? ""}
                      disabled={isPending}
                      onChange={(event) => handleUpdateRole(user.username, user.role, event.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                      aria-label={`Owner Group for ${user.username}`}
                    >
                      {groups.map((group) => (
                        <option key={group.id} value={group.id}>{group.name}</option>
                      ))}
                    </select>
                  </label>
                ) : null}
              </div>
              <p className="mt-2 text-xs text-slate-500">Changes are saved automatically.</p>
            </div>
          ) : null}
          {canResetPassword ? (
            <div>
              <label className="block text-sm font-semibold text-slate-800">
                New password
                <input
                  type="password"
                  value={passwordResets[user.username] ?? ""}
                  onChange={(event) =>
                    setPasswordResets((previous) => ({
                      ...previous, [user.username]: event.target.value,
                    }))
                  }
                  placeholder="Enter a new password"
                  aria-label={`New password for ${user.username}`}
                  autoComplete="new-password"
                  className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-normal text-slate-900"
                />
              </label>
              <button
                type="button"
                disabled={isPending}
                onClick={() => handleResetPassword(user.username)}
                className="mt-3 rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
              >
                Reset password
              </button>
            </div>
          ) : null}
          {isCurrentAccount ? (
            <Link href="/reset-password" className="text-sm font-semibold text-blue-800 underline">
              Change your password
            </Link>
          ) : null}
          {canDelete ? (
            <div>
              <button
                type="button"
                disabled={isPending}
                onClick={() => handleDeleteUser(user)}
                className="rounded-lg border border-red-300 bg-white px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
                aria-label={`Delete ${user.role} ${user.username}`}
              >
                Delete {user.role === "owner" ? "Owner" : "Viewer"}
              </button>
            </div>
          ) : null}
          {message && messageUser === user.username ? (
            <p className={`text-sm ${messageType === "error" ? "text-red-700" : "text-green-700"}`} role="status">
              {message}
            </p>
          ) : null}
            </div>
            {isAdmin && user.role === "owner" ? (
              <section className="mt-4 border-t border-slate-200 pt-4">
                <h3 className="mb-2 text-sm font-semibold text-slate-800">
                  Viewers in {groupName ?? "this Owner Group"}
                </h3>
                {viewers.length ? (
                  <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                    <table className="w-full min-w-[700px] text-left text-sm">
                      {renderAccountTableHeader()}
                      <tbody>{viewers.map(renderAccount)}</tbody>
                    </table>
                  </div>
                ) : <p className="text-sm text-slate-600">No Viewers in this group.</p>}
              </section>
            ) : null}
          </td>
        </tr>
      </Fragment>
    );
  };

  const renderAccountTableHeader = () => (
    <thead className="bg-slate-100 text-xs uppercase tracking-wide text-slate-600">
      <tr>
        <th className="px-3 py-2">Account</th>
        <th className="px-3 py-2">Role</th>
        <th className="px-3 py-2">Owner Group</th>
        <th className="px-3 py-2">Song access</th>
        <th className="px-3 py-2 text-right">Actions</th>
      </tr>
    </thead>
  );

  return (
    <AuthGuard requiredRole={["admin", "owner"]}>
      <div className="space-y-6">
        <div className="rounded-2xl bg-white p-6 shadow">
          <h1 className="mb-2 text-2xl font-bold text-blue-900">
            {isAdmin ? "Manage Users" : "Manage Viewers"}
          </h1>
          <p className="mb-4 text-sm text-gray-600">
            {isAdmin
              ? "Create Admin, Owner, or Viewer accounts and assign each non-admin account to an Owner Group."
              : `Add, reset, or delete Viewer accounts for ${groups[0]?.name ?? "your Owner Group"}.`}
          </p>

          <div className="grid gap-4 md:grid-cols-2">
            <input
              type="text"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="Username"
              autoComplete="off"
              className="rounded border px-3 py-2"
            />
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Initial password"
              autoComplete="new-password"
              className="rounded border px-3 py-2"
            />
            {isAdmin ? (
              <>
                <select
                  value={role}
                  onChange={(event) => {
                    const nextRole = event.target.value as UserRole;
                    setRole(nextRole);
                    setSelectedGroupId("");
                  }}
                  className="rounded border px-3 py-2"
                >
                  <option value="viewer">Viewer</option>
                  <option value="owner">Owner</option>
                  <option value="admin">Administrator</option>
                </select>
                {role !== "admin" ? (
                  <div className="space-y-2">
                    <select
                      value={selectedGroupId}
                      onChange={(event) =>
                        setSelectedGroupId(event.target.value)
                      }
                      disabled={groups.length === 0}
                      className={`w-full rounded border px-3 py-2 ${
                        selectedGroupId ? "text-gray-900" : "text-gray-500"
                      }`}
                      aria-label="Assign account to Owner Group"
                    >
                      <option value="">Select an Owner Group</option>
                      {groups.map((group) => {
                        const ownerAssigned =
                          role === "owner" && !availableOwnerGroupIds.has(group.id);
                        return (
                          <option
                            key={group.id}
                            value={group.id}
                            disabled={ownerAssigned}
                            className={ownerAssigned ? "text-gray-400" : "text-gray-900"}
                          >
                            {group.name}{ownerAssigned ? " (Owner assigned)" : ""}
                          </option>
                        );
                      })}
                    </select>
                    {role === "owner" ? (
                      <p className="text-sm text-gray-600">
                        {groups.length > 0 && groupsWithoutOwner.length === 0
                          ? "All groups already have an Owner. "
                          : "Each group can have one Owner. "}
                        <Link
                          href="/admin/groups"
                          className="font-semibold text-blue-800 hover:underline"
                        >
                          Create another Owner Group
                        </Link>
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </>
            ) : null}
          </div>

          <button
            type="button"
            onClick={handleAddUser}
            disabled={
              isPending ||
              !currentUser ||
              (isAdmin && role !== "admin" && !selectedGroupId)
            }
            className="mt-4 rounded bg-blue-900 px-4 py-2 text-white hover:bg-blue-800 disabled:opacity-60"
          >
            {isPending ? "Saving..." : isOwner ? "Add Viewer" : "Add User"}
          </button>

          {message && !messageUser ? (
            <p
              className={`mt-4 text-sm ${
                messageType === "error" ? "text-red-600" : "text-green-600"
              }`}
              role="status"
            >
              {message}
            </p>
          ) : null}
        </div>

        <div className="rounded-2xl bg-white p-6 shadow">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-xl font-semibold text-blue-900">
                {isAdmin ? "All accounts" : "Your Viewers"}
              </h2>
              <p className="mt-1 text-sm text-gray-600">
                Select an account to manage its settings.
              </p>
            </div>
            {!loadingUsers && !loadFailed ? (
              <span className="text-sm text-gray-600">
                {users.length} account{users.length === 1 ? "" : "s"}
              </span>
            ) : null}
          </div>
          {loadingUsers ? (
            <p className="text-gray-600">Loading accounts...</p>
          ) : loadFailed ? (
            <p className="text-red-700">Unable to load accounts.</p>
          ) : users.length === 0 ? (
            <p className="text-gray-600">No matching users found.</p>
          ) : (
            <div className="space-y-5">
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full min-w-[760px] text-left text-sm">
                  {renderAccountTableHeader()}
                  <tbody>{topLevelUsers.map(renderAccount)}</tbody>
                </table>
              </div>
              {unassignedViewers.length ? (
                <section className="border-t border-slate-200 pt-4">
                  <h3 className="text-sm font-semibold text-slate-800">
                    Viewers without an Owner
                  </h3>
                  <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full min-w-[760px] text-left text-sm">
                      {renderAccountTableHeader()}
                      <tbody>{unassignedViewers.map(renderAccount)}</tbody>
                    </table>
                  </div>
                </section>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </AuthGuard>
  );
}
