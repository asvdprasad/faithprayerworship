"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import AuthGuard from "@/app/components/AuthGuard";
import {
  createOwnerGroup,
  deleteOwnerGroup,
  getAllUsers,
  getManagedOwnerGroups,
  renameOwnerGroup,
} from "@/app/actions/userActions";
import type { UserRole } from "@/app/lib/roles";
import { resetManagedGroupAccessCode } from "@/app/actions/groupAccessActions";

type OwnerGroupSummary = {
  id: string;
  name: string;
};

type UserSummary = {
  username: string;
  role: UserRole;
  ownerGroupId?: string;
};

export default function AdminGroupsPage() {
  const [name, setName] = useState("");
  const [groups, setGroups] = useState<OwnerGroupSummary[]>([]);
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [loadingGroups, setLoadingGroups] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editedName, setEditedName] = useState("");
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"success" | "error" | "">("");
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    let active = true;
    const loadGroups = async () => {
      try {
        const [nextGroups, nextUsers] = await Promise.all([
          getManagedOwnerGroups(),
          getAllUsers(),
        ]);
        if (active) {
          setGroups(nextGroups);
          setUsers(nextUsers);
        }
      } catch (error: unknown) {
        if (active) {
          setLoadFailed(true);
          setMessage(
            error instanceof Error
              ? error.message
              : "Unable to load Owner Groups."
          );
          setMessageType("error");
        }
      } finally {
        if (active) setLoadingGroups(false);
      }
    };
    void loadGroups();
    return () => {
      active = false;
    };
  }, []);

  const refreshGroups = async () => {
    const [nextGroups, nextUsers] = await Promise.all([
      getManagedOwnerGroups(),
      getAllUsers(),
    ]);
    setGroups(nextGroups);
    setUsers(nextUsers);
  };

  const handleCreateGroup = () => {
    setMessage("");
    setMessageType("");
    startTransition(async () => {
      const result = await createOwnerGroup(name);
      setMessage(result.message);
      setMessageType(result.success ? "success" : "error");
      if (result.success) {
        setName("");
        await refreshGroups();
      }
    });
  };

  const handleRenameGroup = (groupId: string) => {
    setMessage("");
    setMessageType("");
    startTransition(async () => {
      const result = await renameOwnerGroup(groupId, editedName);
      setMessage(result.message);
      setMessageType(result.success ? "success" : "error");
      if (result.success) {
        setEditingGroupId(null);
        await refreshGroups();
      }
    });
  };

  const handleDeleteGroup = (group: OwnerGroupSummary) => {
    if (!window.confirm(
      `Delete Owner Group "${group.name}"? The group must have no users or saved plans. All of its announcements and read history will also be permanently deleted.`
    )) {
      return;
    }
    setMessage("");
    setMessageType("");
    startTransition(async () => {
      const result = await deleteOwnerGroup(group.id);
      setMessage(result.message);
      setMessageType(result.success ? "success" : "error");
      if (result.success) {
        if (editingGroupId === group.id) setEditingGroupId(null);
        await refreshGroups();
      }
    });
  };

  const handleResetCode = (group: OwnerGroupSummary) => {
    if (!window.confirm(`Reset the read-only access code and QR link for "${group.name}"? Current sessions will stop working.`)) return;
    setMessage("");
    setMessageType("");
    startTransition(async () => {
      try {
        await resetManagedGroupAccessCode(group.id);
        setMessage(`Access reset for "${group.name}". The Owner can see the new code and QR link on their dashboard.`);
        setMessageType("success");
      } catch (error: unknown) {
        setMessage(error instanceof Error ? error.message : "Unable to reset the access code.");
        setMessageType("error");
      }
    });
  };

  return (
    <AuthGuard requiredRole="admin">
      <div className="space-y-6">
        <section className="rounded-2xl bg-white p-6 shadow">
          <h1 className="text-2xl font-bold text-blue-900">
            Manage Owner Groups
          </h1>
          <p className="mt-2 text-sm text-gray-600">
            Create a group, then assign one Owner account and its Viewers under
            Manage Users.
          </p>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            <label className="sr-only" htmlFor="owner-group-name">
              Owner Group name
            </label>
            <input
              id="owner-group-name"
              type="text"
              maxLength={80}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Owner Group name"
              className="min-h-11 min-w-0 flex-1 rounded border px-3 py-2"
            />
            <button
              type="button"
              onClick={handleCreateGroup}
              disabled={isPending}
              className="rounded bg-blue-900 px-4 py-2 text-white hover:bg-blue-800 disabled:opacity-60"
            >
              Create Owner Group
            </button>
          </div>
          {message ? (
            <p
              className={`mt-4 text-sm ${
                messageType === "error" ? "text-red-600" : "text-green-600"
              }`}
              role="status"
            >
              {message}
            </p>
          ) : null}
        </section>

        <section className="rounded-2xl bg-white p-6 shadow">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold text-blue-900">
              Existing groups
            </h2>
            <Link
              href="/admin/users"
              className="text-sm font-semibold text-blue-800 hover:underline"
            >
              Manage users and assign Owners
            </Link>
          </div>
          {loadingGroups ? (
            <p className="mt-4 text-gray-600">Loading Owner Groups...</p>
          ) : loadFailed ? (
            <p className="mt-4 text-red-700">Unable to load Owner Groups.</p>
          ) : groups.length === 0 ? (
            <p className="mt-4 text-gray-600">No Owner Groups exist yet.</p>
          ) : (
            <ul className="mt-4 space-y-2">
              {groups.map((group) => {
                const owner = users.find(
                  (user) =>
                    user.role === "owner" && user.ownerGroupId === group.id
                );
                const viewerCount = users.filter(
                  (user) =>
                    user.role === "viewer" && user.ownerGroupId === group.id
                ).length;

                return (
                  <li
                    key={group.id}
                    className="rounded-xl border border-gray-200 odd:bg-[#f0f7f3] even:bg-[#f1f5fb]"
                  >
                    <details className="group">
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-4 py-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700">
                        <span className="min-w-0">
                          <span className="block break-words font-semibold text-blue-900">
                            {group.name}
                          </span>
                          <span className="mt-1 block text-sm text-gray-600">
                            Owner: {owner?.username ?? "Not assigned"} · {viewerCount}{" "}
                            Viewer{viewerCount === 1 ? "" : "s"}
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-2 text-sm font-semibold text-blue-800">
                          Manage
                          <span aria-hidden="true" className="text-lg group-open:hidden">+</span>
                          <span aria-hidden="true" className="hidden text-lg group-open:inline">−</span>
                        </span>
                      </summary>
                      <div className="space-y-3 border-t border-gray-200 px-4 py-3">
                        {editingGroupId === group.id ? (
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={isPending || !owner}
                              onClick={() => handleResetCode(group)}
                              className="rounded border border-blue-900 px-3 py-2 text-sm text-blue-900 disabled:opacity-60"
                            >
                              Reset access code
                            </button>
                            <input
                              type="text"
                              maxLength={80}
                              value={editedName}
                              onChange={(event) => setEditedName(event.target.value)}
                              aria-label={`New name for ${group.name}`}
                              className="min-w-0 flex-1 rounded border bg-white px-3 py-2"
                            />
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => handleRenameGroup(group.id)}
                              className="rounded bg-blue-900 px-3 py-2 text-sm text-white disabled:opacity-60"
                            >
                              Save name
                            </button>
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => setEditingGroupId(null)}
                              className="rounded border px-3 py-2 text-sm disabled:opacity-60"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : null}
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => {
                              setEditingGroupId(group.id);
                              setEditedName(group.name);
                              setMessage("");
                              setMessageType("");
                            }}
                            aria-label={`Edit ${group.name}`}
                            className="rounded border border-blue-900 px-3 py-2 text-sm text-blue-900 disabled:opacity-60"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleDeleteGroup(group)}
                            aria-label={`Delete ${group.name}`}
                            className="rounded border border-red-700 px-3 py-2 text-sm text-red-700 hover:bg-red-50 disabled:opacity-60"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    </details>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </AuthGuard>
  );
}
