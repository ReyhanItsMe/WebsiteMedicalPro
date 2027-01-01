import type { VercelRequest, VercelResponse } from '@vercel/node'
import { env } from '../_lib/crypto.js'
import { fail, noStore } from '../_lib/http.js'
import { getConfig, logAdmin, notificationTier, setConfig } from '../_lib/adminlib.js'
import { acquireRun, dbStats, reapStaleRuns, runMaintenance } from '../_lib/maintenance.js'
import { rest } from '../_lib/supabase.js'

/**
 * Scheduler (Vercel Cron, server-side — tidak bergantung browser):
 *  - job=monthly : tanggal 1 02:00 WIB (cron UTC 19:00, hari ke-1)
 *  - job=periodic: tiap 6 jam → sampel ukuran DB, retry otomatis bila FAILED
 *    (jarak 6 jam, maks 5x), notifikasi H-7..H-1 sekali per tingkat.
 * Kunci: Bearer CRON_SECRET (env) ATAU ?key=admin_config.cron_secret.
 * Lock: partial unique index pada status RUNNING + reap run macet.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  noStore(res)
  if ((req.method ?? 'GET') !== 'GET') return void fail(res, 405, 'Metode tidak diizinkan')
  const url = new URL(req.url ?? '', 'https://x')
  const key = url.searchParams.get('key') ?? ''
  const bearer = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '').trim()
  let authed = false
  if (bearer && env('CRON_SECRET') && bearer === env('CRON_SECRET')) authed = true
  if (!authed && key) {
    try {
      authed = key === (await getConfig('cron_secret', ''))
    } catch {
      authed = false
    }
  }
  if (!authed) return void fail(res, 401, 'Kunci cron tidak valid')

  const job = url.searchParams.get('job') ?? 'periodic'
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
