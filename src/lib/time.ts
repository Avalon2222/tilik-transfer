import type { Lang } from "./types.ts";

/** Everything is shown in Western Indonesian Time (UTC+7, no daylight saving). */
export const WIB = 7 * 3600_000;
export const MINUTE = 60_000;
export const HOUR = 3600_000;
export const DAY = 86_400_000;

export const DAYS: Record<Lang, string[]> = {
  id: ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"],
  en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
};

export const MONTHS: Record<Lang, string[]> = {
  id: ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
};

export const MONTHS_SHORT: Record<Lang, string[]> = {
  id: ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"],
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
};

/** Parts of a moment in WIB. */
export function wib(ms: number) {
  const d = new Date(ms + WIB);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth(),
    day: d.getUTCDate(),
    weekday: d.getUTCDay(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    second: d.getUTCSeconds(),
  };
}

/** Epoch ms for a wall-clock time in WIB. */
export function fromWib(year: number, month: number, day: number, hour = 0, minute = 0, second = 0): number {
  return Date.UTC(year, month, day, hour, minute, second) - WIB;
}

export const pad = (n: number) => String(n).padStart(2, "0");

export function clock(ms: number, seconds = false): string {
  const t = wib(ms);
  return `${pad(t.hour)}:${pad(t.minute)}${seconds ? `:${pad(t.second)}` : ""}`;
}

export function longDate(ms: number, lang: Lang, withDay = true): string {
  const t = wib(ms);
  const date = lang === "id" ? `${t.day} ${MONTHS[lang][t.month]} ${t.year}` : `${t.day} ${MONTHS[lang][t.month]} ${t.year}`;
  return withDay ? `${DAYS[lang][t.weekday]}, ${date}` : date;
}

export function shortDate(ms: number, lang: Lang): string {
  const t = wib(ms);
  return `${t.day} ${MONTHS_SHORT[lang][t.month]} ${t.year}`;
}

export function sameWibDay(a: number, b: number): boolean {
  const x = wib(a);
  const y = wib(b);
  return x.year === y.year && x.month === y.month && x.day === y.day;
}

/** "3 menit lalu" / "3 min ago". */
export function ago(ms: number, now: number, lang: Lang): string {
  const diff = Math.max(0, now - ms);
  if (diff < 45_000) return lang === "id" ? "baru saja" : "just now";
  const min = Math.round(diff / MINUTE);
  if (min < 60) return lang === "id" ? `${min} mnt lalu` : `${min} min ago`;
  const hours = Math.round(diff / HOUR);
  if (hours < 24) return lang === "id" ? `${hours} jam lalu` : `${hours} h ago`;
  const days = Math.round(diff / DAY);
  return lang === "id" ? `${days} hari lalu` : `${days} days ago`;
}

/** Human length of a duration: "6 hari", "2 jam", "40 menit". */
export function span(ms: number, lang: Lang): string {
  const abs = Math.abs(ms);
  if (abs >= DAY) {
    const d = Math.round(abs / DAY);
    return lang === "id" ? `${d} hari` : `${d} day${d === 1 ? "" : "s"}`;
  }
  if (abs >= HOUR) {
    const h = Math.round(abs / HOUR);
    return lang === "id" ? `${h} jam` : `${h} hour${h === 1 ? "" : "s"}`;
  }
  const m = Math.max(1, Math.round(abs / MINUTE));
  return lang === "id" ? `${m} menit` : `${m} minute${m === 1 ? "" : "s"}`;
}
