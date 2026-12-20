import { BANKS, checkReference } from "./banks.ts";
import { hamming } from "./hash.ts";
import { accountMatches, groupAccount, rupiah } from "./money.ts";
import { nameSimilarity, sameName } from "./names.ts";
import { ACCOUNTS } from "./shop.ts";
import { DAYS, HOUR, MINUTE, clock, shortDate, span } from "./time.ts";
import type { Check, Fields, HistoryEntry, ImageSignals, Lang, Mutation, MutationMatch, Order, Result, Text, Verdict } from "./types.ts";
import { findInMutations } from "./match.ts";
import { looksLikeEditor } from "./metadata.ts";

export type CheckInput = {
  fields: Fields;
  signals: ImageSignals | null;
  order: Order | null;
  /** Code this check is recorded under (order code, or upload id): its own earlier records don't count. */
  self?: string;
  mutations: Mutation[];
  claims: Record<string, string>;
  history: HistoryEntry[];
  now: number;
  /** A screenshot the visitor uploaded: the demo shop's accounts and mutations do not apply to it. */
  upload: boolean;
  /** Oddities the AI model noticed in the picture (AI mode only). */
  visualFlags?: string[];
};

/** How long an interbank transfer may take before "not in the mutation list yet" becomes suspicious. */
export const ARRIVAL_WINDOW = 15 * MINUTE;

const selfOf = (input: CheckInput) => input.self ?? input.order?.code;

const t = (id: string, en: string): Text => ({ id, en });
const both = (f: (lang: Lang) => string): Text => ({ id: f("id"), en: f("en") });

function mutationCheck(match: MutationMatch, input: CheckInput): Check {
  const { fields, now } = input;
  const base = { id: "mutation" as const, title: t("Dana masuk ke mutasi rekening", "Money in the account mutations"), focus: "amount" as const };
  switch (match.kind) {
    case "matched": {
      const m = match.mutation;
      return { ...base, status: "ok", penalty: 0, detail: both((l) => (l === "id" ? `Ada ${rupiah(m.amount)} dari ${m.name} pukul ${clock(m.at)}${match.byReference ? ", nomor referensinya sama" : ""}.` : `${rupiah(m.amount)} from ${m.name} arrived at ${clock(m.at)}${match.byReference ? ", same reference number" : ""}.`)) };
    }
    case "amountMismatch": {
      const m = match.mutation;
      return { ...base, status: "fail", penalty: 70, detail: both((l) => (l === "id" ? `Di bukti tertulis ${rupiah(fields.amount)}, tapi yang masuk dari ${m.name} cuma ${rupiah(m.amount)}.` : `The proof says ${rupiah(fields.amount)}, but only ${rupiah(m.amount)} came in from ${m.name}.`)) };
    }
    case "claimed": {
      const m = match.mutation;
      return { ...base, status: "fail", penalty: 70, detail: both((l) => (l === "id" ? `Dana ${rupiah(m.amount)} ini sudah dipakai untuk pesanan ${match.order} (${shortDate(m.at, l)}). Satu transfer tidak bisa membayar dua pesanan.` : `This ${rupiah(m.amount)} already paid for order ${match.order} (${shortDate(m.at, l)}). One transfer cannot pay for two orders.`)) };
    }
    case "skipped":
      return { ...base, status: "info", penalty: 0, detail: t("Screenshot unggahan tidak terhubung ke rekening demo. Di versi klien, langkah ini mencocokkan ke mutasi rekening Anda secara otomatis.", "An uploaded screenshot is not linked to the demo accounts. In the client version this step matches your own account mutations automatically.") };
    case "none": {
      const age = fields.at ? now - fields.at : Infinity;
      const fresh = fields.status === "success" && age >= -2 * MINUTE && age <= ARRIVAL_WINDOW;
      if (fresh)
        return { ...base, status: "warn", penalty: 20, detail: both((l) => (l === "id" ? `Belum ada di mutasi. Transfernya baru ${span(Math.max(age, MINUTE), l)} lalu, antarbank kadang telat. Tilik cek ulang otomatis.` : `Not in the mutations yet. The transfer was only ${span(Math.max(age, MINUTE), l)} ago and interbank can lag. Tilik re-checks automatically.`)) };
      return { ...base, status: "fail", penalty: 60, detail: both((l) => (l === "id" ? `Tidak ada dana ${rupiah(fields.amount)} yang masuk ke rekening toko${fields.senderName ? ` dari ${fields.senderName}` : ""}.` : `No ${rupiah(fields.amount)} reached the shop's accounts${fields.senderName ? ` from ${fields.senderName}` : ""}.`)) };
    }
  }
}

