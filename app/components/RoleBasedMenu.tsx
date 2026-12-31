"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { getUser, type AppUser } from "@/app/lib/auth";
import { canUserAddOrEditSongs } from "@/app/lib/songPermissions";

type MenuProps = {
  mobile?: boolean;
  ownerChannel?: { username: string; url: string };
};

export default function RoleBasedMenu({ mobile = false, ownerChannel }: MenuProps) {
  const [user, setUser] = useState<AppUser | null>(null);
  const pathname = usePathname();
  const manageMenuRef = useRef<HTMLDetailsElement>(null);

  const closeContainingMenus = (event: MouseEvent<HTMLAnchorElement>) => {
    let details = event.currentTarget.closest("details");

    while (details) {
      details.open = false;
      details = details.parentElement?.closest("details") ?? null;
    }
  };

  useEffect(() => {
    const syncUser = () => {
      setUser(getUser());
    };

    syncUser();
    window.addEventListener("auth-changed", syncUser);
    window.addEventListener("storage", syncUser);

    return () => {
      window.removeEventListener("auth-changed", syncUser);
      window.removeEventListener("storage", syncUser);
    };
  }, []);

  useEffect(() => {
    const closeOnOutsideClick = (event: globalThis.MouseEvent) => {
      const menu = manageMenuRef.current;
      if (menu && event.target instanceof Node && !menu.contains(event.target)) {
        menu.open = false;
      }
    };

    document.addEventListener("click", closeOnOutsideClick);
    return () => document.removeEventListener("click", closeOnOutsideClick);
  }, []);

  const navClass = mobile
    ? "flex flex-col gap-1"
    : "flex items-center gap-1 whitespace-nowrap";
  const linkClass = mobile
    ? "block rounded-xl px-3 py-2.5 text-sm font-medium text-[#365347] hover:bg-[#f1f5ef]"
    : "rounded-xl px-3 py-2 text-sm font-medium text-[#4c5c53] transition hover:bg-[#f1f5ef] hover:text-[#254c3e]";
  const adminPanelClass = mobile
    ? "mt-1 flex flex-col border-l border-[#dce5da] pl-2"
    : "absolute right-0 top-full z-40 mt-2 flex w-60 flex-col rounded-2xl border border-[#e7e5dc] bg-white p-2 shadow-xl";
  const manageLinks = [
    ...(user?.role === "admin"
      ? [{ href: "/admin/dashboard", label: "My Dashboard" }]
      : []),
    ...(user?.role === "owner"
      ? [{ href: "/dashboard", label: "My Dashboard" }]
      : []),
    ...(user?.role === "admin"
      ? [
          { href: "/admin/groups", label: "Manage Owner Groups" },
          { href: "/admin/church", label: "My Church settings" },
        ]
      : []),
    ...(user?.role === "owner" || user?.role === "admin"
      ? [
          {
            href: "/admin/current-week",
            label: "Manage worship plans",
          },
        ]
      : []),
    ...(canUserAddOrEditSongs(user)
      ? [{ href: "/worship/add-song", label: "Add songs" }]
      : []),
    ...(user?.role === "admin"
      ? [
          { href: "/admin/songs", label: "Manage song library" },
          { href: "/admin/users", label: "Manage users" },
        ]
      : []),
    ...(user?.role === "owner"
      ? [
          { href: "/admin/users", label: "Manage Viewers" },
          { href: "/settings/youtube", label: "YouTube channel settings" },
        ]
      : []),
    { href: "/reset-password", label: "Change password" },
  ];

  return (
    <nav aria-label="Main navigation" className={navClass}>
      <Link href="/" className={linkClass} onClick={closeContainingMenus}>
        Home
      </Link>
      <Link href="/worship" className={linkClass} onClick={closeContainingMenus}>
        Songs
      </Link>
      <Link
        href="/worship/current-week"
        className={linkClass}
        onClick={closeContainingMenus}
      >
        This week
      </Link>
      <Link href="/plan" className={linkClass} onClick={closeContainingMenus}>
        Future Worship Plans
      </Link>
      <Link href="/group-access" className={linkClass} onClick={closeContainingMenus}>
        Prayer Group Access
      </Link>
      {user?.role === "owner" && user.username === ownerChannel?.username ? (
        <a
          href={ownerChannel.url}
          target="_blank"
          rel="noopener noreferrer"
          className={linkClass}
          onClick={closeContainingMenus}
        >
          My YouTube channel
        </a>
      ) : null}

      {user ? (
        <details
          key={pathname}
          ref={manageMenuRef}
          className={mobile ? "mt-1" : "group relative"}
        >
          <summary
            className={`${linkClass} cursor-pointer list-none ${
              mobile ? "font-semibold" : ""
            }`}
          >
            Manage
            <span aria-hidden="true" className="ml-1 text-xs">
              ▾
            </span>
          </summary>
          <div className={adminPanelClass}>
            {manageLinks.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                className={linkClass}
                onClick={closeContainingMenus}
              >
                {label}
              </Link>
            ))}
          </div>
        </details>
      ) : null}
    </nav>
  );
}
