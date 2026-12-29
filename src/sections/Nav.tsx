import { WhatsAppIcon } from '../components/Icon'
import { WA_GENERAL, waLink } from '../lib/wa'

const LINKS = [
  { href: '#fitur', label: 'Fitur' },
  { href: '#tangkapan', label: 'Tampilan' },
  { href: '#cara-pakai', label: 'Cara pakai' },
  { href: '#harga', label: 'Harga' },
  { href: '#faq', label: 'FAQ' },
]

export function Nav() {
  return (
    <header className="nav">
      <div className="wrap nav-inner">
        <a className="brand" href="#atas">
          <img src="/logo.png" alt="Logo MedicalPro" />
          <span>
            Medical<strong>Pro</strong>
          </span>
        </a>
        <nav className="nav-links" aria-label="Navigasi utama">
          {LINKS.map((l) => (
            <a key={l.href} href={l.href}>
              {l.label}
            </a>
          ))}
        </nav>
        <a className="btn btn-wa btn-sm" href={waLink(WA_GENERAL)} target="_blank" rel="noreferrer">
          <WhatsAppIcon size={18} />
          Chat WhatsApp
        </a>
      </div>
    </header>
  )
}
