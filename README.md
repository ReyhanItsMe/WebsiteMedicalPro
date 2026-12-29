# WebsiteMedicalPro

Landing page **MedicalPro** — sistem manajemen UKS sekolah yang bekerja offline di jaringan sekolah (local-first).
Repo ini **private** dan terpisah dari repo aplikasi (`MedicalPro`).

## Isi halaman

| Bagian | Keterangan |
| --- | --- |
| Hero | Janji utama: UKS rapi walau internet mati + CTA WhatsApp |
| Fitur | 12 kartu fitur (scan QR, rekam medis, inventaris bersatuan, statistik, jadwal piket, SPJ, kas/RAB, host + HP relawan, lisensi, offline, relawan/sanksi) |
| Tampilan aplikasi | 7 **tangkapan layar asli** aplikasi (statistik, inventaris, presensi, kas & RAB, master kelas, catat pasien, tambah barang) — sudah dikompres WebP tapi tetap tajam |
| Cara pakai | 3 langkah + penjelasan kenapa lisensi terikat nama sekolah |
| Pricelist | Tabel lengkap 4 paket (Client NONE, PMR, SCHOOL, Add-on Cloud) + catatan early bird & lisensi |
| FAQ | 6 pertanyaan umum |
| CTA & footer | Semua tombol mengarah ke WhatsApp dengan pesan yang sudah terisi |

## WhatsApp

Semua tombol memakai nomor **+62 831-7769-4170** (`6283177694170`).

- Pesan sudah terisi otomatis, berbeda per paket (`src/lib/wa.ts` → `waMessageFor`).
- Ganti nomor/pesan cukup di satu berkas itu: `WA_NUMBER`, `WA_GENERAL`, `waMessageFor`.
- Format tautan: `https://wa.me/6283177694170?text=<pesan ter-encode>`.

## Menjalankan

```bash
npm install
npm run dev        # http://localhost:5173
npm run typecheck  # TypeScript strict
npm run build      # tsc + vite build → dist/
npm run preview    # cek hasil build
```

## Struktur

```
src/
├─ App.tsx                  susunan section
├─ main.tsx                 entry React
├─ styles.css               semua token warna + gaya (tanpa font/CDN eksternal)
├─ lib/wa.ts                nomor & template pesan WhatsApp
├─ data/content.ts          fitur, paket harga, catatan, FAQ, statistik hero
├─ components/
│  ├─ Icon.tsx              ikon SVG inline + ikon WhatsApp
│  └─ PhoneMockup.tsx       4 layar aplikasi (HTML/CSS, bukan gambar)
└─ sections/                Nav, Hero, Features, Screens, HowItWorks, Pricing, Faq, FinalCta
public/logo.png             logo MedicalPro (dipakai nav, hero, mockup, footer)
```

## Tangkapan layar

Gambar di `public/screenshots/` adalah screenshot asli dari aplikasi (720×1600), dipotong bagian
navigation bar Android-nya, lalu:

- diperkecil ke **520 px** lebar (≈ 2× lebar tampilan 232–246 px → tetap tajam di layar retina),
- di-*unsharp mask* ringan supaya teks tidak keruh,
- disimpan **WebP kualitas 86** → total 7 gambar hanya ± 200 KB (dari 740 KB PNG).

Menambah/mengganti screenshot:

1. Taruh file baru di `public/screenshots/` (WebP/PNG).
2. Daftarkan di `src/components/ScreenshotPhone.tsx` → array `SHOTS` (`file`, `label`, `alt`).

## Tema

Putih + aksen merah sesuai aplikasi: `--accent: #c8102e`, `--accent-dark: #8c0202`,
`--accent-soft: #fdecef`. Semua warna didefinisikan di `:root` `src/styles.css` — jangan menulis
hex langsung di komponen.

## Catatan teknis

- Tanpa CDN, tanpa Google Fonts, tanpa script pihak ketiga → aman dibuka offline dan cepat.
- Palet warna hanya di `:root` `src/styles.css`.
- Tabel harga berubah otomatis jadi kartu di layar < 980 px.

## Stack (diperbarui 29 Des 2026)

| Paket | Versi |
| --- | --- |
| React + React DOM | 19.3.1 |
| Vite | 8.4.6 (Rolldown) |
| @vitejs/plugin-react | 6.4.0 |
| TypeScript | 7.1.2 (strict) |

Catatan upgrade:
- TypeScript 7 mewajibkan deklarasi tipe untuk impor efek-samping, karena itu
  ada `src/vite-env.d.ts` (`/// <reference types="vite/client" />` + `*.css`).
- Hasil build tetap tanpa CDN/font eksternal; ukuran `dist` saat ini:
  CSS 12,21 kB (gzip 3,32 kB) dan JS 239,30 kB (gzip 75,45 kB).
  JS lebih besar dari versi React 18 karena runtime React 19 memang lebih besar.
- Tampilan tidak berubah: tinggi halaman desktop 5893 px, mobile 10451 px,
  semua 7 screenshot (520×1092) termuat, 12 tombol WhatsApp aktif, tanpa error konsol.
