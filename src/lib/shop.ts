import { BANKS, makeReference } from "./banks.ts";
import { DAY, HOUR, MINUTE, fromWib, wib } from "./time.ts";
import type { BankId, HistoryEntry, Mutation, Order, Text, TransferStatus } from "./types.ts";

/**
 * The fictional shop of the demo: Lumbung Gawai, a gadget and accessories shop
 * in Yogyakarta that sells through WhatsApp and Instagram. Every name, number
 * and bank here is made up.
 */
export const shop = {
  name: "Lumbung Gawai",
  city: "Yogyakarta",
  owner: "Wulan Lestari",
  whatsapp: "0812-5550-3318",
};

export type ShopAccount = { bank: BankId; number: string; holder: string; label: string };

export const ACCOUNTS: ShopAccount[] = [
  { bank: "arunika", number: "028144719035", holder: "WULAN LESTARI", label: "Arunika •9035" },
  { bank: "lintang", number: "552018734406", holder: "WULAN LESTARI", label: "Lintang •4406" },
  { bank: "kantong", number: "081255503318", holder: "LUMBUNG GAWAI", label: "Kantong •3318" },
];

export const accountOf = (bank: BankId) => ACCOUNTS.find((a) => a.bank === bank)!;

/* ---------- deterministic randomness ---------- */

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/* ---------- the proofs in the queue ---------- */

/** Everything needed to draw one transfer screenshot. */
export type ProofSpec = {
  bank: BankId;
  status: TransferStatus;
  amount: number;
  at: number;
  /** Day name printed on the receipt when it differs from the real weekday of `at`. */
  weekdayShown?: number;
  senderName: string;
  senderAccount: string;
  recipientName: string;
  recipientAccount: string;
  reference: string;
  method: string;
  note: string;
  /** "generator" = made with a fake-receipt app: wrong fonts, odd spacing. */
  style: "app" | "generator";
  /** The amount was painted over this original value after the screenshot was taken. */
  editedFrom?: number;
  format: "jpeg" | "png";
  software?: string;
  /** The phone clock in the status bar. */
  phoneAt: number;
};

export type ScenarioId = "genuine" | "edited" | "reused" | "pending" | "wrongAccount" | "generator" | "late";

export type Scenario = {
  id: ScenarioId;
  order: Order;
  /** Short name of the fraud pattern, shown after the check. */
  pattern: Text;
  lesson: Text;
  /** Draw time is "opened" for proofs whose times depend on when they were first opened. */
  proof: (anchor: number, openedAt: number) => ProofSpec;
  mutations: (anchor: number, openedAt: number) => Mutation[];
  /** A credit that lands in the mutation list a little after the first check. */
  late?: { delay: number; mutation: (anchor: number, openedAt: number) => Mutation };
};

const mask = (account: string) => `•••• ${account.slice(-4)}`;
const ref = (bank: BankId, at: number, key: string) => makeReference(bank, at, rng(seedOf(key + at))());

function credit(id: string, at: number, amount: number, name: string, bank: BankId, to: BankId, reference: string, method: string): Mutation {
  const own = to === bank;
  const desc = `${own ? (BANKS[to].kind === "wallet" ? "TERIMA SALDO" : "TRF SESAMA") : method === "BI-FAST" ? "BI-FAST CR" : "TRF ANTARBANK CR"} ${BANKS[bank].name.replace("Bank ", "").toUpperCase()} · ${name}`;
  return { id, at, type: "CR", amount, name, desc, reference, account: accountOf(to).number };
}