function recipientCheck(input: CheckInput): Check {
  const { fields } = input;
  const base = { id: "recipient" as const, title: t("Rekening tujuan milik toko", "Recipient is the shop's account"), focus: "recipient" as const };
  if (input.upload)
    return { ...base, status: "info", penalty: 0, detail: both((l) => (l === "id" ? `Tujuan: ${fields.recipientName || "?"} ${fields.recipientAccount ? groupAccount(fields.recipientAccount) : ""}. Di versi klien dicocokkan ke rekening Anda.` : `Recipient: ${fields.recipientName || "?"} ${fields.recipientAccount ? groupAccount(fields.recipientAccount) : ""}. The client version matches it to your accounts.`)) };
  if (!fields.recipientAccount && !fields.recipientName) return { ...base, status: "warn", penalty: 15, detail: t("Rekening tujuan tidak terbaca di screenshot.", "The recipient account could not be read.") };
  const byNumber = fields.recipientAccount ? ACCOUNTS.find((a) => accountMatches(fields.recipientAccount, a.number)) : undefined;
  if (byNumber) {
    const nameOk = !fields.recipientName || sameName(fields.recipientName, byNumber.holder);
    return { ...base, status: nameOk ? "ok" : "warn", penalty: nameOk ? 0 : 10, detail: both((l) => (l === "id" ? `${BANKS[byNumber.bank].name} ${groupAccount(byNumber.number)} a.n. ${byNumber.holder}${nameOk ? "." : `, tapi nama di bukti "${fields.recipientName}".`}` : `${BANKS[byNumber.bank].name} ${groupAccount(byNumber.number)} held by ${byNumber.holder}${nameOk ? "." : `, but the proof says "${fields.recipientName}".`}`)) };
  }
  const lookalike = ACCOUNTS.find((a) => fields.recipientName && nameSimilarity(fields.recipientName, a.holder) >= 0.8);
  if (lookalike)
    return { ...base, status: "fail", penalty: 80, detail: both((l) => (l === "id" ? `Nama "${fields.recipientName}" mirip pemilik toko, tapi nomornya ${groupAccount(fields.recipientAccount)}, bukan ${groupAccount(lookalike.number)}. Uangnya masuk ke rekening lain.` : `"${fields.recipientName}" looks like the owner's name, but the number is ${groupAccount(fields.recipientAccount)}, not ${groupAccount(lookalike.number)}. The money went elsewhere.`)) };
  return { ...base, status: "fail", penalty: 80, detail: both((l) => (l === "id" ? `${fields.recipientName || "Penerima"} ${groupAccount(fields.recipientAccount)} bukan rekening toko.` : `${fields.recipientName || "The recipient"} ${groupAccount(fields.recipientAccount)} is not one of the shop's accounts.`)) };
}

function statusCheck(fields: Fields): Check {
  const base = { id: "status" as const, title: t("Status transfer berhasil", "Transfer status is successful"), focus: "status" as const };
  const shown = fields.statusText ? `"${fields.statusText}"` : "";
  switch (fields.status) {
    case "success":
      return { ...base, status: "ok", penalty: 0, detail: both((l) => (l === "id" ? `Tertulis ${shown || "berhasil"}.` : `It says ${shown || "successful"}.`)) };
    case "pending":
      return { ...base, status: "fail", penalty: 45, detail: both((l) => (l === "id" ? `Tertulis ${shown}. Transfer yang masih diproses bisa batal atau gagal, jadi belum bisa dianggap lunas.` : `It says ${shown}. A transfer still processing can be cancelled or fail, so it is not paid yet.`)) };
    case "scheduled":
      return { ...base, status: "fail", penalty: 50, detail: both((l) => (l === "id" ? `Tertulis ${shown}. Ini transfer terjadwal, uangnya belum dikirim dan bisa dibatalkan kapan saja.` : `It says ${shown}. This is a scheduled transfer: nothing was sent yet and it can be cancelled any time.`)) };
    case "failed":
      return { ...base, status: "fail", penalty: 70, detail: both((l) => (l === "id" ? `Tertulis ${shown}. Transfernya gagal.` : `It says ${shown}. The transfer failed.`)) };
    default:
      return { ...base, status: "warn", penalty: 15, detail: t("Status transfer tidak terbaca.", "The transfer status could not be read.") };
  }
}

