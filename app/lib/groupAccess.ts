import "server-only";

import { cookies, headers } from "next/headers";
import { getDatabase } from "./db";
import {
  getGroupAccessSession,
  manageGroupAccessCode,
  redeemGroupAccessCode,
  revokeGroupAccessSession,
} from "./groupAccessStore";
import { getAuthenticatedUser } from "./serverAuth";

const COOKIE_NAME = "fpw_group_access";
const SESSION_SECONDS = 60 * 24 * 60 * 60;

function accessSecret() {
  const secret = process.env.AUTH_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new Error("AUTH_SECRET must be configured with at least 32 bytes.");
  }
  return secret;
}

export async function getReadOnlyGroupAccess() {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (!token) return null;
  return getGroupAccessSession(getDatabase(), accessSecret(), token);
}

export async function enterGroupAccess(code: unknown) {
  const requestHeaders = await headers();
  const clientAddress = process.env.VERCEL
    ? requestHeaders.get("x-vercel-forwarded-for")
    : null;
  const result = await redeemGroupAccessCode(getDatabase(), accessSecret(), code, clientAddress);
  if (result.status !== "ok") return result;
  (await cookies()).set(COOKIE_NAME, result.token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_SECONDS,
  });
  return { status: "ok" as const };
}

export async function leaveGroupAccess() {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (token) await revokeGroupAccessSession(getDatabase(), token);
  cookieStore.delete(COOKIE_NAME);
}

export async function manageAccessCode(groupId: string | undefined, reset: boolean) {
  const user = await getAuthenticatedUser();
  if (!user || (user.role !== "owner" && user.role !== "admin")) {
    throw new Error("Only Owners and Administrators can manage group access codes.");
  }
  const target = user.role === "owner" ? user.ownerGroupId : groupId;
  if (!target || (user.role === "owner" && groupId && groupId !== target)) {
    throw new Error("Choose a valid Owner Group.");
  }
  return manageGroupAccessCode(
    getDatabase(), accessSecret(),
    { username: user.username, role: user.role, ownerGroupId: user.ownerGroupId },
    target, reset
  );
}
