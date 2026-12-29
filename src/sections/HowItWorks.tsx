import { Icon } from '../components/Icon'

const STEPS = [
  {
    n: '01',
    title: 'Satu laptop jadi Host UKS',
    body: 'Instal aplikasi di laptop UKS, aktifkan Host Mode. Database tersimpan di laptop sekolah — tetap jalan walau internet mati.',
  },
  {
    n: '02',
    title: 'HP relawan tinggal pairing',
    body: 'Relawan membuka MedicalPro di HP, pindai QR pairing dari laptop, langsung tersambung lewat WiFi/LAN sekolah. Unlimited jumlah HP.',
  },
  {
    n: '03',
    title: 'Aktivasi kode lisensi',
    body: 'Kode lisensi Ed25519 terikat ke nama sekolah, bukan device ID. Laptop rusak atau install ulang? Pakai kode yang sama.',
  },
] as const

export function HowItWorks() {
  return (
    <section className="section" id="cara-pakai">
      <div className="wrap">
        <header className="section-head">
          <span className="eyebrow">Cara kerja</span>
          <h2>Tiga langkah, siap dipakai hari itu juga</h2>
        </header>
        <div className="grid-3 steps">
          {STEPS.map((s) => (
            <article className="card step" key={s.n}>
              <span className="step-n">{s.n}</span>
              <h3>{s.title}</h3>
              <p>{s.body}</p>
            </article>
          ))}
        </div>
        <div className="callout">
          <span className="callout-icon">
            <Icon name="key" />
          </span>
          <div>
            <strong>Kenapa lisensi terikat nama sekolah?</strong>
            <p>
              Kode ditandatangani secara digital (Ed25519) dan berisi nama sekolahmu. Jadi tidak akan hangus saat
              laptop UKS diganti, di-service, atau aplikasi di-install ulang — cukup tempel kode lisensi lagi dan
              pulihkan backup.
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
