import { useCallback, useEffect, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'

/**
 * Dashboard Admin MedicalPro — `/admin`.
 *
 * Memakai autentikasi yang SUDAH ADA (cookie sesi `mp_admin` dari /addschoolpage).
 * Semua angka di sini diambil dari endpoint server yang memvalidasi sesi + email
 * admin di setiap permintaan (backend enforcement, bukan sekadar UI). Belum masuk
 * → diarahkan ke halaman login admin yang sudah ada; masuk tapi bukan admin → 403.
 */

type Tab = 'overview' | 'database' | 'storage' | 'maintenance' | 'backup' | 'logs' | 'settings'

interface Overview {
  db: { status: string; provider: string; version: string; db_size: number; connections: number; max_connections: number; tables: number; total_rows: number }
  storage: { photos_files: number; photos_bytes: number; buckets: number }
  schools: number
  devices: number
  maintenance: {
    running: boolean
    last_run: Run | null
    last_success: string | null
    next_at: string
    next_days: number
    enabled: boolean
    notif: { tier: string; label: string; next: string; days: number } | null
  }
  backup: { last: Backup | null }
  system: { status: string }
  growth: { day: string; db_size: number }[]
}

interface Run {
  id: number
  kind: string
  status: 'RUNNING' | 'SUCCESS' | 'FAILED'
  started_at: string
  finished_at: string | null
  duration_ms: number | null
  size_before: number | null
  size_after: number | null
  cleaned: Record<string, number> | null
  steps: { step: string; status: string; ms: number; detail?: string }[] | null
  backup_id: number | null
  error: string | null
}

interface Backup {
  id: number
  created_at: string
  kind: string
  status: string
  path: string | null
  size_bytes: number | null
  verified: boolean
  error: string | null
}

interface DbInfo {
  provider: string
  status: string
  version: string
  db_size: number
  connections: number
  max_connections: number
  tables: { table: string; total_bytes: number; est_rows: number; ins: number; upd: number; del: number }[]
  growth: { day: string; db_size: number }[]
  recent_errors: { at: string; activity: string; status: string; message: string }[]
}

interface StorageInfo {
  buckets: { id: string; name: string; public?: boolean }[]
  per_bucket: { bucket: string; files: number; bytes: number; truncated: boolean }[]
  largest: { bucket: string; name: string; size: number; mimetype?: string }[]
  photos_orphan_candidates: { name: string; size: number }[]
  note: string
}

interface MaintInfo {
  runs: Run[]
  running: boolean
  next_at: string
  next_days: number
  notif: { tier: string; label: string; next: string; days: number } | null
  settings: Record<string, string>
  schedule: string
}

interface LogRow {
  id: number
  at: string
  activity: string
  status: string
  message: string
  actor: string | null
}

// ---------- util ----------

async function api<T>(path: string, payload?: unknown): Promise<T> {
  const res = await fetch(`/api/admin/${path}`, {
    method: payload === undefined ? 'GET' : 'POST',
    headers: { 'content-type': 'application/json' },
    credentials: 'same-origin',
    body: payload === undefined ? undefined : JSON.stringify(payload),
  })
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string } & Record<string, unknown>
  if (!res.ok || data.ok === false) {
    const err = new Error(data.error ?? 'Permintaan gagal') as Error & { status?: number; data?: unknown }
    err.status = res.status
    err.data = data
    throw err
  }
  return data as T
}

