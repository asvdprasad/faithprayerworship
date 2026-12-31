"use client";

import { useState } from "react";
import { addSong, addSongs } from "../../actions/songActions";
import AuthGuard from "@/app/components/AuthGuard";
import type { WorshipSongLanguageConfig } from "@/app/lib/worshipSongLanguages";
import {
  MAX_BULK_SONG_COUNT,
  MAX_BULK_SONG_FILE_BYTES,
  MAX_BULK_SONG_RECORD_COUNT,
  MAX_BULK_UPLOAD_BYTES,
} from "@/app/lib/bulkSongUploadLimits";

type BulkSongFile = {
  file: File;
};

type BulkUploadResult = {
  status: "success" | "warning" | "error";
  message: string;
  added: string[];
  skipped: string[];
  errors: string[];
};

export default function AddSongForm({
  languageConfig,
  canBulkUpload,
}: {
  languageConfig: WorshipSongLanguageConfig;
  canBulkUpload: boolean;
}) {
  const [songName, setSongName] = useState("");
  const [languageId, setLanguageId] = useState(languageConfig.defaultLanguageId);
  const [lyrics, setLyrics] = useState("");
  const [chordNotes, setChordNotes] = useState("");
  const [message, setMessage] = useState<{
    text: string;
    success: boolean;
  } | null>(null);
  const [bulkSongs, setBulkSongs] = useState<BulkSongFile[]>([]);
  const [bulkResult, setBulkResult] = useState<BulkUploadResult | null>(null);
  const [isBulkUploading, setIsBulkUploading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const formData = new FormData();
    formData.append("songName", songName);
    formData.append("languageId", languageId);
    formData.append("lyrics", lyrics);
    formData.append("chordNotes", chordNotes);

    const result = await addSong(formData);

    setMessage({ text: result.message, success: result.success });

    if (result.success) {
      setSongName("");
      setLanguageId(languageConfig.defaultLanguageId);
      setLyrics("");
      setChordNotes("");
    }
  };

  const handleBulkFilesChange = (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(event.currentTarget.files ?? []);

    if (files.length === 0) {
      setBulkSongs([]);
      setBulkResult(null);
      return;
    }

    if (files.length > MAX_BULK_SONG_COUNT) {
      setBulkSongs([]);
      setBulkResult({
        status: "error",
        message: `Choose no more than ${MAX_BULK_SONG_COUNT} files per upload.`,
        added: [],
        skipped: [],
        errors: [],
      });
      return;
    }

    const oversizedFile = files.find(
      (file) => file.size > MAX_BULK_SONG_FILE_BYTES
    );
    if (oversizedFile) {
      setBulkSongs([]);
      setBulkResult({
        status: "error",
        message: `${oversizedFile.name} is larger than the 1 MB per-file limit.`,
        added: [],
        skipped: [],
        errors: [],
      });
      return;
    }

    const totalSize = files.reduce((total, file) => total + file.size, 0);
    if (totalSize > MAX_BULK_UPLOAD_BYTES) {
      setBulkSongs([]);
      setBulkResult({
        status: "error",
        message: "The total upload size must be 5 MB or less.",
        added: [],
        skipped: [],
        errors: [],
      });
      return;
    }

    const invalidFile = files.find(
      (file) => !file.name.toLowerCase().endsWith(".json")
    );
    if (invalidFile) {
      setBulkSongs([]);
      setBulkResult({
        status: "error",
        message: `${invalidFile.name} is not a .json file.`,
        added: [],
        skipped: [],
        errors: [],
      });
      return;
    }

    setBulkSongs(files.map((file) => ({ file })));
    setBulkResult(null);
  };

  const handleBulkUpload = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (bulkSongs.length === 0) {
      setBulkResult({
        status: "error",
        message: "Choose at least one .json song database file.",
        added: [],
        skipped: [],
        errors: [],
      });
      return;
    }

    const formData = new FormData();
    for (const song of bulkSongs) {
      formData.append("songFiles", song.file, song.file.name);
    }

    setIsBulkUploading(true);
    try {
      setBulkResult(await addSongs(formData));
    } finally {
      setIsBulkUploading(false);
    }
  };

  return (
    <AuthGuard requiredRole={["admin", "owner", "viewer"]}>
      <div className="rounded-2xl bg-white/80 p-4 shadow-lg backdrop-blur md:p-6">
        <h1 className="mb-4 text-2xl font-bold">Add Worship Song</h1>
        <p className="mb-4 text-sm text-gray-600">
          Individual songs are saved in the database with generated song IDs.
          Bulk JSON imports preserve supplied IDs and metadata; missing IDs are
          generated and missing optional fields are left blank.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Song Name */}
          <div>
            <label className="block text-sm font-medium text-gray-700">
              Song Name
            </label>
            <input
              type="text"
              value={songName}
              required
              onChange={(e) => setSongName(e.target.value)}
              className="mt-1 w-full rounded border bg-gray-100 px-3 py-2"
            />
          </div>

          <div>
            <label
              htmlFor="song-language"
              className="block text-sm font-medium text-gray-700"
            >
              Language
            </label>
            <select
              id="song-language"
              value={languageId}
              onChange={(e) => setLanguageId(e.target.value)}
              className="mt-1 w-full rounded border bg-gray-100 px-3 py-2"
              required
            >
              {languageConfig.languages.map((language) => (
                <option key={language.id} value={language.id}>
                  {language.label}
                </option>
              ))}
            </select>
          </div>

          {/* Lyrics */}
          <div>
            <label className="block text-sm font-medium text-gray-700">
              Lyrics
            </label>
            <textarea
              value={lyrics}
              required
              onChange={(e) => setLyrics(e.target.value)}
              rows={10}
              className="mt-1 w-full rounded border bg-gray-100 px-3 py-2"
            />
            <p className="mt-1 text-sm text-gray-600">
              Optional: place chords in brackets, for example [C] or [F#m7].
            </p>
          </div>

          <div>
            <label htmlFor="song-chord-notes" className="block text-sm font-medium text-gray-700">
              Chord notes (optional)
            </label>
            <textarea
              id="song-chord-notes"
              value={chordNotes}
              onChange={(event) => setChordNotes(event.target.value)}
              rows={3}
              className="mt-1 w-full rounded border bg-gray-100 px-3 py-2"
            />
          </div>

          {/* Submit */}
          <button
            type="submit"
            className="rounded bg-blue-900 px-4 py-2 text-white hover:bg-blue-800"
          >
            Save Song
          </button>
        </form>

        {/* Message */}
        {message && (
          <p
            className={`mt-4 text-sm ${
              message.success ? "text-green-600" : "text-red-600"
            }`}
            role={message.success ? "status" : "alert"}
          >
            {message.text}
          </p>
        )}

        {canBulkUpload ? <section
          aria-labelledby="bulk-upload-heading"
          className="mt-8 border-t border-[#e5e3d9] pt-6"
        >
          <h2
            id="bulk-upload-heading"
            className="text-xl font-bold text-[#243d33]"
          >
            Bulk upload songs
          </h2>
          <p className="mt-2 text-sm leading-6 text-[#68756d]">
            Select JSON database files containing an array of song records in
            the same format as the files in data/WorshipSongs. Each record&apos;s
            language determines its category. Missing optional
            fields are left blank and missing song IDs are generated.
          </p>
          <p className="mt-1 text-xs text-[#788b82]">
            Up to {MAX_BULK_SONG_COUNT} files, 1 MB per file, 5 MB total, and{" "}
            {MAX_BULK_SONG_RECORD_COUNT.toLocaleString()} song records.
            Existing songs are skipped and never overwritten.
          </p>

          <form onSubmit={handleBulkUpload} className="mt-4 space-y-4">
            <div>
              <label
                htmlFor="bulk-song-files"
                className="block text-sm font-medium text-gray-700"
              >
                Song files (.json)
              </label>
              <input
                id="bulk-song-files"
                type="file"
                accept=".json,application/json"
                multiple
                onChange={handleBulkFilesChange}
                className="mt-1 block w-full rounded-xl border border-[#dfe3da] bg-[#fafbf8] px-3 py-2 text-sm text-[#40544a] file:mr-3 file:rounded-lg file:border-0 file:bg-[#edf2ec] file:px-3 file:py-1.5 file:font-semibold file:text-[#315d4d]"
              />
            </div>

            {bulkSongs.length > 0 && (
              <ul className="space-y-2">
                {bulkSongs.map((song, index) => (
                  <li
                    key={`${song.file.name}-${song.file.lastModified}-${index}`}
                    className="rounded-xl border border-[#e5e7df] bg-white p-3"
                  >
                    <p className="truncate text-sm font-semibold text-[#315d4d]">
                      {song.file.name}
                    </p>
                    <p className="mt-1 text-xs text-[#788b82]">
                      {(song.file.size / 1024).toFixed(1)} KB
                    </p>
                  </li>
                ))}
              </ul>
            )}

            <button
              type="submit"
              disabled={bulkSongs.length === 0 || isBulkUploading}
              className="rounded-xl bg-[#315d4d] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#254c3e] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isBulkUploading
                ? "Importing JSON..."
                : bulkSongs.length === 0
                  ? "Upload JSON files"
                  : `Upload ${bulkSongs.length} JSON file${bulkSongs.length === 1 ? "" : "s"}`}
            </button>
          </form>

          {bulkResult && (
            <div
              className={`mt-4 rounded-xl border p-3 text-sm ${
                bulkResult.status === "success"
                  ? "border-[#cfe0d3] bg-[#f0f7f1] text-[#315d4d]"
                  : bulkResult.status === "warning"
                    ? "border-[#eadbb8] bg-[#fbf7eb] text-[#765b24]"
                    : "border-[#edcaca] bg-[#fdf1f1] text-[#9b3434]"
              }`}
              role={bulkResult.status === "error" ? "alert" : "status"}
            >
              <p className="font-semibold">{bulkResult.message}</p>
              {bulkResult.added.length > 0 && (
                <p className="mt-2">Added: {bulkResult.added.join(", ")}</p>
              )}
              {bulkResult.skipped.length > 0 && (
                <p className="mt-2">
                  Skipped duplicates: {bulkResult.skipped.join(", ")}
                </p>
              )}
              {bulkResult.errors.length > 0 && (
                <ul className="mt-2 list-inside list-disc">
                  {bulkResult.errors.map((error) => (
                    <li key={error}>{error}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section> : null}

      </div>
    </AuthGuard>
  );
}