import type { ReactNode } from "react";

type Props = {
  name: string;
  summary: string;
  defaultOpen: boolean;
  index: number;
  children: ReactNode;
};

export default function GroupPlanCard({ name, summary, defaultOpen, index, children }: Props) {
  return (
    <details
      open={defaultOpen}
      className={`group rounded-2xl shadow ${
        index % 2 === 0 ? "bg-[#f0f7f3]" : "bg-[#f1f5fb]"
      }`}
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-2xl p-6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700">
        <h2 className="min-w-0">
          <span className="block break-words text-xl font-bold text-blue-900">
            {name}
          </span>
          <span className="mt-1 block text-sm text-gray-600">{summary}</span>
        </h2>
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-5 w-5 shrink-0 text-blue-900 transition-transform group-open:rotate-180"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </summary>
      <div className="space-y-4 px-6 pb-6">{children}</div>
    </details>
  );
}
