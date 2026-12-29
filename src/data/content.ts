import { waMessageFor } from '../lib/wa'

export type Plan = {
  id: string
  name: string
  tier: string
  price: string
  priceNote?: string
  payment: string
  access: string
  output: string
  support: string
  badge?: string
  featured?: boolean
  waText: string
}

export const PLANS: Plan[] = [
  {
    id: 'client',
    name: 'Client Relawan',
    tier: 'NONE',
    price: 'Gratis (Rp0)',
    payment: '—',
    access: 'Unlimited HP relawan, Scan QR Pairing ke Host LAN (tidak bisa aktifkan Host Mode)',
    output: 'Ikut Host sekolah',
    support: 'Lewat Host sekolah',
    badge: 'Tanpa biaya',
    waText: waMessageFor('Client Relawan (NONE)', 'gratis, HP relawan'),
  },
  {
    id: 'pmr',
    name: 'Mandiri / Kas PMR',
    tier: 'PMR',
    price: 'Rp50.000 – Rp75.000',
    priceNote: 'early bird Rp50.000',
    payment: '1x bayar per sekolah',
    access: 'Host Mode penuh + Offline/LAN selamanya + unlimited HP relawan',
    output: 'Footer kecil "Edisi Komunitas — MedicalPro", bukti transfer biasa',
    support: 'Grup komunitas',
    badge: 'Paling pas untuk PMR',
    waText: waMessageFor('Mandiri / Kas PMR (PMR)', 'Rp50.000 – Rp75.000'),
  },
  {
    id: 'school',
    name: 'Sekolah / Instansi',
    tier: 'SCHOOL',
    price: 'Rp199.000 – Rp250.000',
    priceNote: 'early bird Rp149.000',
    payment: '1x bayar per sekolah',
    access: 'Host Mode penuh + Offline/LAN selamanya + unlimited HP relawan',
    output: 'Bersih tanpa watermark, siap kop surat/logo resmi + invoice SPJ',
    support: 'Prioritas setup via WA',
    badge: 'Paling banyak dipilih',
    featured: true,
    waText: waMessageFor('Sekolah / Instansi (SCHOOL)', 'Rp199.000 – Rp250.000'),
  },
  {
    id: 'cloud',
    name: 'Add-on Cloud',
    tier: 'Opsional',
    price: 'Rp30.000 – Rp50.000 / bln',
    priceNote: 'atau Rp300.000 – Rp500.000 / thn',
    payment: 'Langganan bulanan / tahunan',
    access: 'Akses online dari luar WiFi sekolah, sync multi-perangkat, penyimpanan foto & backup online',
    output: 'Sesuai tier lisensi + invoice per tagihan',
    support: 'Prioritas via WA',
    badge: 'Bisa menyusul',
    waText: waMessageFor('Add-on Cloud (opsional)', 'Rp30.000 – Rp50.000/bulan'),
  },
]

export type Feature = { title: string; desc: string; icon: IconName }
export type IconName =
  | 'scan'
  | 'record'
  | 'box'
  | 'chart'
  | 'calendar'
  | 'team'
  | 'file'
  | 'wifi'
  | 'key'
  | 'shield'
  | 'cash'
  | 'phone'
  | 'copy'

