import Link from "next/link";
import { getDailyVerse } from "./lib/bibleService";
import { getDailyChapter, getDailyPrayer } from "./lib/dailyDevotional";

export default async function HomePage() {
  const verse = await getDailyVerse();
  const chapter = getDailyChapter();
  const prayer = getDailyPrayer();

  return (
    <div className="space-y-8">
      <section
        aria-labelledby="daily-devotional-heading"
        className="rounded-3xl border border-[#e5e3d9] bg-[#fffefa] p-4 shadow-sm sm:p-6"
      >
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#9a7941]">
            A moment for today
          </p>
          <h2
            id="daily-devotional-heading"
            className="mt-1 text-2xl font-bold tracking-tight text-[#243d33]"
          >
            Daily devotional
          </h2>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl bg-[#f7f6f1] p-4">
            <h3 className="text-base font-bold text-[#315d4d]">Daily verse</h3>
            {verse.reference ? (
              <p className="mt-2 text-sm font-semibold text-[#66806e]">
                {verse.reference}
              </p>
            ) : null}
            <blockquote className="mt-1 whitespace-pre-line text-[15px] leading-7 text-[#4e5d55]">
              {verse.text}
            </blockquote>
          </div>

          <div className="rounded-2xl bg-[#f7f6f1] p-4">
            <h3 className="text-base font-bold text-[#315d4d]">
              A prayer for all
            </h3>
            <p className="mt-2 text-[15px] leading-7 text-[#4e5d55]">
              {prayer}
            </p>
          </div>
        </div>

        <div className="mt-3 rounded-2xl border border-[#e5e3d9] bg-white p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h3 className="text-lg font-bold text-[#315d4d]">
              Daily Bible chapter
            </h3>
            <p className="text-sm font-semibold text-[#66806e]">
              {chapter.reference} · WEB
            </p>
          </div>
          <div
            aria-label={`Scrollable text for ${chapter.reference}`}
            className="mt-3 max-h-56 touch-pan-y overflow-y-auto overscroll-contain rounded-xl bg-[#fffefa] px-3 py-2 text-[15px] leading-7 text-[#4e5d55] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315d4d] sm:max-h-72 sm:text-base"
            tabIndex={0}
          >
            <p className="whitespace-pre-line">{chapter.text}</p>
          </div>
          <p className="mt-2 text-xs leading-5 text-[#68756d]">
            World English Bible (WEB), public domain. The eBible chapter text is
            provided without verse numbers.{" "}
            <a
              className="underline underline-offset-2 hover:text-[#315d4d]"
              href="https://ebible.org/engwebp/"
              rel="noreferrer"
              target="_blank"
            >
              Source and terms
            </a>
          </p>
        </div>
      </section>

      <section className="rounded-3xl border border-[#e5e3d9] bg-white p-6 shadow-sm sm:p-8">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#66806e]">
          Welcome
        </p>
        <h1 className="mt-2 max-w-2xl text-3xl font-bold tracking-tight text-[#243d33] sm:text-4xl">
          Make room for a moment of faith.
        </h1>
        <p className="mt-3 max-w-2xl leading-7 text-[#68756d]">
          Find a song, prepare a worship plan, or take a quiet moment with
          today&apos;s verse.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/worship"
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#315d4d] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#254c3e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315d4d]"
          >
            Browse worship songs
          </Link>
          <Link
            href="/worship/current-week"
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#d8e0d7] bg-[#f7f9f6] px-5 py-2.5 text-sm font-semibold text-[#315d4d] transition hover:bg-[#edf2ec] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315d4d]"
          >
            View this week&apos;s plan
          </Link>
        </div>
      </section>

      <section aria-labelledby="next-steps-heading">
        <div className="mb-4">
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#66806e]">
            Explore
          </p>
          <h2
            id="next-steps-heading"
            className="mt-1 text-2xl font-bold tracking-tight text-[#243d33]"
          >
            What would you like to do?
          </h2>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <Link
            href="/worship"
            className="group rounded-2xl border border-[#e5e3d9] bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-[#cbd8cb] hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315d4d]"
          >
            <span className="text-sm font-semibold text-[#9a7941]">01</span>
            <h3 className="mt-3 text-lg font-bold text-[#315d4d]">
              Explore songs
            </h3>
            <p className="mt-2 text-sm leading-6 text-[#68756d]">
              Browse lyrics and find songs for your next time of worship.
            </p>
            <span className="mt-4 inline-block text-sm font-semibold text-[#315d4d] group-hover:underline">
              Open song library
            </span>
          </Link>

          <Link
            href="/worship/current-week"
            className="group rounded-2xl border border-[#e5e3d9] bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-[#cbd8cb] hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315d4d]"
          >
            <span className="text-sm font-semibold text-[#9a7941]">02</span>
            <h3 className="mt-3 text-lg font-bold text-[#315d4d]">
              This week
            </h3>
            <p className="mt-2 text-sm leading-6 text-[#68756d]">
              See the songs selected for the current worship plan.
            </p>
            <span className="mt-4 inline-block text-sm font-semibold text-[#315d4d] group-hover:underline">
              View this week&apos;s songs
            </span>
          </Link>

          <Link
            href="/plan"
            className="group rounded-2xl border border-[#e5e3d9] bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-[#cbd8cb] hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315d4d]"
          >
            <span className="text-sm font-semibold text-[#9a7941]">03</span>
            <h3 className="mt-3 text-lg font-bold text-[#315d4d]">
              Future Worship Plans
            </h3>
            <p className="mt-2 text-sm leading-6 text-[#68756d]">
              Keep future worship selections together and easy to revisit.
            </p>
            <span className="mt-4 inline-block text-sm font-semibold text-[#315d4d] group-hover:underline">
              Open your plans
            </span>
          </Link>
        </div>
      </section>
    </div>
  );
}