import { normalizeUserRole, type UserRole } from "./roles";

export type { UserRole } from "./roles";

export type AppUser = {
  username: string;
  role: UserRole;
  ownerGroupId?: string;
  canEditSongs?: boolean;
};

const STORAGE_KEY = "fpw_user";
const LAST_ACTIVITY_KEY = "fpw_last_activity";

export function subscribeToUser(callback: () => void) {
  window.addEventListener("auth-changed", callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener("auth-changed", callback);
    window.removeEventListener("storage", callback);
  };
}

export function getUserSnapshot() {
  return window.localStorage.getItem(STORAGE_KEY);
}

export function setLoggedInUser(user: AppUser) {
  if (typeof window !== "undefined") {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
    recordUserActivity();
    window.dispatchEvent(new Event("auth-changed"));
  }
}

export function getLastUserActivity() {
  if (typeof window === "undefined") {
    return null;
  }

  const value = Number(localStorage.getItem(LAST_ACTIVITY_KEY));
  return Number.isFinite(value) && value > 0 ? value : null;
}

export function recordUserActivity() {
  if (typeof window !== "undefined") {
    localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now()));
  }
}

export function getUser(): AppUser | null {
  if (typeof window === "undefined") {
    return null;
  }

  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      !("username" in parsed) ||
      typeof parsed.username !== "string" ||
      !("role" in parsed)
    ) {
      return null;
    }

    const role = normalizeUserRole(parsed.role);
    if (!role) {
      return null;
    }

    if (role !== "admin") {
      if (
        !("ownerGroupId" in parsed) ||
        typeof parsed.ownerGroupId !== "string"
      ) {
        return null;
      }

      return {
        username: parsed.username,
        role,
        ownerGroupId: parsed.ownerGroupId,
        ...(parsed.role === "viewer" &&
        "canEditSongs" in parsed &&
        parsed.canEditSongs === true
          ? { canEditSongs: true }
          : {}),
      };
    }

    return { username: parsed.username, role };
  } catch {
    return null;
  }
}

export function logoutUser(): void {
  if (typeof window !== "undefined") {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(LAST_ACTIVITY_KEY);
    window.dispatchEvent(new Event("auth-changed"));
  }
}