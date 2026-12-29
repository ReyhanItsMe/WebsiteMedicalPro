import { WhatsAppIcon } from '../components/Icon'
import { NOTES, PLANS } from '../data/content'
import { waLink } from '../lib/wa'

export function Pricing() {
  return (
    <section className="section section-alt" id="harga">
      <div className="wrap">
        <header className="section-head">
          <span className="eyebrow">Pricelist</span>
          <h2>Bayar sekali per sekolah, pakai selamanya</h2>
          <p>
            Semua paket berlisensi memberi Host Mode penuh, akses Offline/LAN selamanya, dan HP relawan tanpa batas.
            Harga sudah termasuk bantuan setup lewat WhatsApp.
          </p>
        </header>

        <div className="price-table-wrap">
          <table className="price-table">
            <thead>
              <tr>
                <th>Paket</th>
                <th>Harga</th>
                <th>Pembayaran</th>
                <th>Mode &amp; Akses</th>
                <th>Output Laporan &amp; SPJ</th>
                <th>Dukungan</th>
                <th aria-label="Ambil paket" />
              </tr>
            </thead>
            <tbody>
              {PLANS.map((p) => (
                <tr key={p.id} className={p.featured ? 'is-featured' : undefined}>
                  <th scope="row">
                    <span className="plan-name">{p.name}</span>
                    <span className="plan-tier">{p.tier}</span>
                    {p.badge ? <span className="plan-badge">{p.badge}</span> : null}
                  </th>
                  <td>
                    <strong className="plan-price">{p.price}</strong>
                    {p.priceNote ? <span className="plan-note">{p.priceNote}</span> : null}
                  </td>
                  <td>{p.payment}</td>
                  <td>{p.access}</td>
                  <td>{p.output}</td>
                  <td>{p.support}</td>
                  <td>
                    <div className="plan-cta">
                      <a
                        className="btn btn-wa btn-xs"
                        href={waLink(p.waText)}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Chat WhatsApp untuk paket ${p.name}`}
                      >
                        <WhatsAppIcon size={16} />
                        Chat
                      </a>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="price-cards">
          {PLANS.map((p) => (
            <article className={`card price-card${p.featured ? ' is-featured' : ''}`} key={p.id}>
              <div className="price-card-head">
                <div>
                  <h3>{p.name}</h3>
                  <span className="plan-tier">{p.tier}</span>
                </div>
                {p.badge ? <span className="plan-badge">{p.badge}</span> : null}
              </div>
              <p className="price-card-price">
                <strong>{p.price}</strong>
                {p.priceNote ? <span>{p.priceNote}</span> : null}
              </p>
              <dl>
                <dt>Pembayaran</dt>
                <dd>{p.payment}</dd>
                <dt>Mode &amp; akses</dt>
                <dd>{p.access}</dd>
                <dt>Output &amp; SPJ</dt>
                <dd>{p.output}</dd>
                <dt>Dukungan</dt>
                <dd>{p.support}</dd>
              </dl>
              <a className="btn btn-wa btn-block" href={waLink(p.waText)} target="_blank" rel="noreferrer">
                <WhatsAppIcon size={18} />
                Ambil paket ini
              </a>
            </article>
          ))}
        </div>

        <div className="notes">
          <h3>Catatan singkat</h3>
          <ul>
            {NOTES.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}
