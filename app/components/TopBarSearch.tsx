export default function TopBarSearch() {
  return (
    <form
      action="/worship/search"
      method="get"
      role="search"
      className="flex w-full items-center gap-2 rounded-xl border border-[#e2e5dc] bg-[#f7f8f4] p-1.5 focus-within:border-[#9bb29d] focus-within:ring-2 focus-within:ring-[#dce8dd] sm:max-w-sm"
    >
      <label htmlFor="song-search" className="sr-only">
        Search songs or lyrics, with a Google search option
      </label>
      <input
        id="song-search"
        type="search"
        name="q"
        placeholder="Search on Google"
        className="min-w-0 flex-1 bg-transparent px-2 py-1.5 text-sm text-[#24352f] outline-none placeholder:text-[#89938b]"
      />
      <button
        type="submit"
        aria-label="Search"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#315d4d] text-white transition hover:bg-[#254c3e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315d4d]"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="h-4 w-4"
          fill="none"
        >
          <circle
            cx="10.8"
            cy="10.8"
            r="6.3"
            stroke="currentColor"
            strokeWidth="1.8"
          />
          <path
            d="m15.5 15.5 4 4"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="1.8"
          />
        </svg>
      </button>
    </form>
  );
}