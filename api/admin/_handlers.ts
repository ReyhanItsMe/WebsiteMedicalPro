import type { VercelRequest, VercelResponse } from '@vercel/node'
import { adminHandler, ensureBucket, getConfig, listBuckets, listObjects, logAdmin, nextMaintenance, notificationTier, setConfig } from '../_lib/adminlib.js'
import { body, fail, noStore, str } from '../_lib/http.js'
import { env } from '../_lib/crypto.js'
import { rest, rpc, type Json } from '../_lib/supabase.js'
import { acquireRun, dbStats, reapStaleRuns, runMaintenance } from '../_lib/maintenance.js'


/** Ringkasan dashboard: status DB, storage, sekolah, perangkat, backup, maintenance. Data aktual. */
export async function overview(req: VercelRequest, res: VercelResponse) {
  await adminHandler(req, res, ['GET'], async () => {
    const s = await dbStats()
    const schools = await rest<Array<{ id: string }>>('schools?select=id')
    const devices = await rest<Array<{ id: string }>>('devices?select=id')
    const photos = await rest<Array<{ id: string; size_bytes: number }>>('photos?select=id,size_bytes')
    const lastRun = await rest<Record<string, unknown>>('admin_maintenance_runs?order=started_at.desc&limit=1&select=*')
    const lastOk = await rest<(Record<string, unknown> & { finished_at?: string })[]>('admin_maintenance_runs?status=eq.SUCCESS&order=started_at.desc&limit=1&select=*')
    const backup = await rest<Record<string, unknown>>('admin_backups?status=eq.OK&order=created_at.desc&limit=1&select=*')
    const running = await rest<Array<{ id: number }>>('admin_maintenance_runs?status=eq.RUNNING&select=id')
    const samples = await rest<{ day: string; db_size: number }[]>('admin_db_stats?order=day.desc&limit=30&select=day,db_size')
    const enabled = await getConfig('maintenance_enabled', 'true')

    const photoBytes = photos.reduce((a, p) => a + (Number(p.size_bytes) || 0), 0)
    const notif = notificationTier()
    const next = nextMaintenance()

    return void res.status(200).json({
      ok: true,
      db: {
        status: 'connected',
        provider: 'Supabase PostgreSQL',
        version: s.version,
        db_size: s.db_size,
        connections: s.connections,
        max_connections: s.max_connections,
        tables: s.tables.length,
        total_rows: s.tables.reduce((a, t) => a + (Number(t.est_rows) || 0), 0),
      },
      storage: {
        photos_files: photos.length,
        photos_bytes: photoBytes,
        buckets: (await listBuckets()).length,
      },
      schools: schools.length,
      devices: devices.length,
      maintenance: {
        running: running.length > 0,
        last_run: lastRun[0] ?? null,
        last_success: lastOk[0]?.finished_at ?? null,
        next_at: next.at,
        next_days: next.days,
        enabled: enabled === 'true',
        notif: notif,
      },
      backup: { last: backup[0] ?? null },
      system: {
        status: running.length ? 'maintenance' : s.connections >= s.max_connections ? 'degraded' : 'healthy',
      },
      growth: samples.reverse(),
    })
  })
}


/** Monitoring database: provider, ukuran per tabel, estimasi baris, aktivitas, koneksi. */
export async function database(req: VercelRequest, res: VercelResponse) {
  await adminHandler(req, res, ['GET'], async () => {
    const s = await dbStats()
    // Sampel pertumbuhan (kurva ukuran DB dari cron 6-jam; tanpa query berat).
    const growth = await rest<{ day: string; db_size: number }[]>('admin_db_stats?order=day.desc&limit=60&select=day,db_size')
    const dbErrors = await rest<Record<string, unknown>[]>('admin_logs?activity=in.(database,maintenance)&order=at.desc&limit=15&select=at,activity,status,message')
    return void res.status(200).json({
      ok: true,
      provider: 'Supabase PostgreSQL',
      status: 'connected',
      version: s.version,
      db_size: s.db_size,
      connections: s.connections,
      max_connections: s.max_connections,
      tables: s.tables,
      growth: growth.reverse(),
      recent_errors: dbErrors,
    })
  })
}


/**
 * Storage Management: bucket, jumlah & ukuran file, kategori, kandidat file
 * tanpa referensi. TANPA penghapusan otomatis — hanya identifikasi (aturan:
 * jangan hapus file hanya karena usia; pembersihan file = keputusan admin).
 */
