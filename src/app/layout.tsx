import type { Metadata, Viewport } from "next";
import { app, mono, sans } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  // Demo untuk bisnis fiktif, jadi tidak perlu muncul di mesin pencari.
  robots: { index: false, follow: false },
  title: "Tilik · Cek bukti transfer sebelum kirim barang",
  description: "Demo konsep: deteksi bukti transfer palsu untuk UMKM. Cocokkan ke mutasi, cek rekening tujuan, nomor referensi, jejak edit, dan bukti yang dipakai ulang.",
};

export const viewport: Viewport = { themeColor: "#0d1321" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={`${sans.variable} ${mono.variable} ${app.variable}`}>
      <body>{children}</body>
    </html>
  );
}
