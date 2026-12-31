import { useCallback, useEffect, useRef, useState } from 'react'
import { Icon } from '../components/Icon'

/**
 * Halaman admin internal: `/addlicensepage`.
 *
 * Penerbitan kode lisensi offline sekolah (MEDPRO.…). Dulu alur ini manual lewat
 * GitHub Actions (workflow "Lisensi Sekolah"); kini ditandatangani langsung di
 * Vercel Serverless Functions dengan private key Ed25519 (`LICENSE_PRIVATE_KEY`).
 * Sesi admin, TOTP, dan batas idle dipakai bersama dengan `/addschoolpage`.
 */

type Phase = 'loading' | 'anonymous' | 'setup' | 'totp' | 'dashboard' | 'offline'

interface Issued {
  code: string
  license_id: string
  school: string
  tier: string
  issued_at: string
}

const IDLE_MS = 60 * 60 * 1000

async function api<T>(path: string, payload?: unknown): Promise<T> {
  const res = await fetch(`/api/${path}`, {
    method: payload === undefined ? 'GET' : 'POST',
    headers: { 'content-type': 'application/json' },
    credentials: 'same-origin',
    body: payload === undefined ? undefined : JSON.stringify(payload),
  })
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string } & Record<string, unknown>
  if (!res.ok || data.ok === false) {
    const err = new Error(data.error ?? 'Permintaan gagal') as Error & { status?: number }
    err.status = res.status
    throw err
  }
  return data as T
}

