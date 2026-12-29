import { ScreenshotPhone, SHOTS } from '../components/ScreenshotPhone'

export function Screens() {
  return (
    <section className="section section-alt" id="tangkapan">
      <div className="wrap">
        <header className="section-head">
          <span className="eyebrow">Tampilan asli aplikasi</span>
          <h2>Beginilah MedicalPro di HP relawan</h2>
          <p>
            Tangkapan layar langsung dari aplikasi versi terbaru — bukan gambar ilustrasi. Geser untuk melihat
            statistik, inventaris, presensi relawan, kas &amp; RAB, sampai form catat pasien.
          </p>
        </header>
        <div className="shots">
          {SHOTS.map((s) => (
            <ScreenshotPhone key={s.file} file={s.file} label={s.label} alt={s.alt} />
          ))}
        </div>
        <p className="shots-note">
          Mau lihat alur lengkapnya (scan QR pasien, ekspor PDF/Excel)? Minta lewat WhatsApp — kami kirim video
          singkat penggunaan di HP asli.
        </p>
      </div>
    </section>
  )
}
