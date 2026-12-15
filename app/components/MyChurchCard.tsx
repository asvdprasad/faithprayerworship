"use client";

import { usePathname } from "next/navigation";

export default function MyChurchCard({ url }: { url: string }) {
  if (usePathname() !== "/") {
    return null;
  }

  return (
    <section className="rounded-2xl border border-[#e5e3d9] bg-white p-5 shadow-sm sm:col-start-2 lg:col-auto">
      <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-[#66806e]">
        My Church
      </h2>
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-3 inline-block text-sm font-semibold text-[#315d4d] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315d4d]"
      >
        Visit My Church (opens in a new tab)
      </a>
    </section>
  );
}