export const SCENARIOS: Scenario[] = [
  {
    id: "genuine",
    order: { code: "LG-2419", customer: "Rizky Pratama", city: "Sleman", items: "Earbuds Nada Pro + Case", total: 1_285_000, sentAt: 0 },
    pattern: { id: "Bukti asli", en: "Genuine proof" },
    lesson: { id: "Semua cocok dan uangnya sudah ada di mutasi. Ini satu-satunya kondisi barang boleh dikirim.", en: "Everything matches and the money is in the mutation list. That is the only time goods should ship." },
    proof: (anchor) => {
      const at = anchor - 6 * MINUTE;
      return { bank: "arunika", status: "success", amount: 1_285_000, at, senderName: "RIZKY PRATAMA", senderAccount: mask("028177120468"), recipientName: "WULAN LESTARI", recipientAccount: "0281 4471 9035", reference: ref("arunika", at, "genuine"), method: "Sesama Arunika", note: "LG-2419", style: "app", format: "jpeg", phoneAt: at + 40_000 };
    },
    mutations: (anchor) => {
      const at = anchor - 6 * MINUTE;
      return [credit("m-genuine", at + 3_000, 1_285_000, "RIZKY PRATAMA", "arunika", "arunika", ref("arunika", at, "genuine"), "Sesama Arunika")];
    },
  },
  {
    id: "edited",
    order: { code: "LG-2420", customer: "Sinta Maharani", city: "Bantul", items: "Smartwatch Ritme S2", total: 2_850_000, sentAt: 0 },
    pattern: { id: "Nominal diedit", en: "Edited amount" },
    lesson: { id: "Transfernya asli, tapi cuma Rp285.000. Satu angka nol ditambahkan pakai aplikasi edit foto.", en: "The transfer is real but only Rp285,000. One extra zero was painted on with a photo editor." },
    proof: (anchor) => {
      const at = anchor - 14 * MINUTE;
      return { bank: "lintang", status: "success", amount: 2_850_000, editedFrom: 285_000, at, senderName: "SINTA MAHARANI", senderAccount: mask("552090316627"), recipientName: "WULAN LESTARI", recipientAccount: "0281 4471 9035", reference: ref("lintang", at, "edited"), method: "BI-FAST", note: "smartwatch", style: "app", format: "jpeg", phoneAt: at + 75_000 };
    },
    mutations: (anchor) => {
      const at = anchor - 14 * MINUTE;
      return [credit("m-edited", at + 9_000, 285_000, "SINTA MAHARANI", "lintang", "arunika", ref("lintang", at, "edited"), "BI-FAST")];
    },
  },
  {
    id: "reused",
    order: { code: "LG-2421", customer: "Andi Saputra", city: "Klaten", items: "Powerbank Daya 20K ×2", total: 698_000, sentAt: 0 },
    pattern: { id: "Bukti lama dipakai ulang", en: "Old proof reused" },
    lesson: { id: "Screenshot ini sudah pernah dipakai untuk pesanan lain 6 hari lalu. Uangnya memang pernah masuk, tapi untuk pesanan itu.", en: "This screenshot was already used for another order 6 days ago. The money did arrive, but for that order." },
    proof: (anchor) => {
      const at = reusedAt(anchor);
      return { bank: "kantong", status: "success", amount: 698_000, at, senderName: "MEGA PUSPITA", senderAccount: mask("081377204115"), recipientName: "LUMBUNG GAWAI", recipientAccount: "0812 5550 3318", reference: ref("kantong", at, "reused"), method: "Kirim Saldo", note: "", style: "app", format: "jpeg", phoneAt: at + 30_000 };
    },
    mutations: (anchor) => {
      const at = reusedAt(anchor);
      return [credit("m-reused", at + 2_000, 698_000, "MEGA PUSPITA", "kantong", "kantong", ref("kantong", at, "reused"), "Kirim Saldo")];
    },
  },
  {
    id: "pending",
    order: { code: "LG-2422", customer: "Fajar Nugroho", city: "Yogyakarta", items: "HP bekas Seri A (128 GB)", total: 1_950_000, sentAt: 0 },
    pattern: { id: "Transfer belum selesai", en: "Transfer not finished" },
    lesson: { id: "Layar \"sedang diproses\" bukan bukti bayar. Transfer seperti ini bisa dibatalkan atau gagal.", en: "A \"processing\" screen is not proof of payment. Such transfers can be cancelled or fail." },
    proof: (anchor) => {
      const at = anchor - 9 * MINUTE;
      return { bank: "kantong", status: "pending", amount: 1_950_000, at, senderName: "FAJAR NUGROHO", senderAccount: mask("085799310276"), recipientName: "LUMBUNG GAWAI", recipientAccount: "0812 5550 3318", reference: ref("kantong", at, "pending"), method: "Kirim Saldo", note: "hp bekas", style: "app", format: "jpeg", phoneAt: at + 20_000 };
    },
    mutations: () => [],
  },
  {
    id: "wrongAccount",
    order: { code: "LG-2423", customer: "Clara Wijaya", city: "Magelang", items: "Tablet Ruang 11", total: 4_200_000, sentAt: 0 },
    pattern: { id: "Rekening tujuan beda", en: "Different recipient account" },
    lesson: { id: "Namanya mirip (WULAN LESTARY), nomornya beda dua digit. Uangnya masuk ke rekening orang lain.", en: "The name looks alike (WULAN LESTARY), two digits of the number differ. The money went to someone else." },
    proof: (anchor) => {
      const at = anchor - 22 * MINUTE;
      return { bank: "arunika", status: "success", amount: 4_200_000, at, senderName: "CLARA WIJAYA", senderAccount: mask("028155902381"), recipientName: "WULAN LESTARY", recipientAccount: "0281 4471 9053", reference: ref("arunika", at, "wrong"), method: "Sesama Arunika", note: "tablet", style: "app", format: "jpeg", phoneAt: at + 50_000 };
    },
    mutations: () => [],
  },
  {
    id: "generator",
    order: { code: "LG-2424", customer: "Bagas Kurniawan", city: "Purworejo", items: "Kamera Aksi Lensa X", total: 2_399_000, sentAt: 0 },
    pattern: { id: "Bukti buatan aplikasi", en: "Fake-receipt app" },
    lesson: { id: "Dibuat dengan aplikasi pembuat bukti palsu: harinya salah, jamnya belum terjadi, nomor referensinya tidak valid.", en: "Made with a fake-receipt app: wrong weekday, a time that has not happened yet, an invalid reference number." },
    proof: (anchor) => {
      const at = anchor + 6 * HOUR + 17 * MINUTE;
      const valid = ref("lintang", at, "generator");
      const broken = valid.slice(0, -1) + String((Number(valid.slice(-1)) + 3) % 10);
      return { bank: "lintang", status: "success", amount: 2_399_000, at, weekdayShown: (wib(at).weekday + 6) % 7, senderName: "BAGAS KURNIAWAN", senderAccount: mask("552077410938"), recipientName: "WULAN LESTARI", recipientAccount: "5520 1873 4406", reference: broken, method: "Sesama Lintang", note: "kamera", style: "generator", format: "png", software: "Bukti Maker Pro 3.2", phoneAt: anchor - 3 * MINUTE };
    },
    mutations: () => [],
  },
  {
    id: "late",
    order: { code: "LG-2425", customer: "Dewi Anggraini", city: "Wonosari", items: "Speaker Gema Mini ×2", total: 3_150_000, sentAt: 0 },
    pattern: { id: "Asli, dana menyusul", en: "Genuine, money arriving" },
    lesson: { id: "Antarbank kadang telat beberapa menit. Tilik menahan dulu, cek ulang sendiri, lalu memberi lampu hijau begitu dana masuk.", en: "Interbank transfers are sometimes a few minutes late. Tilik holds, re-checks on its own, and gives the green light once the money lands." },
    proof: (_anchor, openedAt) => {
      const at = openedAt - 70_000;
      return { bank: "arunika", status: "success", amount: 3_150_000, at, senderName: "DEWI ANGGRAINI", senderAccount: mask("028190455172"), recipientName: "WULAN LESTARI", recipientAccount: "5520 1873 4406", reference: ref("arunika", at, "late"), method: "BI-FAST", note: "LG-2425", style: "app", format: "jpeg", phoneAt: at + 25_000 };
    },
    mutations: () => [],
    late: {
      delay: 16_000,
      mutation: (_anchor, openedAt) => {
        const at = openedAt - 70_000;
        return credit("m-late", 0, 3_150_000, "DEWI ANGGRAINI", "arunika", "lintang", ref("arunika", at, "late"), "BI-FAST");
      },
    },
  },
];

