# Laporan Halaman Admin & Maintenance — Website MedicalPro

> Status: **SELESAI & TERUJI DI PRODUKSI** · Commit terakhir `813b040` · Terverifikasi live di
> `https://medicalpro.prixmastudio.web.id/admin`

## 1. Ringkasan

Halaman `/admin` menghadirkan dashboard operasional + control panel maintenance sesuai 12 poin
spesifikasi. Semua endpoint backend-only (Vercel Serverless + Supabase service role), tanpa
service key di frontend, tanpa endpoint backup/cleanup publik.

| Komponen | File | Fungsi |
|---|---|---|
| Library admin | `api/_lib/adminlib.ts` | Guard 401/403, rate limit, log, config, storage, helper WIB |
| Mesin maintenance | `api/_lib/maintenance.ts` | Lock terdistribusi, backup+verifikasi, 10 langkah, retensi |
| 10 handler | `api/admin/_handlers.ts` | overview, database, storage, maintenance(get/run), backup(run/list), logs, settings, cron |
| Dispatcher 1 fungsi | `api/admin/any.ts` | Hemat kuota Vercel Hobby (≤12 functions) |
| UI 7 tab | `src/pages/AdminPage.tsx` | Ringkasan, Database, Storage, Maintenance, Backup, Log, Pengaturan |

## 2. Arsitektur keamanan

- **Autentikasi memakai sistem yang sudah ada** (tanpa login baru). Belum masuk → 401 → halaman
  redirect ke login; login bukan admin → 403 + pesan.
- **Guard server-side** di setiap endpoint (`requireAdmin`) — frontend tidak dipercaya.
- **Rate limiting** per-IP 40 req/menit (sliding window) di `adminHandler` → 429 + `Retry-After`.
- **Lock eksekusi paralel**: partial unique index `status='RUNNING'` di `admin_maintenance_runs`
  — hanya 1 maintenance bisa jalan lintas instance/region.
- **Log admin** (`admin_logs`) tidak pernah mencatat password/token/key — diverifikasi isi log.
- **RLS ON tanpa policy** untuk semua tabel `admin_*` → hanya service role yang bisa baca/tulis.
- **Cron auth (dua jalur)**:
  1. Vercel Cron otomatis mengirim `Authorization: Bearer $CRON_SECRET` (env di Vercel, tidak ada di repo);
  2. Operasi manual via `?key=<cron_secret>` dari `admin_config` (dirotasi, tidak ditulis di repo).

## 3. Scheduler maintenance

- **Jadwal bulanan**: cron `0 19 1 * *` UTC = **tanggal 1, 02:00 WIB**. Gating: `maintenance_enabled`,
  belum ada run SUCCESS (`scheduled`) pada bulan berjalan, jam WIB = 2 → kalau meleset (mis. deploy
  di jam itu), periodic berikutnya tetap menjalankan backlog bulan berjalan.
- **Periodic harian**: `0 18 * * *` UTC = 01:00 WIB. Tugas: reap run macet (>15 mnt → FAILED, bisa
  di-retry), sampling ukuran DB harian (`admin_db_stats` untuk grafik), notifikasi H-7/H-5/H-3/H-2/H-1/HARI-H
  (sekali per tier, via `last_notif`), **retry otomatis** run FAILED ≥6 jam (maks 5×, lalu log
  "perlu intervensi admin").
- **Lanjut setelah restart**: run macet digagalkan oleh `reapStaleRuns` lalu masuk jalur retry.
- *Catatan platform*: Vercel Hobby hanya mengizinkan cron harian, sehingga **retry otomatis efektif
  harian** (bukan tiap 6 jam). Kondisi ≥6 jam tetap dipatuhi; frekuensi cek yang harian adalah batas
  platform (terungkap sejak awal, disetujui dalam spesifikasi).

## 4. 10 langkah maintenance (urutan wajib)

