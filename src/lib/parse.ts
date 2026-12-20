import { BANKS, bankList, checkReference } from "./banks.ts";
import type { BankId } from "./types.ts";
import { DAYS, MONTHS, MONTHS_SHORT, fromWib } from "./time.ts";
import { emptyFields } from "./types.ts";
import type { Box, FieldBoxes, Fields, TransferStatus } from "./types.ts";

/**
 * Turns the text of a transfer screenshot (from OCR) into fields. Receipts
 * differ per bank, so this works on cues every receipt has: a status line, the
 * biggest rupiah amount, a date with a month name, labelled rows for sender,
 * recipient and reference.
 */

export type OcrLine = { text: string; box?: Box };

const STATUS: [RegExp, TransferStatus][] = [
  [/terjadwal|dijadwalkan|scheduled/i, "scheduled"],
  [/sedang diproses|diproses|dalam proses|menunggu|pending|processing|in process/i, "pending"],
  [/gagal|failed|ditolak|unsuccessful/i, "failed"],
  [/berhasil|sukses|success|successful|completed|selesai dikirim/i, "success"],
];

const MONTH_INDEX: Record<string, number> = {};
for (const lang of ["id", "en"] as const) {
  MONTHS[lang].forEach((m, i) => (MONTH_INDEX[m.toLowerCase()] = i));
  MONTHS_SHORT[lang].forEach((m, i) => (MONTH_INDEX[m.toLowerCase()] = i));
}
MONTH_INDEX["agt"] = 7;
MONTH_INDEX["agus"] = 7;
MONTH_INDEX["sept"] = 8;
MONTH_INDEX["des"] = 11;

const DAY_INDEX: Record<string, number> = {};
for (const lang of ["id", "en"] as const) DAYS[lang].forEach((d, i) => (DAY_INDEX[d.toLowerCase()] = i));
DAY_INDEX["jum'at"] = 5;
DAY_INDEX["ahad"] = 0;

/** Common OCR slips inside numbers. */
const fixDigits = (s: string) => s.replace(/[Oo]/g, "0").replace(/[Il|]/g, "1").replace(/S/g, "5").replace(/B/g, "8");

export function parseAmount(text: string): number {
  let best = 0;
  const re = /(?:rp|idr)\s*\.?\s*([0-9OoIl.,\s]{3,18})/gi;
  for (const m of text.matchAll(re)) {
    const raw = fixDigits(m[1]!.trim()).replace(/\s/g, "");
    // Drop decimals ",00" or ".00" at the end.
    const cleaned = raw.replace(/[.,]\d{2}$/, "").replace(/[.,]/g, "");
    const value = Number(cleaned);
    if (Number.isFinite(value) && value > best && value < 10_000_000_000) best = value;
  }
  return best;
}

