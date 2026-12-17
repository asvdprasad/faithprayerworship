import Link from "next/link";

type PlanSong = {
  slug: string;
  title: string;
  href?: string;
};

export default function PlanSongList({
  songs,
  className = "",
}: {
  songs: PlanSong[];
  className?: string;
}) {
  return (
    <ul className={`space-y-0.5 ${className}`}>
      {songs.map((song) => (
        <li
          key={song.slug}
          className={`rounded-xl border border-[#e5e7df] transition odd:bg-[#f0f7f3] even:bg-[#f1f5fb] ${
            song.href ? "hover:border-[#cbd8cb] hover:bg-[#e8f1eb]" : ""
          }`}
        >
          {song.href ? (
            <Link
              href={song.href}
              className="flex min-h-11 items-center justify-between gap-2 px-3 py-1 text-sm font-normal text-[#315d4d] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315d4d] sm:text-base"
            >
              <span className="min-w-0 break-words">{song.title}</span>
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-4 w-4 shrink-0 text-[#678576]"
              >
                <path d="m9 18 6-6-6-6" />
              </svg>
            </Link>
          ) : (
            <span className="flex min-h-11 items-center px-3 py-1 text-sm font-normal text-[#315d4d] sm:text-base">
              <span className="min-w-0 break-words">{song.title}</span>
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
