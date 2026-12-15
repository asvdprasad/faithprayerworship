import webBibleData from "@/data/bible/web.json";

type BibleChapter = {
  number: number;
  text: string;
};

type BibleBook = {
  name: string;
  chapters: BibleChapter[];
};

type BibleData = {
  books: BibleBook[];
};

const bible = webBibleData as BibleData;
const dailyChapters = bible.books.flatMap((book) =>
  book.chapters.map((chapter) => ({
    reference: `${book.name} ${chapter.number}`,
    text: chapter.text,
  })),
);

const dailyPrayers = [
  "Gracious God, give us patience, courage, and compassion today. Be near to those who are hurting, guide those who need direction, and help us bring kindness and peace to the people we meet. Amen.",
  "God of hope, strengthen everyone facing uncertainty or loss. Provide comfort, wise counsel, and practical help, and teach us to care for one another with generous hearts. Amen.",
  "Loving God, bless our families, friends, and communities. Help us listen with understanding, speak with gentleness, and work together for the good of all. Amen.",
  "God of peace, be with people affected by conflict, illness, loneliness, or hardship. Protect the vulnerable and move us to offer help where it is needed. Amen.",
  "Faithful God, guide those making difficult decisions today. Give them clarity and courage, and help each of us act with honesty, humility, and love. Amen.",
  "God of mercy, renew those who feel weary and comfort those who grieve. May all people find support, dignity, and a reason to hope. Amen.",
  "Creator God, thank you for the gift of this day. Help us seek what is good, care for our neighbors, and share peace wherever we go. Amen.",
];

const dayMilliseconds = 24 * 60 * 60 * 1000;
const startDay = Date.UTC(2026, 11, 6) / dayMilliseconds;

function getUtcDayNumber(date: Date): number {
  return (
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) /
    dayMilliseconds
  );
}

function getCycleIndex(dayOffset: number, length: number): number {
  return ((dayOffset % length) + length) % length;
}

export function getDailyChapter(date = new Date()) {
  const dayOffset = getUtcDayNumber(date) - startDay;
  return dailyChapters[getCycleIndex(dayOffset, dailyChapters.length)];
}

export function getDailyPrayer(date = new Date()): string {
  const dayOffset = getUtcDayNumber(date) - startDay;
  return dailyPrayers[getCycleIndex(dayOffset, dailyPrayers.length)];
}
