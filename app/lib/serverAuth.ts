import "server-only";

import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { getOwnerGroupById, readOwnerGroups } from "./ownerGroups";
import { normalizeYouTubeChannelUrl } from "./youtubeChannel";
import { getStoredUser } from "./userRepository";
import type { UserRole } from "./roles";
import { canUserAddOrEditSongs } from "./songPermissions";

const SESSION_COOKIE = "fpw_session";
const SESSION_DURATION_SECONDS = 60 * 60 * 8;

type SessionPayload = {
  username: string;
  expiresAt: number;
  credentialTag: string;
};

export type AuthenticatedUser = {
  username: string;
  role: UserRole;
  ownerGroupId?: string;
  youtubeChannelUrl?: string;
  canEditSongs?: boolean;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getAuthSecret() {
  const secret = process.env.AUTH_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new Error("AUTH_SECRET must be configured with at least 32 bytes.");
  }
  return secret;
}

function signPayload(encodedPayload: string) {
  return createHmac("sha256", getAuthSecret())
    .update(encodedPayload)
    .digest("base64url");
}

function credentialTag(username: string, passwordHash: string) {
  return createHmac("sha256", getAuthSecret())
    .update("session-credential\0")
    .update(username)
    .update("\0")
    .update(passwordHash)
    .digest("base64url");
}

function verifySession(token: string): SessionPayload | null {
  const separator = token.lastIndexOf(".");
  if (separator <= 0) {
    return null;
  }

  const encodedPayload = token.slice(0, separator);
  const suppliedSignature = Buffer.from(token.slice(separator + 1), "base64url");
  const expectedSignature = Buffer.from(signPayload(encodedPayload), "base64url");

  if (
    suppliedSignature.length !== expectedSignature.length ||
    !timingSafeEqual(suppliedSignature, expectedSignature)
  ) {
    return null;
  }

  let payload: unknown;
  try {
    payload = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8")
    );
  } catch {
    return null;
  }

  if (
    !isRecord(payload) ||
    typeof payload.username !== "string" ||
    typeof payload.expiresAt !== "number" ||
    typeof payload.credentialTag !== "string" ||
    !/^[A-Za-z0-9_-]{43}$/.test(payload.credentialTag) ||
    payload.expiresAt <= Math.floor(Date.now() / 1000)
  ) {
    return null;
  }

  return {
    username: payload.username,
    expiresAt: payload.expiresAt,
    credentialTag: payload.credentialTag,
  };
}

export async function createSession(username: string, passwordHash: string) {
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_DURATION_SECONDS;
  const encodedPayload = Buffer.from(
    JSON.stringify({ username, expiresAt, credentialTag: credentialTag(username, passwordHash) })
  ).toString("base64url");
  const token = `${encodedPayload}.${signPayload(encodedPayload)}`;
  const cookieStore = await cookies();

  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DURATION_SECONDS,
  });
}

export async function clearSession() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);
}

export async function getAuthenticatedUser(): Promise<AuthenticatedUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) {
    return null;
  }

  const session = verifySession(token);
  if (!session) {
    return null;
  }

  const user = await getStoredUser(session.username);
  if (!user) {
    return null;
  }
  const actualTag = Buffer.from(session.credentialTag);
  const expectedTag = Buffer.from(credentialTag(user.username, user.password));
  if (actualTag.length !== expectedTag.length || !timingSafeEqual(actualTag, expectedTag)) {
    return null;
  }

  const role = user.role;

  if (role === "admin") {
    return { username: session.username, role };
  }

  const ownerGroupId = user.ownerGroupId;
  if (!ownerGroupId || !(await getOwnerGroupById(ownerGroupId))) {
    return null;
  }

  if (role === "owner" && user.youtubeChannelUrl) {
    const youtubeChannelUrl = normalizeYouTubeChannelUrl(
      user.youtubeChannelUrl
    );
    if (!youtubeChannelUrl) {
      throw new Error("The Owner's YouTube channel URL is invalid.");
    }
    return { username: session.username, role, ownerGroupId, youtubeChannelUrl };
  }

  return {
    username: session.username,
    role,
    ownerGroupId,
    ...(role === "viewer" && user.canEditSongs ? { canEditSongs: true } : {}),
  };
}

export async function isAdminSession() {
  return (await getAuthenticatedUser())?.role === "admin";
}

export async function hasWriteAccessSession() {
  const user = await getAuthenticatedUser();
  return user?.role === "admin" || user?.role === "owner";
}

export async function canAddOrEditSongsSession() {
  return canUserAddOrEditSongs(await getAuthenticatedUser());
}

export async function getReadableOwnerGroupIds(): Promise<string[]> {
  const user = await getAuthenticatedUser();
  if (!user) {
    return [];
  }

  if (user.role === "admin") {
    return (await readOwnerGroups()).map((group) => group.id);
  }

  return user.ownerGroupId ? [user.ownerGroupId] : [];
}

export async function getWritableOwnerGroupId(
  requestedGroupId: unknown
): Promise<string | null> {
  const user = await getAuthenticatedUser();
  if (!user) {
    return null;
  }

  if (user.role === "admin") {
    if (
      typeof requestedGroupId === "string" &&
      (await getOwnerGroupById(requestedGroupId))
    ) {
      return requestedGroupId;
    }
    return null;
  }

  if (
    user.role === "owner" &&
    user.ownerGroupId &&
    (requestedGroupId === undefined ||
      requestedGroupId === user.ownerGroupId)
  ) {
    return user.ownerGroupId;
  }

  return null;
}
