import { PhoneMockup } from '../components/PhoneMockup'

const SHOTS = [
  { screen: 'dashboard', label: 'Dasbor UKS hari ini' },
  { screen: 'scan', label: 'Scan kartu QR pasien' },
  { screen: 'inventory', label: 'Inventaris obat & alat' },
  { screen: 'stats', label: 'Statistik & export SPJ' },
] as const

export function Screens() {
  return (
    <section className="section section-alt" id="tangkapan">
      <div className="wrap">
        <header className="section-head">
          <span className="eyebrow">Tampilan aplikasi</span>
          <h2>Simpel dipakai saat jam istirahat</h2>
          <p>
            Tombol besar, alur singkat, dan tampilan yang tetap enak dibaca di HP relawan. Berikut beberapa layar
            utamanya (geser untuk melihat semuanya).
          </p>
        </header>
        <div className="shots">
          {SHOTS.map((s) => (
            <PhoneMockup key={s.screen} screen={s.screen} label={s.label} />
          ))}
        </div>
        <p className="shots-note">
          Ingin lihat lebih detail atau video singkat alurnya? Minta lewat WhatsApp — kami kirim rekaman penggunaan
          dari HP asli.
        </p>
      </div>
    </section>
  )
}
