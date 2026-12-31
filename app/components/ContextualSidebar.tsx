"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { getUser } from "@/app/lib/auth";

const cardClass =
  "rounded-2xl border border-[#e5e3d9] bg-white p-4 shadow-sm";
const eyebrowClass =
  "text-[10px] font-semibold uppercase tracking-[0.14em] text-[#788b82]";
const quickLinkClass =
  "block rounded-lg px-2.5 py-2 text-sm font-medium text-[#365347] transition hover:bg-[#f1f5ef] hover:text-[#254c3e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426f5c]";

const ownerLinks = [
  { href: "/dashboard", label: "My Dashboard" },
  { href: "/admin/current-week", label: "Manage worship plans" },
  { href: "/worship/add-song", label: "Add a worship song" },
  { href: "/admin/users", label: "Manage Viewers" },
];

function LanguageShortcuts({ languages }: { languages: { id: string; label: string }[] }) {
  return (
    <nav aria-label="Browse songs by language" className="mt-3 space-y-1">
      <Link
        href="/worship?language=all#language-filter"
        className={quickLinkClass}
      >
        All languages
      </Link>
      {languages.map((language) => (
        <Link
          key={language.id}
          href={`/worship?language=${encodeURIComponent(language.id)}#language-filter`}
          className={quickLinkClass}
        >
          {language.label}
        </Link>
      ))}
    </nav>
  );
}

