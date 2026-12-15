const chordAnnotation =
  /\[[A-G](?:#|b)?(?:(?:maj|min|dim|aug|sus|add|m|M|°|\+)(?:\d+)?|\d+)*(?:\([#b]?\d+(?:,[#b]?\d+)*\))?(?:\/[A-G](?:#|b)?)?\]/g;
const chordToken =
  /^[A-G](?:#|b)?(?:(?:maj|min|dim|aug|sus|add|m|M|°|\+)(?:\d+)?|\d+)*(?:\([#b]?\d+(?:,[#b]?\d+)*\))?(?:\/[A-G](?:#|b)?)?$/;

export function hideSongChords(lyrics: string) {
  return lyrics
    .split("\n")
    .filter((line) => {
      const tokens = line.trim().split(/\s+/);
      return tokens.length < 2 || !tokens.every((token) => chordToken.test(token));
    })
    .join("\n")
    .replace(chordAnnotation, "");
}