const mb = (n?: number | null) => (n == null ? '-' : `${(n / 1048576).toFixed(2)} MB`)
const kb = (n?: number | null) => (n == null ? '-' : n >= 1048576 ? `${(n / 1048576).toFixed(2)} MB` : `${Math.round((n || 0) / 1024)} KB`)
const angka = (n?: number | null) => (n == null ? '-' : new Intl.NumberFormat('id-ID').format(n))
const waktu = (s?: string | null) => (s ? new Date(s).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : '-')
const durasi = (ms?: number | null) => (ms == null ? '-' : ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} dtk`)

const STATUS_WARN: Record<string, string> = {
  SUCCESS: 'st--ok', OK: 'st--ok', ok: 'st--ok', healthy: 'st--ok', connected: 'st--ok', info: 'st--info',
  RUNNING: 'st--run', CREATING: 'st--run', warning: 'st--warn', maintenance: 'st--warn',
  FAILED: 'st--fail', failed: 'st--fail', degraded: 'st--fail',
}

function StatusChip({ status }: { status: string }) {
  return <span className={`st ${STATUS_WARN[status] ?? 'st--info'}`}>{status}</span>
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="adm-card">
      <h2>{title}</h2>
      {children}
    </section>
  )
}

function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="adm-stat">
      <p className="adm-stat__label">{label}</p>
      <p className="adm-stat__value">{value}</p>
      {sub && <p className="adm-stat__sub">{sub}</p>}
    </div>
  )
}

function ErrorNote({ msg, retry }: { msg: string; retry?: () => void }) {
  return (
    <div className="adm-error">
      <p>{msg}</p>
      {retry && (
        <button className="adm-btn" onClick={retry}>
          Coba lagi
        </button>
      )}
    </div>
  )
}

function Loading({ label }: { label: string }) {
  return <p className="adm-loading">{label}…</p>
}

function Empty({ label }: { label: string }) {
  return <p className="adm-empty">{label}</p>
}

// ---------- hook data ----------

function useEndpoint<T>(path: string, refreshKey: number): { data: T | null; error: string; loading: boolean; reload: () => void } {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [tick, setTick] = useState(0)
  const reload = useCallback(() => setTick((t) => t + 1), [])
  useEffect(() => {
    let live = true
    setLoading(true)
    api<T>(path)
      .then((d) => live && (setData(d), setError('')))
      .catch((e: Error & { status?: number }) => {
        if (!live) return
        if (e.status === 401) window.location.replace('/addschoolpage')
        else if (e.status === 403) setError('403 — akun ini tidak memiliki hak admin.')
        else setError(e.message || 'Permintaan gagal')
      })
      .finally(() => live && setLoading(false))
    return () => {
      live = false
    }
  }, [path, tick, refreshKey])
  return { data, error, loading, reload }
}

// ---------- halaman ----------

const TABS: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'database', label: 'Database' },
  { id: 'storage', label: 'Storage' },
  { id: 'maintenance', label: 'Maintenance' },
  { id: 'backup', label: 'Backup' },
  { id: 'logs', label: 'System Logs' },
  { id: 'settings', label: 'Settings' },
]

export function AdminPage() {
  const [tab, setTab] = useState<Tab>('overview')
  const [refresh, setRefresh] = useState(0)
  const [auth, setAuth] = useState<'loading' | 'ok' | 'unauth' | 'forbidden'>('loading')

  useEffect(() => {
    fetch('/api/status', { credentials: 'same-origin' })
      .then((r) => r.json() as Promise<{ ok?: boolean; state?: string; email?: string }>)
      .then((d) => {
        if (d.state === 'authenticated') setAuth('ok')
        else window.location.replace('/addschoolpage')
      })
      .catch(() => window.location.replace('/addschoolpage'))
  }, [])

  if (auth === 'loading') return <main className="adm"><p className="adm-loading">Memeriksa sesi admin…</p></main>
  if (auth === 'forbidden') {
    return (
      <main className="adm">
        <div className="adm-card">
          <h1>403 — Unauthorized</h1>
          <p className="adm-muted">Akun ini tidak memiliki hak admin.</p>
        </div>
      </main>
    )
  }

  return (
    <main className="adm">
      <div className="adm__bar">
        <span className="adm__brand">
          MedicalPro <b>Admin</b>
        </span>
        <a className="adm__out" href="/addschoolpage">
          Halaman Admin Lainnya
        </a>
      </div>
      <div className="adm__body">
        <nav className="adm__nav" aria-label="Navigasi admin">
          {TABS.map((t) => (
            <button key={t.id} className={t.id === tab ? 'is-active' : ''} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </nav>
        <div className="adm__content">
          {tab === 'overview' && <OverviewTab refresh={refresh} setRefresh={setRefresh} goto={setTab} />}
          {tab === 'database' && <DatabaseTab />}
          {tab === 'storage' && <StorageTab />}
          {tab === 'maintenance' && <MaintenanceTab refresh={refresh} setRefresh={setRefresh} />}
          {tab === 'backup' && <BackupTab refresh={refresh} setRefresh={setRefresh} />}
          {tab === 'logs' && <LogsTab />}
          {tab === 'settings' && <SettingsTab />}
        </div>
      </div>
    </main>
  )
}

// ---------- Overview ----------

function OverviewTab({ refresh, setRefresh, goto }: { refresh: number; setRefresh: Dispatch<SetStateAction<number>>; goto: (t: Tab) => void }) {
  const { data, error, loading, reload } = useEndpoint<Overview>('overview', refresh)
  const o = data
  return (
    <>
      <div className="adm-title-row">
        <h1>Overview</h1>
        <button
          className="adm-btn"
          onClick={() => {
            reload()
            setRefresh((n) => n + 1)
          }}
        >
          Segarkan
        </button>
      </div>
      {o?.maintenance.notif && (
        <div className={`adm-banner ${o.maintenance.notif.days === 0 ? 'adm-banner--warn' : ''}`}>
          <b>{o.maintenance.notif.tier}</b> — {o.maintenance.notif.label} ({o.maintenance.notif.next} WIB)
        </div>
      )}
      {o?.maintenance.running && <div className="adm-banner adm-banner--warn">Maintenance sedang berjalan — panel Maintenance menampilkan progres.</div>}
      {loading && <Loading label="Memuat ringkasan" />}
      {error && <ErrorNote msg={error} retry={reload} />}
      {o && (
        <>
          <div className="adm-grid">
            <Stat label="Status Database" value={<StatusChip status={o.db.status} />} sub={`${o.db.provider} · ${o.db.version}`} />
            <Stat label="Total Database" value={mb(o.db.db_size)} sub={`${o.db.tables} tabel · ${angka(o.db.total_rows)} baris (est.)`} />
            <Stat label="Storage Foto" value={kb(o.storage.photos_bytes)} sub={`${angka(o.storage.photos_files)} foto · ${o.storage.buckets} bucket`} />
            <Stat label="Koneksi DB" value={`${o.db.connections}/${o.db.max_connections}`} sub="aktif / batas" />
            <Stat label="Sekolah Terdaftar" value={angka(o.schools)} />
            <Stat label="Perangkat Terhubung" value={angka(o.devices)} />
            <Stat label="Maintenance Terakhir" value={o.maintenance.last_success ? waktu(o.maintenance.last_success) : 'Belum pernah'} sub={<button className="adm-link" onClick={() => goto('maintenance')}>lihat riwayat</button>} />
            <Stat label="Maintenance Berikutnya" value={o.maintenance.next_at} sub={`${o.maintenance.next_days} hari lagi · ${o.maintenance.enabled ? 'otomatis aktif' : 'otomatis NONAKTIF'}`} />
            <Stat
              label="Backup Terakhir"
              value={o.backup.last ? waktu(o.backup.last.created_at) : 'Belum ada'}
              sub={o.backup.last ? `${o.backup.last.status} · ${kb(o.backup.last.size_bytes)}${o.backup.last.verified ? ' · terverifikasi' : ''}` : undefined}
            />
            <Stat label="Status Sistem" value={<StatusChip status={o.system.status} />} />
          </div>
          {o.growth.length > 1 && (
            <Card title="Pertumbuhan Database (30 hari)">
              <Spark data={o.growth.map((g) => ({ label: g.day, value: g.db_size }))} />
            </Card>
          )}
        </>
      )}
    </>
  )
}

/** Grafik batang SVG sederhana (tanpa pustaka) untuk pertumbuhan ukuran DB. */
function Spark({ data }: { data: { label: string; value: number }[] }) {
  const w = 640
  const h = 120
  const max = Math.max(...data.map((d) => d.value)) || 1
  const min = Math.min(...data.map((d) => d.value))
  const bw = w / data.length
  return (
    <div className="adm-chart">
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Grafik ukuran database">
        {data.map((d, i) => {
          const hh = Math.max(2, ((d.value - Math.min(0, min)) / max) * (h - 24))
          return <rect key={d.label} x={i * bw + 1} y={h - hh} width={Math.max(2, bw - 2)} height={hh} rx="2" />
        })}
      </svg>
      <p className="adm-muted">
        {data[0]?.label} → {data[data.length - 1]?.label} · {mb(min)} → {mb(max)}
      </p>
    </div>
  )
}

// ---------- Database ----------

function DatabaseTab() {
  const { data, error, loading, reload } = useEndpoint<DbInfo>('database', 0)
  return (
    <>
      <div className="adm-title-row">
        <h1>Database</h1>
        <button className="adm-btn" onClick={reload}>
          Segarkan
        </button>
      </div>
      {loading && <Loading label="Memuat statistik" />}
      {error && <ErrorNote msg={error} retry={reload} />}
      {data && (
        <>
          <div className="adm-grid">
            <Stat label="Provider" value={data.provider} />
            <Stat label="Status" value={<StatusChip status={data.status} />} />
            <Stat label="Ukuran Total" value={mb(data.db_size)} />
            <Stat label="Koneksi Aktif" value={`${data.connections}/${data.max_connections}`} />
            <Stat label="Versi" value={data.version} />
          </div>
          <Card title="Ukuran & Record per Tabel (estimasi, tanpa query berat)">
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Tabel</th>
                    <th>Ukuran</th>
                    <th>Baris (est.)</th>
                    <th>Ins</th>
                    <th>Upd</th>
                    <th>Del</th>
                  </tr>
                </thead>
                <tbody>
                  {data.tables.map((t) => (
                    <tr key={t.table}>
                      <td>{t.table}</td>
                      <td>{kb(t.total_bytes)}</td>
                      <td>{angka(t.est_rows)}</td>
                      <td>{angka(t.ins)}</td>
                      <td>{angka(t.upd)}</td>
                      <td>{angka(t.del)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          {data.growth.length > 1 && (
            <Card title="Pertumbuhan Database">
              <Spark data={data.growth.map((g) => ({ label: g.day, value: g.db_size }))} />
            </Card>
          )}
          {data.recent_errors.length > 0 && (
            <Card title="Aktivitas Database Terkini">
              <div className="adm-table-wrap">
                <table className="adm-table">
                  <tbody>
                    {data.recent_errors.map((l, i) => (
                      <tr key={i}>
                        <td>{waktu(l.at)}</td>
                        <td>
                          <StatusChip status={l.status} />
                        </td>
                        <td>{l.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      )}
    </>
  )
}

// ---------- Storage ----------

function StorageTab() {
  const { data, error, loading, reload } = useEndpoint<StorageInfo>('storage', 0)
  return (
    <>
      <div className="adm-title-row">
        <h1>Storage</h1>
        <button className="adm-btn" onClick={reload}>
          Segarkan
        </button>
      </div>
      {loading && <Loading label="Memuat storage" />}
      {error && <ErrorNote msg={error} retry={reload} />}
      {data && (
        <>
          <div className="adm-grid">
            {data.per_bucket.map((b) => (
              <Stat key={b.bucket} label={`Bucket ${b.bucket}`} value={kb(b.bytes)} sub={`${angka(b.files)} file${b.truncated ? ' (listing terpotong 1000)' : ''}`} />
            ))}
          </div>
          <Card title="Daftar Bucket">
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Bucket</th>
                    <th>Visibilitas</th>
                    <th>File</th>
                    <th>Ukuran</th>
                  </tr>
                </thead>
                <tbody>
                  {data.buckets.map((b) => {
                    const st = data.per_bucket.find((p) => p.bucket === b.name)
                    return (
                      <tr key={b.id}>
                        <td>{b.name}</td>
                        <td>{b.public ? 'publik' : 'privat'}</td>
                        <td>{st ? angka(st.files) : '-'}</td>
                        <td>{st ? kb(st.bytes) : '-'}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </Card>
          <Card title="File Terbesar">
            {data.largest.length === 0 ? (
              <Empty label="Belum ada file." />
            ) : (
              <div className="adm-table-wrap">
                <table className="adm-table">
                  <tbody>
                    {data.largest.map((f, i) => (
                      <tr key={i}>
                        <td>{kb(f.size)}</td>
                        <td>{f.mimetype ?? '-'}</td>
                        <td>
                          {f.bucket}/{f.name}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
          {data.photos_orphan_candidates.length > 0 && (
            <Card title="Kandidat File Tanpa Referensi (photos)">
              <p className="adm-muted">{data.note}</p>
              <div className="adm-table-wrap">
                <table className="adm-table">
                  <tbody>
                    {data.photos_orphan_candidates.map((f, i) => (
                      <tr key={i}>
                        <td>{kb(f.size)}</td>
                        <td>{f.name}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      )}
    </>
  )
}

// ---------- Maintenance ----------

function MaintenanceTab({ refresh, setRefresh }: { refresh: number; setRefresh: Dispatch<SetStateAction<number>> }) {
  const { data, error, loading, reload } = useEndpoint<MaintInfo>('maintenance', refresh)
  const [summary, setSummary] = useState<string[]>([])
  const [warning, setWarning] = useState('')
  const [confirm, setConfirm] = useState<'' | 'run' | 'retry'>('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  // Polling saat ada run RUNNING.
  useEffect(() => {
    if (!data?.running) return
    const t = setInterval(() => setRefresh((n) => n + 1), 3000)
    return () => clearInterval(t)
  }, [data?.running, setRefresh])

  const start = async (action: 'run' | 'retry') => {
    if (!confirm) {
      const r = await api<{ need_confirm?: boolean; summary?: string[]; warning?: string }>('maintenance-run', { action })
      if (r.need_confirm) {
        setSummary(r.summary ?? [])
        setWarning(r.warning ?? '')
        setConfirm(action)
        return
      }
    }
    setBusy(true)
    setMsg('')
    try {
      await api('maintenance-run', { action, confirm: true })
      setMsg('Maintenance dimulai — pantau status di bawah.')
      setConfirm('')
      setSummary([])
      reload()
      setRefresh((n) => n + 1)
    } catch (e) {
      setMsg((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const m = data
  return (
    <>
      <div className="adm-title-row">
        <h1>Database Maintenance</h1>
        <button
          className="adm-btn"
          onClick={() => {
            reload()
            setRefresh((n) => n + 1)
          }}
        >
          Segarkan
        </button>
      </div>
      {m && (
        <>
          <Card title="Jadwal">
            <p>
              <b>{m.schedule}</b>
            </p>
            <p className="adm-muted">
              Berikutnya: <b>{m.next_at}</b> WIB ({m.next_days} hari lagi)
            </p>
            {m.notif && (
              <div className={`adm-banner ${m.notif.days === 0 ? 'adm-banner--warn' : ''}`}>
                <b>{m.notif.tier}</b> — {m.notif.label}
              </div>
            )}
            <div className="adm-notif-list">
              {['H-7', 'H-5', 'H-3', 'H-2', 'H-1', 'HARI-H'].map((t) => (
                <span key={t} className={m.notif?.tier === t ? 'is-active' : ''}>
                  {t}
                </span>
              ))}
            </div>
          </Card>
          <Card title="Kontrol">
            {msg && <p className="adm-muted">{msg}</p>}
            {m.running ? (
              <p className="adm-loading">Maintenance sedang berjalan (run terakhir di bawah)…</p>
            ) : (
              <div className="adm-row">
                <button className="adm-btn adm-btn--primary" disabled={busy} onClick={() => void start('run')}>
                  Maintenance Now
                </button>
                {m.runs[0]?.status === 'FAILED' && (
                  <button className="adm-btn" disabled={busy} onClick={() => void start('retry')}>
                    Retry Maintenance
                  </button>
                )}
                <button
                  className="adm-btn"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true)
                    setMsg('')
                    try {
                      await api('backup-run', { confirm: true })
                      setMsg('Backup manual dimulai — lihat tab Backup.')
                      reload()
                    } catch (e) {
                      setMsg((e as Error).message)
                    } finally {
                      setBusy(false)
                    }
                  }}
                >
                  Backup Now
                </button>
              </div>
            )}
            {confirm && (
              <div className="adm-confirm">
                <h3>Ringkasan tindakan (konfirmasi)</h3>
                <ul>
                  {summary.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
                <p className="adm-muted">{warning}</p>
                <div className="adm-row">
                  <button className="adm-btn adm-btn--primary" disabled={busy} onClick={() => void start(confirm)}>
                    Ya, jalankan sekarang
                  </button>
                  <button
                    className="adm-btn"
                    onClick={() => {
                      setConfirm('')
                      setSummary([])
                    }}
                  >
                    Batal
                  </button>
                </div>
              </div>
            )}
          </Card>
          <Card title="Riwayat Maintenance">
            {m.runs.length === 0 ? (
              <Empty label="Belum ada maintenance yang pernah dijalankan." />
            ) : (
              <div className="adm-table-wrap">
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th>Waktu</th>
                      <th>Jenis</th>
                      <th>Status</th>
                      <th>Sebelum</th>
                      <th>Sesudah</th>
                      <th>Dibersihkan</th>
                      <th>Durasi</th>
                      <th>Galat</th>
                    </tr>
                  </thead>
                  <tbody>
                    {m.runs.map((r) => (
                      <tr key={r.id} className={r.status === 'RUNNING' ? 'is-running' : ''}>
                        <td>{waktu(r.started_at)}</td>
                        <td>
                          {r.kind}#{r.id}
                        </td>
                        <td>
                          <StatusChip status={r.status} />
                        </td>
                        <td>{mb(r.size_before)}</td>
                        <td>{mb(r.size_after)}</td>
                        <td>{r.cleaned ? angka(Object.values(r.cleaned).reduce((a, b) => a + (Number(b) || 0), 0)) : '-'}</td>
                        <td>{durasi(r.duration_ms)}</td>
                        <td className="adm-err">{r.error ?? ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {m.runs.some((r) => r.status === 'RUNNING' || r.steps) && m.runs[0]?.steps && (
              <Card title={`Langkah run #${m.runs[0].id}`}>
                <ul className="adm-steps">
                  {m.runs[0].steps.map((s, i) => (
                    <li key={i}>
                      <StatusChip status={s.status === 'ok' ? 'ok' : s.status === 'failed' ? 'failed' : 'warning'} />
                      <b>{s.step}</b> {s.detail} ({durasi(s.ms)})
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </Card>
          {error && <ErrorNote msg={error} retry={reload} />}
          {loading && <Loading label="Memuat riwayat" />}
        </>
      )}
    </>
  )
}

