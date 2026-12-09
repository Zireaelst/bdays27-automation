// Diacritics-insensitive fuzzy name matching for bot commands. Pure.

/** Lowercase, strip Turkish/Latin diacritics and punctuation: "Dr. Selin Aydın" → "dr selin aydin". */
export const fold = (s: string) =>
  s
    .toLocaleLowerCase("tr")
    .replace(/ı/g, "i")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** Levenshtein distance. */
export function editDistance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = row;
  }
  return prev[b.length];
}

const typoBudget = (token: string) => (token.length >= 8 ? 2 : token.length >= 4 ? 1 : 0);

/** 4 exact name · 3 whole words · 2 word prefixes · 1 probable typo · 0 no match. */
export function matchScore(query: string, name: string): 0 | 1 | 2 | 3 | 4 {
  const q = fold(query);
  const n = fold(name);
  if (!q || !n) return 0;
  if (q === n) return 4;
  const tokens = q.split(" ");
  const words = n.split(" ");
  if (tokens.every((t) => words.includes(t))) return 3;
  if (tokens.every((t) => t.length >= 2 && words.some((w) => w.startsWith(t)))) return 2;
  if (q.length >= 4 && n.replaceAll(" ", "").includes(q.replaceAll(" ", ""))) return 2;
  // Typos: compare against the whole word and against its prefix of the same length.
  const close = (t: string) => words.some((w) => Math.min(editDistance(t, w), editDistance(t, w.slice(0, t.length))) <= typoBudget(t));
  return tokens.every((t) => words.includes(t) || (typoBudget(t) > 0 && close(t))) ? 1 : 0;
}

export interface Candidate {
  id: number;
  /** Any of these may be what the user types (lead name, company, contact names). */
  names: string[];
}

export interface MatchResult<T> {
  /** All candidates sharing the best score. */
  matches: T[];
  score: number;
  /** Exactly one candidate and not merely a typo guess: safe to write without asking. */
  confident: boolean;
}

export function findMatches<T extends Candidate>(query: string, candidates: T[]): MatchResult<T> {
  const scored = candidates.map((c) => ({ c, score: Math.max(0, ...c.names.map((n) => matchScore(query, n))) }));
  const best = Math.max(0, ...scored.map((s) => s.score));
  const matches = best ? scored.filter((s) => s.score === best).map((s) => s.c) : [];
  return { matches, score: best, confident: matches.length === 1 && best >= 2 };
}
