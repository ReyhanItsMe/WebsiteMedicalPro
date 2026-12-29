import { Icon } from '../components/Icon'

const STEPS = [
  {
    n: '01',
    title: 'Satu laptop jadi Host UKS',
    body: 'Instal aplikasi di laptop UKS, lalu nyalakan mode Akun Pusat. Data sekolah tersimpan di laptop itu — tetap jalan walau internet mati.',
  },
  {
    n: '02',
    title: 'HP relawan tinggal pairing',
    body: 'Relawan membuka MedicalPro di HP, pindai QR pairing dari laptop, langsung tersambung lewat WiFi/LAN sekolah. Unlimited jumlah HP.',
  },
  {
    n: '03',
    title: 'Aktivasi kode lisensi',
    body: 'Kode lisensi resmi terikat ke nama sekolah, bukan ke perangkat. Laptop rusak atau install ulang? Pakai kode yang sama.',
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
              Kode lisensi resmi berisi nama sekolahmu, jadi tidak akan hangus saat laptop UKS diganti, di-service,
              atau aplikasi dipasang ulang — cukup tempel kode lisensi lagi dan pulihkan cadangan datanya.
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