export function reusedAt(anchor: number): number {
  const t = wib(anchor - 6 * DAY);
  return fromWib(t.year, t.month, t.day, 19, 42, 18);
}

export const scenarioById = (id: string) => SCENARIOS.find((s) => s.id === id);

/** Queue order: when each customer sent the proof, relative to the anchor. */
const SENT_OFFSETS: Record<ScenarioId, number> = {
  late: 0,
  genuine: 4 * MINUTE,
  generator: 3 * MINUTE,
  edited: 12 * MINUTE,
  pending: 8 * MINUTE,
  wrongAccount: 19 * MINUTE,
  reused: 27 * MINUTE,
};

export function ordersFor(anchor: number): Order[] {
  return SCENARIOS.map((s) => ({ ...s.order, sentAt: anchor - SENT_OFFSETS[s.id] })).sort((a, b) => b.sentAt - a.sentAt);
}

/* ---------- other money in the mutation list today ---------- */

const BUYERS = ["NADIA PUTRI", "YOGA PERMANA", "RATNA SARI", "HENDRA GUNAWAN", "LAILA FITRIANI", "BIMA ARYASATYA", "TIKA RAHMAWATI", "ARIF BUDIMAN", "SEKAR AYU", "DANANG WIBOWO", "MAYA KUSUMA", "RENDI SETIAWAN"];
const PRICES = [149_000, 189_000, 235_000, 299_000, 349_000, 415_000, 560_000, 725_000, 899_000, 1_150_000, 1_399_000];

