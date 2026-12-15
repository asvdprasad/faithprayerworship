export type UserRole = "admin" | "owner" | "viewer";

export function normalizeUserRole(value: unknown): UserRole | null {
  if (value === "admin") {
    return "admin";
  }

  if (value === "owner" || value === "writer" || value === "user") {
    return "owner";
  }

  if (value === "viewer") {
    return "viewer";
  }

  return null;
}

export function getUserRoleLabel(role: UserRole): string {
  switch (role) {
    case "admin":
      return "Administrator";
    case "owner":
      return "Owner";
    case "viewer":
      return "Viewer";
  }
}
