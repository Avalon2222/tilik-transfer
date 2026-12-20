import { test } from "node:test";
import assert from "node:assert/strict";
import { checkReference, luhnDigit, makeReference } from "../src/lib/banks.ts";
import { evaluate } from "../src/lib/checks.ts";
import type { CheckInput } from "../src/lib/checks.ts";
import { dHash, hamming } from "../src/lib/hash.ts";
import { accountMatches, rupiah, rupiahShort } from "../src/lib/money.ts";
import { nameSimilarity, sameName } from "../src/lib/names.ts";
import { fieldsOf } from "../src/lib/render.ts";
import { SCENARIOS, ordersFor, seedMutations } from "../src/lib/shop.ts";
import type { ScenarioId } from "../src/lib/shop.ts";
import { freshState, loadState, mutationsAt } from "../src/lib/state.ts";
import { fromWib } from "../src/lib/time.ts";
import type { ImageSignals, Verdict } from "../src/lib/types.ts";

const NOW = fromWib(2026, 11, 21, 14, 30, 0); // Monday 21 Dec 2026, 14:30 WIB

test("reference numbers carry a valid check digit and the transfer date", () => {
  const ref = makeReference("arunika", NOW, 0.42);
  assert.match(ref, /^ARN261221\d{7}$/);
  const r = checkReference(ref, NOW);
  assert.equal(r.ok, true);
  assert.equal(r.ok && r.dateMatches, true);
  const broken = ref.slice(0, -1) + String((Number(ref.slice(-1)) + 1) % 10);
  assert.deepEqual(checkReference(broken), { ok: false, bank: "arunika", reason: "checksum" });
  assert.deepEqual(checkReference("XYZ123456789"), { ok: false, bank: null, reason: "unknown" });
  assert.equal(luhnDigit("7992739871"), 3);
});

test("money and account helpers", () => {
  assert.equal(rupiah(1285000), "Rp1.285.000");
  assert.equal(rupiahShort(6_240_000, "id"), "Rp6,2 jt");
  assert.equal(rupiahShort(6_240_000, "en"), "Rp6.2M");
  assert.ok(accountMatches("•••• 9035", "028144719035"));
  assert.ok(accountMatches("0281 4471 9035", "028144719035"));
  assert.ok(!accountMatches("0281 4471 9053", "028144719035"));
  assert.ok(!accountMatches("35", "028144719035"));
});

test("name matching tolerates OCR slips but sees look-alikes", () => {
  assert.ok(sameName("RIZKY PRATAMA", "Rizky Pratama"));
  assert.ok(sameName("R. PRATAMA", "Rizky Pratama"));
  assert.ok(nameSimilarity("WULAN LESTARY", "WULAN LESTARI") > 0.85);
  assert.ok(!sameName("MEGA PUSPITA", "Andi Saputra"));
});

test("fingerprints: same picture 0 bits apart, different pictures far apart", () => {
  const a = Array.from({ length: 9 * 8 }, (_, i) => (i * 37) % 255);
  const b = a.map((v, i) => (i % 5 === 0 ? 255 - v : v));
  assert.equal(hamming(dHash(a), dHash(a)), 0);
  assert.ok(hamming(dHash(a), dHash(b)) > 5);
});

/* ---------- the seven scenarios end to end (without pixels) ---------- */

const cleanJpeg: ImageSignals = { hash: "a".repeat(256), format: "jpeg", width: 720, height: 1480, elaRatio: 2.5, elaBox: null, quality: 80, software: "" };

function scenarioInput(id: ScenarioId, now = NOW, opened = NOW, signals: Partial<ImageSignals> = {}): CheckInput {
  const s = freshState(NOW - 60_000);
  const sc = SCENARIOS.find((x) => x.id === id)!;
  const state = { ...s, opened: { [id]: opened } };
  const order = ordersFor(s.anchor).find((o) => o.code === sc.order.code)!;
  return {
    fields: fieldsOf(sc.proof(s.anchor, opened)),
    signals: { ...cleanJpeg, hash: id.padEnd(256, "0").replace(/[^0-9a-f]/g, "1"), ...signals },
    order,
    mutations: mutationsAt(state, now),
    claims: s.claims,
    history: s.history.map((h) => ({ ...h, hash: h.hash || "f".repeat(256) })),
    now,
    upload: false,
  };
}

const expected: Record<ScenarioId, Verdict> = {
  genuine: "safe",
  edited: "fake",
  reused: "fake",
  pending: "hold",
  wrongAccount: "fake",
  generator: "fake",
  late: "wait",
};

for (const [id, verdict] of Object.entries(expected) as [ScenarioId, Verdict][]) {
  test(`scenario ${id} → ${verdict}`, () => {
    const extra: Partial<ImageSignals> = id === "edited" ? { elaRatio: 10.8 } : id === "generator" ? { format: "png", software: "Bukti Maker Pro 3.2", quality: 0 } : {};
    const r = evaluate(scenarioInput(id, NOW, NOW, extra));
    assert.equal(r.verdict, verdict, r.checks.filter((c) => c.status !== "ok").map((c) => `${c.id}:${c.detail.en}`).join(" | "));
  });
}

