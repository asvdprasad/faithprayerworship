"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { restoreSongVersion, updateSong } from "@/app/actions/songEditActions";
import { getChordSheetError, MAX_CHORD_SHEET_BYTES } from "@/app/lib/chordSheet";

type EditableSong = {
  slug: string;
  title: string;
  languageId: string;
  lyrics: Record<string, string[]>;
  songOrder: string[];
  chordNotes: string;
  chordSheet: string;
  script: string;
  author: string;
  categories: string[];
  copyrightStatus: string;
  sourceUrl: string;
  isActive: boolean;
  revision: number;
};

type SongEditorProps = {
  song: EditableSong;
  languages: { id: string; label: string }[];
  previousVersion: {
    lyrics: Record<string, string[]>;
    songOrder: string[];
    chordNotes: string;
    chordSheet: string;
    savedAt: string;
  } | null;
  canRestore: boolean;
};

const inputClass = "mt-1 w-full rounded border bg-gray-50 px-3 py-2";
const labelClass = "block text-sm font-medium text-gray-700";

export default function SongEditor({
  song,
  languages,
  previousVersion,
  canRestore,
}: SongEditorProps) {
  const router = useRouter();
  const [lyrics, setLyrics] = useState(song.lyrics);
  const [songOrder, setSongOrder] = useState(song.songOrder);
  const [newSection, setNewSection] = useState("");
  const [sectionError, setSectionError] = useState("");
  const [categories, setCategories] = useState(song.categories.join(", "));
  const [categoriesEdited, setCategoriesEdited] = useState(false);
  const [message, setMessage] = useState<{
    success: boolean;
    message: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [chordSheet, setChordSheet] = useState(song.chordSheet);
  const [savedChordSheet, setSavedChordSheet] = useState(song.chordSheet);
  const [chordSheetError, setChordSheetError] = useState("");
  const [readingSheet, setReadingSheet] = useState(false);
  const [showPrevious, setShowPrevious] = useState(false);
  const sheetReadId = useRef(0);

  const sections = Array.from(
    new Set([...songOrder.filter((key) => Object.hasOwn(lyrics, key)), ...Object.keys(lyrics)])
  );

  function addSection() {
    const name = newSection.trim();
    if (!name) {
      setSectionError("Enter a section name.");
      return;
    }
    if (Object.hasOwn(lyrics, name)) {
      setSectionError("A section with that name already exists.");
      return;
    }
    setLyrics((current) => ({ ...current, [name]: [] }));
    setSongOrder((current) => current.includes(name) ? current : [...current, name]);
    setNewSection("");
    setSectionError("");
  }

  function removeSection(name: string) {
    setLyrics((current) => {
      const updated = { ...current };
      delete updated[name];
      return updated;
    });
    setSongOrder((current) => current.filter((section) => section !== name));
  }

  async function handleChordSheetFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    const readId = ++sheetReadId.current;
    setChordSheetError("");
    setReadingSheet(false);
    if (!file.name.toLowerCase().endsWith(".txt")) {
      setChordSheetError("Choose a .txt chord sheet.");
      return;
    }
    if (file.size > MAX_CHORD_SHEET_BYTES) {
      setChordSheetError("Chord sheets must be 256 KB or smaller.");
      return;
    }
    setReadingSheet(true);
    try {
      const bytes = await file.arrayBuffer();
      const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      if (readId !== sheetReadId.current) return;
      const error = getChordSheetError(text);
      if (error) {
        setChordSheetError(error);
      } else {
        setChordSheet(text);
      }
    } catch {
      if (readId === sheetReadId.current) {
        setChordSheetError("Unable to read the file as UTF-8 text.");
      }
    } finally {
      if (readId === sheetReadId.current) setReadingSheet(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || readingSheet) return;
    const sheetError = getChordSheetError(chordSheet);
    if (sheetError) {
      setChordSheetError(sheetError);
      return;
    }

    const formData = new FormData(event.currentTarget);
    formData.set("slug", song.slug);
    formData.set("revision", String(song.revision));
    formData.set("lyrics", JSON.stringify(lyrics));
    formData.set("songOrder", JSON.stringify(songOrder));
    formData.set(
      "categories",
      JSON.stringify(
        categoriesEdited
          ? categories.split(",").map((category) => category.trim()).filter(Boolean)
          : song.categories
      )
    );
    formData.set("isActive", song.isActive ? "true" : "false");

    setSaving(true);
    setMessage(null);
    try {
      const result = await updateSong(formData);
      setMessage(result);
      if (result.success) {
        setSavedChordSheet(chordSheet);
        router.refresh();
      }
    } catch {
      setMessage({ success: false, message: "Could not save the song. Please try again." });
    } finally {
      setSaving(false);
    }
  }

  async function handleRestore() {
    if (saving || readingSheet) return;
    if (!window.confirm(
      "Restore the previous lyrics, chord sheet and chord notes? Unsaved edits in this form will be discarded. The current saved version will become the previous version."
    )) return;
    setSaving(true);
    setMessage(null);
    try {
      const result = await restoreSongVersion(song.slug, song.revision);
      if (result.success) {
        window.location.reload();
      } else {
        setMessage(result);
        setSaving(false);
      }
    } catch {
      setMessage({ success: false, message: "Could not restore the previous version. Please try again." });
      setSaving(false);
    }
  }

  return (
    <div className="rounded-2xl bg-white p-6 shadow">
      <Link href={`/worship/${encodeURIComponent(song.slug)}`} className="text-sm text-blue-900 underline">
        Back to song
      </Link>
      <h1 className="mt-3 text-2xl font-bold">Edit song</h1>
      <p className="mt-2 text-sm text-gray-600">
        The song URL and slug ({song.slug}) stay the same when you change the title.
      </p>

      <form onSubmit={handleSubmit} className="mt-6">
        <fieldset disabled={saving} className="space-y-4">
        <div>
          <label htmlFor="song-title" className={labelClass}>Title</label>
          <input id="song-title" name="title" defaultValue={song.title} required className={inputClass} />
        </div>
        <div>
          <label htmlFor="song-language" className={labelClass}>Language</label>
          <select id="song-language" name="languageId" defaultValue={song.languageId} required className={inputClass}>
            {!languages.some((language) => language.id === song.languageId) && (
              <option value={song.languageId}>{song.languageId} (current)</option>
            )}
            {languages.map((language) => (
              <option key={language.id} value={language.id}>{language.label}</option>
            ))}
          </select>
        </div>

        <fieldset className="space-y-4">
          <legend className="font-semibold">Lyrics by section</legend>
          <p className="text-sm text-gray-600">
            Edit each section separately, one lyric line per line. Put chords in
            brackets, for example [C] or [F#m7], where they belong in the lyrics.
            Existing section order and repeats are retained. New sections are
            added at the end; removing a section removes all its appearances in the order.
          </p>
          {sections.map((section, index) => (
            <div key={section}>
              <label htmlFor={`lyric-section-${index}`} className={labelClass}>{section}</label>
              <textarea
                id={`lyric-section-${index}`}
                value={lyrics[section].join("\n")}
                onChange={(event) => {
                  const value = event.target.value;
                  setLyrics((current) => ({ ...current, [section]: value.split("\n") }));
                }}
                rows={Math.max(3, Math.min(lyrics[section].length, 10))}
                className={inputClass}
              />
              <button
                type="button"
                onClick={() => removeSection(section)}
                aria-label={`Remove section ${section}`}
                className="mt-1 text-sm text-red-700 underline"
              >
                Remove section
              </button>
            </div>
          ))}
          {sections.length === 0 && <p className="text-sm text-gray-600">This song has no lyric sections.</p>}
          <div>
            <label htmlFor="new-lyric-section" className={labelClass}>New section name</label>
            <input
              id="new-lyric-section"
              value={newSection}
              onChange={(event) => {
                setNewSection(event.target.value);
                setSectionError("");
              }}
              aria-invalid={Boolean(sectionError)}
              aria-describedby={sectionError ? "new-section-error" : undefined}
              className={inputClass}
            />
            <button type="button" onClick={addSection} className="mt-2 rounded border px-3 py-2 text-sm font-medium hover:bg-gray-100">
              Add section
            </button>
            {sectionError && <p id="new-section-error" role="alert" className="mt-1 text-sm text-red-700">{sectionError}</p>}
          </div>
        </fieldset>

        <div>
          <label htmlFor="chord-sheet-file" className={labelClass}>Upload chord sheet (.txt)</label>
          <input
            id="chord-sheet-file"
            type="file"
            accept=".txt,text/plain"
            onChange={handleChordSheetFile}
            className={inputClass}
          />
          <p className="mt-1 text-sm text-gray-600">
            Upload or paste a UTF-8 text sheet containing lyrics and chords, up to 256 KB.
            The sheet is separate from the original lyrics and is saved only when you save changes.
          </p>
          <label htmlFor="chord-sheet" className={`${labelClass} mt-3`}>Chord sheet</label>
          <textarea
            id="chord-sheet"
            name="chordSheet"
            value={chordSheet}
            onChange={(event) => {
              sheetReadId.current += 1;
              setReadingSheet(false);
              setChordSheet(event.target.value);
              setChordSheetError("");
            }}
            rows={10}
            spellCheck={false}
            className={`${inputClass} font-mono`}
          />
          <button
            type="button"
            disabled={chordSheet === savedChordSheet || readingSheet}
            onClick={() => {
              setChordSheet(savedChordSheet);
              setChordSheetError("");
            }}
            className="mt-2 text-sm text-blue-700 underline disabled:opacity-50"
          >
            Revert unsaved chord sheet changes
          </button>
          {readingSheet && <p role="status" className="mt-1 text-sm">Reading chord sheet...</p>}
          {chordSheetError && <p role="alert" className="mt-1 text-sm text-red-700">{chordSheetError}</p>}
        </div>
        <div>
          <label htmlFor="chord-notes" className={labelClass}>Chord notes</label>
          <textarea id="chord-notes" name="chordNotes" defaultValue={song.chordNotes} rows={3} className={inputClass} />
        </div>
        <div>
          <label htmlFor="song-script" className={labelClass}>Script</label>
          <input id="song-script" name="script" defaultValue={song.script} className={inputClass} />
        </div>
        <div>
          <label htmlFor="song-author" className={labelClass}>Author</label>
          <input id="song-author" name="author" defaultValue={song.author} className={inputClass} />
        </div>
        <div>
          <label htmlFor="song-categories" className={labelClass}>Categories (comma-separated)</label>
          <input id="song-categories" value={categories} onChange={(event) => {
            setCategories(event.target.value);
            setCategoriesEdited(true);
          }} className={inputClass} />
        </div>
        <div>
          <label htmlFor="song-copyright" className={labelClass}>Copyright status</label>
          <input id="song-copyright" name="copyrightStatus" defaultValue={song.copyrightStatus} className={inputClass} />
        </div>
        <div>
          <label htmlFor="song-source" className={labelClass}>Source URL</label>
          <input id="song-source" name="sourceUrl" type="url" defaultValue={song.sourceUrl} className={inputClass} />
        </div>
        <button type="submit" disabled={saving || readingSheet} className="rounded bg-blue-900 px-4 py-2 text-white hover:bg-blue-800 disabled:opacity-50">
          {saving ? "Saving..." : "Save changes"}
        </button>
        </fieldset>
        {message && (
          <p role={message.success ? "status" : "alert"} className={`mt-4 ${message.success ? "text-green-700" : "text-red-700"}`}>
            {message.message}
          </p>
        )}
      </form>

      {canRestore ? <section className="mt-6" aria-label="Previous song version">
        <button type="button" aria-expanded={showPrevious} aria-controls="previous-song-version"
          onClick={() => setShowPrevious((shown) => !shown)}
          className="rounded border border-blue-900 px-3 py-1.5 text-sm font-medium text-blue-900 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-900">
          Previous song version
        </button>
        <div id="previous-song-version" hidden={!showPrevious}>
        {previousVersion ? (
          <>
            <p className="mt-2 text-sm text-gray-600">
              Stored as previous on <time dateTime={previousVersion.savedAt}>{previousVersion.savedAt.replace("T", " ").replace(/\.\d{3}Z$/, " UTC")}</time>.
              Restoring replaces lyrics, chord sheet and chord notes, but not other song details.
            </p>
            <details className="mt-3">
              <summary className="cursor-pointer text-blue-700 underline">Preview previous version</summary>
              <div className="mt-3 space-y-3">
                <p className="text-sm text-gray-600">Section order: {previousVersion.songOrder.join(", ")}</p>
                {Object.entries(previousVersion.lyrics).map(([name, lines]) => (
                  <div key={name}>
                    <h3 className="font-medium">{name}</h3>
                    <p className="whitespace-pre-wrap">{lines.join("\n")}</p>
                  </div>
                ))}
                <div>
                  <h3 className="font-medium">Chord sheet</h3>
                  <p className="overflow-x-auto whitespace-pre font-mono">{previousVersion.chordSheet || "No chord sheet"}</p>
                </div>
                <div>
                  <h3 className="font-medium">Chord notes</h3>
                  <p className="whitespace-pre-wrap">{previousVersion.chordNotes || "No chord notes"}</p>
                </div>
              </div>
            </details>
            <button type="button" disabled={saving || readingSheet} onClick={handleRestore}
              className="mt-4 rounded border border-blue-900 px-4 py-2 text-blue-900 hover:bg-blue-50 disabled:opacity-50">
              Restore previous version
            </button>
          </>
        ) : (
          <p className="mt-2 text-sm text-gray-600">
            No previous version yet. One version is kept after you change and save lyrics or chords.
          </p>
        )}
        </div>
      </section> : null}
    </div>
  );
}
