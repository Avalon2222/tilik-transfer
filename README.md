# Tilik · Detektor Bukti Transfer Palsu

> **Screenshots lie. Mutations don't.** Cek bukti transfer dari pelanggan dalam hitungan detik, sebelum barang dikirim.

[![CI](https://github.com/Avalon2222/tilik-transfer/actions/workflows/ci.yml/badge.svg)](https://github.com/Avalon2222/tilik-transfer/actions/workflows/ci.yml)
![Next.js](https://img.shields.io/badge/Next.js-16-black)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6)
![License](https://img.shields.io/badge/license-all%20rights%20reserved-green)

**Live demo:** https://tilik.adfastones.com

![Tilik](docs/screenshots/02_nominal_diedit.png)

Penipuan bukti transfer adalah salah satu kerugian paling sering di UMKM yang jualan lewat WhatsApp dan Instagram: nominal diedit, screenshot lama dikirim ulang, layar "sedang diproses" dianggap lunas, sampai bukti buatan aplikasi. Tilik memeriksa screenshot itu dengan 11 pemeriksaan dan **mencocokkannya ke mutasi rekening toko**, lalu memberi keputusan yang jelas: kirim, tunggu, atau tahan.

Demo ini dibuat untuk toko fiktif **Lumbung Gawai** (Yogyakarta). Semua bank (Bank Arunika, Bank Lintang, Kantong), nama, rekening, dan transaksi di sini fiktif.

## 🇬🇧 In English

Tilik is a concept demo of a fake-transfer-proof detector for small Indonesian shops. The owner gets a customer's payment screenshot; Tilik reads it (AI vision or in-browser OCR), runs 11 checks (account mutations, recipient account, transfer status, amount vs bill, weekday and time, reference check digit, reused picture, error level analysis, file metadata, sender name) and gives a verdict with a polite WhatsApp reply ready to send. The rule it never breaks: the screenshot is only a hint, the money in the account mutations is the proof. All banks, people and numbers are fictional. UI in Indonesian and English (`?lang=en`).

## Coba ini di demo

| Pelanggan | Modus | Yang menangkap |
| --- | --- | --- |
| Rizky Pratama | Bukti asli | Dana ada di mutasi, referensi sama → **Aman** |
| Sinta Maharani | Nominal diedit (Rp285.000 → Rp2.850.000) | Mutasi cuma Rp285.000, ELA menyala di area nominal |
| Andi Saputra | Bukti lama dipakai ulang | Sidik gambar identik, referensi & dana sudah dipakai pesanan lain |
| Fajar Nugroho | "Sedang diproses" | Status bukan berhasil, dana belum masuk → **Tahan** |
| Clara Wijaya | Rekening tujuan mirip (WULAN LESTAR**Y**) | Nomor rekening bukan milik toko |
| Bagas Kurniawan | Bukti buatan aplikasi | Hari salah, jam di masa depan, digit pengecek referensi salah, metadata "Bukti Maker" |
| Dewi Anggraini | Asli, dana telat | **Tunggu** → cek ulang otomatis → **Aman** saat dana masuk |

Bisa juga unggah screenshot sendiri (atau tempel dengan Ctrl+V). Unggah gambar yang sama dua kali untuk melihat deteksi bukti ganda.

| Jejak edit (ELA) | Dana masuk, status berubah | Di HP |
| --- | --- | --- |
| ![ELA](docs/screenshots/03_jejak_edit.png) | ![Dana masuk](docs/screenshots/06_dana_masuk.png) | ![HP](docs/screenshots/09_mobile.png) |

## 11 pemeriksaan

1. **Mutasi rekening**: dana dengan nominal dan pengirim yang sama ada di mutasi, dan belum dipakai pesanan lain. Ini satu-satunya syarat lampu hijau.
2. **Rekening tujuan** milik toko (nama mirip tapi nomor beda tetap ditolak).
3. **Status** transfer berhasil, bukan diproses/terjadwal/gagal.
4. **Nominal vs tagihan** pesanan.
5. **Tanggal & jam**: nama hari cocok dengan tanggal, jam tidak di masa depan, tidak jauh lebih tua dari pesanan.
6. **Nomor referensi**: format bank dan digit pengecek (Luhn), plus tanggal di dalam nomor.
7. **Bukti ganda**: sidik gambar 1024-bit (dHash) dibandingkan dengan semua bukti sebelumnya.
8. **Jejak edit**: error level analysis. Kualitas JPEG dibaca dari tabel kuantisasi, gambar disimpan ulang pada kualitas itu, lalu dicari area yang berubah jauh lebih banyak dari sekitarnya.
9. **Metadata file**: tag "Software" EXIF/XMP/PNG dari aplikasi edit atau pembuat bukti.
10. **Pengirim vs pemesan**.
11. **Catatan visual dari AI** (mode AI saja): font beda, angka miring, tambalan.

AI hanya *membaca* screenshot. Keputusan selalu dibuat oleh aturan yang sama, jadi model tidak bisa "meloloskan" pembayaran.

## Cara kerja

```
screenshot ──► baca isi ──────────► 11 pemeriksaan ──► keputusan + balasan WA
               (AI vision / OCR)    + mutasi rekening    aman · tunggu · tahan · palsu
```

- **Mode cepat (tanpa key)**: OCR [tesseract.js](https://github.com/naptha/tesseract.js) jalan di browser sebagai WebAssembly, ±1,6 detik per screenshot. Mesin dan data bahasa (ind + eng) disajikan dari situs ini sendiri, gambar tidak dikirim ke mana pun.
- **Mode AI**: kalau `GROQ_API_KEY` diisi, unggahan dibaca model vision (`qwen/qwen3.8-27b`) lewat `/api/read`. Gambar tidak disimpan. Kalau model sibuk, otomatis kembali ke OCR. Versi live sudah memakai mode ini.
- Contoh bukti digambar langsung di browser (canvas) dengan jam hari ini, lalu disimpan jadi JPEG/PNG sungguhan, jadi pemeriksaan gambar berjalan pada piksel asli. Bukti "nominal diedit" dibuat seperti aslinya: diteruskan beberapa kali lewat chat, ditambal, lalu disimpan lagi.
- Mutasi rekening adalah simulasi yang konsisten per hari. Di versi klien, mutasi ditarik dari internet banking / API bank atau layanan cek mutasi.

## Struktur

```
src/lib/
  checks.ts     11 pemeriksaan + keputusan
  match.ts      mencocokkan bukti ke mutasi (referensi, nominal, nama, waktu)
  parse.ts      teks OCR → field (nominal, tanggal, referensi, ...)
  ocr.ts        tesseract.js di browser
  ai.ts         pembacaan dengan model vision (server)
  ela.ts        error level analysis
  hash.ts       sidik gambar (dHash)
  metadata.ts   EXIF/PNG software, kualitas JPEG
  banks.ts      bank fiktif + format nomor referensi
  render.ts     menggambar contoh bukti transfer
  shop.ts       toko, pesanan, 7 skenario, mutasi
src/components/ antarmuka (antrean, pemindai, keputusan, mutasi)
tests/          32 tes (node --test)
```

## Jalankan sendiri

```bash
npm install        # juga menyalin mesin OCR ke public/ocr
npm run dev        # http://localhost:3000
npm test
npm run typecheck
```

Opsional: salin `.env.example` ke `.env.local` dan isi `GROQ_API_KEY` untuk mode AI.

## Lisensi

Hak cipta dilindungi, bukan open source. Lihat [LICENSE](LICENSE). Semua bank, toko, orang, dan transaksi di demo ini fiktif. Tilik bukan produk bank dan tidak terhubung ke bank mana pun.
