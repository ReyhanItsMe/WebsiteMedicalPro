import type { VercelRequest, VercelResponse } from '@vercel/node'
import { adminHandler, logAdmin } from '../_lib/adminlib.js'
import { rest } from '../_lib/supabase.js'
import { dbStats } from '../_lib/maintenance.js'

/** Monitoring database: provider, ukuran per tabel, estimasi baris, aktivitas, koneksi. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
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