export function AddLicensePage() {
  const [phase, setPhase] = useState<Phase>('loading')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  // login
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  // TOTP
  const [otpauth, setOtpauth] = useState<string | null>(null)
  const [secret, setSecret] = useState<string | null>(null)
  const [code, setCode] = useState('')

  // form lisensi
  const [school, setSchool] = useState('')
  const [tier, setTier] = useState<'SCHOOL' | 'PMR'>('SCHOOL')
  const [licenseId, setLicenseId] = useState('')
  const [issuedAt, setIssuedAt] = useState(() => new Date().toISOString().slice(0, 10))
  const [confirmPassword, setConfirmPassword] = useState('')
  const [result, setResult] = useState<Issued | null>(null)
  const [warning, setWarning] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const idleRef = useRef<number | undefined>(undefined)

  const copyCode = async () => {
    if (!result?.code) return
    try {
      await navigator.clipboard.writeText(result.code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2500)
    } catch {
      setError('Penyalinan otomatis diblokir peramban. Pilih teks kode lalu salin manual.')
    }
  }

  const logout = useCallback(async (why?: string) => {
    try {
      await api('logout', {})
    } catch {
      /* diabaikan */
    }
    setPhase('anonymous')
    setPassword('')
    setCode('')
    setConfirmPassword('')
    setResult(null)
    setNotice(why ?? null)
  }, [])

  const armIdle = useCallback(() => {
    window.clearTimeout(idleRef.current)
    idleRef.current = window.setTimeout(() => void logout('Sesi berakhir karena 1 jam tidak ada aktivitas.'), IDLE_MS)
  }, [logout])

  useEffect(() => {
    if (phase >= 'setup' && phase !== 'offline' && phase !== 'loading' && phase !== 'anonymous') armIdle()
    return () => window.clearTimeout(idleRef.current)
  }, [phase, armIdle])

  useEffect(() => {
    api<{ state: Phase }>('status')
      .then((d) => setPhase(d.state === 'anonymous' ? 'anonymous' : d.state))
      .catch(() => setPhase('offline'))
  }, [])

  const handleAuthError = (err: unknown) => {
    const e = err as Error & { status?: number }
    if (e.status === 401) {
      setPhase('anonymous')
      setPassword('')
      setCode('')
      setConfirmPassword('')
      setResult(null)
      setNotice('Sesi berakhir. Silakan masuk ulang.')
      return
    }
    setError(e.message)
  }

  const submitLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const r = await api<{ next: string }>('login', { email, password })
      setPassword('')
      setPhase(r.next === 'setup' ? 'setup' : 'totp')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const startSetup = async () => {
    setBusy(true)
    setError(null)
    try {
      const r = await api<{ secret: string; otpauth: string }>('totp-setup', { action: 'start' })
      setSecret(r.secret)
      setOtpauth(r.otpauth)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const submitTotp = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await api('totp-setup', { action: 'confirm', code, secret: secret ?? '' })
      setCode('')
      setSecret(null)
      setOtpauth(null)
      setPhase('dashboard')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const submitIssue = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setResult(null)
    setWarning(null)
    try {
      const r = await api<{ result: Issued; warning?: string | null }>('license', {
        school,
        tier,
        license_id: licenseId,
        issued_at: issuedAt,
        password: confirmPassword,
      })
      setResult(r.result)
      setWarning(r.warning ?? null)
      setCopied(false)
      setConfirmPassword('')
    } catch (err) {
      handleAuthError(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="admin">
      <header className="admin__bar">
        <div className="admin__brand">
          <img src="/logo.png" alt="" width={28} height={28} />
          <span>MedicalPro · Lisensi</span>
        </div>
        {phase === 'dashboard' && (
          <button type="button" className="admin__ghost" onClick={() => void logout()}>
            Keluar
          </button>
        )}
      </header>

      <main className="admin__wrap">
        {phase === 'loading' && <p className="admin__muted">Memeriksa sesi…</p>}

        {phase === 'offline' && (
          <section className="admin__card">
            <h1>Server admin belum siap</h1>
            <p className="admin__muted">
              Halaman ini memerlukan pengaturan server (Vercel Environment Variables). Periksa <code>SESSION_SECRET</code>,{' '}
              <code>ADMIN_EMAIL</code>, <code>ADMIN_PASSWORD_HASH</code>, dan <code>LICENSE_PRIVATE_KEY</code>.
            </p>
          </section>
        )}

        {phase === 'anonymous' && (
          <section className="admin__card">
            <h1>Masuk admin</h1>
            <p className="admin__muted">Halaman internal penerbitan kode lisensi sekolah (khusus admin).</p>
            {notice && <p className="admin__notice">{notice}</p>}
            <form onSubmit={submitLogin} className="admin__form">
              <label>
                Email admin
                <input
                  type="email"
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </label>
              <label>
                Password admin
                <input
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </label>
              <button type="submit" className="admin__primary" disabled={busy}>
                {busy ? 'Memeriksa…' : 'Masuk'}
              </button>
            </form>
            {error && <p className="admin__error">{error}</p>}
          </section>
        )}

        {phase === 'setup' && (
          <section className="admin__card">
            <h1>Siapkan Authenticator</h1>
            <p className="admin__muted">
              Login pertama wajib mengaktifkan TOTP. Buka Google Authenticator / Microsoft Authenticator / Authy, lalu
              tambahkan akun dengan kunci di bawah (atau tempel tautan otpauth).
            </p>
            {!secret ? (
              <button type="button" className="admin__primary" onClick={() => void startSetup()} disabled={busy}>
                {busy ? 'Menyiapkan…' : 'Buat kunci TOTP'}
              </button>
            ) : (
              <>
                <dl className="admin__kv">
                  <dt>Kunci manual</dt>
                  <dd>
                    <code className="admin__secret">{secret}</code>
                  </dd>
                  <dt>Tautan otpauth</dt>
                  <dd>
                    <code className="admin__scroll">{otpauth}</code>
                  </dd>
                </dl>
                <form onSubmit={submitTotp} className="admin__form">
                  <label>
                    Kode 6 digit dari aplikasi
                    <input
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={6}
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      required
                    />
                  </label>
                  <button type="submit" className="admin__primary" disabled={busy}>
                    {busy ? 'Memverifikasi…' : 'Aktifkan & Masuk'}
                  </button>
                </form>
              </>
            )}
            {error && <p className="admin__error">{error}</p>}
          </section>
        )}

        {phase === 'totp' && (
          <section className="admin__card">
            <h1>Kode Authenticator</h1>
            <form onSubmit={submitTotp} className="admin__form">
              <label>
                Kode 6 digit
                <input
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={6}
                  autoFocus
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  required
                />
              </label>
              <button type="submit" className="admin__primary" disabled={busy}>
                {busy ? 'Memverifikasi…' : 'Masuk'}
              </button>
            </form>
            {error && <p className="admin__error">{error}</p>}
          </section>
        )}

        {phase === 'dashboard' && (
          <>
            <section className="admin__card">
              <h1>Terbitkan Kode Lisensi Sekolah</h1>
              <p className="admin__muted">
                Kode lisensi mengikat satu nama sekolah secara permanen: nama yang sama wajib dipakai saat verifikasi Cloud,
                dan lisensi ini juga yang dipakai untuk semua perpanjangan. Tanggal terbit boleh diubah bila perlu; ID
                dibiarkan kosong untuk memakai <code>medpro-&lt;slug-sekolah&gt;-&lt;tanggal&gt;</code>.
              </p>
              <form onSubmit={submitIssue} className="admin__form">
                <label>
                  Nama sekolah / instansi (persis seperti di aplikasi)
                  <input
                    type="text"
                    value={school}
                    onChange={(e) => setSchool(e.target.value)}
                    placeholder="SMA Negeri 1 Bandung"
                    minLength={4}
                    maxLength={120}
                    required
                  />
                </label>
                <label>
                  Tier lisensi
                  <select value={tier} onChange={(e) => setTier(e.target.value === 'PMR' ? 'PMR' : 'SCHOOL')}>
                    <option value="SCHOOL">SCHOOL — Sekolah/instansi (ekspor tanpa label komunitas)</option>
                    <option value="PMR">PMR — Edisi Komunitas</option>
                  </select>
                </label>
                <label>
                  ID lisensi (opsional)
                  <input
                    type="text"
                    value={licenseId}
                    onChange={(e) => setLicenseId(e.target.value)}
                    placeholder="medpro-sman1-bandung-20261230"
                    maxLength={80}
                  />
                </label>
                <label>
                  Tanggal terbit
                  <input type="date" value={issuedAt} onChange={(e) => setIssuedAt(e.target.value)} required />
                </label>
                <label>
                  Konfirmasi password admin
                  <input
                    type="password"
                    autoComplete="current-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                  />
                </label>
                <button type="submit" className="admin__primary" disabled={busy || school.trim().length < 4}>
                  {busy ? 'Menandatangani…' : 'Terbitkan Kode Lisensi'}
                </button>
              </form>
              {error && <p className="admin__error">{error}</p>}
            </section>

            {result && (
              <section className="result-card" aria-label="Kode lisensi terbit">
                <header className="result-card__head">
                  <div className="result-card__brand">
                    <img src="/logo.png" alt="" width={26} height={26} />
                    <span>MedicalPro · Lisensi Sekolah</span>
                  </div>
                  <span className="result-card__status">
                    <Icon name="shield" size={15} /> Terbit · {result.tier === 'PMR' ? 'Edisi Komunitas' : 'Sekolah'}
                  </span>
                </header>

                <h2 className="result-card__school">{result.school}</h2>
                <p className="result-card__sub">
                  ID {result.license_id} · terbit {result.issued_at}
                </p>

                <div className="result-card__token">
                  <p className="result-card__label">Kode lisensi (tempel di aplikasi → Pengaturan → Aktivasi Lisensi)</p>
                  <div className="result-card__token-row">
                    <code className="result-card__token-value">{result.code}</code>
                    <button type="button" className="result-card__copy" onClick={() => void copyCode()}>
                      <Icon name="copy" size={14} /> {copied ? 'Tersalin' : 'Salin'}
                    </button>
                  </div>
                </div>

                {warning && (
                  <p className="result-card__warning" role="alert" style={{ color: '#b45309', fontWeight: 600, marginTop: 10 }}>
                    ⚠ {warning}
                  </p>
                )}

                <p className="result-card__note">
                  Sekolah selanjutnya memakai nama yang sama persis saat membuat Akun Pusat dan saat verifikasi token Cloud.
                  Perpanjangan langganan tetap memakai lisensi ini di halaman Kelola Akun Sekolah Cloud.
                </p>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  )
}
