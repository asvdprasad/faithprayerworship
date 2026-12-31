"use server";

import { revalidatePath } from "next/cache";
import {
  clearSession,
  createSession,
  getAuthenticatedUser,
} from "@/app/lib/serverAuth";
import { normalizeUserRole } from "@/app/lib/roles";
import { normalizeYouTubeChannelUrl } from "@/app/lib/youtubeChannel";
import {
  createOwnerGroupId,
  deleteStoredOwnerGroup,
  getOwnerGroupById,
  insertOwnerGroup,
  readOwnerGroups,
  renameStoredOwnerGroup,
  type OwnerGroup,
} from "@/app/lib/ownerGroups";
import {
  getStoredUser,
  getStoredUsers,
  insertStoredUser,
  updateStoredUser,
  deleteStoredUser,
  type StoredUser,
} from "@/app/lib/userRepository";
import {
  OwnerGroupHasViewersError,
  OwnerGroupNeedsOwnerError,
} from "@/app/lib/userManagementStore";

export type { UserRole } from "@/app/lib/roles";
export type { StoredUser } from "@/app/lib/userRepository";

import { hashPassword, verifyPassword } from "@/app/lib/password";
import { leaveGroupAccess } from "@/app/lib/groupAccess";

function isUniqueViolation(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "23505"
  );
}

function isMissingOwnerGroup(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "23503" &&
    getConstraintName(error) === "app_users_owner_group_id_fkey"
  );
}

function getConstraintName(error: unknown) {
  if (
    typeof error === "object" &&
    error !== null &&
    "constraint" in error &&
    typeof error.constraint === "string"
  ) {
    return error.constraint;
  }
  return null;
}

export async function validateUserLogin(username: string, password: string) {
  const found = await getStoredUser(username);
  const role = found ? normalizeUserRole(found.role) : null;

  if (!found || !role || !(await verifyPassword(password, found.password))) {
    return null;
  }

  if (
    role !== "admin" &&
    (typeof found.ownerGroupId !== "string" ||
      !(await getOwnerGroupById(found.ownerGroupId)))
  ) {
    return null;
  }

  await leaveGroupAccess();
  await createSession(found.username, found.password);

  return {
    username: found.username,
    role,
    ...(role === "admin" ? {} : { ownerGroupId: found.ownerGroupId }),
    ...(role === "viewer" && found.canEditSongs ? { canEditSongs: true } : {}),
  };
}

export async function logoutUser() {
  await clearSession();
  await leaveGroupAccess();
  return { success: true };
}

export async function updateOwnYouTubeChannel(value: unknown) {
  const sessionUser = await getAuthenticatedUser();
  if (sessionUser?.role !== "owner") {
    return { success: false, message: "Only Owners can update their channel." };
  }
  if (typeof value !== "string") {
    return { success: false, message: "Enter a valid YouTube channel URL." };
  }

  const input = value.trim();
  const url = input ? normalizeYouTubeChannelUrl(input) : null;
  if (input && !url) {
    return {
      success: false,
      message: "Enter a valid HTTPS YouTube channel URL, or leave it blank.",
    };
  }

  const user = await getStoredUser(sessionUser.username);
  if (!user || normalizeUserRole(user.role) !== "owner") {
    return { success: false, message: "Owner account not found." };
  }
  if (url) {
    user.youtubeChannelUrl = url;
  } else {
    delete user.youtubeChannelUrl;
  }
  await updateStoredUser(user);
  revalidatePath("/", "layout");
  return { success: true, message: "YouTube channel updated." };
}

