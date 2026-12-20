import { BANKS } from "./banks.ts";
import { withPngText } from "./metadata.ts";
import { rupiah } from "./money.ts";
import type { ProofSpec } from "./shop.ts";
import { DAYS, MONTHS_SHORT, pad, wib } from "./time.ts";
import type { BankId, Box, FieldBoxes, Fields } from "./types.ts";

/**
 * Draws a sample transfer receipt the way a mobile banking app would show it,
 * for one of the fictional banks. The result is a real image file (JPEG or
 * PNG bytes), so the forensic checks run on actual pixels. Edited samples are
 * edited the way fraudsters do it: the screenshot is saved, a patch is painted
 * over the amount, and the picture is saved again.
 */

export const W = 720;
/** Roughly what chat apps re-compress forwarded pictures to. */
const CHAT_QUALITY = 0.8;
export const H = 1480;

export type Fonts = { app: string; alt: string; mono: string };
export type Rendered = { blob: Blob; url: string; boxes: FieldBoxes; fields: Fields };

type Ctx = CanvasRenderingContext2D;

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const norm = (x: number, y: number, w: number, h: number): Box => ({ x: x / W, y: y / H, w: w / W, h: h / H });

function statusBar(ctx: Ctx, at: number, fonts: Fonts) {
  const t = wib(at);
  ctx.fillStyle = "#fff";
  ctx.font = `600 26px ${fonts.app}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText(`${pad(t.hour)}:${pad(t.minute)}`, 40, 34);
  // signal bars
  for (let i = 0; i < 4; i++) ctx.fillRect(560 + i * 9, 42 - (i + 1) * 5, 6, (i + 1) * 5);
  // wifi
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 3.4;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(620, 44, 6 + i * 6, Math.PI * 1.25, Math.PI * 1.75);
    ctx.stroke();
  }
  // battery
  roundRect(ctx, 642, 24, 42, 22, 5);
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.fillRect(646, 28, 28, 14);
  ctx.fillRect(686, 31, 3, 8);
}

function bankMark(ctx: Ctx, bank: BankId, x: number, y: number, size: number, color = "#fff") {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  const s = size / 2;
  if (bank === "arunika") {
    // rising sun
    ctx.beginPath();
    ctx.arc(0, s * 0.35, s * 0.55, Math.PI, 0);
    ctx.fill();
    ctx.lineWidth = size * 0.08;
    ctx.lineCap = "round";
    for (let i = 0; i < 5; i++) {
      const a = Math.PI + (Math.PI * (i + 0.5)) / 5;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * s * 0.72, s * 0.35 + Math.sin(a) * s * 0.72);
      ctx.lineTo(Math.cos(a) * s * 0.98, s * 0.35 + Math.sin(a) * s * 0.98);
      ctx.stroke();
    }
    ctx.fillRect(-s, s * 0.42, s * 2, size * 0.07);
  } else if (bank === "lintang") {
    // four-point star
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI / 4) * i - Math.PI / 2;
      const r = i % 2 === 0 ? s : s * 0.32;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
  } else {
    // pocket
    ctx.lineWidth = size * 0.1;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(-s * 0.8, -s * 0.55);
    ctx.lineTo(s * 0.8, -s * 0.55);
    ctx.lineTo(s * 0.8, s * 0.2);
    ctx.quadraticCurveTo(s * 0.8, s * 0.85, 0, s * 0.85);
    ctx.quadraticCurveTo(-s * 0.8, s * 0.85, -s * 0.8, s * 0.2);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -s * 0.05, s * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function statusIcon(ctx: Ctx, status: ProofSpec["status"], cx: number, cy: number) {
  const ok = status === "success";
  ctx.fillStyle = ok ? "#e5f6ec" : "#fff3df";
  ctx.beginPath();
  ctx.arc(cx, cy, 62, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = ok ? "#1f9d55" : "#e08a00";
  ctx.beginPath();
  ctx.arc(cx, cy, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 9;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  if (ok) {
    ctx.moveTo(cx - 19, cy + 1);
    ctx.lineTo(cx - 5, cy + 15);
    ctx.lineTo(cx + 21, cy - 13);
  } else {
    ctx.moveTo(cx, cy - 22);
    ctx.lineTo(cx, cy + 2);
    ctx.lineTo(cx + 15, cy + 12);
  }
  ctx.stroke();
}

export function statusLabel(spec: Pick<ProofSpec, "status" | "bank">): string {
  const wallet = BANKS[spec.bank].kind === "wallet";
  if (spec.status === "pending") return wallet ? "Kirim Saldo Sedang Diproses" : "Transfer Sedang Diproses";
  if (spec.status === "scheduled") return "Transfer Terjadwal";
  if (spec.status === "failed") return "Transfer Gagal";
  return wallet ? "Kirim Saldo Berhasil" : "Transfer Berhasil";
}

export function receiptDate(spec: ProofSpec): { date: string; time: string } {
  const t = wib(spec.at);
  const day = DAYS.id[spec.weekdayShown ?? t.weekday];
  return { date: `${day}, ${t.day} ${MONTHS_SHORT.id[t.month]} ${t.year}`, time: `${pad(t.hour)}:${pad(t.minute)}:${pad(t.second)} WIB` };
}

function drawAmount(ctx: Ctx, text: string, font: string, y: number) {
  ctx.fillStyle = "#111827";
  ctx.font = font;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(text, W / 2, y);
}

function drawReceipt(ctx: Ctx, spec: ProofSpec, fonts: Fonts): FieldBoxes {
  const bank = BANKS[spec.bank];
  const gen = spec.style === "generator";
  const boxes: FieldBoxes = {};

  ctx.fillStyle = "#f3f4f7";
  ctx.fillRect(0, 0, W, H);

  // header
  const grad = ctx.createLinearGradient(0, 0, W, 420);
  grad.addColorStop(0, bank.color);
  grad.addColorStop(1, bank.colorDeep);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(W, 0);
  ctx.lineTo(W, 360);
  ctx.quadraticCurveTo(W / 2, 430, 0, 360);
  ctx.closePath();
  ctx.fill();
  // soft pattern
  ctx.save();
  ctx.globalAlpha = 0.09;
  ctx.fillStyle = "#fff";
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.arc(600 - i * 40, 120 + i * 18, 160 - i * 22, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  statusBar(ctx, spec.phoneAt, fonts);

  // app bar
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(58, 104);
  ctx.lineTo(42, 120);
  ctx.lineTo(58, 136);
  ctx.stroke();
  ctx.fillStyle = "#fff";
  ctx.font = `700 30px ${fonts.app}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(bank.kind === "wallet" ? "Detail Transaksi" : "Bukti Transfer", 84, 121);
  bankMark(ctx, spec.bank, 640, 120, 44);
  ctx.font = `600 20px ${fonts.app}`;
  ctx.globalAlpha = 0.85;
  ctx.textAlign = "right";
  ctx.fillText(bank.app, 606, 121);
  ctx.globalAlpha = 1;

  // card
  ctx.save();
  ctx.shadowColor = "rgba(17,24,39,0.12)";
  ctx.shadowBlur = 30;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = "#fff";
  roundRect(ctx, 36, 196, W - 72, 1100, 30);
  ctx.fill();
  ctx.restore();

  statusIcon(ctx, spec.status, W / 2, 300);

  const label = statusLabel(spec);
  ctx.fillStyle = spec.status === "success" ? "#111827" : "#9a5b00";
  ctx.font = `700 ${gen ? 37 : 38}px ${fonts.app}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(label, W / 2 + (gen ? 3 : 0), 418);
  boxes.status = norm(120, 384, W - 240, 46);

  const { date, time } = receiptDate(spec);
  ctx.fillStyle = "#6b7280";
  ctx.font = `500 25px ${fonts.app}`;
  ctx.fillText(`${date} • ${time}`, W / 2, 462);
  boxes.datetime = norm(70, 436, W - 140, 38);

  const amountText = rupiah(spec.editedFrom ?? spec.amount);
  drawAmount(ctx, amountText, gen ? `800 70px ${fonts.alt}` : `800 68px ${fonts.app}`, 566);
  boxes.amount = norm(120, 500, W - 240, 84);

  if (spec.status !== "success") {
    ctx.fillStyle = "#fff3df";
    roundRect(ctx, 92, 600, W - 184, 64, 16);
    ctx.fill();
    ctx.fillStyle = "#9a5b00";
    ctx.font = `600 22px ${fonts.app}`;
    ctx.textAlign = "center";
    ctx.fillText("Dana diteruskan setelah verifikasi, maks. 1x24 jam", W / 2, 640);
  }

  // dashed divider with notches
  const divY = 700;
  ctx.fillStyle = "#f3f4f7";
  ctx.beginPath();
  ctx.arc(36, divY, 20, 0, Math.PI * 2);
  ctx.arc(W - 36, divY, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#d9dce3";
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 9]);
  ctx.beginPath();
  ctx.moveTo(72, divY);
  ctx.lineTo(W - 72, divY);
  ctx.stroke();
  ctx.setLineDash([]);

  const senderBank = BANKS[spec.bank].name;
  const recipientBank = recipientBankName(spec);
  type Row = { key: keyof FieldBoxes | null; label: string; value: string; sub?: string; mono?: boolean };
  const rows: Row[] = [
    { key: "sender", label: "Dari", value: spec.senderName, sub: `${senderBank} ${spec.senderAccount}` },
    { key: "recipient", label: "Ke", value: spec.recipientName, sub: `${recipientBank} ${spec.recipientAccount}` },
    { key: "method", label: "Metode", value: spec.method },
    { key: "reference", label: "No. Referensi", value: spec.reference, mono: true },
    { key: "note", label: "Catatan", value: spec.note || "-" },
    { key: null, label: "Biaya Admin", value: "Rp0" },
  ];
  let y = 770;
  rows.forEach((row, i) => {
    const off = gen && (i === 1 || i === 3) ? 4 : 0;
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    ctx.fillStyle = "#6b7280";
    ctx.font = `500 25px ${fonts.app}`;
    ctx.fillText(row.label, 76, y);
    ctx.textAlign = "right";
    ctx.fillStyle = "#111827";
    ctx.font = row.mono ? `${gen ? 600 : 700} 25px ${gen ? fonts.alt : fonts.mono}` : `700 ${gen && i === 0 ? 27 : 26}px ${gen && i === 1 ? fonts.alt : fonts.app}`;
    ctx.fillText(row.value, W - 76 + off, y + off);
    let h = 44;
    if (row.sub) {
      ctx.fillStyle = "#6b7280";
      ctx.font = `500 22px ${fonts.app}`;
      ctx.fillText(row.sub, W - 76, y + 36);
      h = 80;
    }
    if (row.key) boxes[row.key] = norm(60, y - 34, W - 120, h);
    y += row.sub ? 108 : 82;
  });

  // watermark
  ctx.fillStyle = "#9ca3af";
  ctx.font = `700 17px ${fonts.app}`;
  ctx.textAlign = "center";
  ctx.fillText("CONTOH · BANK FIKTIF · DEMO TILIK", W / 2, 1268);

  // buttons
  ctx.strokeStyle = bank.color;
  ctx.lineWidth = 3;
  roundRect(ctx, 36, 1340, 312, 86, 22);
  ctx.stroke();
  ctx.fillStyle = bank.color;
  roundRect(ctx, 372, 1340, 312, 86, 22);
  ctx.fill();
  ctx.font = `700 27px ${fonts.app}`;
  ctx.textBaseline = "middle";
  ctx.fillStyle = bank.colorDeep;
  ctx.fillText("Bagikan", 192, 1384);
  ctx.fillStyle = "#fff";
  ctx.fillText("Selesai", 528, 1384);
  return boxes;
}

export function recipientBankName(spec: ProofSpec): string {
  const digits = spec.recipientAccount.replace(/\D/g, "");
  if (digits.startsWith("0812")) return "Kantong";
  if (digits.startsWith("5520")) return "Bank Lintang";
  return "Bank Arunika";
}

const toBlob = (canvas: HTMLCanvasElement, type: string, quality?: number) =>
  new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode failed"))), type, quality));

async function loadImage(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The reading of a sample is known exactly, because we drew it. */
export function fieldsOf(spec: ProofSpec): Fields {
  const { date, time } = receiptDate(spec);
  return {
    bank: spec.bank,
    bankName: BANKS[spec.bank].name,
    status: spec.status,
    statusText: statusLabel(spec),
    amount: spec.amount,
    at: spec.at,
    dateText: date,
    timeText: time,
    weekday: spec.weekdayShown ?? wib(spec.at).weekday,
    senderName: spec.senderName,
    senderAccount: spec.senderAccount,
    recipientName: spec.recipientName,
    recipientAccount: spec.recipientAccount,
    reference: spec.reference,
    method: spec.method,
    note: spec.note,
  };
}

export async function renderProof(spec: ProofSpec, fonts: Fonts): Promise<Rendered> {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const boxes = drawReceipt(ctx, spec, fonts);
  let blob: Blob;

  if (spec.editedFrom !== undefined) {
    // 1. The real screenshot, forwarded a few times over chat (each time re-compressed).
    let copy = await toBlob(canvas, "image/jpeg", CHAT_QUALITY);
    for (let i = 0; i < 3; i++) {
      ctx.drawImage(await loadImage(copy), 0, 0);
      copy = await toBlob(canvas, "image/jpeg", CHAT_QUALITY);
    }
    ctx.drawImage(await loadImage(copy), 0, 0);
    // 2. A photo editor paints over the amount and types a new one.
    ctx.fillStyle = "#fff";
    ctx.fillRect(118, 500, W - 236, 84);
    drawAmount(ctx, rupiah(spec.amount), `800 67px ${fonts.app}`, 567);
    // 3. Sent again over chat.
    blob = await toBlob(canvas, "image/jpeg", CHAT_QUALITY);
  } else if (spec.format === "png") {
    const png = new Uint8Array(await (await toBlob(canvas, "image/png")).arrayBuffer());
    const bytes = spec.software ? withPngText(png, "Software", spec.software) : png;
    blob = new Blob([bytes as BlobPart], { type: "image/png" });
  } else {
    blob = await toBlob(canvas, "image/jpeg", CHAT_QUALITY);
  }
  return { blob, url: URL.createObjectURL(blob), boxes, fields: fieldsOf(spec) };
}
