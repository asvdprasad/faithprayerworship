import Link from "next/link";
import { searchSongs } from "../../lib/worshipService";

export default async function WorshipSearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const params = await searchParams;
  const query = (Array.isArray(params.q) ? params.q[0] : params.q)?.trim() || "";
  const results = query ? await searchSongs(query) : [];

  return (
    <div className="rounded-xl bg-white p-6 shadow">
      <h1 className="mb-4 text-2xl font-bold">Search Worship Songs</h1>

      {query ? (
        <div className="mb-6 space-y-3">
          <p className="text-gray-600">
            Results for: <span className="font-semibold">{query}</span>
          </p>
          <a
            href={`https://www.google.com/search?q=${encodeURIComponent(query)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center rounded-xl bg-[#315d4d] px-4 text-sm font-semibold text-white transition hover:bg-[#254c3e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315d4d]"
          >
            Search Google (opens in a new tab)
          </a>
        </div>
      ) : (
        <p className="mb-6 text-gray-600">Enter a search term above.</p>
      )}

      {query && results.length === 0 && (
        <p className="text-red-600">No songs found in the song library.</p>
      )}

      <div className="space-y-3">
        {results.map((song) => (
          <div key={song.slug} className="rounded-lg border p-4 hover:bg-gray-50">
            <Link
              href={`/worship/${song.slug}`}
              className="text-lg font-semibold text-blue-700"
            >
              {song.title}
            </Link>

            <p className="mt-2 line-clamp-2 text-sm text-gray-600">
              {song.lyrics}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}