export async function storage(req: VercelRequest, res: VercelResponse) {
  await adminHandler(req, res, ['GET'], async () => {
    const buckets = await listBuckets()
    const perBucket: { bucket: string; files: number; bytes: number; truncated: boolean }[] = []
    const largest: { bucket: string; name: string; size: number; mimetype?: string }[] = []
    for (const b of buckets) {
      const objs = await listObjects(b.name, 1000)
      let bytes = 0
      for (const o of objs) {
        const sz = o.metadata?.size ?? 0
        bytes += sz
        largest.push({ bucket: b.name, name: o.name, size: sz, mimetype: o.metadata?.mimetype ?? undefined })
      }
      perBucket.push({ bucket: b.name, files: objs.length, bytes, truncated: objs.length >= 1000 })
      // Ukuran foto yang TERCATAT di DB (photos.size_bytes) untuk pembanding orphan.
      if (b.name === 'photos') {
        const photos = await rest<{ storage_path: string }[]>('photos?select=storage_path&limit=5000')
        const known = new Set(photos.map((p) => p.storage_path.split('/').pop() ?? ''))
        const orphans = objs.filter((o) => !known.has(o.name)).slice(0, 50).map((o) => ({ name: o.name, size: o.metadata?.size ?? 0 }))
        return void res.status(200).json({
          ok: true,
          buckets,
          per_bucket: perBucket,
          largest: largest.sort((a, b) => b.size - a.size).slice(0, 10),
          photos_orphan_candidates: orphans,
          note: 'Kandidat orphan hanya LAPORAN — tidak dihapus otomatis. Verifikasi manual dulu.',
        })
      }
    }
    return void res.status(200).json({ ok: true, buckets, per_bucket: perBucket, largest: largest.sort((a, b) => b.size - a.size).slice(0, 10), photos_orphan_candidates: [], note: '' })
  })
}


/** Riwayat maintenance + jadwal + notifikasi bertahap + pengaturan retensi. */
export async function maintenanceGet(req: VercelRequest, res: VercelResponse) {
  await adminHandler(req, res, ['GET'], async () => {
    const runs = await rest<Record<string, unknown>[]>('admin_maintenance_runs?order=started_at.desc&limit=50&select=*')
    const running = await rest<Array<{ id: number }>>('admin_maintenance_runs?status=eq.RUNNING&select=id')
    const settings = {
      maintenance_enabled: (await getConfig('maintenance_enabled', 'true')) === 'true',
      ret_processed_days: await getConfig('ret_processed_days', '30'),
      ret_attempts_days: await getConfig('ret_attempts_days', '90'),
      ret_pair_days: await getConfig('ret_pair_days', '30'),
      ret_pulse_days: await getConfig('ret_pulse_days', '30'),
      ret_logs_days: await getConfig('ret_logs_days', '365'),
      backup_keep: await getConfig('backup_keep', '6'),
    }
    return void res.status(200).json({
      ok: true,
      runs,
      running: running.length > 0,
      next_at: nextMaintenance().at,
      next_days: nextMaintenance().days,
      notif: notificationTier(),
      settings,
      schedule: 'Setiap tanggal 1 pukul 02.00 WIB (cron 19:00 UTC)',
    })
  })
}


/**
 * Maintenance Now / Retry. Konfirmasi wajib (confirm=true) + ringkasan tindakan
 * dikirim balik di GET; proses berjalan di latar (waitUntil) supaya serverless
 * tidak timeout — UI memantau lewat GET maintenance.
 * Idempotensi: lock partial-unique (satu run RUNNING); retry mengulang langkah
 * aman (DELETE berfilter → 0 baris saat sudah dibersihkan; backup baru unik).
 */
export async function maintenanceRun(req: VercelRequest, res: VercelResponse) {
  await adminHandler(req, res, ['POST'], async () => {
    const a = body(req)
    const kind = str(a, 'action') === 'retry' ? 'retry' : 'manual'
    const confirm = a.confirm === true
    if (!confirm) {
      return void res.status(200).json({
        ok: false,
        need_confirm: true,
        summary: [
          'Periksa koneksi & integritas database',
          'Buat + verifikasi backup (bucket backups) — cleanup dibatalkan bila backup gagal',
          'Bersihkan data teknis sesuai retensi: processed_requests, percobaan login/kode, token pairing lama, denyut sinkron lama, catatan hapus >7 hari',
          'ANALYZE (optimasi ringan; VACUUM tetap autovacuum)',
          'Integritas ulang + catat seluruh hasil ke riwayat',
        ],
        warning: 'Tidak ada data sekolah/siswa/kunjungan/keuangan yang dihapus. Riwayat penting hanya diarsipkan.',
      })
    }
    const runId = await acquireRun(kind, 'admin-panel')
    if (runId === null) {
      return void res.status(409).json({ ok: false, error: 'Maintenance sudah berjalan. Tunggu selesai atau gunakan Retry setelah gagal.' })
    }
    const { waitUntil } = await import('@vercel/functions')
    waitUntil(runMaintenance(runId, kind))
    await logAdmin('maintenance', 'info', `Maintenance ${kind} dimulai manual (run #${runId})`)
    return void res.status(200).json({ ok: true, run_id: runId })
  })
}


