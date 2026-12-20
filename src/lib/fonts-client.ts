import type { Fonts } from "./render.ts";

/** Font families for canvas drawing, read from the CSS variables next/font sets. */
export async function canvasFonts(): Promise<Fonts> {
  const css = getComputedStyle(document.documentElement);
  const first = (name: string, fallback: string) => (css.getPropertyValue(name).split(",")[0] || "").trim() || fallback;
  const fonts = { app: first("--font-app", "sans-serif"), alt: first("--font-sans", "sans-serif"), mono: first("--font-mono", "monospace") };
  const wanted = [
    ...["500", "600", "700", "800"].map((w) => `${w} 40px ${fonts.app}`),
    `800 40px ${fonts.alt}`,
    `600 40px ${fonts.alt}`,
    `700 40px ${fonts.mono}`,
  ];
  await Promise.all(wanted.map((f) => document.fonts.load(f).catch(() => [])));
  return fonts;
}
