"use client";

import { useState } from "react";
import { hideSongChords } from "@/app/lib/songChords";

type SongLyricsProps = {
  lyrics: string;
  chordNotes: string;
  chordSheet: string;
};

export default function SongLyrics({ lyrics, chordNotes, chordSheet }: SongLyricsProps) {
  const [showChords, setShowChords] = useState(false);
  const hasChordSheet = Boolean(chordSheet.trim());

  return (
    <div data-song-lyrics>
      <div role="group" aria-label="Song display" className="mb-4 flex flex-wrap gap-2">
        <button
          type="button"
          aria-pressed={!showChords}
          onClick={() => setShowChords(false)}
          className="rounded border border-gray-400 px-3 py-2 text-sm font-medium aria-pressed:bg-gray-200"
        >
          Lyrics only
        </button>
        <button
          type="button"
          aria-pressed={showChords}
          onClick={() => setShowChords(true)}
          className="rounded border border-gray-400 px-3 py-2 text-sm font-medium aria-pressed:bg-gray-200"
        >
          Lyrics with chords
        </button>
      </div>
      {showChords && hasChordSheet ? (
        <div className="overflow-x-auto whitespace-pre font-mono leading-8 text-gray-800">
          {chordSheet}
        </div>
      ) : (
        <>
          {showChords && (
            <p className="mb-3 text-sm text-gray-600">
              No separate chord sheet is available. Embedded chords and notes are shown if present.
            </p>
          )}
          <div className="whitespace-pre-wrap leading-8 text-gray-800">
            {showChords ? lyrics : hideSongChords(lyrics)}
          </div>
        </>
      )}
      {showChords && chordNotes && (
        <section className="mt-4" aria-label="Chord notes">
          <h2 className="font-semibold">Chord notes</h2>
          <p className="whitespace-pre-wrap">{chordNotes}</p>
        </section>
      )}
    </div>
  );
}
