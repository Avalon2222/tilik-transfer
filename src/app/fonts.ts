import localFont from "next/font/local";

export const sans = localFont({
  src: [
    { path: "../fonts/schibsted-400.woff2", weight: "400" },
    { path: "../fonts/schibsted-500.woff2", weight: "500" },
    { path: "../fonts/schibsted-600.woff2", weight: "600" },
    { path: "../fonts/schibsted-700.woff2", weight: "700" },
    { path: "../fonts/schibsted-800.woff2", weight: "800" },
  ],
  variable: "--font-sans",
  display: "swap",
});

export const mono = localFont({
  src: [
    { path: "../fonts/jbmono-500.woff2", weight: "500" },
    { path: "../fonts/jbmono-700.woff2", weight: "700" },
  ],
  variable: "--font-mono",
  display: "swap",
});

/** The font of the fictional bank apps drawn on canvas. */
export const app = localFont({
  src: [
    { path: "../fonts/inter-500.woff2", weight: "500" },
    { path: "../fonts/inter-600.woff2", weight: "600" },
    { path: "../fonts/inter-700.woff2", weight: "700" },
    { path: "../fonts/inter-800.woff2", weight: "800" },
  ],
  variable: "--font-app",
  display: "block",
  preload: false,
  adjustFontFallback: false,
});
