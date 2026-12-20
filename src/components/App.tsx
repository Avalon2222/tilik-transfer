"use client";

import { useCallback, useEffect, useState } from "react";
import { rupiah } from "@/lib/money";
import type { Lang } from "@/lib/types";
import { Console } from "./Console";
import { Alert, Arrow, Bank, Chat, Check, Clock, Cross, Fingerprint, Layers, Logo, Shield, Sparkle } from "./icons";
import { Mutations } from "./Mutations";
import { useTilik } from "./useTilik";

const ADFA = "https://adfa-stones.vercel.app";

export function App({ initialLang }: { initialLang: Lang }) {
  const [lang, setLang] = useState<Lang>(initialLang);
  const t = useCallback((id: string, en: string) => (lang === "id" ? id : en), [lang]);
  const app = useTilik(lang);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = lang === "id" ? "Tilik · Cek bukti transfer sebelum kirim barang" : "Tilik · Check transfer proofs before you ship";
  }, [lang]);

  const switchLang = (next: Lang) => {
    setLang(next);
    const url = new URL(window.location.href);
    if (next === "id") url.searchParams.delete("lang");
    else url.searchParams.set("lang", next);
    window.history.replaceState(null, "", url);
  };

  const hero = app.items.find((i) => i.key === "edited");

  return (
    <>
      <header className="top">
        <div className="wrap top-in">
          <a href="#" className="brand" aria-label="Tilik">
            <Logo />
            <span>Tilik</span>
          </a>
          <nav aria-label={t("Navigasi", "Navigation")}>
            <a href="#demo">{t("Demo", "Demo")}</a>
            <a href="#modus">{t("Modus penipuan", "Fraud patterns")}</a>
            <a href="#cara-kerja">{t("Cara kerja", "How it works")}</a>
            <a href="#pasang">{t("Untuk bisnis", "For business")}</a>
          </nav>
          <div className="top-right">
            <span className={`mode ${app.ai ? "on" : ""}`} title={app.ai ? t("Unggahan dibaca model AI vision, dengan OCR sebagai cadangan", "Uploads are read by an AI vision model, with OCR as backup") : t("Screenshot dibaca OCR langsung di browser, tanpa dikirim ke mana pun", "Screenshots are read by OCR right in the browser, never sent anywhere")}>
              <span className="live-dot" /> {app.ai === null ? "…" : app.ai ? t("AI aktif", "AI on") : t("Mode cepat", "Quick mode")}
            </span>
            <div className="lang" role="group" aria-label={t("Bahasa", "Language")}>
              <button type="button" aria-pressed={lang === "en"} onClick={() => switchLang("en")}>
                ENG
              </button>
              <span aria-hidden>|</span>
              <button type="button" aria-pressed={lang === "id"} onClick={() => switchLang("id")}>
                ID
              </button>
            </div>
          </div>
        </div>
      </header>

      <main>
        <section className="hero">
          <div className="wrap hero-in">
            <div className="hero-copy">
              <span className="eyebrow-pill">
                <Shield width={14} height={14} /> {t("Demo konsep · anti penipuan untuk UMKM", "Concept demo · fraud protection for small shops")}
              </span>
              <h1>
                {t("Bukti transfer bisa diedit.", "Transfer proofs can be edited.")}
                <br />
                <span className="grad">{t("Mutasi rekening tidak.", "Bank mutations can't.")}</span>
              </h1>
              <p className="lead">
                {t(
                  "Tilik memeriksa screenshot bukti transfer dari pelanggan dalam hitungan detik: dicocokkan ke mutasi rekening, rekening tujuan, nomor referensi, jejak edit, sampai bukti lama yang dipakai ulang. Barang baru dikirim kalau uangnya benar-benar masuk.",
                  "Tilik checks a customer's transfer screenshot in seconds: against the account mutations, the recipient account, the reference number, editing traces, even old proofs used again. Goods only ship when the money has really arrived.",
                )}
              </p>
              <div className="hero-cta">
                <a href="#demo" className="btn primary lg">
                  {t("Coba cek 7 bukti", "Try checking 7 proofs")} <Arrow width={18} height={18} />
                </a>
                <a href="#modus" className="btn glass lg">
                  {t("Lihat modus penipuan", "See the fraud patterns")}
                </a>
              </div>
              <ul className="hero-stats">
                <li>
                  <strong>11</strong>
                  <span>{t("pemeriksaan per bukti", "checks per proof")}</span>
                </li>
                <li>
                  <strong>±3 {t("dtk", "s")}</strong>
                  <span>{t("dari screenshot ke keputusan", "from screenshot to verdict")}</span>
                </li>
                <li>
                  <strong>0</strong>
                  <span>{t("gambar disimpan di server", "pictures stored on a server")}</span>
                </li>
              </ul>
            </div>
            <div className="hero-visual" aria-hidden>
              <div className="hv-phone">
                {hero ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={hero.url} alt="" />
                ) : (
                  <span className="skeleton tall" />
                )}
                <span className="beam" />
                <span className="hv-box" />
              </div>
              <div className="hv-card hv-verdict">
                <span className="vicon bad">
                  <Cross width={16} height={16} />
                </span>
                <div>
                  <strong>{t("Jangan kirim barang", "Do not ship")}</strong>
                  <span>{t("Risiko 99/100 · nominal diedit", "Risk 99/100 · edited amount")}</span>
                </div>
              </div>
              <div className="hv-card hv-mutasi">
                <span className="eyebrow">{t("Mutasi Arunika •9035", "Arunika •9035 mutations")}</span>
                <div className="hv-row">
                  <span>SINTA MAHARANI</span>
                  <strong className="cr">+{rupiah(285_000)}</strong>
                </div>
                <div className="hv-row strike">
                  <span>{t("di bukti", "on the proof")}</span>
                  <strong>{rupiah(2_850_000)}</strong>
                </div>
              </div>
              <div className="hv-card hv-ela">
                <Layers width={14} height={14} /> ELA ×10,8 {t("di area nominal", "on the amount")}
              </div>
            </div>
          </div>
        </section>

        <section id="demo" className="demo">
          <div className="wrap">
            <div className="sec-head">
              <span className="kicker">{t("Demo langsung", "Live demo")}</span>
              <h2>{t("Satu hari di kasir Lumbung Gawai", "One day at Lumbung Gawai's checkout")}</h2>
              <p>
                {t(
                  "Tujuh pelanggan mengirim bukti transfer lewat WhatsApp. Ada yang asli, ada yang palsu. Klik satu per satu dan lihat Tilik memutuskan. Atau unggah screenshot Anda sendiri.",
                  "Seven customers sent transfer proofs over WhatsApp. Some are real, some are not. Click them one by one and watch Tilik decide. Or upload a screenshot of your own.",
                )}
              </p>
            </div>
            <Console app={app} lang={lang} t={t} />
            <Mutations app={app} lang={lang} t={t} />
            <div className="demo-foot">
              <span className="muted small">{t("Semua bank, nama, rekening dan transaksi di demo ini fiktif. Progres tersimpan di browser ini saja.", "Every bank, name, account and transaction in this demo is fictional. Progress is saved in this browser only.")}</span>
              <button type="button" className="btn ghost sm" onClick={app.reset}>
                {t("Ulang demo dari awal", "Restart the demo")}
              </button>
            </div>
          </div>
        </section>

        <section id="modus" className="patterns">
          <div className="wrap">
            <div className="sec-head">
              <span className="kicker">{t("Modus penipuan", "Fraud patterns")}</span>
              <h2>{t("Enam cara bukti transfer dipakai menipu, dan cara Tilik menangkapnya", "Six ways transfer proofs are used to cheat, and how Tilik catches them")}</h2>
            </div>
            <div className="pgrid">
              {PATTERNS.map((p) => (
                <article key={p.title.id} className="pcard">
                  <span className={`picon ${p.tone}`}>{p.icon}</span>
                  <h3>{p.title[lang]}</h3>
                  <p>{p.body[lang]}</p>
                  <div className="caught">
                    <span>{t("Ketahuan oleh", "Caught by")}</span>
                    {p.by.map((b) => (
                      <em key={b.id}>{b[lang]}</em>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="cara-kerja" className="how">
          <div className="wrap">
            <div className="sec-head">
              <span className="kicker">{t("Cara kerja", "How it works")}</span>
              <h2>{t("Dari screenshot ke keputusan, tanpa owner perlu buka m-banking", "From screenshot to verdict, without opening the banking app")}</h2>
            </div>
            <ol className="steps">
              {STEPS.map((s, i) => (
                <li key={s.title.id}>
                  <span className="num">{String(i + 1).padStart(2, "0")}</span>
                  <span className="sicon">{s.icon}</span>
                  <h3>{s.title[lang]}</h3>
                  <p>{s.body[lang]}</p>
                </li>
              ))}
            </ol>
            <div className="principle">
              <Shield width={22} height={22} />
              <p>
                <strong>{t("Prinsipnya sederhana:", "The rule is simple:")}</strong>{" "}
                {t(
                  "screenshot hanya petunjuk, mutasi rekening adalah bukti. Tilik tidak pernah memberi lampu hijau hanya karena gambarnya terlihat rapi. Lampu hijau hanya menyala kalau uangnya ada dan belum dipakai pesanan lain.",
                  "a screenshot is only a hint, the account mutation is the proof. Tilik never gives a green light just because a picture looks neat. Green only when the money is there and not already used by another order.",
                )}
              </p>
            </div>
          </div>
        </section>

        <section id="pasang" className="install">
          <div className="wrap install-in">
            <div>
              <span className="kicker">{t("Untuk bisnis Anda", "For your business")}</span>
              <h2>{t("Pasang di alur jualan yang sudah ada", "Fits the way you already sell")}</h2>
              <p className="lead dark">
                {t(
                  "Demo ini memakai toko dan bank fiktif. Versi untuk klien terhubung ke rekening dan kanal jualan asli Anda.",
                  "This demo uses a fictional shop and banks. The client version connects to your real accounts and sales channels.",
                )}
              </p>
              <a className="btn primary lg" href={ADFA} target="_blank" rel="noreferrer">
                {t("Konsultasi dengan ADFA STONES", "Talk to ADFA STONES")} <Arrow width={18} height={18} />
              </a>
            </div>
            <ul className="ilist">
              {INSTALL.map((x) => (
                <li key={x.title.id}>
                  <span className="sicon">{x.icon}</span>
                  <div>
                    <h3>{x.title[lang]}</h3>
                    <p>{x.body[lang]}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>

      <footer className="foot">
        <div className="wrap foot-in">
          <div className="brand">
            <Logo width={26} height={26} />
            <span>Tilik</span>
          </div>
          <p>
            {t("Demo konsep oleh", "A concept demo by")}{" "}
            <a href={ADFA} target="_blank" rel="noreferrer">
              ADFA STONES
            </a>
            . {t("Bank Arunika, Bank Lintang, Kantong dan Lumbung Gawai adalah fiktif. Tilik bukan produk bank dan tidak terhubung ke bank mana pun.", "Bank Arunika, Bank Lintang, Kantong and Lumbung Gawai are fictional. Tilik is not a bank product and is not connected to any bank.")}
          </p>
        </div>
      </footer>

      <div className="toasts" aria-live="polite">
        {app.toasts.map((x) => (
          <div key={x.id} className={`toast ${x.tone}`}>
            {x.tone === "good" ? <Check width={16} height={16} /> : x.tone === "bad" ? <Alert width={16} height={16} /> : <Clock width={16} height={16} />}
            {x.text[lang]}
          </div>
        ))}
      </div>
    </>
  );
}

type L = { id: string; en: string };

const PATTERNS: { title: L; body: L; by: L[]; icon: React.ReactNode; tone: string }[] = [
  {
    title: { id: "Nominal diedit", en: "Edited amount" },
    body: { id: "Transfer Rp285.000 yang asli, lalu satu angka nol ditambahkan pakai aplikasi edit foto. Gambarnya terlihat sempurna.", en: "A real Rp285,000 transfer, then one extra zero painted on with a photo editor. The picture looks perfect." },
    by: [{ id: "mutasi", en: "mutations" }, { id: "jejak edit (ELA)", en: "edit traces (ELA)" }],
    icon: <Layers />,
    tone: "bad",
  },
  {
    title: { id: "Bukti lama dipakai ulang", en: "Old proof reused" },
    body: { id: "Screenshot dari pesanan minggu lalu, atau milik orang lain dari grup, dikirim lagi untuk pesanan baru.", en: "A screenshot from last week's order, or someone else's from a group chat, sent again for a new order." },
    by: [{ id: "sidik gambar", en: "image fingerprint" }, { id: "referensi ganda", en: "reused reference" }, { id: "mutasi terpakai", en: "used mutation" }],
    icon: <Fingerprint />,
    tone: "bad",
  },
  {
    title: { id: "\"Sedang diproses\" / terjadwal", en: "\"Processing\" / scheduled" },
    body: { id: "Layar transfer terjadwal atau masih diproses dikirim sebagai bukti, lalu dibatalkan setelah barang dikirim.", en: "A scheduled or still-processing transfer screen is sent as proof, then cancelled once the goods ship." },
    by: [{ id: "status", en: "status" }, { id: "mutasi", en: "mutations" }],
    icon: <Clock />,
    tone: "warn",
  },
  {
    title: { id: "Rekening tujuan mirip", en: "Look-alike recipient" },
    body: { id: "Nama penerima nyaris sama (WULAN LESTARY), nomor rekening beda dua digit. Uangnya masuk ke rekening lain.", en: "The recipient name is almost the same (WULAN LESTARY), two digits differ. The money went elsewhere." },
    by: [{ id: "rekening tujuan", en: "recipient account" }],
    icon: <Bank />,
    tone: "bad",
  },
  {
    title: { id: "Aplikasi pembuat bukti palsu", en: "Fake-receipt apps" },
    body: { id: "Aplikasi yang membuat \"bukti transfer\" dari nol. Sering salah hari, jam di masa depan, atau nomor referensi asal ketik.", en: "Apps that make \"transfer receipts\" from scratch. Often the wrong weekday, a future time or a made-up reference." },
    by: [{ id: "hari & jam", en: "day & time" }, { id: "digit pengecek referensi", en: "reference check digit" }, { id: "metadata", en: "metadata" }],
    icon: <Sparkle />,
    tone: "bad",
  },
  {
    title: { id: "\"Kelebihan transfer, tolong kembalikan\"", en: "\"I overpaid, please refund\"" },
    body: { id: "Bukti menunjukkan nominal lebih besar dari tagihan, lalu pelanggan minta selisihnya ditransfer balik.", en: "The proof shows more than the bill, then the customer asks for the difference back." },
    by: [{ id: "nominal vs tagihan", en: "amount vs bill" }, { id: "mutasi", en: "mutations" }],
    icon: <Alert />,
    tone: "warn",
  },
];

const STEPS: { title: L; body: L; icon: React.ReactNode }[] = [
  { title: { id: "Pelanggan kirim bukti", en: "Customer sends proof" }, body: { id: "Lewat WhatsApp, Instagram atau halaman checkout. Tilik langsung menerimanya.", en: "Over WhatsApp, Instagram or the checkout page. Tilik picks it up right away." }, icon: <Chat /> },
  { title: { id: "Tilik membaca", en: "Tilik reads it" }, body: { id: "AI vision atau OCR membaca nominal, waktu, pengirim, penerima dan nomor referensi.", en: "AI vision or OCR reads the amount, time, sender, recipient and reference number." }, icon: <Sparkle /> },
  { title: { id: "11 pemeriksaan", en: "11 checks" }, body: { id: "Mutasi, rekening tujuan, status, tagihan, hari & jam, format referensi, bukti ganda, jejak edit, metadata.", en: "Mutations, recipient, status, bill, day & time, reference format, duplicates, edit traces, metadata." }, icon: <Shield /> },
  { title: { id: "Owner dapat keputusan", en: "Owner gets a verdict" }, body: { id: "Hijau: kemas. Kuning: tunggu, dicek ulang otomatis. Merah: tahan, dengan balasan sopan siap kirim.", en: "Green: pack it. Amber: wait, re-checked automatically. Red: hold, with a polite reply ready to send." }, icon: <Check /> },
];

const INSTALL: { title: L; body: L; icon: React.ReactNode }[] = [
  { title: { id: "Langsung di WhatsApp", en: "Right inside WhatsApp" }, body: { id: "Bot WhatsApp Business memeriksa setiap bukti yang masuk dan membalas pelanggan otomatis.", en: "A WhatsApp Business bot checks every incoming proof and replies to the customer automatically." }, icon: <Chat /> },
  { title: { id: "Terhubung ke mutasi rekening", en: "Linked to your account mutations" }, body: { id: "Mutasi ditarik dari internet banking / API bank atau layanan cek mutasi, beberapa kali per menit.", en: "Mutations are pulled from internet banking / bank APIs or a mutation service, several times a minute." }, icon: <Bank /> },
  { title: { id: "Laporan & dashboard owner", en: "Owner reports & dashboard" }, body: { id: "Rekap harian: berapa bukti dicek, berapa yang palsu, dan berapa rupiah kerugian yang dicegah.", en: "Daily recap: proofs checked, fakes caught and how many rupiah of losses were prevented." }, icon: <Layers /> },
];
