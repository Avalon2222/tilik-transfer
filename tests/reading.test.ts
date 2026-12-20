import { test } from "node:test";
import assert from "node:assert/strict";
import { toFields } from "../src/lib/ai.ts";
import { elaStats } from "../src/lib/ela.ts";
import { imageFormat, jpegQuality, looksLikeEditor, readSoftware, withPngText } from "../src/lib/metadata.ts";
import { parseAmount, parseReceipt, repairReference } from "../src/lib/parse.ts";
import { wib } from "../src/lib/time.ts";

/** Real tesseract output for the demo receipts (lines merged per row). */
const GENUINE = [
  "12:42 all = Em)",
  "< Bukti Transfer Arunika Mobile Sah",
  "Transfer Berhasil",
  "Minggu, 20 Des 2026 « 12:41:51 WIB",
  "Rp1.285.000",
  "Dari RIZKY PRATAMA",
  "Bank Arunika eee« 0468",
  "Ke WULAN LESTARI",
  "Bank Arunika 028144719035",
  "Metode Sesama Arunika",
  "No. Referensi ARN2612203760749",
  "Catatan LG-2419",
  "Biaya Admin RpO",
  "CONTOH - BANK FIKTIF - DEMO TILIK",
];

const EDITED = [
  "12:35 all = Gm)",
  "4 Bukti Transfer Lintang Digital Ad",
  "Transfer Berhasil",
  "Minggu, 20 Des 2026 » 12:33:51 WIB",
  "Rp2.850.000",
  "Dari SINTA MAHARANI",
  "Bank Lintang see 6627",
  "Ke WULAN LESTARI",
  "Bank Arunika 0281 4471 9035",
  "Metode BI-FAST",
  "No. Referensi LT6261220919243",
  "Catatan smartwatch",
  "Biaya Admin RpO",
];

const PENDING = [
  "12:39 all = GB)",
  "< Detail Transaksi Kantong (&J",
  "Kirim Saldo Sedang Diproses",
  "Minggu, 20 Des 2026 » 12:38:51 WIB",
  "Rp1.950.000",
  "Dana diteruskan setelah verifikasi, maks. 1x24 jam",
  "Dari FAJAR NUGROHO",
  "Kantong eee 0276",
  "Ke LUMBUNG GAWAI",
  "Kantong 0812 5550 3318",
  "Metode Kirim Saldo",
  "No. Referensi KT626122069805",
  "Catatan -",
  "Biaya Admin RpO",
];

test("reads a genuine receipt", () => {
  const { fields } = parseReceipt(GENUINE.join("\n"));
  assert.equal(fields.bank, "arunika");
  assert.equal(fields.status, "success");
  assert.equal(fields.amount, 1_285_000);
  const t = wib(fields.at);
  assert.deepEqual([t.year, t.month, t.day, t.hour, t.minute, t.second], [2026, 11, 20, 12, 41, 51]);
  assert.equal(fields.weekday, 0);
  assert.equal(fields.senderName, "RIZKY PRATAMA");
  assert.equal(fields.recipientName, "WULAN LESTARI");
  assert.equal(fields.recipientAccount, "028144719035");
  assert.equal(fields.reference, "ARN2612203760749");
  assert.equal(fields.note, "LG-2419");
});

test("the app header decides the bank, and OCR slips in references are repaired", () => {
  const { fields } = parseReceipt(EDITED.join("\n"));
  assert.equal(fields.bank, "lintang");
  assert.equal(fields.reference, "LTG261220919243");
  assert.equal(fields.recipientAccount, "0281 4471 9035");
});

test("reads a pending e-wallet transfer", () => {
  const { fields } = parseReceipt(PENDING.join("\n"));
  assert.equal(fields.bank, "kantong");
  assert.equal(fields.status, "pending");
  assert.equal(fields.amount, 1_950_000);
  assert.equal(fields.reference, "KTG26122069805");
  assert.equal(fields.note, "");
});

