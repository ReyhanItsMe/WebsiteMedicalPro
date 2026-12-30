import { useCallback, useEffect, useRef, useState } from 'react'
import { Icon } from '../components/Icon'

/**
 * Halaman admin internal: `/addschoolpage`.
 *
 * Sengaja TIDAK ditautkan dari UI publik mana pun dan diberi `noindex`.
 * Semua keputusan sensitif (password admin, TOTP, verifikasi lisensi, penulisan
 * ke Supabase) terjadi di Vercel Serverless Functions — halaman ini hanya
 * menampilkan form dan ringkasan.
 */

type Phase = 'loading' | 'anonymous' | 'setup' | 'totp' | 'dashboard' | 'offline'

interface Preview {
  action: 'CREATE' | 'RENEW'
  school_name: string
  school_id: string | null
  current_expires_at: string | null
  new_expires_at: string
  new_grace_until: string
  duration_days: number
  plan: string
}

interface GrantResult {
  action: 'CREATE' | 'RENEW'
  school_name: string
  plan?: string
  starts_at?: string
  expires_at: string
  grace_until: string
  duration_days: number
  grace_days?: number
  renewed_count: number
  /** Token yang dikirim ke sekolah untuk diisi di menu Setelan → Cloud. */
  cloud_token?: string
}

const DURATIONS = [
  { months: 1, label: '1 bulan' },
  { months: 3, label: '3 bulan' },
  { months: 6, label: '6 bulan' },
  { months: 12, label: '12 bulan' },
]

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

const fmt = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : '—'

