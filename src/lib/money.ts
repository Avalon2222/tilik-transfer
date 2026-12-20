import type { Lang } from "./types.ts";

/** Rp1.285.000 (Indonesian grouping in both languages, like bank apps do). */
export function rupiah(amount: number, spaced = false): string {
  const sign = amount < 0 ? "-" : "";
  const digits = Math.round(Math.abs(amount)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${sign}Rp${spaced ? " " : ""}${digits}`;
}

/** Rp6,2 jt / Rp6.2M */
export function rupiahShort(amount: number, lang: Lang): string {
  if (Math.abs(amount) >= 1_000_000) {
    const v = (amount / 1_000_000).toFixed(1).replace(/\.0$/, "");
    return lang === "id" ? `Rp${v.replace(".", ",")} jt` : `Rp${v}M`;
  }
  if (Math.abs(amount) >= 1_000) {
    const v = Math.round(amount / 1_000);
    return lang === "id" ? `Rp${v} rb` : `Rp${v}K`;
  }
  return rupiah(amount);
}

/** "0281 4471 9035" */
export function groupAccount(account: string): string {
  return account.replace(/\D/g, "").replace(/(\d{4})(?=\d)/g, "$1 ");
}

/** Only the digits of an account, for comparing. */
export const accountDigits = (account: string) => account.replace(/[^\d*•x]/gi, "");

/**
 * Does a (possibly masked) account on a screenshot match a full account number?
 * Masked digits (*, •, x) match anything; the visible digits must line up from the end.
 */
export function accountMatches(onScreen: string, full: string): boolean {
  const a = accountDigits(onScreen).toLowerCase();
  const b = full.replace(/\D/g, "");
  if (!a || a.replace(/[*•x]/g, "").length < 4) return false;
  if (a.length > b.length) return false;
  const tail = b.slice(b.length - a.length);
  for (let i = 0; i < a.length; i++) {
    const c = a[i]!;
    if (c === "*" || c === "•" || c === "x") continue;
    if (c !== tail[i]) return false;
  }
  return true;
}