/**
 * Backup Now: dijalankan sebagai run maintenance kind=manual TANPA cleanup
 * (aman: langkah 6-pembersihan dipangkas bila body.skip_cleanup=true).
 * Status di pantau di panel Backup (admin_backups).
 */
export async function backupRun(req: VercelRequest, res: VercelResponse) {
  await adminHandler(req, res, ['POST'], async () => {
    if (body(req).confirm !== true) {
      return void res.status(200).json({
        ok: false,
        need_confirm: true,
        summary: ['Ekspor 30 tabel operasional sekolah ke bucket backups (JSON)', 'Verifikasi: unduh ulang + cocokkan jumlah baris per tabel', 'Tercatat di daftar backup dengan status & ukuran'],
      })
    }
    const runId = await acquireRun('manual', 'backup-now')
    if (runId === null) {
      return void res.status(409).json({ ok: false, error: 'Proses lain sedang berjalan (maintenance/backup). Tunggu selesai.' })
    }
    const { waitUntil } = await import('@vercel/functions')
    waitUntil(runBackupOnly(runId))
    await logAdmin('backup', 'info', `Backup manual dimulai (run #${runId})`)
    return void res.status(200).json({ ok: true, run_id: runId })
  })
}


/** Varian runMaintenance: hanya langkah 1-2 + backup + integritas (tanpa cleanup). */
async function runBackupOnly(runId: number): Promise<void> {
  const t0 = Date.now()
  try {
    const s = await dbStats()
    await rest('admin_maintenance_runs?id=eq.' + runId, {
      method: 'PATCH',
      headers: { prefer: 'return=minimal' },
      body: JSON.stringify({ size_before: s.db_size }),
    })
    const { createBackupStandalone } = await import('../_lib/maintenance.js')
    const b = await createBackupStandalone(runId, 'manual')
    await rest('admin_maintenance_runs?id=eq.' + runId, {
      method: 'PATCH',
      headers: { prefer: 'return=minimal' },
      body: JSON.stringify({
        status: 'SUCCESS',
        finished_at: new Date().toISOString(),
        duration_ms: Date.now() - t0,
        size_after: s.db_size,
        backup_id: b.id,
        steps: [{ step: '1-koneksi', status: 'ok', ms: 0 }, { step: '4-backup', status: 'ok', ms: Date.now() - t0, detail: b.path }, { step: '5-verifikasi-backup', status: 'ok', ms: 0 }],
        cleaned: {},
      }),
    })
    await logAdmin('backup', 'ok', `Backup manual selesai: ${b.path}`)
  } catch (e) {
    await rest('admin_maintenance_runs?id=eq.' + runId, {
      method: 'PATCH',
      headers: { prefer: 'return=minimal' },
      body: JSON.stringify({ status: 'FAILED', finished_at: new Date().toISOString(), duration_ms: Date.now() - t0, error: (e as Error).message }),
    })
    await logAdmin('backup', 'failed', `Backup manual gagal: ${(e as Error).message}`)
  }
}


/** Daftar backup: waktu, jenis, status, ukuran, verifikasi, galat. */
export async function backups(req: VercelRequest, res: VercelResponse) {
  await adminHandler(req, res, ['GET'], async () => {
    const rows = await rest<Record<string, unknown>[]>('admin_backups?order=created_at.desc&limit=100&select=*')
    return void res.status(200).json({ ok: true, backups: rows })
  })
}