export const FEATURES: Feature[] = [
  {
    icon: 'scan',
    title: 'Scan QR pasien',
    desc: 'Setiap siswa punya kartu QR. Relay: pindai kartu → data pasien langsung terbuka, tanpa mengetik nama.',
  },
  {
    icon: 'record',
    title: 'Rekam medis & tindak lanjut',
    desc: 'Keluhan, tindakan, obat, foto dokumentasi, sampai tanda tindak lanjut dan observasi lanjutan.',
  },
  {
    icon: 'box',
    title: 'Inventaris dengan satuan cerdas',
    desc: 'Stok obat & alat otomatis dikonversi (1,6 L bukan 1600 ml), ada peringatan kadaluarsa dan stok minimum.',
  },
  {
    icon: 'chart',
    title: 'Statistik lengkap',
    desc: 'Rentang tanggal bebas, total kunjungan, siswa dilayani, durasi rata-rata, sampai tanda vital dan tindak lanjut.',
  },
  {
    icon: 'calendar',
    title: 'Jadwal piket & pengingat',
    desc: 'Jadwal relawan per hari, kalender kegiatan UKS, notifikasi pengingat di HP petugas.',
  },
  {
    icon: 'file',
    title: 'Laporan & SPJ siap cetak',
    desc: 'Export PDF/Excel dengan kop sekolah: rekap kunjungan, pemakaian obat, kas, dan bukti SPJ.',
  },
  {
    icon: 'cash',
    title: 'Kas & RAB UKS',
    desc: 'Catat pemasukan/pengeluaran kas UKS dan rencana anggaran, langsung jadi bahan laporan.',
  },
  {
    icon: 'wifi',
    title: 'Host + banyak HP relawan',
    desc: 'Satu laptop jadi Host lewat WiFi/LAN sekolah. HP relawan tinggal scan QR pairing, tanpa internet.',
  },
  {
    icon: 'phone',
    title: 'Android tanpa install ulang',
    desc: 'Satu APK universal (32 & 64-bit) untuk semua HP. Update langsung di atas versi lama, data aman.',
  },
  {
    icon: 'key',
    title: 'Lisensi terikat nama sekolah',
    desc: 'Kode lisensi resmi memakai nama sekolahmu, bukan nomor perangkat. Laptop UKS rusak atau dipasang ulang, lisensi tetap sah.',
  },
  {
    icon: 'shield',
    title: 'Local-first & offline penuh',
    desc: 'Semua data tersimpan di perangkat sekolah. Tanpa langganan wajib, tanpa kuota, tanpa server bulanan.',
  },
  {
    icon: 'team',
    title: 'Data relawan & sanksi',
    desc: 'Profil relawan, rekap kehadiran piket, dan pencatatan pelanggaran/tindakan disiplin yang rapi.',
  },
]

export const NOTES: string[] = [
  'Lisensi Offline/LAN memakai kode lisensi resmi yang terikat ke nama sekolah (bukan nomor perangkat), sehingga aman jika laptop UKS rusak atau dipasang ulang.',
  'Promo early bird berlaku untuk 5–10 sekolah pertama.',
  'Cloud/Online bisa diaktifkan belakangan dari mode Offline, dan jika berhenti berlangganan data tetap bisa di-export/backup kembali ke mode Offline.',
]

export const FAQ: { q: string; a: string }[] = [
  {
    q: 'Apakah benar-benar bisa dipakai tanpa internet?',
    a: 'Ya. Laptop UKS menjadi Host lewat WiFi/LAN sekolah (tanpa kuota), HP relawan terhubung dengan scan QR pairing. Semua data tersimpan di perangkat sekolah, jadi UKS tetap jalan walau internet mati.',
  },
  {
    q: 'Bagaimana kalau laptop UKS rusak atau di-install ulang?',
    a: 'Lisensi terikat pada nama sekolah, bukan perangkatnya. Pasang ulang aplikasi, tempel kembali kode lisensi, lalu pulihkan cadangan data. Tidak perlu beli lisensi baru.',
  },
  {
    q: 'Berapa HP relawan yang bisa dipakai?',
    a: 'Unlimited. Semua paket berlisensi (PMR & Sekolah) memberi jumlah HP relawan tanpa batas dalam satu jaringan sekolah. HP relawan sendiri gratis (paket Client NONE).',
  },
  {
    q: 'Apa bedanya paket PMR dan Sekolah?',
    a: 'Fitur sama lengkap. Bedanya di output laporan: paket PMR menampilkan footer kecil “Edisi Komunitas — MedicalPro” dengan bukti transfer biasa, sedangkan paket Sekolah bersih tanpa watermark, siap kop surat/logo resmi plus invoice SPJ dan setup prioritas.',
  },
  {
    q: 'Apakah harus langsung berlangganan cloud?',
    a: 'Tidak. Cloud hanya add-on opsional. Mulai dari offline/LAN dulu; kapan pun butuh akses dari luar sekolah, cloud bisa diaktifkan. Kalau berhenti, data tetap bisa di-export/backup dan dipakai kembali offline.',
  },
  {
    q: 'Bagaimana cara membeli dan aktivasi?',
    a: 'Klik tombol WhatsApp, kirim detail sekolah. Kami terbitkan kode lisensi yang terikat ke nama sekolah, kamu tempel di Pengaturan → Aktivasi Lisensi. Selesai — tanpa install ulang aplikasi.',
  },
]

export const STATS: { value: string; label: string }[] = [
  { value: '100%', label: 'Bisa jalan tanpa internet' },
  { value: '∞', label: 'HP relawan per sekolah' },
  { value: '1 APK', label: 'Universal 32 & 64-bit' },
  { value: '0', label: 'Biaya bulanan (mode offline)' },
]
