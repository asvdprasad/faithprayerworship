import Link from "next/link";

type Props = {
  activePlan: "current" | "future";
  groupId: string;
  languageId: string;
};

export default function PlanNavigation({ activePlan, groupId, languageId }: Props) {
  const query = new URLSearchParams({ group: groupId, language: languageId });
  const links = [
    {
      id: "current",
      label: "Current Week",
      description: "Prepare this week's worship",
      href: `/admin/current-week?${query}`,
    },
    {
      id: "future",
      label: "Future Plans",
      description: "Plan upcoming worship dates",
      href: `/admin/plan?${query}`,
    },
  ];

  return (
    <nav
      aria-label="Worship plan type"
      className="rounded-2xl border border-[#e5e3d9] bg-white p-4 shadow-sm sm:p-5"
    >
      <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#788b82]">
        Choose a plan
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        {links.map((link) => (
          <Link
            key={link.id}
            href={link.href}
            aria-current={link.id === activePlan ? "page" : undefined}
            className={`flex min-h-16 items-center gap-3 rounded-xl border px-4 py-3 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426f5c] ${
              link.id === activePlan
                ? "border-[#315d4d] bg-[#315d4d] text-white shadow-sm"
                : "border-[#e5e7df] bg-[#fafbf8] text-[#315d4d] hover:border-[#b8cdbb] hover:bg-[#f1f5ef]"
            }`}
          >
            <span
              aria-hidden="true"
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                link.id === activePlan ? "bg-white/15" : "bg-[#e7efe6]"
              }`}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-5 w-5"
              >
                <rect x="3" y="5" width="18" height="16" rx="2" />
                <path d="M7 3v4M17 3v4M3 10h18" />
                {link.id === "current" ? (
                  <path d="m8 15 2.5 2.5L16 12" />
                ) : (
                  <path d="M12 13v5M9.5 15.5h5" />
                )}
              </svg>
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold">{link.label}</span>
              <span
                className={`mt-0.5 block text-xs ${
                  link.id === activePlan ? "text-white/80" : "text-[#68756d]"
                }`}
              >
                {link.description}
              </span>
            </span>
          </Link>
        ))}
      </div>
    </nav>
  );
}
