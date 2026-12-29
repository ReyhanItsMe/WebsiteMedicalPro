// Tangkapan layar asli aplikasi MedicalPro (WebP terkompres, 520 px, tetap tajam)
// dipasang di dalam frame HP. Geser horizontal untuk melihat semuanya.

export type Shot = { file: string; label: string; alt: string }

export const SHOTS: Shot[] = [
  {
    file: '01-statistik.webp',
    label: 'Statistik lengkap',
    alt: 'Layar Statistik Lengkap MedicalPro: filter rentang tanggal, total kunjungan, siswa dilayani, durasi rata-rata',
  },
  {
    file: '02-inventaris.webp',
    label: 'Inventaris obat & alat',
    alt: 'Layar Inventaris MedicalPro: alat medis & oksigen, filter kategori, status stok, pencarian barang',
  },
  {
    file: '03-jaga-presensi.webp',
    label: 'Jaga & presensi relawan',
    alt: 'Layar Jaga & Presensi MedicalPro: scan presensi, jadwal harian relawan, tandai hari libur',
  },
  {
    file: '04-kas-rab.webp',
    label: 'Kas & RAB UKS',
    alt: 'Layar Kas & RAB MedicalPro: saldo kas, total pemasukan, pengeluaran, bukti transaksi',
  },
  {
    file: '05-master-kelas.webp',
    label: 'Master daftar kelas',
    alt: 'Layar Pengaturan MedicalPro: master daftar kelas X/XI/XII RPL dengan jumlah pasien',
  },
  {
    file: '06-catat-pasien.webp',
    label: 'Catat pasien & berobat',
    alt: 'Form Catat Pasien & Berobat MedicalPro dengan tanda vital SpO2, tekanan darah, nadi, suhu',
  },
  {
    file: '07-tambah-barang.webp',
    label: 'Tambah barang + foto',
    alt: 'Form Tambah Barang Baru MedicalPro: foto barang, kategori, satuan dasar, catatan konversi',
  },
]

export function ScreenshotPhone({
  file,
  label,
  alt,
}: {
  file: string
  label: string
  alt: string
}) {
  return (
    <figure className="phone-wrap">
      <div className="phone">
        <div className="phone-notch" aria-hidden="true" />
        <div className="phone-screen">
          <img
            src={`/screenshots/${file}`}
            alt={alt}
            width={520}
            height={1092}
            loading="eager"
            decoding="async"
          />
        </div>
      </div>
      <figcaption>{label}</figcaption>
    </figure>
  )
}