// ---------- Backup ----------

function BackupTab({ refresh, setRefresh }: { refresh: number; setRefresh: Dispatch<SetStateAction<number>> }) {
  const { data, error, loading, reload } = useEndpoint<{ backups: Backup[] }>('backups', refresh)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!data?.backups.some((b) => b.status === 'CREATING')) return
    const t = setInterval(() => setRefresh((n) => n + 1), 3000)
    return () => clearInterval(t)
  }, [data?.backups, setRefresh])
  return (
    <>
      <div className="adm-title-row">
        <h1>Backup</h1>
        <div className="adm-row">
          <button
            className="adm-btn"
            onClick={() => {
              reload()
              setRefresh((n) => n + 1)
            }}
          >
            Segarkan
          </button>
          <button
            className="adm-btn adm-btn--primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              setMsg('')
              try {
                await api('backup-run', { confirm: true })
                setMsg('Backup sedang dibuat & diverifikasi — daftar di bawah.')
                setRefresh((n) => n + 1)
              } catch (e) {
                setMsg((e as Error).message)
              } finally {
                setBusy(false)
              }
            }}
          >
            Backup Now
          </button>
        </div>
      </div>
      {msg && <p className="adm-muted">{msg}</p>}
      {loading && <Loading label="Memuat backup" />}
      {error && <ErrorNote msg={error} retry={reload} />}
      {data && (
        <Card title="Daftar Backup (bucket `backups`)">
          {data.backups.length === 0 ? (
            <Empty label="Belum ada backup. Jalankan Backup Now atau Maintenance." />
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Waktu</th>
                    <th>Jenis</th>
                    <th>Status</th>
                    <th>Ukuran</th>
                    <th>Verifikasi</th>
                    <th>Lokasi</th>
                    <th>Galat</th>
                  </tr>
                </thead>
                <tbody>
                  {data.backups.map((b) => (
                    <tr key={b.id}>
                      <td>{waktu(b.created_at)}</td>
                      <td>{b.kind}</td>
                      <td>
                        <StatusChip status={b.status} />
                      </td>
                      <td>{kb(b.size_bytes)}</td>
                      <td>{b.status === 'OK' ? (b.verified ? 'ya' : 'tidak') : '-'}</td>
                      <td>{b.path ?? '-'}</td>
                      <td className="adm-err">{b.error ?? ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </>
  )
}

// ---------- Logs ----------

function LogsTab() {
  const { data, error, loading, reload } = useEndpoint<{ logs: LogRow[] }>('logs', 0)
  return (
    <>
      <div className="adm-title-row">
        <h1>System Logs</h1>
        <button className="adm-btn" onClick={reload}>
          Segarkan
        </button>
      </div>
      {loading && <Loading label="Memuat log" />}
      {error && <ErrorNote msg={error} retry={reload} />}
      {data && (
        <Card title="200 Aktivitas Terakhir">
          {data.logs.length === 0 ? (
            <Empty label="Belum ada log." />
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Waktu</th>
                    <th>Aktivitas</th>
                    <th>Status</th>
                    <th>Keterangan</th>
                    <th>Aktor</th>
                  </tr>
                </thead>
                <tbody>
                  {data.logs.map((l) => (
                    <tr key={l.id}>
                      <td>{waktu(l.at)}</td>
                      <td>{l.activity}</td>
                      <td>
                        <StatusChip status={l.status} />
                      </td>
                      <td>{l.message}</td>
                      <td>{l.actor ?? '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </>
  )
}

// ---------- Settings ----------

const SETTING_LABELS: { key: string; label: string; hint: string }[] = [
  { key: 'ret_processed_days', label: 'Retensi processed_requests', hint: 'hari — idempotensi sinkron yang sudah lewat boleh dibuang' },
  { key: 'ret_attempts_days', label: 'Retensi percobaan login/kode', hint: 'hari — admin_login_attempts & cloud_code_attempts' },
  { key: 'ret_pair_days', label: 'Retensi token pairing lama', hint: 'hari — token yang sudah kedaluwarsa/terpakai' },
  { key: 'ret_pulse_days', label: 'Retensi denyut sinkron lama', hint: 'hari — sync_pulse perangkat tidak aktif' },
  { key: 'ret_logs_days', label: 'Retensi log sistem', hint: 'hari — admin_logs (audit admin)' },
  { key: 'backup_keep', label: 'Jumlah backup disimpan', hint: 'backup valid terbaru yang dipertahankan' },
]

function SettingsTab() {
  const { data, error, loading, reload } = useEndpoint<{ settings: Record<string, string> }>('settings', 0)
  const [msg, setMsg] = useState('')
  const [form, setForm] = useState<Record<string, string>>({})
  useEffect(() => {
    if (data) setForm(data.settings)
  }, [data])
  if (loading) return <Loading label="Memuat pengaturan" />
  if (error) return <ErrorNote msg={error} retry={reload} />
  return (
    <>
      <div className="adm-title-row">
        <h1>Settings</h1>
      </div>
      <Card title="Kebijakan Retensi & Jadwal">
        <p className="adm-muted">
          Jadwal otomatis: <b>tanggal 1 pukul 02.00 WIB</b> (dijalankan scheduler server/Vercel Cron, bukan browser). Cleanup TIDAK pernah menyentuh data sekolah, siswa, riwayat kesehatan, keuangan, atau data audit.
        </p>
        {SettingInputs(form, setForm)}
        <div className="adm-row">
          <button
            className="adm-btn adm-btn--primary"
            onClick={async () => {
              setMsg('')
              try {
                await api('settings', form)
                setMsg('Tersimpan — perubahan tercatat di System Logs.')
                reload()
              } catch (e) {
                setMsg((e as Error).message)
              }
            }}
          >
            Simpan Pengaturan
          </button>
        </div>
        {msg && <p className="adm-muted">{msg}</p>}
      </Card>
    </>
  )
}

function SettingInputs(form: Record<string, string>, setForm: (f: Record<string, string>) => void) {
  return (
    <div className="adm-form">
      {SETTING_LABELS.map((s) => (
        <label key={s.key}>
          <span>
            <b>{s.label}</b>
            <em>{s.hint}</em>
          </span>
          <input
            type="number"
            value={form[s.key] ?? ''}
            onChange={(e) => setForm({ ...form, [s.key]: e.target.value })}
            min={0}
          />
        </label>
      ))}
    </div>
  )
}
