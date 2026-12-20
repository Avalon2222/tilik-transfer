"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { rupiah, rupiahShort } from "@/lib/money";
import { shop } from "@/lib/shop";
import { ago, clock, shortDate } from "@/lib/time";
import type { Check as CheckT, CheckStatus, FieldBoxes, Lang, Verdict } from "@/lib/types";
import { Alert, Check, Chat, Clock, Copy, Cross, Info, Layers, Refresh, Shield, Sparkle, Upload } from "./icons";
import type { Item, Tilik } from "./useTilik";

type T = (id: string, en: string) => string;

export const VERDICT_LABEL: Record<Verdict, { id: string; en: string }> = {
  safe: { id: "Aman", en: "Safe" },
  wait: { id: "Menunggu dana", en: "Waiting" },
  hold: { id: "Tahan", en: "Hold" },
  fake: { id: "Palsu", en: "Fake" },
  review: { id: "Cek mutasi", en: "Check mutations" },
};

const tone = (v: Verdict) => (v === "safe" ? "ok" : v === "fake" ? "bad" : v === "review" ? "info" : "warn");

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

const HUES = [222, 168, 12, 280, 38, 196, 330, 100];
const hue = (s: string) => HUES[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % HUES.length];

export function Console({ app, lang, t }: { app: Tilik; lang: Lang; t: T }) {
  const item = app.items.find((i) => i.key === app.active);
  const stats = useMemo(() => {
    const results = Object.entries(app.saved?.results ?? {});
    const fakeOrders = app.items.filter((i) => i.result?.verdict === "fake" && i.order);
    return {
      checked: results.length,
      safe: results.filter(([, r]) => r.verdict === "safe").length,
      held: results.filter(([, r]) => r.verdict === "hold" || r.verdict === "wait").length,
      fake: results.filter(([, r]) => r.verdict === "fake").length,
      saved: fakeOrders.reduce((s, i) => s + (i.order?.total ?? 0), 0),
    };
  }, [app.saved, app.items]);

  return (
    <div className="console">
      <div className="console-bar">
        <div className="shopid">
          <span className="shop-logo" aria-hidden>
            LG
          </span>
          <div>
            <strong>{shop.name}</strong>
            <span>
              {t("Toko gawai fiktif", "Fictional gadget shop")} · {shop.city} · {t("pemilik", "owner")} {shop.owner}
            </span>
          </div>
        </div>
        <div className="kpis" role="list">
          <Kpi label={t("Dicek hari ini", "Checked today")} value={String(stats.checked)} />
          <Kpi label={t("Aman", "Safe")} value={String(stats.safe)} tone="ok" />
          <Kpi label={t("Ditahan", "On hold")} value={String(stats.held)} tone="warn" />
          <Kpi label={t("Palsu", "Fake")} value={String(stats.fake)} tone="bad" />
          <Kpi label={t("Kerugian dicegah", "Loss prevented")} value={rupiahShort(stats.saved, lang)} tone="bad" wide />
        </div>
      </div>
      <div className="console-grid">
        <Queue app={app} lang={lang} t={t} />
        <Scanner app={app} item={item} lang={lang} t={t} />
        <VerdictPanel app={app} item={item} lang={lang} t={t} />
      </div>
    </div>
  );
}