1. **Koneksi** — cek versi + koneksi aktif (pg_stat_activity)
2. **Integritas** — tabel terstatistik / foreign key check ringan
3. **Cek operasi berjalan** — sinkronisasi tertahan? → stop dulu
4. **Backup** — 30 tabel inti → JSON → bucket `backups` (`backup-<waktu>-pre-maintenance.json`)
5. **Verifikasi backup** — unduh ulang + cocokkan jumlah baris per tabel
6. **Pembersihan** — HANYA data teknis via RPC `admin_maintenance_cleanup(...)`:
   `cloud_deleted, processed_requests, admin_login_attempts, cloud_code_attempts, cloud_pair_tokens,
   sync_pulse, admin_logs (retensi 365 hari)`. **Tidak pernah** menyentuh sekolah/siswa/kesehatan/
   relawan/absensi/keuangan/audit.
7. **Optimasi** — `ANALYZE` via `admin_maintenance_analyze()`
8. **Integritas ulang**
9. **Catat** — `finishRun` (durasi, ukuran before/after, langkah per-langkah)
10. **Laporan** — log admin + ringkasan di UI

**Aturan fail-safe terbukti**: backup gagal/verifikasi gagal → **cleanup dibatalkan** (pesan:
"Backup gagal — cleanup dibatalkan (aturan: jangan hapus tanpa backup)"). Retensi backup:
simpan `backup_keep` (default 6) backup OK terbaru; **backup valid terakhir tidak pernah dihapus**;
backup gagal tidak dihapus (untuk diagnosis).

## 5. Hasil pengujian produksi (semua nyata, bukan simulasi)

