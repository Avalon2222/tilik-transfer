/** Name comparison for "is this the same person?" checks (OCR-tolerant). */

const TITLES = /\b(bpk|bapak|ibu|bu|sdr|sdri|mr|mrs|ms|kak|tn|ny|an|a\.n|h|hj|dr|ir)\b\.?/g;

export function normName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z\s.]/g, " ")
    .replace(TITLES, " ")
    .replace(/\./g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length]!;
}

const tokenSim = (a: string, b: string) => 1 - levenshtein(a, b) / Math.max(a.length, b.length);

/**
 * 0..1 similarity of two person names. Banks often cut long names or keep only
 * initials, so every token of the shorter name is matched to its best token in
 * the longer one (initials count as a match for a token with that letter).
 */
export function nameSimilarity(a: string, b: string): number {
  const x = normName(a).split(" ").filter(Boolean);
  const y = normName(b).split(" ").filter(Boolean);
  if (!x.length || !y.length) return 0;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  let total = 0;
  for (const token of short) {
    let best = 0;
    for (const other of long) {
      const s = token.length === 1 || other.length === 1 ? (token[0] === other[0] ? 0.9 : 0) : tokenSim(token, other);
      if (s > best) best = s;
    }
    total += best;
  }
  const coverage = short.length / long.length;
  return (total / short.length) * (0.75 + 0.25 * coverage);
}

/** Same person, allowing OCR slips and shortened names. */
export const sameName = (a: string, b: string) => nameSimilarity(a, b) >= 0.8;