function orderAmountCheck(input: CheckInput): Check | null {
  const { fields, order } = input;
  if (!order) return null;
  const base = { id: "orderAmount" as const, title: t("Nominal sesuai tagihan", "Amount matches the bill"), focus: "amount" as const };
  if (!fields.amount) return { ...base, status: "warn", penalty: 15, detail: t("Nominal tidak terbaca.", "The amount could not be read.") };
  if (fields.amount === order.total) return { ...base, status: "ok", penalty: 0, detail: both((l) => (l === "id" ? `${rupiah(fields.amount)}, sama dengan tagihan ${order.code}.` : `${rupiah(fields.amount)}, same as the bill for ${order.code}.`)) };
  const diff = order.total - fields.amount;
  return { ...base, status: diff > 0 ? "fail" : "warn", penalty: diff > 0 ? 30 : 5, detail: both((l) => (l === "id" ? `Bukti ${rupiah(fields.amount)}, tagihan ${rupiah(order.total)} (${diff > 0 ? "kurang" : "lebih"} ${rupiah(Math.abs(diff))}).` : `Proof ${rupiah(fields.amount)}, bill ${rupiah(order.total)} (${diff > 0 ? "short by" : "over by"} ${rupiah(Math.abs(diff))}).`)) };
}

function datetimeCheck(input: CheckInput): Check {
  const { fields, now, order } = input;
  const base = { id: "datetime" as const, title: t("Tanggal dan jam masuk akal", "Date and time make sense"), focus: "datetime" as const };
  if (!fields.at) return { ...base, status: "warn", penalty: 10, detail: t("Tanggal atau jam tidak terbaca.", "The date or time could not be read.") };
  const issues: Text[] = [];
  let penalty = 0;
  const real = new Date(fields.at + 7 * HOUR).getUTCDay();
  if (fields.weekday >= 0 && fields.weekday !== real) {
    penalty += 40;
    issues.push(both((l) => (l === "id" ? `tertulis hari ${DAYS.id[fields.weekday]}, padahal tanggal itu hari ${DAYS.id[real]}` : `it says ${DAYS.en[fields.weekday]}, but that date is a ${DAYS.en[real]}`)));
  }
  if (fields.at > now + 5 * MINUTE) {
    penalty += 45;
    issues.push(both((l) => (l === "id" ? `jamnya ${clock(fields.at)} ${shortDate(fields.at, l)}, belum terjadi (sekarang ${clock(now)})` : `the time ${clock(fields.at)} ${shortDate(fields.at, l)} has not happened yet (now ${clock(now)})`)));
  }
  const reference = order ? order.sentAt : now;
  const age = reference - fields.at;
  if (age > 24 * HOUR) {
    penalty += 25;
    issues.push(both((l) => (l === "id" ? `transfernya ${span(age, l)} sebelum bukti dikirim` : `the transfer is ${span(age, l)} older than the message`)));
  }
  if (!issues.length) return { ...base, status: "ok", penalty: 0, detail: both((l) => `${fields.dateText || shortDate(fields.at, l)}, ${(fields.timeText || clock(fields.at)).replace(/\s*WIB$/i, "")} WIB.`) };
  const join = (l: Lang) => issues.map((i) => i[l]).join(l === "id" ? "; " : "; ");
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  return { ...base, status: penalty >= 40 ? "fail" : "warn", penalty, detail: both((l) => `${cap(join(l))}.`) };
}

