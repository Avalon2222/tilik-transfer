import { SCENARIOS, seedClaims, seedHistory, seedMutations } from "./shop.ts";
import type { ScenarioId } from "./shop.ts";
import { HOUR } from "./time.ts";
import type { HistoryEntry, Mutation, ReadSource, Verdict } from "./types.ts";

/** What the demo remembers between visits (localStorage). */
export type Saved = {
  v: 1;
  anchor: number;
  opened: Partial<Record<ScenarioId, number>>;
  results: Record<string, { verdict: Verdict; score: number; source: ReadSource; at: number }>;
  history: HistoryEntry[];
  claims: Record<string, string>;
  /** Credits added by "simulate the money arriving" for uploads. */
  extra: Mutation[];
  /** When the delayed credit of a scenario lands. */
  lateDue: Partial<Record<ScenarioId, number>>;
  settled: Record<string, "shipped" | "rejected">;
  uploads: number;
};

export const STORAGE_KEY = "tilik-transfer:v1";
/** After this the demo starts fresh, so the sample times stay believable. */
export const MAX_AGE = 4 * HOUR;

export function freshState(now: number): Saved {
  const anchor = Math.floor(now / 1000) * 1000;
  return { v: 1, anchor, opened: {}, results: {}, history: seedHistory(anchor), claims: seedClaims(), extra: [], lateDue: {}, settled: {}, uploads: 0 };
}

export function loadState(now: number, raw: string | null): Saved {
  if (!raw) return freshState(now);
  try {
    const s = JSON.parse(raw) as Saved;
    if (s.v !== 1 || typeof s.anchor !== "number" || now - s.anchor > MAX_AGE || s.anchor > now + 60_000) return freshState(now);
    return { ...freshState(now), ...s };
  } catch {
    return freshState(now);
  }
}

/** Every mutation of the shop's accounts that exists at `now`. */
export function mutationsAt(s: Saved, now: number): Mutation[] {
  const list = [...seedMutations(s.anchor)];
  for (const sc of SCENARIOS) {
    list.push(...sc.mutations(s.anchor, s.opened[sc.id] ?? s.anchor));
    const due = s.lateDue[sc.id];
    if (sc.late && due && due <= now) list.push({ ...sc.late.mutation(s.anchor, s.opened[sc.id] ?? s.anchor), at: due });
  }
  list.push(...s.extra);
  return list.sort((a, b) => b.at - a.at);
}

export function upsertHistory(history: HistoryEntry[], entry: HistoryEntry): HistoryEntry[] {
  return [entry, ...history.filter((h) => h.order !== entry.order)];
}