function parseDate(text: string): { y: number; m: number; d: number; weekday: number; dateText: string } | null {
  const named = /(?:(senin|selasa|rabu|kamis|jum'?at|sabtu|minggu|ahad|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\s*,?\s*)?(\d{1,2})\s+([a-z]{3,9})\.?\s+(\d{4})/i.exec(text);
  if (named) {
    const month = MONTH_INDEX[named[3]!.toLowerCase()] ?? MONTH_INDEX[named[3]!.toLowerCase().slice(0, 3)];
    if (month !== undefined) {
      const day = named[1] ? DAY_INDEX[named[1].toLowerCase().replace("jumat", "jumat")] ?? DAY_INDEX[named[1].toLowerCase()] ?? -1 : -1;
      return { y: Number(named[4]), m: month, d: Number(named[2]), weekday: day, dateText: named[0].trim() };
    }
  }
  const numeric = /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/.exec(text);
  if (numeric) {
    const y = Number(numeric[3]!.length === 2 ? `20${numeric[3]}` : numeric[3]);
    return { y, m: Number(numeric[2]) - 1, d: Number(numeric[1]), weekday: -1, dateText: numeric[0] };
  }
  const iso = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(text);
  if (iso) return { y: Number(iso[1]), m: Number(iso[2]) - 1, d: Number(iso[3]), weekday: -1, dateText: iso[0] };
  return null;
}

function parseTime(text: string): { h: number; m: number; s: number; timeText: string } | null {
  const re = /\b([01]?\d|2[0-3])[:.]([0-5]\d)(?:[:.]([0-5]\d))?\s*(wib|wita|wit)?\b/gi;
  for (const m of text.matchAll(re)) {
    // Skip the phone clock in the status bar when a later time with seconds or WIB exists.
    if (!m[3] && !m[4]) continue;
    return { h: Number(m[1]), m: Number(m[2]), s: Number(m[3] || 0), timeText: m[0].trim() };
  }
  const any = /\b([01]?\d|2[0-3])[:.]([0-5]\d)\b/.exec(text);
  return any ? { h: Number(any[1]), m: Number(any[2]), s: 0, timeText: any[0] } : null;
}

const LABELS = {
  sender: /^(dari|pengirim|sumber dana|rekening sumber|from|sender)\b/i,
  recipient: /^(ke|kepada|penerima|tujuan|rekening tujuan|to|recipient|beneficiary)\b/i,
  reference: /(no\.?\s*ref(erensi)?|nomor referensi|reference( no\.?| number)?|ref\.? ?no|id transaksi|no\.? transaksi|transaction id)/i,
  method: /^(metode|jenis transfer|layanan|method|transfer type)\b/i,
  note: /^(catatan|berita|keterangan|pesan|note|remark)\b/i,
};

const ACCOUNT = /((?:[•*x·]{2,}\s?)?\d[\d\s-]{2,18}\d)/i;
const NAME = /^[A-Z][A-Z .'-]{2,40}$/;

/** "Dari RIZKY PRATAMA" or the label alone with the value on the following line(s). */
function labelled(lines: OcrLine[], label: RegExp): { value: string; extra: string; index: number } | null {
  for (let i = 0; i < lines.length; i++) {
    const text = lines[i]!.text.trim();
    const m = label.exec(text);
    if (!m) continue;
    const rest = text.slice((m.index ?? 0) + m[0].length).replace(/^[\s:]+/, "").trim();
    const next = (lines[i + 1]?.text || "").trim();
    return { value: rest || next, extra: rest ? next : (lines[i + 2]?.text || "").trim(), index: i };
  }
  return null;
}

function splitParty(value: string, extra: string): { name: string; account: string } {
  const pick = (s: string) => {
    const m = ACCOUNT.exec(s);
    return m ? m[1]!.replace(/\s+/g, " ").trim() : "";
  };
  const account = pick(value) || pick(extra);
  const name = value.replace(ACCOUNT, "").replace(/\b(bank|arunika|lintang|kantong)\b/gi, "").replace(/\s+/g, " ").trim();
  return { name: NAME.test(name.toUpperCase()) ? name.toUpperCase() : name.toUpperCase().replace(/[^A-Z .'-]/g, "").trim(), account };
}

export function parseReceipt(input: string | OcrLine[]): { fields: Fields; boxes: FieldBoxes } {
  const lines: OcrLine[] = (typeof input === "string" ? input.split(/\r?\n/).map((text) => ({ text })) : input).filter((l) => l.text.trim());
  const text = lines.map((l) => l.text).join("\n");
  const f = emptyFields();
  const boxes: FieldBoxes = {};
  const boxOf = (pred: (l: OcrLine) => boolean) => lines.find(pred)?.box;

  f.bank = firstBank(text);
  f.bankName = f.bank ? BANKS[f.bank].name : "";

  for (const [re, status] of STATUS) {
    const line = lines.find((l) => re.test(l.text));
    if (line) {
      f.status = status;
      f.statusText = line.text.trim();
      boxes.status = line.box;
      break;
    }
  }

  f.amount = parseAmount(lines.slice(0, Math.max(6, Math.ceil(lines.length * 0.6))).map((l) => l.text).join("\n")) || parseAmount(text);
  if (f.amount) boxes.amount = boxOf((l) => parseAmount(l.text) === f.amount);

  const date = parseDate(text);
  const time = parseTime(text.split("\n").slice(1).join("\n")) || parseTime(text);
  if (date) {
    f.dateText = date.dateText;
    f.weekday = date.weekday;
    f.at = fromWib(date.y, date.m, date.d, time?.h ?? 0, time?.m ?? 0, time?.s ?? 0);
    boxes.datetime = boxOf((l) => l.text.includes(date.dateText.split(" ").slice(-1)[0]!));
  }
  if (time) f.timeText = time.timeText;

  const sender = labelled(lines, LABELS.sender);
  if (sender) {
    const p = splitParty(sender.value, sender.extra);
    f.senderName = p.name;
    f.senderAccount = p.account;
    boxes.sender = lines[sender.index]?.box;
  }
  const recipient = labelled(lines, LABELS.recipient);
  if (recipient) {
    const p = splitParty(recipient.value, recipient.extra);
    f.recipientName = p.name;
    f.recipientAccount = p.account;
    boxes.recipient = lines[recipient.index]?.box;
  }

  const refLine = labelled(lines, LABELS.reference);
  const refToken = (s: string) => /([A-Z]{2,4}[-\s]?\d[\dOoIl]{7,20}|\d{10,24})/.exec(s.toUpperCase().replace(/\s(?=\d)/g, ""));
  const fromLabel = refLine ? refToken(refLine.value) : null;
  const anywhere = fromLabel || refToken(lines.map((l) => l.text).find((l) => /\b(ARN|LTG|KTG)\s?\d/i.test(l)) || "");
  if (anywhere) {
    const raw = anywhere[1]!.replace(/[\s-]/g, "");
    const prefix = /^[A-Z]+/.exec(raw)?.[0] ?? "";
    f.reference = repairReference(prefix + fixDigits(raw.slice(prefix.length)));
    boxes.reference = refLine ? lines[refLine.index]?.box : undefined;
  }

  const method = labelled(lines, LABELS.method);
  if (method) f.method = method.value;
  const note = labelled(lines, LABELS.note);
  if (note) f.note = note.value === "-" ? "" : note.value;

  return { fields: f, boxes };
}

/** The bank named first on the receipt is the app's own name (the header). */
function firstBank(text: string): BankId | "" {
  const lower = text.toLowerCase();
  let best: BankId | "" = "";
  let at = Infinity;
  for (const b of bankList) {
    const i = lower.indexOf(b.name.replace("Bank ", "").toLowerCase());
    if (i >= 0 && i < at) {
      at = i;
      best = b.id;
    }
  }
  return best;
}

/**
 * OCR often reads the "G" of LTG/KTG as "6" or "C", or adds a stray digit.
 * Try the usual slips and keep a version only if its check digit is right;
 * otherwise return what was read, so a truly made-up number still fails.
 */
export function repairReference(raw: string): string {
  if (checkReference(raw).ok) return raw;
  const candidates = new Set<string>();
  for (const b of bankList) {
    const two = b.prefix.slice(0, 2);
    if (!raw.startsWith(two)) continue;
    const tail = raw.slice(2);
    candidates.add(b.prefix + tail.replace(/^[G6C]/, ""));
    candidates.add(b.prefix + tail.replace(/^[G6C]{2}/, ""));
    candidates.add(b.prefix + tail);
    if (raw.startsWith(b.prefix)) candidates.add(b.prefix + raw.slice(3).replace(/^6/, ""));
  }
  for (const c of candidates) if (checkReference(c).ok) return c;
  return raw;
}