export async function addUser(
  username: unknown,
  password: unknown,
  role: unknown,
  ownerGroupId?: unknown
) {
  const sessionUser = await getAuthenticatedUser();
  if (!sessionUser || (sessionUser.role !== "admin" && sessionUser.role !== "owner")) {
    return {
      success: false,
      message: "You do not have permission to add users.",
    };
  }

  if (
    typeof username !== "string" ||
    typeof password !== "string" ||
    (role !== "admin" && role !== "owner" && role !== "viewer")
  ) {
    return {
      success: false,
      message: "Enter a username, password, and valid role.",
    };
  }

  const normalizedUsername = username.trim();

  if (!normalizedUsername || !password.trim()) {
    return {
      success: false,
      message: "Username and password are required.",
    };
  }

  let assignedGroupId: string | undefined;
  if (sessionUser.role === "owner") {
    if (role !== "viewer" || !sessionUser.ownerGroupId) {
      return {
        success: false,
        message: "Owners can add only Viewers to their own Owner Group.",
      };
    }
    assignedGroupId = sessionUser.ownerGroupId;
  } else if (role === "owner" || role === "viewer") {
    if (
      typeof ownerGroupId !== "string" ||
      !(await getOwnerGroupById(ownerGroupId))
    ) {
      return {
        success: false,
        message: "Select a valid Owner Group for this account.",
      };
    }
    assignedGroupId = ownerGroupId;
  } else if (role !== "admin") {
    return {
      success: false,
      message: "Choose a valid user role.",
    };
  }

  const users = await getStoredUsers();

  if (users[normalizedUsername]) {
    return {
      success: false,
      message: "User already exists.",
    };
  }

  if (
    role === "owner" &&
    Object.values(users).some(
      (user) =>
        normalizeUserRole(user.role) === "owner" &&
        user.ownerGroupId === assignedGroupId
    )
  ) {
    return {
      success: false,
      message: "That Owner Group already has an Owner.",
    };
  }

  if (
    role === "viewer" &&
    !Object.values(users).some(
      (user) =>
        normalizeUserRole(user.role) === "owner" &&
        user.ownerGroupId === assignedGroupId
    )
  ) {
    return {
      success: false,
      message: "Assign an Owner to that group before adding Viewers.",
    };
  }

  const newUser: StoredUser = {
    username: normalizedUsername,
    password: await hashPassword(password.trim()),
    role,
    ...(assignedGroupId ? { ownerGroupId: assignedGroupId } : {}),
  };

  try {
    await insertStoredUser(newUser);
  } catch (error) {
    if (error instanceof OwnerGroupNeedsOwnerError) {
      return { success: false, message: error.message };
    }
    if (isMissingOwnerGroup(error)) {
      return { success: false, message: "Select a valid Owner Group for this account." };
    }
    if (isUniqueViolation(error)) {
      return {
        success: false,
        message:
          getConstraintName(error) === "one_owner_per_group"
            ? "That Owner Group already has an Owner."
            : "User already exists.",
      };
    }
    throw error;
  }

  return {
    success: true,
    message: "User added successfully.",
  };
}

export async function getAllUsers() {
  const sessionUser = await getAuthenticatedUser();
  if (sessionUser?.role !== "admin") {
    throw new Error("Only administrators can view user accounts.");
  }

  const users = await getStoredUsers();

  return Object.values(users).map((user) => {
    const role = normalizeUserRole(user.role);
    if (!role) {
      throw new Error(`The user "${user.username}" has an invalid role.`);
    }

    return {
      username: user.username,
      role,
      ...(role === "viewer" && user.canEditSongs ? { canEditSongs: true } : {}),
      ...(typeof user.ownerGroupId === "string"
        ? { ownerGroupId: user.ownerGroupId }
        : {}),
    };
  });
}

export async function getManagedUsers() {
  const sessionUser = await getAuthenticatedUser();
  if (!sessionUser || !["admin", "owner"].includes(sessionUser.role)) {
    throw new Error("You do not have permission to view these accounts.");
  }

  const users = await getStoredUsers();
  return Object.values(users)
    .filter((user) => {
      if (sessionUser.role === "admin") {
        return true;
      }

      return (
        normalizeUserRole(user.role) === "viewer" &&
        user.ownerGroupId === sessionUser.ownerGroupId
      );
    })
    .map((user) => {
      const role = normalizeUserRole(user.role);
      if (!role) {
        throw new Error(`The user "${user.username}" has an invalid role.`);
      }

      return {
        username: user.username,
        role,
        ...(role === "viewer" && user.canEditSongs ? { canEditSongs: true } : {}),
        ...(typeof user.ownerGroupId === "string"
          ? { ownerGroupId: user.ownerGroupId }
          : {}),
      };
    });
}

export async function getViewerAccessOverview() {
  const sessionUser = await getAuthenticatedUser();
  if (sessionUser?.role !== "owner") {
    throw new Error("Only Prayer Group Owners can view this overview.");
  }

  const viewers = Object.values(await getStoredUsers()).filter(
    (user) =>
      normalizeUserRole(user.role) === "viewer" &&
      user.ownerGroupId === sessionUser.ownerGroupId
  );
  const canEditSongs = viewers.filter((viewer) => viewer.canEditSongs).length;

  return {
    total: viewers.length,
    viewOnly: viewers.length - canEditSongs,
    canEditSongs,
  };
}

export async function getManagedOwnerGroups(): Promise<OwnerGroup[]> {
  const sessionUser = await getAuthenticatedUser();
  if (!sessionUser) {
    throw new Error("Sign in to view Owner Groups.");
  }

  if (sessionUser.role === "admin") {
    return readOwnerGroups();
  }

  if (
    (sessionUser.role === "owner" || sessionUser.role === "viewer") &&
    sessionUser.ownerGroupId
  ) {
    const group = await getOwnerGroupById(sessionUser.ownerGroupId);
    return group ? [group] : [];
  }

  throw new Error("You do not have permission to view Owner Groups.");
}

