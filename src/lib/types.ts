export type Lang = "id" | "en";
export type Text = { id: string; en: string };

export type BankId = "arunika" | "lintang" | "kantong";
export type TransferStatus = "success" | "pending" | "scheduled" | "failed" | "unknown";

/** What was read from a transfer screenshot (by the renderer, OCR or the AI model). */
export type Fields = {
  bank: BankId | "";
  bankName: string;
  status: TransferStatus;
  statusText: string;
  amount: number; // whole rupiah, 0 = not found
  /** Epoch ms of the transfer as written on the screenshot (WIB), 0 = not found. */
  at: number;
  dateText: string;
  timeText: string;
  /** Day name written on the screenshot, normalised to 0 (Sunday) .. 6, -1 = none. */
  weekday: number;
  senderName: string;
  senderAccount: string;
  recipientName: string;
  recipientAccount: string;
  reference: string;
  method: string;
  note: string;
};

export const emptyFields = (): Fields => ({
  bank: "",
  bankName: "",
  status: "unknown",
  statusText: "",
  amount: 0,
  at: 0,
  dateText: "",
  timeText: "",
  weekday: -1,
  senderName: "",
  senderAccount: "",
  recipientName: "",
  recipientAccount: "",
  reference: "",
  method: "",
  note: "",
});

/** One line in the bank mutation list of the shop's account. */
export type Mutation = {
  id: string;
  at: number;
  type: "CR" | "DB";
  amount: number;
  name: string; // counterparty
  desc: string;
  reference: string;
  account: string; // shop account that received/sent it
};

export type Order = {
  code: string;
  customer: string;
  city: string;
  items: string;
  total: number;
  /** When the customer sent the proof (epoch ms). */
  sentAt: number;
};

/** Signals measured on the image pixels and file bytes. */
export type ImageSignals = {
  hash: string; // 1024-bit dHash, hex
  format: "jpeg" | "png" | "webp" | "other";
  width: number;
  height: number;
  /** Error level analysis: how much the strongest region stands out (1 = uniform). */
  elaRatio: number;
  /** Bounding box of the strongest ELA region, normalised 0..1, or null. */
  elaBox: { x: number; y: number; w: number; h: number } | null;
  /** Estimated JPEG save quality (1..100), 0 = not a JPEG / unknown. */
  quality: number;
  software: string; // editing software written in the file metadata, "" = none
};

export type CheckStatus = "ok" | "warn" | "fail" | "info";

export type CheckId =
  | "mutation"
  | "recipient"
  | "status"
  | "orderAmount"
  | "datetime"
  | "reference"
  | "duplicate"
  | "edits"
  | "metadata"
  | "sender"
  | "visual";

export type Check = {
  id: CheckId;
  status: CheckStatus;
  title: Text;
  detail: Text;
  penalty: number;
  /** Normalised region of the screenshot this check is about, for the overlay. */
  focus?: keyof FieldBoxes;
};

export type Verdict = "safe" | "wait" | "hold" | "fake" | "review";

export type MutationMatch =
  | { kind: "matched"; mutation: Mutation; byReference: boolean }
  | { kind: "amountMismatch"; mutation: Mutation }
  | { kind: "claimed"; mutation: Mutation; order: string }
  | { kind: "none" }
  | { kind: "skipped" };

export type Result = {
  verdict: Verdict;
  score: number; // risk 0..100
  checks: Check[];
  match: MutationMatch;
  /** True when the app should re-check by itself (money may still be on its way). */
  recheck: boolean;
  headline: Text;
  summary: Text;
};

export type Box = { x: number; y: number; w: number; h: number };
export type FieldBoxes = Partial<Record<"status" | "amount" | "datetime" | "sender" | "recipient" | "reference" | "method" | "note", Box>>;

/** Where the reading came from. */
export type ReadSource = "sample" | "ai" | "ocr";

export type HistoryEntry = {
  order: string;
  customer: string;
  amount: number;
  /** Transfer time read from the proof (epoch ms), 0 = unknown. */
  paidAt: number;
  hash: string;
  reference: string;
  verdict: Verdict;
  at: number; // when it was checked
};
