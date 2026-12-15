export const MAX_CHORD_SHEET_BYTES = 256 * 1024;

export function getChordSheetError(value: string): string | null {
  if (value.includes("\0")) return "Chord sheets must contain text only.";
  if (new TextEncoder().encode(value).length > MAX_CHORD_SHEET_BYTES) {
    return "Chord sheets must be 256 KB or smaller.";
  }
  return null;
}
