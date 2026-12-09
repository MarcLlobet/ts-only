export type Entry = {
  title: string;
  heading: string;
  url: string;
  text: string;
};

const terms = (query: string): string[] =>
  query.toLowerCase().split(/\s+/).filter(Boolean);

/** 0 when a word is missing; otherwise more points for words in the title or heading. */
const score = (entry: Entry, words: string[]): number => {
  const heading = `${entry.title} ${entry.heading}`.toLowerCase();
  const text = entry.text.toLowerCase();
  if (!words.every((word) => heading.includes(word) || text.includes(word))) {
    return 0;
  }
  return words.reduce(
    (total, word) => total + (heading.includes(word) ? 10 : 1),
    0,
  );
};

export const search = (index: Entry[], input: string): Entry[] =>
  index
    .map((entry) => ({ entry, points: score(entry, terms(input)) }))
    .filter(({ points }) => points > 0)
    .sort((a, b) => b.points - a.points)
    .slice(0, 8)
    .map(({ entry }) => entry);
