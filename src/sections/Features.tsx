import { Icon } from '../components/Icon'
import { FEATURES } from '../data/content'

export function Features() {
  return (
    <section className="section" id="fitur">
      <div className="wrap">
        <header className="section-head">
          <span className="eyebrow">Yang kamu dapat</span>
          <h2>Semua kebutuhan UKS dalam satu aplikasi</h2>
          <p>
            Dirancang untuk kondisi nyata sekolah: relawan berganti tiap tahun, WiFi terbatas, laporan harus siap
            kapan pun ada pemeriksaan.
          </p>
        </header>
        <div className="grid-3">
          {FEATURES.map((f) => (
            <article className="card feature" key={f.title}>
              <span className="feature-icon">
                <Icon name={f.icon} />
              </span>
              <h3>{f.title}</h3>
              <p>{f.desc}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