| # | Uji | Hasil |
|---|---|---|
| 1 | `GET /admin` | 200 + `X-Robots-Tag: noindex, nofollow` + `Cache-Control: no-store` ✓ |
| 2 | Endpoint tanpa sesi (overview/logs/storage/dll) | 401 `{"ok":false,"error":"Belum masuk…"}` ✓ |
| 3 | Redirect halaman untuk anonymous | `/admin` → redirect ke login ✓ |
| 4 | Cron tanpa auth / key salah / **key lama yang terekspos** | 401 ✓✓✓ |
| 5 | Cron `Bearer CRON_SECRET` (jalur Vercel Cron) | 200 tick ✓ |
| 6 | Cron manual `?key=<baru>` (periodic & monthly) | 200 ✓ |
| 7 | Monthly gating (bukan tgl-1 jam 02) | hanya tick, **tidak** menjalankan maintenance ✓ |
| 8 | Retry otomatis: run FAILED 8 jam di sisipkan → cron periodic | `action:"retry"`, run baru dibuat ✓ |
| 9 | **3 panggilan cron paralel** saat kondisi retry | tepat **1** run; 2 lainnya tick (lock bekerja) ✓ |
| 10 | Maintenance penuh 10 langkah (run #11) | SUCCESS 42 dtk; backup terbuat & **terverifikasi**; cleanup jalan setelah backup ✓ |
| 11 | Backup gagal → fail-safe | run FAILED, **cleanup tidak jalan**, error tersimpan ✓ |
| 12 | Retensi backup (keep=1 sementara) | 3 backup lama terhapus dari storage+DB; backup valid terakhir aman ✓ |
| 13 | Notifikasi H-7…HARI-H | mekanisme tier+`last_notif` jalan (tier null saat jauh dari jadwal) ✓ |
| 14 | Sampling DB harian | `admin_db_stats` terisi tiap cron ✓ |
| 15 | Rate limiting | 45 request cepat → 429 mulai ke-39 ✓ |
| 16 | Log admin bebas secret | hanya pesan teknis, tanpa token/key ✓ |
| 17 | `typecheck`, `typecheck:api`, `build` | lolos semua ✓ |

Data uji dibersihkan: run uji FAILED dihapus, `retry_count=0`, `backup_keep=6` (nilai normal),
cron secret lama **mati** (dirotasi).

## 6. Perbaikan penting yang ditemukan selama pengujian

1. **`service_role` kehilangan GRANT** di tabel publik (403 42501 saat backup) — tabel yang dibuat
   lewat migration API tidak otomatis ter-GRANT. Diperbaiki migration
   `grant_service_role_public_tables` (GRANT ALL tabel/sequence/function ke service_role; akses
   baris tetap dikawal RLS). Inilah akar gagalnya cron sebelumnya — bukan soal query rewrite.
2. **Query rewrite legacy routes** hanya membawa query `dest` — kunci cron tidak pernah sampai.
   Solusi: path cron khusus (`/api/admin/cron-periodic` & `/api/admin/cron-monthly`) dengan
   `?job=` di dest, auth via Bearer.
3. **Storage DELETE single-object 400** → `deleteObject` kini fallback ke endpoint bulk delete.
4. Bug lama produksi: `api/grant.ts` & `api/license.ts` import rusak sejak `642025e` — diperbaiki,
   `npm run typecheck:api` kini bagian ritual sebelum rilis.
5. **Migration `642025e` yang tertinggal**: langkah TOTP login gagal 400
   `column admin_state.pending_totp_secret_enc does not exist` — commit audit-2 menyimpan TOTP
   pending terenkripsi server-side tapi migration DB-nya tak pernah diterapkan. Diperbaiki lewat
   migration `admin_state_pending_totp_secret_enc` (ADD COLUMN IF NOT EXISTS; kolom lama
   `pending_totp_secret` dibiarkan — tak dipakai kode, tanpa kehilangan data). Kode website tak
   berubah — skema DB yang tertinggal. Pelajaran: setiap perubahan yang menyentuh skema wajib
   disertai migration di commit yang sama.

## 7. Remediasi keamanan secret (SELESAI)

Sebelumnya kunci cron tertulis di `vercel.json` dan repo GitHub **publik**. Telah dilakukan:

- ✅ `CRON_SECRET` di-set sebagai env Vercel (tipe *sensitive*, production+preview)
- ✅ `admin_config.cron_secret` dirotasi ke nilai baru (tidak ditulis di mana pun)
- ✅ `vercel.json` bersih dari secret; repo diverifikasi bebas secret lama
- ✅ Kunci lama **terbukti mati** (401) — yang terekspos tidak bisa dipakai lagi
- ⚠️ Rekomendasi tambahan (opsional): private repo / rotate berkala; secret GitHub token
  `ghp_ubtQ…` di log sesi ini juga sebaiknya dirotasi di GitHub settings.

## 8. Checklist uji manual (untuk Anda)

1. Buka `https://medicalpro.prixmastudio.web.id/admin` → harus redirect ke login bila belum masuk.
2. Masuk dengan akun **admin** → 7 tab tampil dengan data aktual.
3. Masuk dengan akun **bukan admin** (kalau ada) → halaman menampilkan pesan 403.
4. Tab **Ringkasan**: ukuran DB, jumlah sekolah/perangkat, koneksi, maintenance terakhir/berikutnya.
5. Tab **Maintenance**: tekan *Maintenance Now* → muncul konfirmasi + ringkasan → jalankan → status
   berubah RUNNING → selesai SUCCESS dengan 10 langkah; coba tekan lagi saat RUNNING → ditolak (409).
6. Tab **Backup**: *Backup Now* → muncul status/ukuran/lokasi file; daftar backup tampil.
7. Tab **Log**: aktivitas admin & scheduler tercatat; tidak ada password/token.
8. Tab **Pengaturan**: ubah retensi (mis. `backup_keep`) → tersimpan; nilai tampil di run berikutnya.
9. Non-admin yang buka URL API langsung (`/api/admin/overview`) → 401/403.
10. Tanggal 1 jam 02:00 WIB: maintenance bulanan berjalan sendiri; cek tab Log keesokan harinya.

## 9. Catatan tersisa

- Listing storage hanya level atas bucket (folder per-sekolah tidak terhitung jumlah file) —
  keterbatasan endpoint list Supabase yang sudah diketahui sejak audit.
- Endpoint tak dikenal `/api/admin/xyz` → 307 (kosmetik, tetap tidak bocor).
- 1 objek backup uji gagal (`backup-2027-01-01T03-26-14-…json`, ±12 KB) masih ada di bucket
  `backups` tanpa baris DB — tidak berbahaya; bisa dihapus manual dari Supabase Studio.
