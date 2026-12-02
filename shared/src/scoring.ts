/**
 * Compares what the learner said (a speech-to-text transcript) with the phrase they were asked to say.
 * This is a recognition check, not phoneme-level pronunciation scoring: it measures how close the
 * recognised words are to the expected words, letter by letter.
 */
import { isKyrgyzLetter, transliterate } from "./translit";

export type Mark = "green" | "amber" | "red";

export interface WordResult {
  expected: string;
  heard: string | null; // null = the word was not recognised at all
  similarity: number; // 0..1
  mark: Mark;
}

export interface ScoreResult {
  score: number; // 0..100
  words: WordResult[];
  extraWords: string[]; // recognised words with no expected counterpart
}

export interface Thresholds {
  green: number;
  amber: number;
}

/** Starting values; the accuracy experiment tunes them. */
export const DEFAULT_THRESHOLDS: Thresholds = { green: 0.85, amber: 0.6 };

// Latin letters that look like Cyrillic ones and sometimes slip into Cyrillic text.
const LOOKALIKES: Record<string, string> = {
  a: "а", e: "е", o: "о", p: "р", c: "с", x: "х", y: "у", k: "к", m: "м", t: "т", h: "н", b: "в",
};

/** Lower case, NFC, punctuation removed, look-alike Latin letters inside Cyrillic words unified. */
export function normalize(text: string): string[] {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\s-]/gu, " ")
    .replace(/-/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      const hasCyrillic = [...word].some((ch) => isKyrgyzLetter(ch));
      return hasCyrillic ? [...word].map((ch) => LOOKALIKES[ch] ?? ch).join("") : word;
    });
}

export function editDistance(a: string, b: string): number {
  const x = [...a];
  const y = [...b];
  let prev = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    const cur = [i];
    for (let j = 1; j <= y.length; j++) {
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (x[i - 1] === y[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[y.length]!;
}

export function wordSimilarity(expected: string, heard: string): number {
  const longest = Math.max([...expected].length, [...heard].length);
  return longest === 0 ? 1 : 1 - editDistance(expected, heard) / longest;
}

function markFor(similarity: number, t: Thresholds): Mark {
  if (similarity >= t.green) return "green";
  if (similarity >= t.amber) return "amber";
  return "red";
}

/** Aligns expected and heard words (edit distance over words) and scores each expected word. */
export function scoreAttempt(expectedText: string, transcript: string, thresholds = DEFAULT_THRESHOLDS): ScoreResult {
  const expected = normalize(expectedText);
  let heard = normalize(transcript);

  // If the recogniser answered in Latin letters, compare against our own transliteration instead.
  const heardIsLatin = heard.length > 0 && heard.every((w) => ![...w].some((ch) => isKyrgyzLetter(ch)));
  const target = heardIsLatin ? normalize(transliterate(expectedText)) : expected;

  const n = target.length;
  const m = heard.length;
  // cost[i][j] = cheapest alignment of target[0..i) with heard[0..j)
  const cost: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = 1; i <= n; i++) cost[i]![0] = i;
  for (let j = 1; j <= m; j++) cost[0]![j] = j;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      cost[i]![j] = Math.min(
        cost[i - 1]![j]! + 1, // expected word missed
        cost[i]![j - 1]! + 1, // extra word heard
        cost[i - 1]![j - 1]! + (1 - wordSimilarity(target[i - 1]!, heard[j - 1]!)),
      );
    }
  }

  const words: WordResult[] = [];
  const extraWords: string[] = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0) {
      const sim = wordSimilarity(target[i - 1]!, heard[j - 1]!);
      if (Math.abs(cost[i]![j]! - (cost[i - 1]![j - 1]! + 1 - sim)) < 1e-9) {
        words.unshift({ expected: expected[i - 1]!, heard: heard[j - 1]!, similarity: sim, mark: markFor(sim, thresholds) });
        i--; j--;
        continue;
      }
    }
    if (i > 0 && (j === 0 || Math.abs(cost[i]![j]! - (cost[i - 1]![j]! + 1)) < 1e-9)) {
      words.unshift({ expected: expected[i - 1]!, heard: null, similarity: 0, mark: "red" });
      i--;
    } else {
      extraWords.unshift(heard[j - 1]!);
      j--;
    }
  }

  // Score: expected words weighted by length, so a missed long word costs more than a short one.
  const totalLength = expected.reduce((sum, w) => sum + [...w].length, 0);
  const weighted = words.reduce((sum, w) => sum + w.similarity * [...w.expected].length, 0);
  const score = totalLength === 0 ? 0 : Math.round((100 * weighted) / totalLength);
  return { score, words, extraWords };
}

/** Standard word error rate: (substitutions + deletions + insertions) / expected words. */
export function wordErrorRate(expectedText: string, transcript: string): number {
  const e = normalize(expectedText);
  const h = normalize(transcript);
  if (e.length === 0) return h.length === 0 ? 0 : 1;
  let prev = Array.from({ length: h.length + 1 }, (_, j) => j);
  for (let i = 1; i <= e.length; i++) {
    const cur = [i];
    for (let j = 1; j <= h.length; j++) {
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (e[i - 1] === h[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[h.length]! / e.length;
}
