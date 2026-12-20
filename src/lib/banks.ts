import type { BankId, Lang } from "./types.ts";
import { pad, wib } from "./time.ts";

/**
 * Fictional banks and wallets used by the demo. None of them exists; their
 * colours and names are made up so a sample can never pass as a real receipt.
 * Each one has a reference-number format with a check digit, like real banks
 * do, so a made-up number can be spotted without asking the bank.
 */
export type Bank = {
  id: BankId;
  name: string;
  app: string;
  kind: "bank" | "wallet";
  color: string;
  colorDeep: string;
  ink: string;
  prefix: string;
  /** Number of digits after the prefix, check digit included. */
  digits: number;
};

export const BANKS: Record<BankId, Bank> = {
  arunika: { id: "arunika", name: "Bank Arunika", app: "Arunika Mobile", kind: "bank", color: "#f0643c", colorDeep: "#b9401d", ink: "#2b1a14", prefix: "ARN", digits: 13 },
  lintang: { id: "lintang", name: "Bank Lintang", app: "Lintang Digital", kind: "bank", color: "#2546b8", colorDeep: "#152c7d", ink: "#0e1733", prefix: "LTG", digits: 12 },
  kantong: { id: "kantong", name: "Kantong", app: "Kantong", kind: "wallet", color: "#0f9b8e", colorDeep: "#0a6b62", ink: "#0c2421", prefix: "KTG", digits: 11 },
};

export const bankList = Object.values(BANKS);

/** Luhn check digit of a string of digits. */
export function luhnDigit(body: string): number {
  let sum = 0;
  let double = true;
  for (let i = body.length - 1; i >= 0; i--) {
    let n = body.charCodeAt(i) - 48;
    if (double) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    double = !double;
  }
  return (10 - (sum % 10)) % 10;
}

/** A valid reference number for a transfer at `at`, from a 0..1 random value. */
export function makeReference(bank: BankId, at: number, rand: number): string {
  const b = BANKS[bank];
  const t = wib(at);
  const date = `${String(t.year).slice(2)}${pad(t.month + 1)}${pad(t.day)}`;
  const restLength = b.digits - 1 - date.length;
  const rest = String(Math.floor(rand * 10 ** restLength)).padStart(restLength, "0");
  const body = date + rest;
  return `${b.prefix}${body}${luhnDigit(body)}`;
}

export type ReferenceCheck =
  | { ok: true; bank: BankId; dateMatches: boolean | null }
  | { ok: false; bank: BankId | null; reason: "length" | "checksum" | "unknown" };

/** Checks a reference number against the bank's format. `at` = date on the screenshot. */
export function checkReference(raw: string, at = 0): ReferenceCheck {
  const ref = raw.replace(/[\s-]/g, "").toUpperCase();
  const bank = bankList.find((b) => ref.startsWith(b.prefix));
  if (!bank) return { ok: false, bank: null, reason: "unknown" };
  const digits = ref.slice(bank.prefix.length);
  if (!/^\d+$/.test(digits) || digits.length !== bank.digits) return { ok: false, bank: bank.id, reason: "length" };
  const body = digits.slice(0, -1);
  if (luhnDigit(body) !== Number(digits.slice(-1))) return { ok: false, bank: bank.id, reason: "checksum" };
  let dateMatches: boolean | null = null;
  if (at) {
    const t = wib(at);
    dateMatches = body.slice(0, 6) === `${String(t.year).slice(2)}${pad(t.month + 1)}${pad(t.day)}`;
  }
  return { ok: true, bank: bank.id, dateMatches };
}

export function findBank(text: string): BankId | "" {
  const t = text.toLowerCase();
  if (t.includes("arunika")) return "arunika";
  if (t.includes("lintang")) return "lintang";
  if (t.includes("kantong")) return "kantong";
  return "";
}

export const bankKindLabel = (bank: Bank, lang: Lang) => (bank.kind === "wallet" ? (lang === "id" ? "dompet digital" : "e-wallet") : "bank");
