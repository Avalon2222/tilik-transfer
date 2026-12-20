import { HOUR, MINUTE } from "./time.ts";
import { nameSimilarity } from "./names.ts";
import type { Fields, Mutation, MutationMatch } from "./types.ts";

const cleanRef = (ref: string) => ref.replace(/[\s-]/g, "").toUpperCase();

/**
 * Looks for the money of a screenshot in the shop's mutation list.
 * The order of evidence: same reference number, else same amount + similar
 * sender name close in time. A credit already used to settle another order
 * cannot settle this one too.
 */
export function findInMutations(fields: Fields, mutations: Mutation[], claims: Record<string, string>, order?: string): MutationMatch {
  const credits = mutations.filter((m) => m.type === "CR");
  const free = (m: Mutation) => !claims[m.id] || claims[m.id] === order;
  const ref = cleanRef(fields.reference);
  const near = (m: Mutation, window: number) => !fields.at || Math.abs(m.at - fields.at) <= window;
  const similar = (m: Mutation) => !fields.senderName || nameSimilarity(m.name, fields.senderName) >= 0.72;

  const byRef = ref.length >= 8 ? credits.filter((m) => m.reference && cleanRef(m.reference) === ref) : [];
  const exact = (m: Mutation) => m.amount === fields.amount;

  // 1. Same reference number.
  for (const m of byRef) {
    if (!exact(m)) return { kind: "amountMismatch", mutation: m };
    if (!free(m)) return { kind: "claimed", mutation: m, order: claims[m.id]! };
    return { kind: "matched", mutation: m, byReference: true };
  }

  // 2. Same amount, similar sender, close in time.
  const candidates = credits.filter((m) => exact(m) && similar(m) && near(m, 45 * MINUTE));
  const open = candidates.find(free);
  if (open) return { kind: "matched", mutation: open, byReference: false };
  const used = candidates.find((m) => !free(m));
  if (used) return { kind: "claimed", mutation: used, order: claims[used.id]! };

  // 3. Same sender around that time, but a different amount: the classic edited screenshot.
  if (fields.senderName) {
    const sameSender = credits
      .filter((m) => free(m) && nameSimilarity(m.name, fields.senderName) >= 0.8 && near(m, 6 * HOUR))
      .sort((a, b) => Math.abs(a.at - fields.at) - Math.abs(b.at - fields.at))[0];
    if (sameSender) return { kind: "amountMismatch", mutation: sameSender };
  }
  return { kind: "none" };
}