/** System Logs: aktivitas maintenance/backup/db/scheduler/admin (tanpa rahasia). */
export async function logs(req: VercelRequest, res: VercelResponse) {
  await adminHandler(req, res, ['GET', 'POST'], async () => {
    if (req.method === 'POST') {
      // Catatan log manual oleh admin (mis. tindakan di luar panel).
      const a = body(req)
      const msg = str(a, 'message', 2000)
      if (!msg) return void res.status(400).json({ ok: false, error: 'message wajib diisi' })
      await import('../_lib/adminlib.js').then((m) => m.logAdmin(str(a, 'activity', 40) || 'admin', 'info', msg))
      return void res.status(200).json({ ok: true })
    }
    const rows = await rest<Record<string, unknown>[]>('admin_logs?order=at.desc&limit=200&select=*')
    return void res.status(200).json({ ok: true, logs: rows })
  })
}


/** Pengaturan maintenance (retensi per kategori, tombol enable, jumlah backup disimpan). */
const KEYS: { key: string; num: [number, number]; label: string }[] = [
  { key: 'maintenance_enabled', num: [0, 1], label: 'enable' },
  { key: 'ret_processed_days', num: [1, 3650], label: 'retensi processed_requests (hari)' },
  { key: 'ret_attempts_days', num: [7, 3650], label: 'retensi percobaan login/kode (hari)' },
  { key: 'ret_pair_days', num: [1, 3650], label: 'retensi token pairing lama (hari)' },
  { key: 'ret_pulse_days', num: [1, 3650], label: 'retensi denyut sinkron lama (hari)' },
  { key: 'ret_logs_days', num: [30, 3650], label: 'retensi log sistem (hari)' },
  { key: 'backup_keep', num: [1, 100], label: 'jumlah backup disimpan' },
]

export async function settings(req: VercelRequest, res: VercelResponse) {
  await adminHandler(req, res, ['GET', 'POST'], async () => {
    if (req.method === 'GET') {
      const out: Record<string, string> = {}
      for (const k of KEYS) out[k.key] = await getConfig(k.key, k.key === 'maintenance_enabled' ? 'true' : '30')
      return void res.status(200).json({ ok: true, settings: out })
    }
    // POST: validasi & simpan + catat perubahan (audit).
    const a = body(req)
    const changed: string[] = []
    for (const k of KEYS) {
      const v = a[k.key]
      if (v === undefined) continue
      if (k.key === 'maintenance_enabled') {
        const s = v === true || v === 'true' ? 'true' : 'false'
        if ((await getConfig(k.key, 'true')) !== s) {
          await setConfig(k.key, s)
          changed.push(`${k.label}=${s}`)
        }
        continue
      }
      const n = Number(v)
      if (!Number.isInteger(n) || n < k.num[0] || n > k.num[1]) {
        return void res.status(400).json({ ok: false, error: `${k.label} harus antara ${k.num[0]} dan ${k.num[1]}` })
      }
      if ((await getConfig(k.key, '')) !== String(n)) {
        await setConfig(k.key, String(n))
        changed.push(`${k.label}=${n}`)
      }
    }
    if (changed.length) await logAdmin('settings', 'ok', `Pengaturan maintenance diubah: ${changed.join(', ')}`)
    return void res.status(200).json({ ok: true, changed })
  })
}


/**
 * Scheduler (Vercel Cron, server-side — tidak bergantung browser):
 *  - job=monthly : tanggal 1 02:00 WIB (cron UTC 19:00, hari ke-1)
 *  - job=periodic: tiap 6 jam → sampel ukuran DB, retry otomatis bila FAILED
 *    (jarak 6 jam, maks 5x), notifikasi H-7..H-1 sekali per tingkat.
 * Kunci: Bearer CRON_SECRET (env) ATAU ?key=admin_config.cron_secret.
 * Lock: partial unique index pada status RUNNING + reap run macet.
 */