test("a reference that is really made up is not 'repaired' into a valid one", () => {
  assert.equal(repairReference("LTG261220035118"), "LTG261220035118");
});

test("amounts in different notations", () => {
  assert.equal(parseAmount("Total Rp 2.450.000,00"), 2_450_000);
  assert.equal(parseAmount("IDR 150,000"), 150_000);
  assert.equal(parseAmount("Biaya Rp0"), 0);
  assert.equal(parseAmount("Rp1.2O0.000"), 1_200_000);
});

test("English receipts and numeric dates", () => {
  const { fields } = parseReceipt(["Transfer Successful", "IDR 350,000", "Monday, 21 December 2026 09:15:02", "From ANNA KARINA", "To BUDI SANTOSO 1234567890", "Reference No. LTG261221000000"].join("\n"));
  assert.equal(fields.status, "success");
  assert.equal(fields.amount, 350_000);
  assert.equal(fields.weekday, 1);
  assert.equal(fields.senderName, "ANNA KARINA");
  assert.equal(fields.recipientAccount, "1234567890");
  const numeric = parseReceipt("Berhasil\nRp50.000\n21/12/2026 10:00:00").fields;
  assert.equal(wib(numeric.at).day, 21);
});

test("AI answers are normalised and bounded", () => {
  const f = toFields({ app: "Bank Lintang", status: "success", status_text: "Transfer Berhasil", amount: "Rp2.850.000", date: "2026-12-20", time: "12:33:51", day_name: "Minggu", sender_name: "sinta maharani", reference: "ltg 2612 2091 9243", visual_flags: [] });
  assert.equal(f.bank, "lintang");
  assert.equal(f.amount, 2_850_000);
  assert.equal(f.weekday, 0);
  assert.equal(f.senderName, "SINTA MAHARANI");
  assert.equal(f.reference, "LTG261220919243");
  assert.equal(wib(f.at).hour, 12);
  const bad = toFields({ status: "approved!", amount: -5 });
  assert.equal(bad.status, "unknown");
  assert.equal(bad.amount, 0);
});

test("PNG text chunks: written by the fake-receipt sample, read back by the checker", () => {
  // 1×1 PNG
  const png = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64"));
  assert.equal(imageFormat(png), "png");
  assert.equal(readSoftware(png), "");
  const tagged = withPngText(png, "Software", "Bukti Maker Pro 3.2");
  assert.equal(readSoftware(tagged), "Bukti Maker Pro 3.2");
  assert.ok(looksLikeEditor("Bukti Maker Pro 3.2"));
  assert.ok(looksLikeEditor("Adobe Photoshop 25.0"));
  assert.ok(!looksLikeEditor("Screenshot"));
});

test("JPEG quality is estimated from the quantisation table", () => {
  // SOI + DQT (8-bit, table 0) for IJG quality 80, then SOS
  const std = [16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62, 18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99];
  const table = std.map((v) => Math.max(1, Math.floor((v * 40 + 50) / 100)));
  const bytes = Uint8Array.from([0xff, 0xd8, 0xff, 0xdb, 0x00, 0x43, 0x00, ...table, 0xff, 0xda, 0, 2]);
  assert.equal(jpegQuality(bytes), 80);
});

test("ELA finds a patch that compresses differently", () => {
  const w = 160;
  const h = 160;
  const a = new Uint8ClampedArray(w * h * 4);
  const b = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const v = (x + y) % 6 < 3 ? 30 : 220; // text-like texture everywhere
      const patch = x >= 64 && x < 112 && y >= 64 && y < 96;
      const e = patch ? 14 : 1;
      for (let c = 0; c < 3; c++) {
        a[i + c] = v;
        b[i + c] = v + (((x * 7 + y * 3) % 2) ? e : -e);
      }
      a[i + 3] = b[i + 3] = 255;
    }
  }
  const s = elaStats(a, b, w, h);
  assert.ok(s.ratio > 6, `ratio ${s.ratio}`);
  assert.ok(s.box && s.box.x >= 0.3 && s.box.x <= 0.45, JSON.stringify(s.box));
});