function referenceCheck(input: CheckInput): Check {
  const { fields, history } = input;
  const self = selfOf(input);
  const base = { id: "reference" as const, title: t("Nomor referensi valid", "Reference number is valid"), focus: "reference" as const };
  if (!fields.reference) return { ...base, status: "warn", penalty: 12, detail: t("Nomor referensi tidak terbaca.", "No reference number could be read.") };
  const clean = fields.reference.replace(/[\s-]/g, "").toUpperCase();
  const reused = history.find((h) => h.reference && h.reference.replace(/[\s-]/g, "").toUpperCase() === clean && h.order !== self);
  if (reused)
    return { ...base, status: "fail", penalty: 60, detail: both((l) => (l === "id" ? `Nomor ${fields.reference} sudah pernah dipakai untuk pesanan ${reused.order} (${shortDate(reused.at, l)}).` : `Reference ${fields.reference} was already used for order ${reused.order} (${shortDate(reused.at, l)}).`)) };
  const check = checkReference(clean, fields.at);
  if (check.ok) {
    if (check.dateMatches === false) return { ...base, status: "warn", penalty: 25, detail: t("Formatnya benar, tapi tanggal di dalam nomor referensi berbeda dengan tanggal transfer.", "The format is right, but the date inside the reference differs from the transfer date.") };
    return { ...base, status: "ok", penalty: 0, detail: both((l) => (l === "id" ? `${fields.reference}: format dan digit pengecek ${BANKS[check.bank].name} cocok.` : `${fields.reference}: format and check digit of ${BANKS[check.bank].name} are right.`)) };
  }
  if (check.reason === "unknown")
    return { ...base, status: input.upload ? "info" : "warn", penalty: input.upload ? 0 : 10, detail: both((l) => (l === "id" ? `${fields.reference}: format bank ini belum dikenal Tilik demo.` : `${fields.reference}: this bank's format is not in the Tilik demo.`)) };
  return { ...base, status: "fail", penalty: 40, detail: both((l) => (l === "id" ? `${fields.reference}: ${check.reason === "checksum" ? "digit pengeceknya salah" : "panjang nomornya salah"}. Nomor ini tidak pernah dibuat oleh ${BANKS[check.bank!].name}.` : `${fields.reference}: ${check.reason === "checksum" ? "the check digit is wrong" : "the length is wrong"}. ${BANKS[check.bank!].name} never issued this number.`)) };
}

function duplicateCheck(input: CheckInput): Check {
  const { signals, history } = input;
  const self = selfOf(input);
  const base = { id: "duplicate" as const, title: t("Bukti belum pernah dipakai", "Proof not used before") };
  if (!signals) return { ...base, status: "info", penalty: 0, detail: t("Gambar tidak tersedia.", "No image available.") };
  // Receipts of one bank share a layout, so pictures alone look alike: a near-identical
  // picture counts, a similar one only when the amount and transfer time are the same too.
  const hit = history
    .filter((h) => h.hash && h.order !== self)
    .map((h) => ({ h, d: hamming(h.hash, signals.hash) }))
    .filter((x) => x.d <= DUP_IDENTICAL || (x.d <= DUP_SIMILAR && x.h.amount === input.fields.amount && x.h.paidAt > 0 && Math.abs(x.h.paidAt - input.fields.at) < 2 * MINUTE))
    .sort((a, b) => a.d - b.d)[0];
  if (hit)
    return { ...base, status: "fail", penalty: 70, detail: both((l) => (l === "id" ? `Gambar ini ${hit.d <= 6 ? "identik" : "hampir sama"} dengan bukti pesanan ${hit.h.order} (${hit.h.customer}, ${shortDate(hit.h.at, l)}).` : `This picture is ${hit.d <= 6 ? "identical" : "nearly identical"} to the proof of order ${hit.h.order} (${hit.h.customer}, ${shortDate(hit.h.at, l)}).`)) };
  return { ...base, status: "ok", penalty: 0, detail: both((l) => (l === "id" ? `Sidik gambar ${signals.hash.slice(0, 8)}… belum ada di ${history.length} bukti sebelumnya.` : `Image fingerprint ${signals.hash.slice(0, 8)}… is not among ${history.length} earlier proofs.`)) };
}

/** Bits (of 1024) two fingerprints may differ by and still be the same picture. */
export const DUP_IDENTICAL = 10;
export const DUP_SIMILAR = 160;