export async function cron(req: VercelRequest, res: VercelResponse) {
  noStore(res)
  if ((req.method ?? 'GET') !== 'GET') return void fail(res, 405, 'Metode tidak diizinkan')
  // Query bisa lewat rewrite (dest ?action=) — baca dari req.query, bukan req.url.
  const q = req.query as Record<string, unknown>
  const url = new URL(req.url ?? '', 'https://x')
  const key = String(q.key ?? url.searchParams.get('key') ?? '')
  const jobParam = String(q.job ?? url.searchParams.get('job') ?? '')
  const bearer = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '').trim()
  let authed = false
  if (bearer && env('CRON_SECRET') && bearer === env('CRON_SECRET')) authed = true
  let dbg = ''
  if (!authed && key) {
    try {
      const cfg = await getConfig('cron_secret', '')
      dbg = `len=${key.length}/${cfg.length}`
      authed = key === cfg
    } catch (e) {
      dbg = `err=${(e as Error).message.slice(0, 120)}`
    }
  }
  if (!authed) return void fail(res, 401, `Kunci cron tidak valid [${dbg}]`)

  const job = jobParam || 'periodic'
  const wibNow = new Date(Date.now() + 7 * 3600 * 1000)
  const hariWib = new Date(wibNow).toISOString().slice(0, 10)

  try {
    // Sampel pertumbuhan DB (upsert per hari — murah, untuk grafik).
    const s = await dbStats()
    await rest('admin_db_stats', {
      method: 'POST',
      headers: { prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ day: hariWib, db_size: s.db_size, sampled_at: new Date().toISOString() }),
    })

    // Run macet (server restart) → gagalkan agar bisa di-retry.
    const stale = await reapStaleRuns()
    const running = await rest<Array<{ id: number }>>('admin_maintenance_runs?status=eq.RUNNING&select=id')
    if (running.length) {
      return void res.status(200).json({ ok: true, job, action: 'skip_running', stale_reaped: stale })
    }

    // Retry otomatis: run FAILED terakhir + 6 jam, maks 5 percobaan.
    const last = await rest<Record<string, unknown>[]>('admin_maintenance_runs?order=started_at.desc&limit=1&select=*')
    const lastRun = last[0]
    if (lastRun?.status === 'FAILED' && lastRun.finished_at) {
      const failedAt = new Date(String(lastRun.finished_at)).getTime()
      const retries = Number((await getConfig('retry_count', '0')))
      if (Date.now() - failedAt >= 6 * 3600 * 1000 && retries < 5) {
        const runId = await acquireRun('retry', 'cron-retry')
        if (runId !== null) {
          await setConfig('retry_count', String(retries + 1))
          await logAdmin('scheduler', 'info', `Retry otomatis #${retries + 1} (run #${runId}) — sebelumnya: ${String(lastRun.error ?? '').slice(0, 300)}`)
          const { waitUntil } = await import('@vercel/functions')
          waitUntil(runMaintenance(runId, 'retry'))
          return void res.status(200).json({ ok: true, job, action: 'retry', run_id: runId })
        }
      }
      if (retries >= 5) {
        await logAdmin('scheduler', 'failed', 'Maintenance gagal 5x — perlu intervensi admin', undefined, { error: String(lastRun.error ?? '') })
      }
    }

    // Jadwal bulanan: tanggal 1 WIB (bulan berjalan belum SUCCESS).
    const bulanIni = hariWib.slice(0, 7)
    if (job === 'monthly' && hariWib.endsWith('-01') && wibNow.getHours() === 2) {
      const successThisMonth = await rest<Array<{ id: number }>>(
        `admin_maintenance_runs?status=eq.SUCCESS&kind=in.(scheduled,retry)&started_at=gte.${bulanIni}-01T00:00:00Z&select=id`,
      )
      const enabled = (await getConfig('maintenance_enabled', 'true')) === 'true'
      if (!successThisMonth.length && enabled) {
        const runId = await acquireRun('scheduled', 'cron-1-bulan')
        if (runId !== null) {
          await setConfig('retry_count', '0')
          await logAdmin('scheduler', 'info', `Maintenance terjadwal dimulai (run #${runId}, ${hariWib} 02:00 WIB)`)
          const { waitUntil } = await import('@vercel/functions')
          waitUntil(runMaintenance(runId, 'scheduled'))
          return void res.status(200).json({ ok: true, job, action: 'started', run_id: runId })
        }
      }
      return void res.status(200).json({ ok: true, job, action: 'skip', reason: 'sudah ada SUCCESS bulan ini / disabled' })
    }

    // Notifikasi bertahap H-7..H-1: catat sekali per tingkat & per jadwal.
    const notif = notificationTier()
    if (notif && job === 'periodic') {
      const tag = `${notif.next}:${notif.tier}`
      const lastTag = await getConfig('last_notif', '')
      if (lastTag !== tag) {
        await setConfig('last_notif', tag)
        await logAdmin('scheduler', 'warning', `${notif.tier} — ${notif.label} (jadwal ${notif.next} WIB)`)
      }
    }
    return void res.status(200).json({ ok: true, job, action: 'tick', stale_reaped: stale, notif: notif?.tier ?? null, db_size: s.db_size })
  } catch (e) {
    await logAdmin('scheduler', 'failed', `Cron ${job} gagal: ${(e as Error).message}`).catch(() => {})
    return void fail(res, 500, (e as Error).message)
  }
}