export default function ContextualSidebar({ languages }: { languages: { id: string; label: string }[] }) {
  const pathname = usePathname();
  const [isAdmin, setIsAdmin] = useState(false);
  const [isManager, setIsManager] = useState(false);

  useEffect(() => {
    const syncUser = () => {
      const role = getUser()?.role;
      setIsAdmin(role === "admin");
      setIsManager(role === "admin" || role === "owner");
    };

    syncUser();
    window.addEventListener("auth-changed", syncUser);
    window.addEventListener("storage", syncUser);

    return () => {
      window.removeEventListener("auth-changed", syncUser);
      window.removeEventListener("storage", syncUser);
    };
  }, []);

  const isAdminPage =
    pathname.startsWith("/admin") || pathname === "/worship/add-song";

  return (
    <aside
      aria-label="Quick links"
      className="order-2 space-y-4 lg:order-1 lg:sticky lg:top-24 lg:col-start-1 lg:row-start-1"
    >
      {isAdminPage && isManager ? (
        <section className={cardClass} aria-labelledby="sidebar-admin-heading">
          <p className={eyebrowClass}>WORKSPACE</p>
          <h2
            id="sidebar-admin-heading"
            className="mt-1 text-lg font-bold text-[#243d33]"
          >
            Manage shortcuts
          </h2>
          <nav aria-label="Admin shortcuts" className="mt-3 space-y-1">
            {[
              ...(isAdmin
                ? [
                    { href: "/admin/dashboard", label: "Admin overview" },
                    { href: "/admin/groups", label: "Manage Owner Groups" },
                    { href: "/admin/songs", label: "Manage song library" },
                    { href: "/admin/users", label: "Manage users" },
                    {
                      href: "/admin/current-week",
                      label: "Manage worship plans",
                    },
                    { href: "/worship", label: "Delete songs in song list" },
                  ]
                : []),
              ...(!isAdmin ? ownerLinks : []),
            ].map(({ href, label }) => (
              <Link key={href} href={href} className={quickLinkClass}>
                {label}
              </Link>
            ))}
          </nav>
        </section>
      ) : pathname === "/worship" ? (
        <>
          <section
            className={cardClass}
            aria-labelledby="sidebar-languages-heading"
          >
            <p className={eyebrowClass}>SONG LIBRARY</p>
            <h2
              id="sidebar-languages-heading"
              className="mt-1 text-lg font-bold text-[#243d33]"
            >
              Browse by language
            </h2>
            <LanguageShortcuts languages={languages} />
          </section>
          <section className={cardClass} aria-labelledby="sidebar-plan-heading">
            <p className={eyebrowClass}>WORSHIP PLANNING</p>
            <h2
              id="sidebar-plan-heading"
              className="mt-1 text-base font-bold text-[#243d33]"
            >
              Plan a service
            </h2>
            <p className="mt-2 text-xs leading-5 text-[#68756d]">
              Owner Group plans are private to assigned group accounts.
            </p>
            <Link
              href="/worship/current-week"
              className={`${quickLinkClass} mt-2`}
            >
              View this week&apos;s plan
            </Link>
            <Link href="/plan" className={quickLinkClass}>
              Future Worship Plans
            </Link>
          </section>
        </>
      ) : pathname === "/" ? (
        <>
          <section
            className={cardClass}
            aria-labelledby="sidebar-week-heading"
          >
            <p className={eyebrowClass}>YOUR WORSHIP WEEK</p>
            <h2
              id="sidebar-week-heading"
              className="mt-1 text-lg font-bold text-[#243d33]"
            >
              This week
            </h2>
            <p className="mt-2 text-xs leading-5 text-[#68756d]">
              Review your Owner Group&apos;s plan when signed in.
            </p>
            <Link
              href="/worship/current-week"
              className={`${quickLinkClass} mt-2`}
            >
              View this week&apos;s plan
            </Link>
            <Link href="/plan" className={quickLinkClass}>
              Future Worship Plans
            </Link>
          </section>
          <section
            className={cardClass}
            aria-labelledby="sidebar-home-languages-heading"
          >
            <p className={eyebrowClass}>SONG LIBRARY</p>
            <h2
              id="sidebar-home-languages-heading"
              className="mt-1 text-base font-bold text-[#243d33]"
            >
              Browse languages
            </h2>
            <LanguageShortcuts languages={languages} />
          </section>
        </>
      ) : pathname === "/worship/current-week" ? (
        <section className={cardClass} aria-labelledby="sidebar-current-heading">
          <p className={eyebrowClass}>WORSHIP PLANNING</p>
          <h2
            id="sidebar-current-heading"
            className="mt-1 text-lg font-bold text-[#243d33]"
          >
            This week&apos;s set
          </h2>
          <p className="mt-2 text-xs leading-5 text-[#68756d]">
            Review your Owner Group&apos;s plan or browse songs.
          </p>
          <Link href="/worship" className={`${quickLinkClass} mt-2`}>
            Browse songs
          </Link>
          <Link href="/plan" className={quickLinkClass}>
            Future Worship Plans
          </Link>
        </section>
      ) : pathname === "/plan" ? (
        <section className={cardClass} aria-labelledby="sidebar-future-heading">
          <p className={eyebrowClass}>LOOKING AHEAD</p>
          <h2
            id="sidebar-future-heading"
            className="mt-1 text-lg font-bold text-[#243d33]"
          >
            Plan a worship set
          </h2>
          <p className="mt-2 text-xs leading-5 text-[#68756d]">
            View your Owner Group&apos;s plans or browse songs.
          </p>
          <Link href="/worship" className={`${quickLinkClass} mt-2`}>
            Browse songs
          </Link>
          <Link href="/worship/current-week" className={quickLinkClass}>
            View this week
          </Link>
        </section>
      ) : pathname.startsWith("/worship/") ? (
        <section className={cardClass} aria-labelledby="sidebar-library-heading">
          <p className={eyebrowClass}>SONG LIBRARY</p>
          <h2
            id="sidebar-library-heading"
            className="mt-1 text-lg font-bold text-[#243d33]"
          >
            Keep exploring
          </h2>
          <Link href="/worship" className={`${quickLinkClass} mt-2`}>
            Browse all songs
          </Link>
          <Link href="/worship/current-week" className={quickLinkClass}>
            View this week
          </Link>
        </section>
      ) : (
        <section className={cardClass} aria-labelledby="sidebar-quick-heading">
          <p className={eyebrowClass}>QUICK LINKS</p>
          <h2
            id="sidebar-quick-heading"
            className="mt-1 text-lg font-bold text-[#243d33]"
          >
            Worship resources
          </h2>
          <Link href="/worship" className={`${quickLinkClass} mt-2`}>
            Browse songs
          </Link>
          <Link href="/worship/current-week" className={quickLinkClass}>
            This week&apos;s plan
          </Link>
          <Link href="/plan" className={quickLinkClass}>
            Future Worship Plans
          </Link>
        </section>
      )}
    </aside>
  );
}