/** ELA thresholds, tuned on the demo images (untouched JPEGs ≈ 2.3–2.7, a painted-over amount ≈ 10). */
export const ELA_WARN = 4;
export const ELA_FAIL = 6;

function editsCheck(input: CheckInput): Check {
  const { signals } = input;
  const base = { id: "edits" as const, title: t("Tidak ada jejak edit", "No traces of editing") };
  if (!signals) return { ...base, status: "info", penalty: 0, detail: t("Gambar tidak tersedia.", "No image available.") };
  if (signals.format !== "jpeg")
    return { ...base, status: "info", penalty: 0, detail: both((l) => (l === "id" ? `File ${signals.format.toUpperCase()}: analisis kompresi (ELA) hanya berlaku untuk JPEG. Cek lain tetap jalan.` : `${signals.format.toUpperCase()} file: compression analysis (ELA) only works on JPEG. The other checks still run.`)) };
  const r = signals.elaRatio;
  if (r >= ELA_FAIL)
    return { ...base, status: "fail", penalty: 35, detail: both((l) => (l === "id" ? `Ada area yang kompresinya beda ${r.toFixed(1)}× dari sekitarnya, tanda bagian itu ditempel atau ditulis ulang. Lihat "Jejak edit".` : `One area compresses ${r.toFixed(1)}× differently from the rest, a sign it was pasted or rewritten. See "Edit traces".`)) };
  if (r >= ELA_WARN)
    return { ...base, status: "warn", penalty: 15, detail: both((l) => (l === "id" ? `Ada area yang sedikit menonjol (${r.toFixed(1)}×). Belum tentu diedit, tapi patut dilihat.` : `One area stands out a little (${r.toFixed(1)}×). Not necessarily edited, but worth a look.`)) };
  return { ...base, status: "ok", penalty: 0, detail: both((l) => (l === "id" ? `Pola kompresi rata di seluruh gambar (${r.toFixed(1)}×).` : `Compression is even across the picture (${r.toFixed(1)}×).`)) };
}

function metadataCheck(input: CheckInput): Check | null {
  const { signals } = input;
  if (!signals) return null;
  const base = { id: "metadata" as const, title: t("Metadata file wajar", "File metadata looks normal") };
  if (signals.software && looksLikeEditor(signals.software))
    return { ...base, status: "warn", penalty: 25, detail: both((l) => (l === "id" ? `File ini disimpan oleh "${signals.software}", bukan langsung dari tangkapan layar HP.` : `This file was saved by "${signals.software}", not straight from a phone screenshot.`)) };
  return { ...base, status: "ok", penalty: 0, detail: both((l) => (l === "id" ? `${signals.width}×${signals.height} px, tidak ada jejak aplikasi edit.` : `${signals.width}×${signals.height} px, no editing app recorded.`)) };
}

function senderCheck(input: CheckInput): Check | null {
  const { fields, order } = input;
  if (!order || !fields.senderName) return null;
  const base = { id: "sender" as const, title: t("Pengirim sesuai pemesan", "Sender matches the customer"), focus: "sender" as const };
  if (sameName(fields.senderName, order.customer)) return { ...base, status: "ok", penalty: 0, detail: both((l) => (l === "id" ? `${fields.senderName} = ${order.customer}.` : `${fields.senderName} = ${order.customer}.`)) };
  return { ...base, status: "warn", penalty: 10, detail: both((l) => (l === "id" ? `Pengirim ${fields.senderName}, pemesan ${order.customer}. Bisa saja dibayari keluarga, tapi tanyakan dulu.` : `Sender ${fields.senderName}, customer ${order.customer}. Could be a relative paying, but ask.`)) };
}

function visualCheck(input: CheckInput): Check | null {
  const flags = (input.visualFlags || []).filter(Boolean);
  if (!flags.length) return null;
  return { id: "visual", status: "warn", penalty: 10, title: t("Catatan visual dari AI", "Visual notes from the AI"), detail: { id: flags.join(" · "), en: flags.join(" · ") } };
}

const ORDER: Check["id"][] = ["mutation", "recipient", "status", "orderAmount", "datetime", "reference", "duplicate", "edits", "metadata", "sender", "visual"];

