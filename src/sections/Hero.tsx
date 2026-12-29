import { WhatsAppIcon } from '../components/Icon'
import { ScreenshotPhone, SHOTS } from '../components/ScreenshotPhone'
import { STATS } from '../data/content'
import { WA_GENERAL, waLink } from '../lib/wa'

export function Hero() {
  return (
    <section className="hero" id="atas">
      <div className="hero-glow" aria-hidden="true" />
      <div className="wrap hero-inner">
        <div className="hero-copy">
          <span className="pill">Offline &amp; LAN • tanpa kuota • local-first</span>
          <h1>
            UKS sekolah rapi, <span className="hl">walau internet mati</span>.
          </h1>
          <p className="lead">
            MedicalPro mencatat kunjungan siswa, stok obat, jadwal piket relawan, sampai laporan SPJ siap cetak —
            semuanya dari satu laptop UKS dan HP relawan di WiFi sekolah. Tanpa langganan wajib, tanpa server.
          </p>
          <div className="cta-row">
            <a className="btn btn-wa" href={waLink(WA_GENERAL)} target="_blank" rel="noreferrer">
              <WhatsAppIcon />
              Tanya &amp; ambil lisensi
            </a>
            <a className="btn btn-ghost" href="#harga">
              Lihat harga
            </a>
          </div>
          <ul className="hero-badges">
            <li>Lisensi terikat nama sekolah</li>
            <li>Unlimited HP relawan</li>
            <li>1 APK Android universal</li>
          </ul>
          <div className="stats-row">
            {STATS.map((s) => (
              <div className="stat" key={s.label}>
                <strong>{s.value}</strong>
                <span>{s.label}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="hero-visual">
          <ScreenshotPhone
            file={SHOTS[5].file}
            label="Catat pasien & berobat"
            alt={SHOTS[5].alt}
          />
          <div className="hero-float">
            <span className="dot-live" />
            Host aktif • 6 HP relawan tersambung
          </div>
        </div>
      </div>
    </section>
  )
}
