import type { ReactElement } from 'react'

// "Tangkapan layar" aplikasi MedicalPro yang dirender langsung dengan HTML/CSS
// (bukan gambar), jadi tetap tajam di semua ukuran layar dan tidak butuh aset eksternal.

type Screen = 'dashboard' | 'scan' | 'inventory' | 'stats'

const BAR_HEIGHTS = [38, 62, 45, 80, 56, 92, 64, 48, 74, 58, 86, 52]

function TopBar({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="mk-top">
      <img src="/logo.png" alt="" className="mk-logo" />
      <div className="mk-top-text">
        <strong>{title}</strong>
        <span>{sub}</span>
      </div>
      <span className="mk-dot" />
    </div>
  )
}

function ScreenDashboard() {
  return (
    <>
      <TopBar title="UKS Hari Ini" sub="Host • LAN sekolah" />
      <div className="mk-kpi-row">
        <div className="mk-kpi">
          <span className="mk-kpi-num">12</span>
          <span className="mk-kpi-lbl">Kunjungan</span>
        </div>
        <div className="mk-kpi">
          <span className="mk-kpi-num">3</span>
          <span className="mk-kpi-lbl">Observasi</span>
        </div>
        <div className="mk-kpi mk-kpi-warn">
          <span className="mk-kpi-num">2</span>
          <span className="mk-kpi-lbl">Stok kritis</span>
        </div>
      </div>
      <div className="mk-card">
        <div className="mk-card-head">
          <strong>Kunjungan terakhir</strong>
          <span className="mk-chip">Semua</span>
        </div>
        {[
          ['Aulia R.', 'XI IPA 2', '07:24', 'Pusing'],
          ['Bagas P.', 'X IPS 1', '07:41', 'Luka ringan'],
          ['Nadia S.', 'XII IPA 3', '08:05', 'Demam'],
        ].map(([name, cls, time, note]) => (
          <div className="mk-row" key={name}>
            <span className="mk-avatar">{name.slice(0, 1)}</span>
            <div className="mk-row-text">
              <strong>{name}</strong>
              <span>
                {cls} • {note}
              </span>
            </div>
            <span className="mk-time">{time}</span>
          </div>
        ))}
      </div>
      <div className="mk-card mk-duty">
        <div className="mk-card-head">
          <strong>Piket hari ini</strong>
          <span className="mk-chip">3 relawan</span>
        </div>
        <div className="mk-tags">
          <span className="mk-tag">Rani</span>
          <span className="mk-tag">Dio</span>
          <span className="mk-tag">Sari</span>
        </div>
      </div>
      <div className="mk-card mk-trend">
        <div className="mk-card-head">
          <strong>Tren 12 hari</strong>
          <span className="mk-muted">kunjungan</span>
        </div>
        <div className="mk-spark">
          {BAR_HEIGHTS.map((h, i) => (
            <span key={i} style={{ height: `${h}%` }} />
          ))}
        </div>
      </div>
    </>
  )
}

function ScreenScan() {
  return (
    <>
      <TopBar title="Pindai Kartu" sub="Mode: scan pasien" />
      <div className="mk-scan">
        <div className="mk-scan-frame">
          <span className="mk-corner mk-corner-tl" />
          <span className="mk-corner mk-corner-tr" />
          <span className="mk-corner mk-corner-bl" />
          <span className="mk-corner mk-corner-br" />
          <div className="mk-scan-beam" />
        </div>
        <span className="mk-scan-hint">Arahkan ke kartu QR siswa</span>
      </div>
      <div className="mk-card mk-found">
        <span className="mk-avatar mk-avatar-ok">A</span>
        <div className="mk-row-text">
          <strong>Aulia Rahmawati</strong>
          <span>XI IPA 2 • Kartu 2024-0193</span>
        </div>
        <span className="mk-chip mk-chip-ok">Cocok</span>
      </div>
      <div className="mk-tags">
        <span className="mk-tag">Alergi: debu</span>
        <span className="mk-tag">Riwayat: 4x</span>
      </div>
    </>
  )
}

function ScreenInventory() {
  return (
    <>
      <TopBar title="Inventaris" sub="Obat &amp; alat UKS" />
      <div className="mk-seg">
        <span className="mk-seg-on">Semua</span>
        <span>Obat</span>
        <span>Alat</span>
      </div>
      {[
        ['Povidone iodine', '1,6 L', 'ok'],
        ['Kasa steril', '24 pcs', 'ok'],
        ['Paracetamol 500mg', '86 tablet', 'warn'],
        ['Oralit', '12 sachet', 'warn'],
      ].map(([name, qty, state]) => (
        <div className="mk-row mk-row-item" key={name}>
          <div className="mk-row-text">
            <strong>{name}</strong>
            <span className={state === 'warn' ? 'mk-warn-text' : ''}>
              {state === 'warn' ? 'Di bawah stok minimum' : 'Stok aman'}
            </span>
          </div>
          <span className="mk-qty">{qty}</span>
        </div>
      ))}
      <div className="mk-card mk-unit-note">
        <strong>Satuan otomatis</strong>
        <span>1.600 ml ditampilkan sebagai 1,6 L</span>
      </div>
    </>
  )
}

function ScreenStats() {
  return (
    <>
      <TopBar title="Statistik" sub="Semua kasus tercatat" />
      <div className="mk-card">
        <div className="mk-card-head">
          <strong>Kasus terbanyak</strong>
          <span className="mk-muted">bulan ini</span>
        </div>
        {[
          ['Pusing / pusing biasa', 78],
          ['Luka ringan', 61],
          ['Demam', 44],
          ['Maag', 29],
        ].map(([label, pct]) => (
          <div className="mk-bar-row" key={String(label)}>
            <span className="mk-bar-label">{label}</span>
            <span className="mk-bar-track">
              <span className="mk-bar-fill" style={{ width: `${pct}%` }} />
            </span>
          </div>
        ))}
      </div>
      <div className="mk-chip-row">
        <span className="mk-chip mk-chip-on">Semua</span>
        <span className="mk-chip">Ringan</span>
        <span className="mk-chip">Sedang</span>
        <span className="mk-chip">Rujuk</span>
      </div>
      <div className="mk-card mk-export">
        <strong>Export SPJ</strong>
        <div className="mk-export-btns">
          <span>PDF</span>
          <span>Excel</span>
        </div>
      </div>
    </>
  )
}

const SCREENS: Record<Screen, () => ReactElement> = {
  dashboard: ScreenDashboard,
  scan: ScreenScan,
  inventory: ScreenInventory,
  stats: ScreenStats,
}

export function PhoneMockup({ screen, label }: { screen: Screen; label: string }) {
  const ScreenBody = SCREENS[screen]
  return (
    <figure className="phone-wrap">
      <div className="phone">
        <div className="phone-notch" />
        <div className="phone-screen">
          <ScreenBody />
        </div>
      </div>
      <figcaption>{label}</figcaption>
    </figure>
  )
}
