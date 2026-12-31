import type { UserRole } from "./roles";

type SongAccessUser = {
  role: UserRole;
  canEditSongs?: boolean;
};

export function canUserAddOrEditSongs(
  user: SongAccessUser | null | undefined
) {
  return Boolean(
    user &&
      (user.role === "admin" ||
        user.role === "owner" ||
        (user.role === "viewer" && user.canEditSongs))
  );
}
