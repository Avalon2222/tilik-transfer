"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { analyzeImage, toDataUrl } from "@/lib/analyze";
import type { Analysis } from "@/lib/analyze";
import { evaluate } from "@/lib/checks";
import { canvasFonts } from "@/lib/fonts-client";
import { parseReceipt } from "@/lib/parse";
import { renderProof } from "@/lib/render";
import type { Fonts } from "@/lib/render";
import { SCENARIOS, ordersFor } from "@/lib/shop";
import type { Scenario, ScenarioId } from "@/lib/shop";
import { STORAGE_KEY, loadState, mutationsAt, upsertHistory } from "@/lib/state";
import type { Saved } from "@/lib/state";
import type { FieldBoxes, Fields, Lang, Mutation, Order, ReadSource, Result } from "@/lib/types";

export type Reading = { fields: Fields; boxes: FieldBoxes; source: ReadSource; flags: string[]; model?: string };

export type Item = {
  key: string;
  kind: "sample" | "upload";
  scenario?: Scenario;
  order: Order | null;
  name: string;
  url: string;
  blob: Blob;
  boxes: FieldBoxes;
  truth?: Fields;
  analysis?: Analysis;
  reading?: Reading;
  result?: Result;
};

/** 0 idle · 1 reading text · 2 image forensics · 3 matching mutations · 4 done */
export type Stage = 0 | 1 | 2 | 3 | 4;
export type Run = { key: string; stage: Stage; progress: number; note?: "ocr-loading" | "ai" | "ocr" };