export async function createOwnerGroup(name: unknown) {
  const sessionUser = await getAuthenticatedUser();
  if (sessionUser?.role !== "admin") {
    return {
      success: false,
      message: "Only administrators can create Owner Groups.",
    };
  }

  if (typeof name !== "string") {
    return {
      success: false,
      message: "Enter a valid Owner Group name.",
    };
  }

  const normalizedName = name.trim();
  if (!normalizedName || normalizedName.length > 80) {
    return {
      success: false,
      message: "Enter an Owner Group name between 1 and 80 characters.",
    };
  }

  const groups = await readOwnerGroups();
  if (
    groups.some(
      (group) => group.name.toLowerCase() === normalizedName.toLowerCase()
    )
  ) {
    return {
      success: false,
      message: "An Owner Group with that name already exists.",
    };
  }

  const id = createOwnerGroupId(normalizedName, groups);
  if (!id) {
    return {
      success: false,
      message: "Enter a name containing letters or numbers.",
    };
  }

  try {
    await insertOwnerGroup({ id, name: normalizedName });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return {
        success: false,
        message: "An Owner Group with that name already exists.",
      };
    }
    throw error;
  }
  return {
    success: true,
    message: `Owner Group "${normalizedName}" created. Assign an Owner from Manage Users.`,
  };
}

export async function renameOwnerGroup(groupId: unknown, name: unknown) {
  const sessionUser = await getAuthenticatedUser();
  if (sessionUser?.role !== "admin") {
    return { success: false, message: "Only administrators can manage Owner Groups." };
  }
  if (typeof groupId !== "string" || !groupId.trim()) {
    return { success: false, message: "Choose a valid Owner Group." };
  }
  if (typeof name !== "string" || !name.trim() || name.trim().length > 80) {
    return { success: false, message: "Enter an Owner Group name between 1 and 80 characters." };
  }
  try {
    const result = await renameStoredOwnerGroup(sessionUser.username, groupId.trim(), name.trim());
    if (result.success) revalidatePath("/", "layout");
    return result;
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { success: false, message: "An Owner Group with that name already exists." };
    }
    throw error;
  }
}

export async function deleteOwnerGroup(groupId: unknown) {
  const sessionUser = await getAuthenticatedUser();
  if (sessionUser?.role !== "admin") {
    return { success: false, message: "Only administrators can manage Owner Groups." };
  }
  if (typeof groupId !== "string" || !groupId.trim()) {
    return { success: false, message: "Choose a valid Owner Group." };
  }
  const result = await deleteStoredOwnerGroup(sessionUser.username, groupId.trim());
  if (result.success) revalidatePath("/", "layout");
  return result;
}

export async function updateUserRole(
  username: unknown,
  role: unknown,
  ownerGroupId?: unknown
) {
  const sessionUser = await getAuthenticatedUser();
  if (sessionUser?.role !== "admin") {
    return {
      success: false,
      message: "Only administrators can change user roles.",
    };
  }

  if (typeof username !== "string") {
    return {
      success: false,
      message: "Choose a valid user and role.",
    };
  }

  const normalizedUsername = username.trim();
  if (
    !normalizedUsername ||
    (role !== "admin" && role !== "owner" && role !== "viewer")
  ) {
    return {
      success: false,
      message: "Choose a valid user and role.",
    };
  }

  const users = await getStoredUsers();
  const user = users[normalizedUsername];

  if (!user) {
    return {
      success: false,
      message: "User not found.",
    };
  }

  if (normalizedUsername === sessionUser.username) {
    return {
      success: false,
      message: "You cannot change your own role.",
    };
  }

  let assignedGroupId: string | undefined;
  if (role !== "admin") {
    if (
      typeof ownerGroupId !== "string" ||
      !(await getOwnerGroupById(ownerGroupId))
    ) {
      return {
        success: false,
        message: "Select a valid Owner Group for this account.",
      };
    }

    assignedGroupId = ownerGroupId;
  }

  if (
    role === "owner" &&
    Object.values(users).some(
      (storedUser) =>
        storedUser.username !== normalizedUsername &&
        normalizeUserRole(storedUser.role) === "owner" &&
        storedUser.ownerGroupId === assignedGroupId
    )
  ) {
    return {
      success: false,
      message: "That Owner Group already has an Owner.",
    };
  }

  const currentRole = normalizeUserRole(user.role);
  if (
    currentRole === "admin" &&
    role !== "admin" &&
    Object.values(users).filter(
      (storedUser) => normalizeUserRole(storedUser.role) === "admin"
    ).length <= 1
  ) {
    return {
      success: false,
      message: "The last administrator cannot be demoted.",
    };
  }

  user.role = role;
  if (role !== "viewer") {
    user.canEditSongs = false;
  }
  if (assignedGroupId) {
    user.ownerGroupId = assignedGroupId;
  } else {
    delete user.ownerGroupId;
  }
  try {
    await updateStoredUser(user);
  } catch (error) {
    if (error instanceof OwnerGroupNeedsOwnerError || error instanceof OwnerGroupHasViewersError) {
      return { success: false, message: error.message };
    }
    if (isMissingOwnerGroup(error)) {
      return { success: false, message: "Select a valid Owner Group for this account." };
    }
    if (isUniqueViolation(error) && role === "owner") {
      return {
        success: false,
        message: "That Owner Group already has an Owner.",
      };
    }
    throw error;
  }

  return {
    success: true,
    message: `Role updated for ${normalizedUsername}.`,
  };
}

