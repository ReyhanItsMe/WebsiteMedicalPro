import type { VercelRequest, VercelResponse } from '@vercel/node'
import { adminHandler, getConfig, nextMaintenance, notificationTier, listBuckets } from '../_lib/adminlib.js'
import { rest } from '../_lib/supabase.js'
import { dbStats } from '../_lib/maintenance.js'

/** Ringkasan dashboard: status DB, storage, sekolah, perangkat, backup, maintenance. Data aktual. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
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
