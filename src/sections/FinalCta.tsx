import { WhatsAppIcon } from '../components/Icon'
import { WA_GENERAL, WA_NUMBER, waLink } from '../lib/wa'

export function FinalCta() {
  return (
    <section className="section" id="kontak">
      <div className="wrap">
        <div className="cta-card">
          <div>
            <h2>Siap rapikan UKS sekolahmu?</h2>
            <p>
              Kirim nama sekolah lewat WhatsApp, kami bantu pilih paket, terbitkan kode lisensi yang terikat ke nama
              sekolahmu, dan dampingi setup Host + HP relawan sampai jalan.
            </p>
            <ul className="cta-list">
              <li>Balasan cepat jam 07.00–21.00 WIB</li>
              <li>Bisa konsultasi dulu, tanpa harus langsung beli</li>
              <li>Early bird untuk 5–10 sekolah pertama</li>
            </ul>
          </div>
          <div className="cta-actions">
            <a className="btn btn-wa btn-lg" href={waLink(WA_GENERAL)} target="_blank" rel="noreferrer">
              <WhatsAppIcon size={22} />
              Chat WhatsApp sekarang
            </a>
            <span className="cta-number">+{WA_NUMBER}</span>
            <a className="btn btn-ghost btn-lg" href="#harga">
              Bandingkan paket
            </a>
          </div>
        </div>
      </div>
    </section>
  )
}

export function Footer() {
  return (
    <footer className="footer">
      <div className="wrap footer-inner">
        <div className="footer-brand">
          <img src="/logo.png" alt="Logo MedicalPro" />
          <div>
            <strong>MedicalPro</strong>
            <span>Sistem manajemen UKS sekolah — offline &amp; LAN</span>
          </div>
        </div>
        <nav className="footer-links" aria-label="Navigasi footer">
          <a href="#fitur">Fitur</a>
          <a href="#tangkapan">Tampilan</a>
          <a href="#harga">Harga</a>
          <a href="#faq">FAQ</a>
          <a href="/terms">Ketentuan</a>
          <a href="/privacy">Privasi</a>
          <a href={waLink(WA_GENERAL)} target="_blank" rel="noreferrer">
            WhatsApp
          </a>
        </nav>
        <p className="footer-copy">
          © {new Date().getFullYear()} MedicalPro. Data UKS tersimpan di perangkat sekolah. Dibuat di Bandung,
          Indonesia.
        </p>
      </div>
    </footer>
  )
}