function Kpi({ label, value, tone: tn, wide }: { label: string; value: string; tone?: string; wide?: boolean }) {
  return (
    <div className={`kpi ${tn ?? ""} ${wide ? "wide" : ""}`} role="listitem">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

/* ---------- queue ---------- */

function Queue({ app, lang, t }: { app: Tilik; lang: Lang; t: T }) {
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith("image/"));
      if (file) app.upload(file, file.name);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [app]);

  return (
    <section className="queue" aria-label={t("Antrean bukti transfer", "Proof queue")}>
      <div className="col-head">
        <h3>{t("Antrean konfirmasi", "Payment queue")}</h3>
        <span className="muted">{t(`${app.items.length} bukti`, `${app.items.length} proofs`)}</span>
      </div>
      <button
        type="button"
        className={`drop ${drag ? "drag" : ""}`}
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          const file = e.dataTransfer.files[0];
          if (file) app.upload(file, file.name);
        }}
      >
        <Upload />
        <span>
          <strong>{t("Unggah screenshot sendiri", "Upload your own screenshot")}</strong>
          <small>{t("JPG/PNG · tarik ke sini atau tempel (Ctrl+V)", "JPG/PNG · drop here or paste (Ctrl+V)")}</small>
        </span>
      </button>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) app.upload(file, file.name);
          e.target.value = "";
        }}
      />
      <ul className="qlist">
        {app.items.map((it) => {
          const r = it.result;
          const running = app.run?.key === it.key && app.run.stage < 4;
          const settled = it.order ? app.saved?.settled[it.order.code] : undefined;
          return (
            <li key={it.key}>
              <button type="button" className={`qitem ${app.active === it.key ? "on" : ""}`} onClick={() => (r || running ? app.setActive(it.key) : app.check(it.key))} aria-current={app.active === it.key}>
                <span className="avatar" style={{ ["--h" as string]: hue(it.name) }}>
                  {it.kind === "upload" ? <Upload width={16} height={16} /> : initials(it.name)}
                </span>
                <span className="qmain">
                  <span className="qtop">
                    <strong>{it.kind === "upload" ? t("Unggahan Anda", "Your upload") : it.name}</strong>
                    {it.order && <span className="amt">{rupiah(it.order.total)}</span>}
                  </span>
                  <span className="qsub">
                    {it.order ? `${it.order.code} · ${it.order.items}` : it.name}
                  </span>
                  <span className="qmeta">
                    {it.order && (
                      <span className="muted">
                        <Chat width={12} height={12} /> {ago(it.order.sentAt, app.now, lang)}
                      </span>
                    )}
                    {running ? (
                      <span className="chip scan">{t("memeriksa…", "checking…")}</span>
                    ) : r ? (
                      <span className={`chip ${tone(r.verdict)}`}>{VERDICT_LABEL[r.verdict][lang]}{settled === "shipped" ? " · ✓" : ""}</span>
                    ) : (
                      <span className="chip idle">{t("belum dicek", "not checked")}</span>
                    )}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ---------- scanner ---------- */

const STAGES: [string, string][] = [
  ["Membaca isi screenshot", "Reading the screenshot"],
  ["Memeriksa gambar & file", "Inspecting picture & file"],
  ["Mencocokkan ke mutasi", "Matching the mutations"],
  ["Keputusan", "Verdict"],
];

const statusOf = (checks: CheckT[] | undefined, key: keyof FieldBoxes): CheckStatus | undefined => {
  const relevant = checks?.filter((c) => c.focus === key) ?? [];
  if (relevant.some((c) => c.status === "fail")) return "fail";
  if (relevant.some((c) => c.status === "warn")) return "warn";
  if (relevant.some((c) => c.status === "ok")) return "ok";
  return undefined;
};

function Scanner({ app, item, lang, t }: { app: Tilik; item?: Item; lang: Lang; t: T }) {
  const [view, setView] = useState<"image" | "ela">("image");
  const run = item && app.run?.key === item.key ? app.run : null;
  const stage = run?.stage ?? (item?.result ? 4 : 0);
  const scanning = stage > 0 && stage < 4;
  const showEla = view === "ela" && item?.analysis;
  const boxes = item?.reading ? item.reading.boxes : item?.boxes;
  const elaBox = item?.analysis?.signals.elaBox;
  const elaStrong = item?.result?.checks.find((c) => c.id === "edits")?.status;

  useEffect(() => setView("image"), [item?.key]);

  if (!item) return <section className="scanner empty" />;

  const source = item.reading?.source;
  const sourceLabel =
    run?.note === "ai" || source === "ai"
      ? t("Dibaca AI (vision)", "Read by AI (vision)")
      : run?.note === "ocr-loading"
        ? t("Menyiapkan OCR di browser…", "Preparing in-browser OCR…")
        : t("Dibaca OCR di browser", "Read by in-browser OCR");

  return (
    <section className="scanner" aria-label={t("Pemindai", "Scanner")}>
      <div className="scanner-in">
      <div className="col-head">
        <h3>{item.order ? `${t("Bukti", "Proof")} ${item.order.code}` : t("Screenshot unggahan", "Uploaded screenshot")}</h3>
        <div className="seg" role="tablist">
          <button type="button" role="tab" aria-selected={view === "image"} onClick={() => setView("image")}>
            {t("Gambar", "Picture")}
          </button>
          <button type="button" role="tab" aria-selected={view === "ela"} disabled={!item.analysis} onClick={() => setView("ela")} title={t("Error level analysis: bagian yang ditempel/ditulis ulang tampak lebih terang", "Error level analysis: pasted or retyped parts glow brighter")}>
            <Layers width={14} height={14} /> {t("Jejak edit", "Edit traces")}
          </button>
        </div>
      </div>
      <div className={`phone ${scanning ? "scanning" : ""}`}>
        <div className="screen">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={showEla ? item.analysis!.elaUrl : item.url} alt={t("Screenshot bukti transfer", "Transfer screenshot")} draggable={false} />
          {scanning && <span className="beam" aria-hidden />}
          {!showEla && stage >= 2 && boxes && (
            <div className="boxes" aria-hidden>
              {(Object.entries(boxes) as [keyof FieldBoxes, NonNullable<FieldBoxes[keyof FieldBoxes]>][]).map(([key, b], i) => {
                const st = statusOf(item.result?.checks, key);
                return <span key={key} className={`fbox ${st ?? "seen"}`} style={{ left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%`, animationDelay: `${i * 90}ms` }} />;
              })}
            </div>
          )}
          {showEla && elaBox && (elaStrong === "fail" || elaStrong === "warn") && (
            <span className="elabox" style={{ left: `${elaBox.x * 100}%`, top: `${elaBox.y * 100}%`, width: `${elaBox.w * 100}%`, height: `${elaBox.h * 100}%` }}>
              <em>{t("area mencurigakan", "suspicious area")}</em>
            </span>
          )}
          {stage === 4 && item.result && !showEla && <span className={`stamp ${tone(item.result.verdict)}`}>{VERDICT_LABEL[item.result.verdict][lang]}</span>}
        </div>
      </div>
      {showEla && (
        <p className="hint">
          {t("Bagian yang ditempel atau diketik ulang setelah screenshot disimpan tampak lebih terang dari sekitarnya.", "Parts pasted or retyped after the screenshot was saved glow brighter than their surroundings.")}{" "}
          {item.analysis!.signals.format !== "jpeg" && t("(Hanya berlaku untuk file JPEG.)", "(Only works on JPEG files.)")}
        </p>
      )}
      <ol className="stages">
        {STAGES.map(([id, en], i) => {
          const n = i + 1;
          const state = stage > n || stage === 4 ? "done" : stage === n ? "now" : "todo";
          return (
            <li key={id} className={state}>
              <span className="dot">{state === "done" ? <Check width={12} height={12} /> : n}</span>
              <span>
                {lang === "id" ? id : en}
                {n === 1 && (stage >= 1 || source) && <small>{sourceLabel}{run?.note === "ocr" && run.progress < 1 ? ` · ${Math.round(run.progress * 100)}%` : ""}</small>}
              </span>
            </li>
          );
        })}
      </ol>
      <div className="scan-actions">
        {stage === 0 && (
          <button type="button" className="btn primary" onClick={() => app.check(item.key)}>
            <Shield width={18} height={18} /> {t("Cek bukti ini", "Check this proof")}
          </button>
        )}
        {stage === 4 && (
          <button type="button" className="btn ghost" onClick={() => app.check(item.key)}>
            <Refresh width={16} height={16} /> {t("Cek ulang", "Check again")}
          </button>
        )}
        {item.kind === "sample" && (
          <a className="btn ghost" href={item.url} download={`bukti-${item.order?.code ?? item.key}.${item.blob.type === "image/png" ? "png" : "jpg"}`}>
            {t("Unduh gambar", "Download")}
          </a>
        )}
      </div>
      </div>
    </section>
  );
}

/* ---------- verdict ---------- */

const ICON: Record<CheckStatus, typeof Check> = { ok: Check, warn: Alert, fail: Cross, info: Info };

function Gauge({ score, verdict }: { score: number; verdict: Verdict }) {
  const r = 52;
  const len = Math.PI * r;
  return (
    <div className={`gauge ${tone(verdict)}`}>
      <svg viewBox="0 0 120 70" aria-hidden>
        <path d={`M8 62a${r} ${r} 0 0 1 104 0`} className="track" />
        <path d={`M8 62a${r} ${r} 0 0 1 104 0`} className="val" style={{ strokeDasharray: len, strokeDashoffset: len * (1 - score / 100) }} />
      </svg>
      <strong>{score}</strong>
      <span>/100</span>
    </div>
  );
}

function waText(item: Item, lang: Lang): string {
  const r = item.result!;
  const o = item.order;
  const name = o?.customer.split(" ")[0] ?? "";
  const f = item.reading!.fields;
  if (lang === "en") {
    if (r.verdict === "safe") return `Hi ${name}, thank you! We have received your payment of ${rupiah(f.amount)} for order ${o?.code ?? ""}. We are packing it now ✅`;
    if (r.verdict === "wait") return `Hi ${name}, thanks for the proof. The money has not shown up in our account yet (interbank can take a few minutes). We will process the order as soon as it arrives 🙏`;
    if (r.match.kind === "amountMismatch") return `Hi ${name}, thanks for the proof. In our account we only see ${rupiah(r.match.mutation.amount)} for order ${o?.code ?? ""} (bill ${rupiah(o?.total ?? f.amount)}). Could you check again and send the remaining amount? 🙏`;
    return `Hi ${name}, thanks for the proof. We cannot find this payment for order ${o?.code ?? ""} in our account yet. Could you check the transfer (recipient & status) and send the receipt again? 🙏`;
  }
  if (r.verdict === "safe") return `Halo Kak ${name}, terima kasih! Pembayaran ${rupiah(f.amount)} untuk pesanan ${o?.code ?? ""} sudah kami terima. Pesanan segera kami kemas ✅`;
  if (r.verdict === "wait") return `Halo Kak ${name}, bukti transfernya sudah kami terima. Dananya belum tercatat di rekening kami (antarbank kadang butuh beberapa menit). Pesanan langsung kami proses begitu dana masuk ya 🙏`;
  if (r.match.kind === "amountMismatch") return `Halo Kak ${name}, terima kasih buktinya. Di rekening kami baru tercatat ${rupiah(r.match.mutation.amount)} untuk pesanan ${o?.code ?? ""} (tagihan ${rupiah(o?.total ?? f.amount)}). Boleh dicek lagi dan dilunasi kekurangannya, Kak? 🙏`;
  return `Halo Kak ${name}, terima kasih buktinya. Pembayaran untuk pesanan ${o?.code ?? ""} belum kami temukan di rekening kami. Boleh dicek kembali rekening tujuan & status transfernya, lalu kirim ulang buktinya? 🙏`;
}

function VerdictPanel({ app, item, lang, t }: { app: Tilik; item?: Item; lang: Lang; t: T }) {
  const [copied, setCopied] = useState(false);
  const [showFields, setShowFields] = useState(false);
  const r = item?.result;
  const running = item && app.run?.key === item.key && app.run.stage < 4;
  useEffect(() => {
    setCopied(false);
    setShowFields(false);
  }, [item?.key]);

  if (!item || (!r && !running)) {
    return (
      <section className="verdict empty">
        <div className="empty-state">
          <Shield width={40} height={40} />
          <h3>{t("Pilih bukti di antrean", "Pick a proof from the queue")}</h3>
          <p>{t("Tilik membaca screenshot, memeriksa 11 hal, lalu mencocokkannya ke mutasi rekening toko. Hasilnya: kirim barang atau tahan.", "Tilik reads the screenshot, runs 11 checks and matches it against the shop's account mutations. The result: ship or hold.")}</p>
          {item && (
            <button type="button" className="btn primary" onClick={() => app.check(item.key)}>
              <Shield width={18} height={18} /> {t("Cek bukti ini", "Check this proof")}
            </button>
          )}
        </div>
      </section>
    );
  }
  if (!r) {
    return (
      <section className="verdict loading" aria-live="polite">
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} className="skeleton" style={{ animationDelay: `${i * 120}ms` }} />
        ))}
      </section>
    );
  }

  const tn = tone(r.verdict);
  const msg = waText(item, lang);
  const code = item.order?.code;
  const settled = code ? app.saved?.settled[code] : undefined;
  const f = item.reading!.fields;
  const sc = item.scenario;

  return (
    <section className="verdict" aria-live="polite">
      <div className={`vcard ${tn}`}>
        <div className="vtop">
          <span className="vicon">{r.verdict === "safe" ? <Check /> : r.verdict === "fake" ? <Cross /> : r.verdict === "wait" ? <Clock /> : <Alert />}</span>
          <div>
            <span className="eyebrow">{t("Risiko", "Risk")} · {VERDICT_LABEL[r.verdict][lang]}</span>
            <h3>{r.headline[lang]}</h3>
          </div>
          <Gauge score={r.score} verdict={r.verdict} />
        </div>
        <p>{r.summary[lang]}</p>
        {r.recheck && (
          <p className="pulse-line">
            <span className="live-dot" /> {t("Memantau mutasi… cek ulang otomatis tiap 3 detik", "Watching the mutations… re-checking every 3 seconds")}
          </p>
        )}
      </div>

      {sc && item.kind === "sample" && (
        <div className={`lesson ${tn}`}>
          <Sparkle width={16} height={16} />
          <div>
            <strong>{t("Modus", "Pattern")}: {sc.pattern[lang]}</strong>
            <span>{sc.lesson[lang]}</span>
          </div>
        </div>
      )}

      <ul className="checks">
        {r.checks.map((c, i) => {
          const Icon = ICON[c.status];
          return (
            <li key={c.id} className={c.status} style={{ animationDelay: `${i * 70}ms` }}>
              <span className="cicon">
                <Icon width={14} height={14} />
              </span>
              <div>
                <strong>{c.title[lang]}</strong>
                <span>{c.detail[lang]}</span>
              </div>
            </li>
          );
        })}
      </ul>

      {item.kind === "upload" && r.match.kind === "skipped" && f.amount > 0 && (
        <button type="button" className="btn ghost wide" onClick={() => app.simulateArrival(item.key)}>
          <Refresh width={16} height={16} /> {t(`Simulasikan dana ${rupiah(f.amount)} masuk ke mutasi`, `Simulate ${rupiah(f.amount)} arriving in the mutations`)}
        </button>
      )}

      <details className="fields" open={showFields} onToggle={(e) => setShowFields((e.target as HTMLDetailsElement).open)}>
        <summary>
          {t("Yang terbaca dari screenshot", "What was read from the screenshot")} <span className="muted">· {item.reading!.source === "ai" ? t("AI", "AI") : item.reading!.source === "ocr" ? "OCR" : t("contoh", "sample")}</span>
        </summary>
        <dl>
          <dt>{t("Status", "Status")}</dt>
          <dd>{f.statusText || "-"}</dd>
          <dt>{t("Nominal", "Amount")}</dt>
          <dd>{f.amount ? rupiah(f.amount) : "-"}</dd>
          <dt>{t("Waktu", "Time")}</dt>
          <dd>{f.at ? `${f.dateText || shortDate(f.at, lang)} · ${f.timeText || clock(f.at)}` : "-"}</dd>
          <dt>{t("Pengirim", "Sender")}</dt>
          <dd>{[f.senderName, f.senderAccount].filter(Boolean).join(" · ") || "-"}</dd>
          <dt>{t("Penerima", "Recipient")}</dt>
          <dd>{[f.recipientName, f.recipientAccount].filter(Boolean).join(" · ") || "-"}</dd>
          <dt>{t("Referensi", "Reference")}</dt>
          <dd className="mono">{f.reference || "-"}</dd>
          {item.analysis && (
            <>
              <dt>{t("Sidik gambar", "Fingerprint")}</dt>
              <dd className="mono">{item.analysis.signals.hash}</dd>
            </>
          )}
        </dl>
      </details>

      {item.order && (
        <div className="reply">
          <div className="reply-head">
            <Chat width={16} height={16} />
            <strong>{t("Balasan WhatsApp siap kirim", "WhatsApp reply, ready to send")}</strong>
          </div>
          <p>{msg}</p>
          <div className="reply-actions">
            <button
              type="button"
              className="btn ghost sm"
              onClick={() => {
                navigator.clipboard?.writeText(msg).then(() => setCopied(true), () => setCopied(false));
              }}
            >
              <Copy width={14} height={14} /> {copied ? t("Tersalin", "Copied") : t("Salin", "Copy")}
            </button>
            <a className="btn ghost sm" href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer">
              {t("Buka di WhatsApp", "Open in WhatsApp")}
            </a>
            {code && !settled && (r.verdict === "safe" ? (
              <button type="button" className="btn ok sm" onClick={() => app.settle(code, "shipped")}>
                <Check width={14} height={14} /> {t("Tandai lunas & kemas", "Mark paid & pack")}
              </button>
            ) : r.verdict === "fake" || r.verdict === "hold" ? (
              <button type="button" className="btn bad sm" onClick={() => app.settle(code, "rejected")}>
                {t("Tahan pesanan", "Hold order")}
              </button>
            ) : null)}
            {settled && <span className={`chip ${settled === "shipped" ? "ok" : "warn"}`}>{settled === "shipped" ? t("lunas, dikemas", "paid, packing") : t("pesanan ditahan", "order on hold")}</span>}
          </div>
        </div>
      )}
    </section>
  );
}