/** Runs every check on a reading and decides what the owner should do. */
export function evaluate(input: CheckInput): Result {
  const { fields } = input;
  let match = findInMutations(fields, input.mutations, input.claims, selfOf(input));
  if (input.upload && match.kind === "none") match = { kind: "skipped" };

  const checks = [
    mutationCheck(match, input),
    recipientCheck(input),
    statusCheck(fields),
    orderAmountCheck(input),
    datetimeCheck(input),
    referenceCheck(input),
    duplicateCheck(input),
    editsCheck(input),
    metadataCheck(input),
    senderCheck(input),
    visualCheck(input),
  ].filter((c): c is Check => Boolean(c));
  checks.sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));

  const others = checks.filter((c) => c.id !== "mutation");
  const otherRisk = Math.min(100, others.reduce((s, c) => s + c.penalty, 0));
  const hardFail = checks.some((c) => c.status === "fail" && (c.id === "recipient" || c.id === "duplicate"));
  const mutation = checks[0]!;

  let verdict: Verdict;
  let score: number;
  if (match.kind === "matched" && !hardFail) {
    verdict = "safe";
    score = Math.min(12, Math.round(otherRisk / 6));
  } else if (match.kind === "amountMismatch" || match.kind === "claimed" || hardFail) {
    verdict = "fake";
    score = Math.max(88, Math.min(99, 70 + otherRisk));
  } else if (match.kind === "skipped") {
    score = Math.min(97, otherRisk);
    verdict = score >= 55 ? "fake" : score >= 20 ? "hold" : "review";
  } else if (mutation.status === "warn" && otherRisk < 35) {
    verdict = "wait";
    score = Math.max(30, Math.min(55, 30 + otherRisk));
  } else {
    // A transfer that is merely unfinished is a "hold"; signs of forgery make it "fake".
    const forgery = others.filter((c) => c.id !== "status").reduce((s, c) => s + c.penalty, 0);
    verdict = forgery >= 35 ? "fake" : "hold";
    score = verdict === "fake" ? Math.min(99, mutation.penalty + otherRisk) : Math.min(72, Math.max(45, mutation.penalty / 2 + otherRisk));
  }

  const recheck = verdict === "wait";
  return { verdict, score, checks, match, recheck, ...wording(verdict, input, match) };
}

function wording(verdict: Verdict, input: CheckInput, match: MutationMatch): { headline: Text; summary: Text } {
  const { fields, order } = input;
  const amount = rupiah(fields.amount);
  switch (verdict) {
    case "safe": {
      const m = match.kind === "matched" ? match.mutation : null;
      return { headline: t("Aman, dana sudah masuk", "Safe, the money is in"), summary: both((l) => (l === "id" ? `${m ? rupiah(m.amount) : amount} sudah masuk${m ? ` pukul ${clock(m.at)}` : ""}. ${order ? `Pesanan ${order.code}` : "Pesanan"} boleh diproses.` : `${m ? rupiah(m.amount) : amount} has arrived${m ? ` at ${clock(m.at)}` : ""}. ${order ? `Order ${order.code}` : "The order"} can be processed.`)) };
    }
    case "wait":
      return { headline: t("Tunggu sebentar", "Wait a moment"), summary: t("Bukti terlihat wajar, tapi dananya belum masuk. Tilik cek ulang mutasi otomatis tiap beberapa detik.", "The proof looks fine, but the money has not arrived. Tilik re-checks the mutations every few seconds.") };
    case "hold":
      return { headline: t("Tahan dulu", "Hold for now"), summary: t("Ada yang belum beres. Jangan kirim barang sebelum dana terlihat di mutasi.", "Something is not right. Do not ship before the money shows in the mutations.") };
    case "fake":
      return { headline: t("Jangan kirim barang", "Do not ship"), summary: t("Bukti ini tidak bisa dipercaya. Balas pelanggan dengan sopan dan minta bukti yang benar.", "This proof cannot be trusted. Reply politely and ask for a correct proof.") };
    case "review":
      return { headline: t("Lolos cek gambar", "Passed the image checks"), summary: t("Tidak ada tanda palsu di gambar ini. Langkah terakhir tetap: pastikan dananya ada di mutasi.", "No signs of forgery in this picture. The last step stays the same: make sure the money is in the mutations.") };
  }
}
