# WebsiteMedicalPro

Landing page **MedicalPro** — sistem manajemen UKS sekolah yang bekerja offline di jaringan sekolah (local-first).
Repo ini **private** dan terpisah dari repo aplikasi (`MedicalPro`).

## Isi halaman

| Bagian | Keterangan |
| --- | --- |
| Hero | Janji utama: UKS rapi walau internet mati + CTA WhatsApp |
| Fitur | 12 kartu fitur (scan QR, rekam medis, inventaris bersatuan, statistik, jadwal piket, SPJ, kas/RAB, host + HP relawan, lisensi, offline, relawan/sanksi) |
| Tampilan aplikasi | 4 tangkapan layar (dasbor, scan QR, inventaris, statistik) — **digambar dengan HTML/CSS**, jadi tajam di semua layar |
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

## Mengganti tangkapan layar asli

Saat ini “screenshot” berupa mockup CSS (`src/components/PhoneMockup.tsx`) supaya halaman tetap ringan dan
tidak butuh aset biner. Kalau ingin memakai gambar asli dari HP:

1. Simpan gambar di `public/screenshots/` (mis. `dasbor.png`).
2. Ganti isi komponen layar terkait dengan `<img src="/screenshots/dasbor.png" alt="..." />`
   di dalam `.phone-screen` (ukuran layar 238×488 px, rasio ± 9:19).

## Catatan teknis

- Tanpa CDN, tanpa Google Fonts, tanpa script pihak ketiga → aman dibuka offline dan cepat.
- Palet warna hanya di `:root` `src/styles.css`.
- Tabel harga berubah otomatis jadi kartu di layar < 980 px.