test("edited amount: the mutation shows what really arrived", () => {
  const r = evaluate(scenarioInput("edited", NOW, NOW, { elaRatio: 10.8 }));
  assert.equal(r.match.kind, "amountMismatch");
  assert.equal(r.match.kind === "amountMismatch" && r.match.mutation.amount, 285_000);
  assert.equal(r.checks.find((c) => c.id === "edits")?.status, "fail");
});

test("reused proof: claimed mutation, reused reference, old date", () => {
  const r = evaluate(scenarioInput("reused"));
  assert.equal(r.match.kind, "claimed");
  assert.equal(r.checks.find((c) => c.id === "reference")?.status, "fail");
  assert.equal(r.checks.find((c) => c.id === "datetime")?.status, "warn");
  assert.equal(r.checks.find((c) => c.id === "sender")?.status, "warn");
});

test("fake-receipt app: wrong weekday, future time, broken check digit", () => {
  const r = evaluate(scenarioInput("generator", NOW, NOW, { format: "png", software: "Bukti Maker Pro 3.2" }));
  const dt = r.checks.find((c) => c.id === "datetime")!;
  assert.equal(dt.status, "fail");
  assert.match(dt.detail.en, /Sunday|Monday|Saturday|Tuesday|Wednesday|Thursday|Friday/);
  assert.match(dt.detail.en, /has not happened yet/);
  assert.equal(r.checks.find((c) => c.id === "reference")?.status, "fail");
  assert.equal(r.checks.find((c) => c.id === "metadata")?.status, "warn");
});

test("late transfer: waits, then turns safe once the credit lands", () => {
  const opened = NOW;
  const first = evaluate(scenarioInput("late", NOW, opened));
  assert.equal(first.verdict, "wait");
  assert.equal(first.recheck, true);
  const s = freshState(NOW - 60_000);
  const state = { ...s, opened: { late: opened }, lateDue: { late: NOW + 16_000 } };
  const later = { ...scenarioInput("late", NOW + 20_000, opened), mutations: mutationsAt(state, NOW + 20_000), now: NOW + 20_000 };
  assert.equal(evaluate(later).verdict, "safe");
});

test("a late transfer that never arrives turns into a hold after the arrival window", () => {
  const input = scenarioInput("late", NOW + 40 * 60_000, NOW);
  assert.notEqual(evaluate(input).verdict, "wait");
});

test("one transfer cannot settle two orders", () => {
  const input = scenarioInput("genuine");
  const m = input.mutations.find((x) => x.id === "m-genuine")!;
  const r = evaluate({ ...input, claims: { ...input.claims, [m.id]: "LG-9999" } });
  assert.equal(r.match.kind, "claimed");
  assert.equal(r.verdict, "fake");
});

test("uploads skip the demo shop's accounts but still run the picture checks", () => {
  const input = scenarioInput("genuine");
  const r = evaluate({ ...input, upload: true, order: null, self: "UP-01", mutations: [] });
  assert.equal(r.match.kind, "skipped");
  assert.equal(r.verdict, "review");
  assert.equal(r.checks.find((c) => c.id === "recipient")?.status, "info");
});

test("an identical picture under a new upload is caught", () => {
  const input = scenarioInput("genuine");
  const sig = input.signals!;
  const history = [{ order: "UP-01", customer: "x", amount: input.fields.amount, paidAt: input.fields.at, hash: sig.hash, reference: "", verdict: "safe" as const, at: NOW }];
  const r = evaluate({ ...input, upload: true, order: null, self: "UP-02", history });
  assert.equal(r.checks.find((c) => c.id === "duplicate")?.status, "fail");
  const own = evaluate({ ...input, upload: true, order: null, self: "UP-01", history });
  assert.equal(own.checks.find((c) => c.id === "duplicate")?.status, "ok");
});

test("seeded mutations are deterministic per day and only before the anchor", () => {
  const a = seedMutations(NOW);
  assert.deepEqual(a, seedMutations(NOW));
  assert.ok(a.every((m) => m.at < NOW));
  assert.ok(a.some((m) => m.type === "DB"));
});

test("saved state expires after a few hours", () => {
  const s = freshState(NOW);
  assert.equal(loadState(NOW + 60_000, JSON.stringify(s)).anchor, s.anchor);
  assert.notEqual(loadState(NOW + 5 * 3600_000, JSON.stringify(s)).anchor, s.anchor);
  assert.equal(loadState(NOW, "{broken").v, 1);
});

test("every scenario has bilingual pattern and lesson texts", () => {
  for (const sc of SCENARIOS) {
    assert.ok(sc.pattern.id && sc.pattern.en && sc.lesson.id && sc.lesson.en, sc.id);
  }
});
