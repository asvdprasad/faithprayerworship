"use client";

import Link from "next/link";
import {
  useMemo,
  useState,
  useTransition,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import PlanSongList from "@/app/components/PlanSongList";
import { comparePlanDatesNewestFirst } from "@/app/lib/worshipPlanDates";
import {
  appendCurrentWeekSongs,
  appendMultiWeekSongs,
  clearCurrentWeek,
  clearMultiWeekForWeek,
  deleteSongsFromJson,
} from "@/app/actions/songActions";

type SongLanguage = {
  id: string;
  label: string;
};

type Song = {
  slug: string;
  title: string;
  languageId: string;
  deletionTarget: { storageKey: string; songId: string } | null;
};

type Props = {
  songs: Song[];
  languages: SongLanguage[];
  selectedLanguageId: string;
  mode?: "browse" | "manage-current" | "manage-future" | "manage-songs";
  isAdmin?: boolean;
  groupId?: string;
  groupName?: string;
  currentWeekSongs?: string[];
  futurePlans?: Record<string, string[]>;
};

const letters = ["All", ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];

export default function WorshipSongsSelector({
  songs,
  languages,
  selectedLanguageId,
  mode = "browse",
  isAdmin = false,
  groupId,
  groupName = "Owner Group",
  currentWeekSongs = [],
  futurePlans = {},
}: Props) {
  const router = useRouter();
  const selectorPath =
    mode === "browse"
      ? "/worship"
      : mode === "manage-current"
        ? "/admin/current-week"
        : mode === "manage-future"
          ? "/admin/plan"
          : "/admin/songs";
  const groupQuery = groupId
    ? `group=${encodeURIComponent(groupId)}&`
    : "";

  const [searchInput, setSearchInput] = useState("");
  const [activeSearch, setActiveSearch] = useState("");
  const selectedLanguage = selectedLanguageId;
  const [selectedLetter, setSelectedLetter] = useState("All");
  const [selectedSongs, setSelectedSongs] = useState<string[]>([]);
  const [week, setWeek] = useState("");
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"success" | "error" | "">("");
  const [isPending, startTransition] = useTransition();

  const languageCounts = useMemo(() => {
    const counts: Record<string, number> = {};

    for (const song of songs) {
      counts[song.languageId] = (counts[song.languageId] ?? 0) + 1;
    }

    return counts;
  }, [songs]);

  const languageLabels = useMemo(() => {
    const labels: Record<string, string> = {};

    for (const language of languages) {
      labels[language.id] = language.label;
    }

    return labels;
  }, [languages]);

  const filteredSongs = useMemo(() => {
    const query = activeSearch.trim().toLowerCase();

    return songs.filter((song) => {
      const title = song.title.toLowerCase();
      const matchesLanguage =
        selectedLanguage === "all" || song.languageId === selectedLanguage;
      const matchesLetter =
        selectedLetter === "All" ||
        title.startsWith(selectedLetter.toLowerCase());
      const matchesSearch = !query || title.includes(query);

      return matchesLanguage && matchesLetter && matchesSearch;
    });
  }, [songs, selectedLanguage, selectedLetter, activeSearch]);

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query = searchInput.trim();
    setActiveSearch(query);
    if (query) {
      setSelectedLetter("All");
      if (selectedLanguage !== "all") {
        router.push(`${selectorPath}?${groupQuery}language=all`, {
          scroll: false,
        });
      }
    }
  };

  const handleCheckboxChange = (songSlug: string, checked: boolean) => {
    setSelectedSongs((previousSongs) => {
      if (checked) {
        return [...new Set([...previousSongs, songSlug])];
      }

      return previousSongs.filter((slug) => slug !== songSlug);
    });
  };

  const handleDeleteSong = (song: Song) => {
    const target = song.deletionTarget;
    if (
      !isAdmin ||
      (mode !== "manage-songs" && mode !== "browse") ||
      !target
    ) {
      return;
    }

    const language = languageLabels[song.languageId] ?? song.languageId;
    if (
      !window.confirm(
        `Permanently delete "${song.title}" from the ${language} song database? This cannot be undone.`
      )
    ) {
      return;
    }

    setMessage("");
    startTransition(async () => {
      try {
        const result = await deleteSongsFromJson([target]);
        setMessage(result.message);
        setMessageType(result.success ? "success" : "error");
        if (result.success && result.deleted.length > 0) {
          setSelectedSongs((previousSongs) =>
            previousSongs.filter((slug) => slug !== song.slug)
          );
          router.refresh();
        }
      } catch (error) {
        setMessage(
          error instanceof Error ? error.message : "Unable to delete song."
        );
        setMessageType("error");
      }
    });
  };

  const handleAddToCurrentWeek = () => {
    setMessage("");

    if (selectedSongs.length === 0) {
      setMessage("Please select at least one song.");
      setMessageType("error");
      return;
    }

    startTransition(async () => {
      if (!groupId) {
        setMessage("Select an Owner Group before managing its plan.");
        setMessageType("error");
        return;
      }

      const result = await appendCurrentWeekSongs(groupId, selectedSongs);
      setMessage(result.message);
      setMessageType(result.success ? "success" : "error");

      if (result.success) {
        setSelectedSongs([]);
        router.refresh();
      }
    });
  };

  const handleAddToMultiWeek = () => {
    setMessage("");

    if (!week) {
      setMessage("Please select a date.");
      setMessageType("error");
      return;
    }

    if (selectedSongs.length === 0) {
      setMessage("Please select at least one song.");
      setMessageType("error");
      return;
    }

    startTransition(async () => {
      if (!groupId) {
        setMessage("Select an Owner Group before managing its plan.");
        setMessageType("error");
        return;
      }

      const result = await appendMultiWeekSongs(groupId, week, selectedSongs);

      setMessage(result.message);
      setMessageType(result.success ? "success" : "error");

      if (result.success) {
        setSelectedSongs([]);
        setWeek("");
        router.refresh();
      }
    });
  };

  const handleClearCurrentWeek = () => {
    if (!groupId) {
      setMessage("Select an Owner Group before managing its plan.");
      setMessageType("error");
      return;
    }

    if (
      !window.confirm(
        `Delete the current-week plan for ${groupName}? This cannot be undone.`
      )
    ) {
      return;
    }

    setMessage("");
    startTransition(async () => {
      const result = await clearCurrentWeek(groupId);
      setMessage(result.message);
      setMessageType(result.success ? "success" : "error");
      if (result.success) {
        router.refresh();
      }
    });
  };

  const handleClearFutureWeek = (date: string) => {
    if (!groupId) {
      setMessage("Select an Owner Group before managing its plan.");
      setMessageType("error");
      return;
    }

    if (
      !window.confirm(
        `Delete the ${date} future plan for ${groupName}? This cannot be undone.`
      )
    ) {
      return;
    }

    setMessage("");
    startTransition(async () => {
      const result = await clearMultiWeekForWeek(groupId, date);
      setMessage(result.message);
      setMessageType(result.success ? "success" : "error");
      if (result.success) {
        router.refresh();
      }
    });
  };

  const languageOptions = [
    { id: "all", label: "All languages", count: songs.length },
    ...languages.map((language) => ({
      ...language,
      count: languageCounts[language.id] ?? 0,
    })),
  ];

  return (
    <div className="overflow-hidden rounded-3xl border border-[#e5e3d9] bg-white shadow-sm">
      <div className="space-y-5 border-b border-[#e9e7df] p-4 sm:p-5">
        <form
          onSubmit={handleSearch}
          role="search"
          className="flex flex-col gap-2 sm:flex-row"
        >
          <label htmlFor="worship-song-filter" className="sr-only">
            Search song titles
          </label>
          <input
            id="worship-song-filter"
            type="search"
            value={searchInput}
            onChange={(event) => {
              const value = event.target.value;
              setSearchInput(value);
              if (!value.trim()) {
                setActiveSearch("");
              }
            }}
            placeholder="Search song titles across all languages"
            className="min-h-11 w-full rounded-xl border border-[#dfe3da] bg-[#fafbf8] px-3 text-sm text-[#24352f] outline-none placeholder:text-[#89938b] focus:border-[#9bb29d] focus:ring-2 focus:ring-[#dce8dd]"
          />
          <button
            type="submit"
            className="min-h-11 rounded-xl bg-[#315d4d] px-5 text-sm font-semibold text-white transition hover:bg-[#254c3e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315d4d]"
          >
            Search
          </button>
        </form>

        <div id="language-filter">
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#40544a]">
              Browse by language
            </h2>
            <p className="text-xs text-[#89938b]">
              Choose a language to filter the song list.
            </p>
          </div>
          <div
            role="group"
            aria-label="Filter songs by language"
            className="flex flex-wrap gap-2"
          >
            {languageOptions.map((language) => {
              const isSelected = selectedLanguage === language.id;

              return (
                <Link
                  key={language.id}
                  href={`${selectorPath}?${groupQuery}language=${encodeURIComponent(language.id)}#language-filter`}
                  onClick={() => {
                    setSearchInput("");
                    setActiveSearch("");
                    setSelectedLetter("All");
                  }}
                  aria-current={isSelected ? "page" : undefined}
                  className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315d4d] ${
                    isSelected
                      ? "border-[#315d4d] bg-[#315d4d] text-white"
                      : "border-[#dfe5dc] bg-white text-[#4c5c53] hover:border-[#b8cbb9] hover:bg-[#f5f8f3]"
                  }`}
                >
                  <span>{language.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-xs ${
                      isSelected
                        ? "bg-white/15 text-white"
                        : "bg-[#f1f4ef] text-[#68756d]"
                    }`}
                  >
                    {language.count}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>

        <div>
          <h2 className="mb-2 text-sm font-semibold text-[#40544a]">
            Filter alphabetically
          </h2>
          <div
            aria-label="Filter songs by first letter"
            className="overflow-x-auto pb-1"
          >
            <div className="flex min-w-max gap-1.5">
              {letters.map((letter) => {
                const isSelected = selectedLetter === letter;

                return (
                  <button
                    key={letter}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedLetter(letter)}
                    className={`min-h-9 min-w-9 rounded-lg border px-2.5 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#315d4d] ${
                      isSelected
                        ? "border-[#315d4d] bg-[#edf3ec] text-[#254c3e]"
                        : "border-[#e3e5de] bg-white text-[#68756d] hover:bg-[#f5f8f3]"
                    }`}
                  >
                    {letter}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[#68756d]">
          <p>
            Showing {filteredSongs.length} song
            {filteredSongs.length === 1 ? "" : "s"}
            {selectedLanguage !== "all"
              ? ` in ${languageLabels[selectedLanguage] ?? selectedLanguage}`
              : ""}
            {activeSearch ? ` matching "${activeSearch}"` : ""}
            {selectedLetter !== "All" ? ` · Letter: ${selectedLetter}` : ""}
          </p>
          {selectedSongs.length > 0 ? (
            <p className="font-medium text-[#315d4d]">
              {selectedSongs.length} selected
            </p>
          ) : null}
        </div>
      </div>

      <div className="max-h-[55vh] space-y-0.5 overflow-y-auto bg-[#fafbf8] p-3 sm:p-4 md:max-h-[460px]">
        {filteredSongs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#dfe3da] bg-white p-6 text-center">
            <p className="font-semibold text-[#40544a]">
              No songs match those filters.
            </p>
            <Link
              href={`${selectorPath}?${groupQuery}language=all#language-filter`}
              onClick={() => {
                setSelectedLetter("All");
                setSearchInput("");
                setActiveSearch("");
              }}
              className="mt-2 text-sm font-semibold text-[#315d4d] underline-offset-4 hover:underline"
            >
              Clear filters
            </Link>
          </div>
        ) : (
          filteredSongs.map((song) => (
            <div
              key={song.slug}
              className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-[#e5e7df] px-3 py-1 transition odd:bg-[#f0f7f3] even:bg-[#f1f5fb] hover:border-[#cbd8cb] hover:bg-[#e8f1eb]"
            >
              <span className="min-w-0 flex-1">
                <Link
                  href={`/worship/${song.slug}`}
                  className="block truncate text-sm font-semibold text-[#315d4d] hover:underline sm:text-base"
                >
                  {song.title}
                </Link>
                {selectedLanguage === "all" ? (
                  <span className="mt-1 inline-block rounded-full bg-[#f1f4ef] px-2.5 py-0.5 text-xs text-[#68756d]">
                    {languageLabels[song.languageId] ?? "Unassigned"}
                  </span>
                ) : null}
              </span>
              {isAdmin &&
              (mode === "manage-songs" || mode === "browse") &&
              song.deletionTarget ? (
                <button
                  type="button"
                  disabled={isPending}
                  aria-label={`Delete ${song.title} (${languageLabels[song.languageId] ?? song.languageId})`}
                  onClick={() => handleDeleteSong(song)}
                  className="min-h-9 rounded-lg border border-red-200 px-3 text-xs font-semibold text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Delete
                </button>
              ) : null}
              {mode === "manage-current" || mode === "manage-future" ? (
                <label className="flex shrink-0 items-center">
                  <input
                    type="checkbox"
                    aria-label={`Select ${song.title}`}
                    checked={selectedSongs.includes(song.slug)}
                    onChange={(event) =>
                      handleCheckboxChange(song.slug, event.target.checked)
                    }
                    className="h-5 w-5 accent-[#315d4d]"
                  />
                </label>
              ) : null}
            </div>
          ))
        )}
      </div>

      {mode !== "browse" ? (
        <div className="space-y-3 border-t border-[#e9e7df] bg-[#fffefa] p-4 sm:p-5">
        <div
          aria-live="polite"
          className={`min-h-5 text-sm ${
            messageType === "error"
              ? "font-medium text-[#9a4c45]"
              : messageType === "success"
                ? "font-medium text-[#315d4d]"
                : "text-[#68756d]"
          }`}
        >
          {message}
        </div>

        {mode === "manage-current" ? (
          <>
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <button
                type="button"
                onClick={handleAddToCurrentWeek}
                disabled={isPending}
                className="min-h-11 rounded-xl bg-[#315d4d] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#254c3e] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isPending ? "Saving..." : "Add selected songs to this week"}
              </button>
              {currentWeekSongs.length > 0 ? (
                <button
                  type="button"
                  onClick={handleClearCurrentWeek}
                  disabled={isPending}
                  className="min-h-11 rounded-xl border border-red-200 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
                >
                  {isAdmin
                    ? `Delete ${groupName}'s current-week plan`
                    : "Clear current-week plan"}
                </button>
              ) : null}
            </div>
            <section aria-labelledby="selected-current-week-heading">
              <h2
                id="selected-current-week-heading"
                className="font-semibold text-[#315d4d]"
              >
                Current plan for {groupName}
              </h2>
              {currentWeekSongs.length === 0 ? (
                <p className="mt-1 text-sm text-[#68756d]">
                  No songs selected for this week.
                </p>
              ) : (
                <PlanSongList
                  className="mt-2"
                  songs={currentWeekSongs.map((slug) => ({
                    slug,
                    title: songs.find((song) => song.slug === slug)?.title ?? slug,
                  }))}
                />
              )}
            </section>
          </>
        ) : null}

        {mode === "manage-future" ? (
          <>
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <label className="flex min-h-11 items-center gap-2 text-sm text-[#68756d]">
                <span>Choose a date</span>
                <input
                  type="date"
                  aria-label="Choose a date for a future plan"
                  value={week}
                  onChange={(event) => setWeek(event.target.value)}
                  min={new Date().toISOString().split("T")[0]}
                  className="min-h-11 rounded-xl border border-[#dfe3da] bg-white px-3 text-sm text-[#40544a] focus:border-[#9bb29d] focus:outline-none focus:ring-2 focus:ring-[#dce8dd]"
                />
              </label>
              <button
                type="button"
                onClick={handleAddToMultiWeek}
                disabled={isPending}
                className="min-h-11 rounded-xl bg-[#9a7941] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#806334] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isPending ? "Saving..." : "Add selected songs to date"}
              </button>
            </div>
            <p className="text-xs text-[#89938b]">
              You can plan songs for up to 3 upcoming dates.
            </p>
            <section aria-labelledby="existing-future-plans-heading">
              <h2
                id="existing-future-plans-heading"
                className="font-semibold text-[#315d4d]"
              >
                Future Worship Plans for {groupName}
              </h2>
              {Object.keys(futurePlans).length === 0 ? (
                <p className="mt-1 text-sm text-[#68756d]">
                  No future plans yet.
                </p>
              ) : (
                <ul className="mt-2 space-y-3">
                  {Object.entries(futurePlans)
                    .sort(comparePlanDatesNewestFirst)
                    .map(([date, slugs]) => (
                      <li
                        key={date}
                        className="flex flex-col gap-2 rounded-xl border border-[#e5e7df] p-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div>
                          <p className="font-medium text-[#315d4d]">{date}</p>
                          <p className="text-sm text-[#68756d]">
                            {slugs
                              .map(
                                (slug) =>
                                  songs.find((song) => song.slug === slug)
                                    ?.title ?? slug
                              )
                              .join(", ")}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleClearFutureWeek(date)}
                          className="min-h-9 self-start rounded-lg border border-red-200 px-3 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60 sm:self-auto"
                        >
                          {isAdmin ? "Delete plan" : "Clear date"}
                        </button>
                      </li>
                    ))}
                </ul>
              )}
            </section>
          </>
        ) : null}
      </div>
      ) : null}
    </div>
  );
}