export function AddSchoolPage() {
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
  const [licenseCode, setLicenseCode] = useState('')
  const [months, setMonths] = useState(12)
  const [level, setLevel] = useState('SMA')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [preview, setPreview] = useState<Preview | null>(null)
  const [result, setResult] = useState<GrantResult | null>(null)
  const [copied, setCopied] = useState(false)

  const idleRef = useRef<number | undefined>(undefined)

  /** Salin token Cloud untuk dikirim ke sekolah. */
  const copyToken = async () => {
    const token = result?.cloud_token
    if (!token) return
    try {
      await navigator.clipboard.writeText(token)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2500)
    } catch {
      setError('Penyalinan otomatis diblokir peramban. Pilih teks token lalu salin manual.')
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
    setPreview(null)
    setResult(null)
    setNotice(why ?? null)
  }, [])

  // Timer idle 1 jam: di backend sesi memang kedaluwarsa, ini hanya UX.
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

  /** Sesi hilang/kedaluwarsa di tengah jalan → kembali ke login dengan penjelasan. */
  const handleAuthError = (err: unknown) => {
    const e = err as Error & { status?: number }
    if (e.status === 401) {
      setPhase('anonymous')
      setPassword('')
      setCode('')
      setConfirmPassword('')
      setPreview(null)
      setNotice('Sesi berakhir. Silakan masuk ulang.')
      return
    }
    setError(e.message)
  }

  const submitPreview = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setResult(null)
    try {
      const r = await api<{ preview: Preview }>('preview', { license_code: licenseCode, months, password: confirmPassword })
      setPreview(r.preview)
    } catch (err) {
      handleAuthError(err)
    } finally {
      setBusy(false)
    }
  }

  const submitGrant = async () => {
    setBusy(true)
    setError(null)
    try {
      const r = await api<{ result: GrantResult }>('grant', {
        license_code: licenseCode,
        months,
        level,
        password: confirmPassword,
      })
      setResult(r.result)
      setCopied(false)
      setPreview(null)
      setConfirmPassword('')
      setLicenseCode('')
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
          <span>MedicalPro · Admin</span>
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
              <code>ADMIN_EMAIL</code>, <code>ADMIN_PASSWORD_HASH</code>, <code>SUPABASE_URL</code>,{' '}
              <code>SUPABASE_SERVICE_ROLE_KEY</code>, dan <code>LICENSE_PUBLIC_KEY</code>.
            </p>
          </section>
        )}

        {phase === 'anonymous' && (
          <section className="admin__card">
            <h1>Masuk admin</h1>
            <p className="admin__muted">Halaman internal penerbitan langganan Cloud sekolah (khusus admin).</p>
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
              <h1>Kelola Akun Sekolah Cloud</h1>
              <p className="admin__muted">
                Nama sekolah diambil otomatis dari kode lisensi resmi sekolah. Jika sekolah belum terdaftar, langganan Cloud
                dibuat baru; jika sudah ada, masa aktif ditambahkan dari tanggal berakhir yang sedang berjalan.
              </p>
              <form onSubmit={submitPreview} className="admin__form">
                <label>
                  Kode Lisensi Sekolah (offline)
                  <textarea
                    rows={4}
                    value={licenseCode}
                    onChange={(e) => setLicenseCode(e.target.value)}
                    placeholder="MEDPRO.eyJzY2hvb2wiOi…"
                    required
                  />
                </label>
                <label>
                  Tingkat sekolah (hanya dipakai saat sekolah baru; tidak bisa diganti kemudian)
                  <select value={level} onChange={(e) => setLevel(e.target.value)}>
                    <optgroup label="Sederajat SD & MI">
                      <option value="SD">SD</option>
                      <option value="MI">MI</option>
                    </optgroup>
                    <optgroup label="Sederajat SMP & MTs">
                      <option value="SMP">SMP</option>
                      <option value="MTS">MTs</option>
                    </optgroup>
                    <optgroup label="Sederajat SMA, SMK & MA">
                      <option value="SMA">SMA</option>
                      <option value="SMK">SMK</option>
                      <option value="MA">MA</option>
                    </optgroup>
                    <optgroup label="Lainnya">
                      <option value="KULIAH">Kuliahan / PT</option>
                    </optgroup>
                  </select>
                </label>
                <label>
                  Durasi langganan Cloud
                  <select value={months} onChange={(e) => setMonths(Number(e.target.value))}>
                    {DURATIONS.map((d) => (
                      <option key={d.months} value={d.months}>
                        {d.label}
                      </option>
                    ))}
                  </select>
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
                <button type="submit" className="admin__primary" disabled={busy || !licenseCode.trim()}>
                  {busy ? 'Menghitung…' : 'Ringkas & Lanjutkan'}
                </button>
              </form>
              {error && <p className="admin__error">{error}</p>}
            </section>

            {result && (
              /* Kartu ringkasan: rapi, kontras, dan siap di-screenshot lalu
                 dikirim ke sekolah (WhatsApp/email). Tombol Salin terpisah
                 supaya tidak ikut mengganggu tampilan saat dipotret. */
              <section className="result-card" aria-label="Ringkasan lisensi Cloud">
                <header className="result-card__head">
                  <div className="result-card__brand">
                    <img src="/logo.png" alt="" width={26} height={26} />
                    <span>MedicalPro · Lisensi Cloud</span>
                  </div>
                  <span className="result-card__status">
                    <Icon name="shield" size={15} /> {result.action === 'CREATE' ? 'Aktivasi Baru · Aktif' : 'Perpanjangan · Aktif'}
                  </span>
                </header>

                <h2 className="result-card__school">{result.school_name}</h2>
                <p className="result-card__sub">
                  {result.plan === 'PMR' ? 'Paket Komunitas (PMR)' : 'Paket Sekolah'} · {result.duration_days} hari
                </p>

                <div className="result-card__token">
                  <p className="result-card__label">Token Cloud (tempel di menu Setelan → Cloud)</p>
                  <div className="result-card__token-row">
                    <code className="result-card__token-value">{result.cloud_token ?? '—'}</code>
                    <button type="button" className="result-card__copy" onClick={() => void copyToken()} disabled={!result.cloud_token}>
                      <Icon name="copy" size={14} /> {copied ? 'Tersalin' : 'Salin'}
                    </button>
                  </div>
                </div>

                <dl className="result-card__grid">
                  <div>
                    <dt>Jenis Aksi</dt>
                    <dd>{result.action === 'CREATE' ? 'Aktivasi Baru' : 'Perpanjangan'}</dd>
                  </div>
                  <div>
                    <dt>Durasi Langganan</dt>
                    <dd>{result.duration_days} hari</dd>
                  </div>
                  <div>
                    <dt>Tanggal Mulai</dt>
                    <dd>{fmt(result.starts_at ?? null)}</dd>
                  </div>
                  <div>
                    <dt>Berlaku Sampai</dt>
                    <dd className="result-card__strong">{fmt(result.expires_at)}</dd>
                  </div>
                  <div className="result-card__wide">
                    <dt>Batas Masa Tenggang Backup (+{result.grace_days ?? 7} hari)</dt>
                    <dd>{fmt(result.grace_until)}</dd>
                  </div>
                </dl>

                <p className="result-card__note">
                  Data sekolah tetap bisa dibaca dan di-backup sampai batas masa tenggang. Sesudah itu aplikasi kembali
                  membaca dari perangkat saja hingga langganan diperpanjang.
                </p>
              </section>
            )}
          </>
        )}
      </main>

      {preview && (
        <div className="admin__overlay" role="dialog" aria-modal="true" aria-labelledby="admin-confirm">
          <div className="admin__modal">
            <h2 id="admin-confirm">Konfirmasi penulisan Cloud</h2>
            <dl className="admin__kv">
              <dt>Sekolah</dt>
              <dd>{preview.school_name}</dd>
              <dt>Aksi</dt>
              <dd>
                {preview.action === 'CREATE' ? 'Buat baru (sekolah belum terdaftar Cloud)' : 'Perpanjang lisensi'}
              </dd>
              <dt>Durasi</dt>
              <dd>
                {preview.duration_days} hari ({months} bulan)
              </dd>
              <dt>Berakhir saat ini</dt>
              <dd>{fmt(preview.current_expires_at)}</dd>
              <dt>Berakhir setelah aksi</dt>
              <dd>
                <strong>{fmt(preview.new_expires_at)}</strong>
              </dd>
              <dt>Masa tenggang sampai</dt>
              <dd>{fmt(preview.new_grace_until)}</dd>
            </dl>
            {error && <p className="admin__error">{error}</p>}
            <div className="admin__actions">
              <button type="button" className="admin__ghost" onClick={() => setPreview(null)} disabled={busy}>
                Batal
              </button>
              <button type="button" className="admin__primary" onClick={() => void submitGrant()} disabled={busy}>
                {busy ? 'Menyimpan…' : 'Konfirmasi & Simpan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