/** A believable day of mutations for the shop's three accounts (deterministic per anchor day). */
export function seedMutations(anchor: number): Mutation[] {
  const t = wib(anchor);
  const rand = rng(seedOf(`${t.year}-${t.month}-${t.day}`));
  const list: Mutation[] = [];
  const count = 11;
  // Spread over the shop's day so far (from 07:00 WIB), or the last few hours early in the morning.
  const open = fromWib(t.year, t.month, t.day, 7);
  const span = Math.max(3 * HOUR, anchor - 35 * MINUTE - open);
  for (let i = 0; i < count; i++) {
    const at = anchor - 35 * MINUTE - Math.floor(rand() * span / 1000) * 1000;
    const from = (["arunika", "lintang", "kantong", "arunika", "lintang"] as BankId[])[Math.floor(rand() * 5)]!;
    const to = (["arunika", "arunika", "lintang", "kantong"] as BankId[])[Math.floor(rand() * 4)]!;
    const name = BUYERS[Math.floor(rand() * BUYERS.length)]!;
    const qty = rand() < 0.25 ? 2 : 1;
    const amount = PRICES[Math.floor(rand() * PRICES.length)]! * qty + (rand() < 0.4 ? 15_000 : 0);
    const method = from === to ? "Sesama" : rand() < 0.7 ? "BI-FAST" : "Antarbank";
    list.push(credit(`m-s${i}`, at, amount, name, from, to, ref(from, at, `seed${i}`), method));
  }
  const debitAt = anchor - (70 + Math.floor(rand() * 200)) * MINUTE;
  list.push({ id: "m-d1", at: debitAt, type: "DB", amount: 6_480_000, name: "CV SINAR AKSESORI", desc: "TRF KELUAR · CV SINAR AKSESORI (stok)", reference: ref("arunika", debitAt, "d1"), account: ACCOUNTS[0]!.number });
  list.push({ id: "m-d2", at: debitAt - 47 * MINUTE, type: "DB", amount: 2_500, name: "BIAYA", desc: "BIAYA BI-FAST", reference: "", account: ACCOUNTS[1]!.number });
  return list;
}

/** Checks done before the demo started (last week), so reused proofs have something to hit. */
export function seedHistory(anchor: number): HistoryEntry[] {
  return [
    { order: "LG-2387", customer: "Mega Puspita", amount: 698_000, paidAt: reusedAt(anchor), hash: "", reference: ref("kantong", reusedAt(anchor), "reused"), verdict: "safe", at: reusedAt(anchor) + 4 * MINUTE },
  ];
}

/** Which mutation was already claimed by which order. */
export function seedClaims(): Record<string, string> {
  return { "m-reused": "LG-2387" };
}
