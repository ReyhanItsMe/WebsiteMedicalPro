import type { ReactNode } from 'react'
import { waLink, WA_GENERAL } from '../lib/wa'

/**
 * Halaman legal publik: /terms (Ketentuan Layanan) dan /privacy (Kebijakan Privasi).
 * Ditautkan dari footer situs dan dari checkbox persetujuan di aplikasi (layar masuk).
 * Konten draf kerja — tinjau ahli hukum sebelum dipakai komersial (UU 27/2022 PDP).
 */

const UPDATED = '31 Desember 2026'

function LegalLayout({ title, kicker, children }: { title: string; kicker: string; children: ReactNode }) {
  return (
    <main className="wrap wrap-narrow" style={{ padding: '48px 20px 80px' }}>
      <p style={{ color: 'var(--muted, #6b7280)', fontWeight: 600, fontSize: 13, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
        {kicker}
      </p>
      <h1 style={{ fontSize: 'clamp(28px, 5vw, 40px)', margin: '8px 0 6px', lineHeight: 1.15 }}>{title}</h1>
      <p style={{ color: 'var(--muted, #6b7280)', fontSize: 14 }}>
        Terakhir diperbarui: {UPDATED} · MedicalPro — Prixma Studio
      </p>
      <div className="legal-body" style={{ marginTop: 28, display: 'grid', gap: 22, fontSize: 15.5, lineHeight: 1.75 }}>
        {children}
      </div>
      <p style={{ marginTop: 40, fontSize: 14, color: 'var(--muted, #6b7280)' }}>
        Ada pertanyaan? Hubungi kami di{' '}
        <a href={waLink(WA_GENERAL)} target="_blank" rel="noreferrer" style={{ fontWeight: 600 }}>
          WhatsApp dukungan
        </a>{' '}
        atau kembali ke{' '}
        <a href="/" style={{ fontWeight: 600 }}>
          halaman utama
        </a>
        .
      </p>
    </main>
  )
}

function H({ children }: { children: ReactNode }) {
  return <h2 style={{ fontSize: 21, margin: '8px 0 0' }}>{children}</h2>
}

function L({ children }: { children: ReactNode }) {
  return <ul style={{ margin: '6px 0 0', paddingLeft: 22, display: 'grid', gap: 6 }}>{children}</ul>
}

export function PrivacyPage() {
  return (
    <LegalLayout kicker="Kebijakan Privasi" title="Bagaimana MedicalPro menjaga data UKS sekolah Anda">
      <p>
        MedicalPro adalah sistem manajemen UKS untuk sekolah. Karena di dalamnya ada catatan kesehatan
        murid (termasuk <strong>data anak dan data kesehatan</strong> — kategori yang paling dilindungi
        menurut UU No. 27/2022 tentang PDP), kami merancangnya dengan prinsip: <strong>data tetap milik
        dan berada di sekolah</strong>, dan cloud hanya opsional.
      </p>

      <H>1. Siapa mengolah data</H>
      <p>
        <strong>Sekolah adalah Pengendali Data</strong> — pemilik dan penanggung jawab data murid UKS-nya.
        <strong> Prixma Studio (kami) adalah Pemroses</strong> yang hanya memproses untuk menjalankan
        layanan: aplikasi, penyimpanan cloud (opsional), dan dukungan teknis. Kami tidak menjual data dan
        tidak memakainya untuk iklan.
      </p>

      <H>2. Data yang diproses</H>
      <L>
        <li>Catatan layanan UKS: keluhan, tindakan pertolongan pertama, tanda vital, pemulangan/rujukan, alergi/riwayat penyakit (bila sekolah mencatatnya).</li>
        <li>Data umum: nama, kelas, QR identitas, kontak darurat & WhatsApp orang tua/wali, foto profil (opsional, maks 1 MB).</li>
        <li>Data perangkat: nama perangkat, platform, versi aplikasi, log aktivitas, metadata sinkronisasi.</li>
        <li>Tidak ada pelacak iklan / analitik pihak ketiga di aplikasi.</li>
      </L>

      <H>3. Di mana data disimpan</H>
      <L>
        <li><strong>Utama — di perangkat sekolah.</strong> Database lokal di Akun Pusat (mode Lokal/LAN). Sekolah bisa bekerja sepenuhnya offline tanpa cloud.</li>
        <li><strong>Opsional — Cloud.</strong> Hanya bila sekolah mengaktifkan Lisensi Cloud: replika tersimpan di Supabase, setiap baris terikat sekolahnya, dan diisolasi dengan <strong>Row Level Security yang teruji</strong> (sekolah A tidak dapat membaca/menulis data sekolah B).</li>
        <li>Backup ZIP dibuat hanya atas tindakan pengguna; simpan di lokasi yang aman.</li>
      </L>

      <H>4. Keamanan</H>
      <L>
        <li>APK Android ditandatangani; pembaruan hanya diperiksa dari sumber resmi kami.</li>
        <li>Koneksi cloud terenkripsi (HTTPS); hak akses ditegakkan di server, bukan hanya di tampilan.</li>
        <li>QR pairing sekali pakai, ber masa berlaku, dan perangkat bisa dicabut oleh Host.</li>
        <li>Percobaan tebak kode lisensi dibatasi; login LAN dibatasi percobaan per IP.</li>
        <li>Rincian lengkap: dokumen <em>Status Keamanan MedicalPro</em> di repo sumber terbuka kami.</li>
      </L>

      <H>5. Berapa lama data disimpan</H>
      <p>
        Selama langganan aktif dan sekolah masih membutuhkannya. Saat berhenti: data lokal tetap milik
        sekolah; replika cloud dihapus atas permintaan sekolah atau setelah masa retensi teknis berakhir.
      </p>

      <H>6. Hak orang tua/wali murid</H>
      <p>
        Melalui sekolah, orang tua/wali dapat meminta <strong>akses, perbaikan, penghapusan, henti
        pemrosesan, atau penarikan persetujuan</strong> atas data anaknya. Sekolah menjawabnya langsung di
        aplikasi; kami membantu sekolah maksimal 3 hari kerja.
      </p>

      <H>7. Data anak & persetujuan orang tua</H>
      <p>
        Pemrosesan data murid dilakukan dengan persetujuan orang tua/wali yang dikumpulkan oleh sekolah,
        dan sebatas keperluan layanan UKS. Template persetujuan disediakan MedicalPro untuk dipakai sekolah.
      </p>

      <H>8. Pihak ketiga</H>
      <p>
        Supabase (database, autentikasi, penyimpanan) dan GitHub (pendistribusian rilis). Tidak ada
        pemroses lain. Kebijakan ini adalah draf kerja yang akan ditinjau ahli hukum sebelum dipakai
        komersial penuh.
      </p>

      <H>9. Kebocoran data</H>
      <p>
        Prosedur resmi kami: pemberitahuan ke sekolah terdampak <strong>maksimal 3×24 jam</strong> sejak
        insiden diketahui, disertai lingkup data, langkah penanganan, dan mitigasi.
      </p>
    </LegalLayout>
  )
}

export function TermsPage() {
  return (
    <LegalLayout kicker="Ketentuan Layanan" title="Ketentuan Penggunaan MedicalPro">
      <p>
        Dengan mengunduh, mengaktifkan, atau memakai MedicalPro, sekolah/pengguna menyetujui ketentuan
        berikut. Ketentuan ini draf kerja dan akan disempurnakan (termasuk peninjauan hukum) seiring
        perkembangan layanan.
      </p>

      <H>1. Layanan</H>
      <p>
        MedicalPro menyediakan pencatatan administrasi UKS: kunjungan pasien, stok obat/alat, jadwal &
        presensi relawan PMR, kas & RAB, laporan, surat, dan fitur pendukung lain — dalam mode Lokal,
        jaringan LAN, dan Cloud (opsional berlangganan).
      </p>

      <H>2. Lisensi & langganan</H>
      <L>
        <li>Lisensi per sekolah; satu Akun Pusat (Host) berlisensi, perangkat relawan (Client) gratis menumpang Host.</li>
        <li>Lisensi offline aktif per perangkat; pemindahan perangkat mengikuti mekanisme yang disediakan aplikasi/admin.</li>
        <li>Lisensi Cloud berlangganan ber masa aktif + masa tenggang; setelah berakhir, aplikasi kembali ke mode Lokal/LAN dan data lokal tetap milik sekolah.</li>
        <li>Kode lisensi & kredensial Akun Pusat adalah tanggung jawab sekolah — jangan dibagikan.</li>
      </L>

      <H>3. Akun, perangkat & keamanan</H>
      <L>
        <li>Sekolah mengelola perangkat yang bergabung (QR pairing sekali pakai, dapat dicabut kapan saja).</li>
        <li>Percobaan masuk yang berlebihan akan dibatasi otomatis demi keamanan.</li>
        <li>Perangkat yang hilang: segera cabut aksesnya dari daftar perangkat di Cloud/Host.</li>
      </L>

      <H>4. Kewajiban sekolah</H>
      <L>
        <li>Memperoleh persetujuan orang tua/wali untuk pencatatan data kesehatan murid.</li>
        <li>Mengelola akses petugas UKS/relawan dan memakai aplikasi sesuai peraturan sekolah.</li>
        <li>Melakukan backup berkala lewat fitur Cadangan & Pemulihan yang tersedia.</li>
      </L>

      <H>5. Penggunaan yang dilarang</H>
      <L>
        <li>Merekayasa balik, menerjemahkan, atau membuat turunan dari aplikasi di luar izin lisensi.</li>
        <li>Menyalahgunakan layanan (mencoba mengakses data sekolah lain, mengganggu server, memalsukan kode lisensi).</li>
        <li>Memakai aplikasi untuk keperluan medis di luar pertolongan pertama/administrasi UKS — MedicalPro bukan alat diagnosis.</li>
      </L>

      <H>6. Dukungan & pembaruan</H>
      <p>
        Pembaruan diperiksa dari sumber resmi kami (GitHub Releases) dan ditandatangani. Dukungan teknis
        via WhatsApp pada jam kerja. Perubahan fitur penting diumumkan lewat catatan rilis.
      </p>

      <H>7. Data & privasi</H>
      <p>
        Pemrosesan data mengikuti <a href="/privacy" style={{ fontWeight: 600 }}>Kebijakan Privasi</a> kami,
        termasuk kewajiban pemberitahuan insiden maksimal 3×24 jam.
      </p>

      <H>8. Batas tanggung jawab</H>
      <p>
        Layanan disediakan "sebagaimana adanya". Sejauh diizinkan hukum, kami tidak bertanggung jawab atas
        kerugian tidak langsung. Total tanggung jawab kami dibatasi maksimal sebesar nilai langganan yang
        dibayar 12 bulan terakhir.
      </p>

      <H>9. Pengakhiran</H>
      <p>
        Sekolah dapat berhenti memakai layanan kapan saja (data lokal tetap miliknya). Kami dapat
        menghentikan layanan atas pelanggaran ketentuan ini, dengan pemberitahuan bila memungkinkan.
      </p>

      <H>10. Hukum yang berlaku</H>
      <p>
        Ketentuan ini tunduk pada hukum Republik Indonesia, termasuk UU No. 27/2022 (PDP). Sengketa
        diupayakan diselesaikan musyawarah terlebih dahulu.
      </p>
    </LegalLayout>
  )
}
