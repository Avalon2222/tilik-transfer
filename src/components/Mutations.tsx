"use client";

import { BANKS } from "@/lib/banks";
import { rupiah } from "@/lib/money";
import { ACCOUNTS } from "@/lib/shop";
import { clock, sameWibDay, shortDate } from "@/lib/time";
import type { Lang } from "@/lib/types";
import type { Tilik } from "./useTilik";

type T = (id: string, en: string) => string;

export function Mutations({ app, lang, t }: { app: Tilik; lang: Lang; t: T }) {
  const active = app.items.find((i) => i.key === app.active)?.result?.match;
  const highlight = active && active.kind !== "none" && active.kind !== "skipped" ? active.mutation.id : "";
  const claims = app.saved?.claims ?? {};
  const rows = app.mutations.filter((m) => sameWibDay(m.at, app.now) || m.id === highlight).slice(0, 16);
  const incoming = rows.filter((m) => m.type === "CR").reduce((s, m) => s + m.amount, 0);

  return (
    <div className="mutasi">
      <div className="mutasi-head">
        <div>
          <h3>{t("Mutasi rekening toko", "Shop account mutations")}</h3>
          <p className="muted">
            {t("Simulasi real-time dari 3 rekening", "Real-time simulation of 3 accounts")}: {ACCOUNTS.map((a) => a.label).join(" · ")}
          </p>
        </div>
        <div className="sync">
          <span className="live-dot" /> {t("tersinkron", "synced")} {app.saved ? `${clock(app.now, true)} WIB` : "…"}
          <strong>
            {t("Masuk hari ini", "In today")}: {rupiah(incoming)}
          </strong>
        </div>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>{t("Waktu", "Time")}</th>
              <th>{t("Rekening", "Account")}</th>
              <th>{t("Keterangan", "Description")}</th>
              <th className="num">{t("Nominal", "Amount")}</th>
              <th>{t("Dipakai untuk", "Used for")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => {
              const acct = ACCOUNTS.find((a) => a.number === m.account);
              const fresh = app.now - m.at < 20_000;
              return (
                <tr key={m.id} className={`${m.id === highlight ? "hl" : ""} ${fresh ? "fresh" : ""}`}>
                  <td className="mono">
                    {clock(m.at, true)}
                    {!sameWibDay(m.at, app.now) && <small> · {shortDate(m.at, lang)}</small>}
                  </td>
                  <td>{acct ? <span className="acct" style={{ ["--c" as string]: BANKS[acct.bank].color }}>{acct.label}</span> : "-"}</td>
                  <td className="desc">{m.desc}</td>
                  <td className={`num mono ${m.type === "CR" ? "cr" : "db"}`}>
                    {m.type === "CR" ? "+" : "−"}
                    {rupiah(m.amount)}
                  </td>
                  <td>{claims[m.id] ? <span className="chip ok">{claims[m.id]}</span> : m.type === "CR" ? <span className="muted">-</span> : ""}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="muted small">
        {t("Di versi klien, mutasi ditarik otomatis dari internet banking / API bank atau layanan cek mutasi. Satu transfer hanya bisa melunasi satu pesanan.", "In the client version, mutations are pulled automatically from internet banking / bank APIs or a mutation-checking service. One transfer can settle only one order.")}
      </p>
    </div>
  );
}