export type Toast = { id: number; tone: "good" | "bad" | "info"; text: { id: string; en: string } };

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function useTilik(lang: Lang) {
  const [saved, setSaved] = useState<Saved | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [active, setActive] = useState<string>("");
  const [run, setRun] = useState<Run | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [ai, setAi] = useState<boolean | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const fonts = useRef<Fonts | null>(null);
  const savedRef = useRef<Saved | null>(null);
  const itemsRef = useRef<Item[]>([]);
  const busy = useRef(false);
  savedRef.current = saved;
  itemsRef.current = items;

  const persist = useCallback((next: Saved) => {
    savedRef.current = next;
    setSaved(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* private mode */
    }
  }, []);

  const toast = useCallback((tone: Toast["tone"], text: Toast["text"]) => {
    const id = Date.now() + Math.random();
    setToasts((list) => [...list.slice(-2), { id, tone, text }]);
    setTimeout(() => setToasts((list) => list.filter((x) => x.id !== id)), 6500);
  }, []);

  const patchItem = useCallback((key: string, patch: Partial<Item>) => {
    setItems((list) => {
      const next = list.map((it) => (it.key === key ? { ...it, ...patch } : it));
      itemsRef.current = next;
      return next;
    });
  }, []);

  /* ---------- start: state, sample pictures, AI availability ---------- */

  const renderSample = useCallback(async (sc: Scenario, s: Saved, openedAt: number) => {
    const spec = sc.proof(s.anchor, openedAt);
    return renderProof(spec, fonts.current!);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const start = Date.now();
      let s = loadState(start, localStorage.getItem(STORAGE_KEY));
      fonts.current = await canvasFonts();
      const orders = ordersFor(s.anchor);
      const list: Item[] = [];
      for (const order of orders) {
        const sc = SCENARIOS.find((x) => x.order.code === order.code)!;
        const r = await renderSample(sc, s, s.opened[sc.id] ?? start);
        list.push({ key: sc.id, kind: "sample", scenario: sc, order, name: order.customer, url: r.url, blob: r.blob, boxes: r.boxes, truth: r.fields });
      }
      // The reused proof must be recognisable: fingerprint the copy that was checked last week.
      const reused = list.find((i) => i.key === "reused");
      if (reused && !s.history.find((h) => h.order === "LG-2387")?.hash) {
        const a = await analyzeImage(reused.blob);
        s = { ...s, history: s.history.map((h) => (h.order === "LG-2387" ? { ...h, hash: a.signals.hash } : h)) };
      }
      if (cancelled) return;
      persist(s);
      setItems(list);
      itemsRef.current = list;
      setActive((cur) => cur || list[0]?.key || "");
    })();
    fetch("/api/read")
      .then((r) => r.json())
      .then((d: { ai?: boolean }) => !cancelled && setAi(Boolean(d.ai)))
      .catch(() => !cancelled && setAi(false));
    return () => {
      cancelled = true;
    };
  }, [persist, renderSample]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const mutations: Mutation[] = saved ? mutationsAt(saved, now) : [];

  /* ---------- reading ---------- */

  const readItem = useCallback(
    async (item: Item, onStage: (r: Partial<Run>) => void): Promise<Reading> => {
      // Uploads: AI first when it is on, else OCR in the browser.
      if (item.kind === "upload" && ai) {
        onStage({ note: "ai" });
        try {
          const image = await toDataUrl(item.blob);
          const res = await fetch("/api/read", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ image, lang }) });
          const data = (await res.json()) as { mode: string; fields?: Fields; flags?: string[]; model?: string; isReceipt?: boolean };
          if (data.mode === "ai" && data.fields) return { fields: data.fields, boxes: {}, source: "ai", flags: data.flags || [], model: data.model };
        } catch {
          /* fall back to OCR */
        }
      }
      onStage({ note: "ocr-loading" });
      try {
        const { readText } = await import("@/lib/ocr");
        const ocr = await readText(item.blob, (p) => onStage({ progress: p, note: p > 0.4 ? "ocr" : "ocr-loading" }));
        const parsed = parseReceipt(ocr.lines);
        const boxes = { ...item.boxes, ...Object.fromEntries(Object.entries(parsed.boxes).filter(([, b]) => b)) } as FieldBoxes;
        return { fields: parsed.fields, boxes: item.kind === "sample" ? item.boxes : boxes, source: "ocr", flags: [] };
      } catch {
        if (item.truth) return { fields: item.truth, boxes: item.boxes, source: "sample", flags: [] };
        throw new Error("read failed");
      }
    },
    [ai, lang],
  );

  const judge = useCallback((item: Item, reading: Reading, analysis: Analysis, s: Saved, at: number): Result => {
    return evaluate({
      fields: reading.fields,
      signals: analysis.signals,
      order: item.order,
      self: item.order?.code ?? item.key,
      mutations: mutationsAt(s, at),
      claims: s.claims,
      history: s.history,
      now: at,
      upload: item.kind === "upload",
      visualFlags: reading.flags,
    });
  }, []);

  /** Writes a result into the saved state (history, claims, delayed credits). */
  const record = useCallback(
    (item: Item, reading: Reading, analysis: Analysis, result: Result, s: Saved, at: number): Saved => {
      const code = item.order?.code ?? item.key;
      let next: Saved = {
        ...s,
        results: { ...s.results, [code]: { verdict: result.verdict, score: result.score, source: reading.source, at } },
        history: upsertHistory(s.history, { order: code, customer: item.order?.customer ?? item.name, amount: reading.fields.amount, paidAt: reading.fields.at, hash: analysis.signals.hash, reference: reading.fields.reference, verdict: result.verdict, at }),
      };
      if (result.verdict === "safe" && result.match.kind === "matched") next = { ...next, claims: { ...next.claims, [result.match.mutation.id]: code } };
      const sc = item.scenario;
      if (result.verdict === "wait" && sc?.late && !next.lateDue[sc.id]) next = { ...next, lateDue: { ...next.lateDue, [sc.id]: at + sc.late.delay } };
      return next;
    },
    [],
  );

  const check = useCallback(
    async (key: string) => {
      if (busy.current) return;
      const s0 = savedRef.current;
      let item = itemsRef.current.find((i) => i.key === key);
      if (!s0 || !item) return;
      busy.current = true;
      setActive(key);
      let s = s0;
      try {
        // Samples whose times depend on when they were opened are drawn now.
        const sc = item.scenario;
        if (sc && item.kind === "sample" && !s.opened[sc.id]) {
          const openedAt = Math.floor(Date.now() / 1000) * 1000;
          s = { ...s, opened: { ...s.opened, [sc.id]: openedAt } };
          persist(s);
          const r = await renderSample(sc, s, openedAt);
          item = { ...item, url: r.url, blob: r.blob, boxes: r.boxes, truth: r.fields };
          patchItem(key, item);
        }
        setRun({ key, stage: 1, progress: 0 });
        patchItem(key, { result: undefined, reading: undefined });
        const t0 = Date.now();
        const reading = await readItem(item, (r) => setRun((cur) => (cur && cur.key === key ? { ...cur, ...r } : cur)));
        await wait(Math.max(0, 1100 - (Date.now() - t0)));
        patchItem(key, { reading });
        setRun({ key, stage: 2, progress: 1 });
        const analysis = item.analysis ?? (await analyzeImage(item.blob));
        patchItem(key, { analysis });
        await wait(900);
        setRun({ key, stage: 3, progress: 1 });
        await wait(900);
        const at = Date.now();
        const latest = savedRef.current ?? s;
        const result = judge(item, reading, analysis, latest, at);
        persist(record(item, reading, analysis, result, latest, at));
        patchItem(key, { result });
        setRun({ key, stage: 4, progress: 1 });
      } catch {
        toast("bad", { id: "Screenshot tidak bisa dibaca. Coba gambar lain.", en: "The screenshot could not be read. Try another picture." });
        setRun(null);
      } finally {
        busy.current = false;
      }
    },
    [judge, patchItem, persist, readItem, record, renderSample, toast],
  );

  /* ---------- re-checking proofs whose money may still arrive ---------- */

  useEffect(() => {
    const id = setInterval(() => {
      const s = savedRef.current;
      if (!s || busy.current) return;
      const waiting = itemsRef.current.filter((i) => i.result?.recheck && i.reading && i.analysis);
      const at = Date.now();
      for (const item of waiting) {
        const result = judge(item, item.reading!, item.analysis!, savedRef.current!, at);
        if (result.verdict !== item.result!.verdict) {
          persist(record(item, item.reading!, item.analysis!, result, savedRef.current!, at));
          if (result.verdict === "safe") toast("good", { id: `Dana ${item.order?.code ?? ""} sudah masuk. Status jadi AMAN.`, en: `Money for ${item.order?.code ?? ""} arrived. Status is now SAFE.` });
        }
        patchItem(item.key, { result });
      }
    }, 3000);
    return () => clearInterval(id);
  }, [judge, patchItem, persist, record, toast]);

  /* ---------- uploads ---------- */

  const upload = useCallback(
    async (file: Blob, name: string) => {
      const s = savedRef.current;
      if (!s) return;
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
        toast("bad", { id: "Pakai gambar JPG, PNG atau WebP.", en: "Use a JPG, PNG or WebP picture." });
        return;
      }
      if (file.size > 12_000_000) {
        toast("bad", { id: "Gambar terlalu besar (maks. 12 MB).", en: "Picture too large (max 12 MB)." });
        return;
      }
      const n = s.uploads + 1;
      persist({ ...s, uploads: n });
      const key = `UP-${String(n).padStart(2, "0")}`;
      const item: Item = { key, kind: "upload", order: null, name: name || key, url: URL.createObjectURL(file), blob: file, boxes: {} };
      setItems((list) => {
        const next = [item, ...list];
        itemsRef.current = next;
        return next;
      });
      await wait(30);
      await check(key);
    },
    [check, persist, toast],
  );

  /** For uploads: pretend the money of this screenshot reached the shop, then check again. */
  const simulateArrival = useCallback(
    async (key: string) => {
      const s = savedRef.current;
      const item = itemsRef.current.find((i) => i.key === key);
      if (!s || !item?.reading || !item.analysis) return;
      const f = item.reading.fields;
      const at = Date.now();
      const m: Mutation = { id: `m-${key}`, at: f.at && f.at < at ? f.at + 5000 : at, type: "CR", amount: f.amount, name: f.senderName || "PENGIRIM", desc: `TRF MASUK · ${f.senderName || "PENGIRIM"} (simulasi)`, reference: f.reference, account: "028144719035" };
      const next = { ...s, extra: [...s.extra.filter((x) => x.id !== m.id), m] };
      persist(next);
      const result = judge(item, item.reading, item.analysis, next, at);
      persist(record(item, item.reading, item.analysis, result, next, at));
      patchItem(key, { result });
    },
    [judge, patchItem, persist, record],
  );

  const settle = useCallback(
    (code: string, how: "shipped" | "rejected") => {
      const s = savedRef.current;
      if (!s) return;
      persist({ ...s, settled: { ...s.settled, [code]: how } });
      toast(how === "shipped" ? "good" : "info", how === "shipped" ? { id: `${code} ditandai lunas. Siap dikemas.`, en: `${code} marked as paid. Ready to pack.` } : { id: `${code} ditahan. Pelanggan diminta bukti yang benar.`, en: `${code} on hold. Customer asked for a correct proof.` });
    },
    [persist, toast],
  );

  const reset = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    window.location.reload();
  }, []);

  return { saved, items, active, setActive, run, now, ai, toasts, mutations, check, upload, simulateArrival, settle, reset };
}

export type Tilik = ReturnType<typeof useTilik>;
export type { ScenarioId };