export async function updateViewerSongAccess(
  username: unknown,
  canEditSongs: unknown
) {
  const sessionUser = await getAuthenticatedUser();
  if (
    !sessionUser ||
    (sessionUser.role !== "admin" && sessionUser.role !== "owner")
  ) {
    return {
      success: false,
      message: "You do not have permission to update Viewer access.",
    };
  }
  if (typeof username !== "string" || typeof canEditSongs !== "boolean") {
    return {
      success: false,
      message: "Choose a valid Viewer and song access level.",
    };
  }

  const normalizedUsername = username.trim();
  const user = await getStoredUser(normalizedUsername);
  if (!user || user.role !== "viewer") {
    return { success: false, message: "Viewer account not found." };
  }
  if (
    sessionUser.role === "owner" &&
    user.ownerGroupId !== sessionUser.ownerGroupId
  ) {
    return {
      success: false,
      message: "Owners can update song access only for their own Viewers.",
    };
  }

  user.canEditSongs = canEditSongs;
  await updateStoredUser(user);
  revalidatePath("/admin/users");
  return {
    success: true,
    message: `${normalizedUsername} can now ${
      canEditSongs ? "add and edit songs" : "view songs only"
    }.`,
  };
}

export async function deleteUser(username: unknown) {
  const sessionUser = await getAuthenticatedUser();
  if (!sessionUser || (sessionUser.role !== "admin" && sessionUser.role !== "owner")) {
    return { success: false, message: "You do not have permission to delete users." };
  }
  if (typeof username !== "string" || !username.trim()) {
    return { success: false, message: "Choose a valid user." };
  }

  const result = await deleteStoredUser(sessionUser.username, username.trim());
  if (result.success) {
    revalidatePath("/admin/users");
    revalidatePath("/admin/groups");
  }
  return result;
}

export async function resetUserPassword(
  username: unknown,
  newPassword: unknown
) {
  const sessionUser = await getAuthenticatedUser();
  if (
    !sessionUser ||
    (sessionUser.role !== "admin" && sessionUser.role !== "owner")
  ) {
    return {
      success: false,
      message: "You do not have permission to reset this password.",
    };
  }

  if (typeof username !== "string" || typeof newPassword !== "string") {
    return {
      success: false,
      message: "Enter a valid username and password.",
    };
  }

  const normalizedUsername = username.trim();
  if (!normalizedUsername || !newPassword.trim()) {
    return {
      success: false,
      message: "Username and new password are required.",
    };
  }

  const users = await getStoredUsers();
  const user = users[normalizedUsername];
  if (!user) {
    return {
      success: false,
      message: "User not found.",
    };
  }

  if (
    sessionUser.role === "owner" &&
    (normalizeUserRole(user.role) !== "viewer" ||
      user.ownerGroupId !== sessionUser.ownerGroupId)
  ) {
    return {
      success: false,
      message: "Owners can reset passwords only for Viewers in their group.",
    };
  }

  user.password = await hashPassword(newPassword.trim());
  await updateStoredUser(user);

  return {
    success: true,
    message: `Password reset for ${normalizedUsername}.`,
  };
}

export async function resetOwnPassword(
  currentPassword: string,
  newPassword: string
) {
  const sessionUser = await getAuthenticatedUser();
  if (!sessionUser) {
    return {
      success: false,
      message: "Please sign in before changing your password.",
    };
  }

  const user = await getStoredUser(sessionUser.username);

  if (!user) {
    return {
      success: false,
      message: "User not found.",
    };
  }

  if (!(await verifyPassword(currentPassword, user.password))) {
    return {
      success: false,
      message: "Current password is incorrect.",
    };
  }

  if (!newPassword.trim()) {
    return {
      success: false,
      message: "New password is required.",
    };
  }

  user.password = await hashPassword(newPassword.trim());
  await updateStoredUser(user);
  await createSession(user.username, user.password);

  return {
    success: true,
    message: "Password updated successfully.",
  };
}