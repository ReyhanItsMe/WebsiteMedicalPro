import type { VercelRequest, VercelResponse } from '@vercel/node'
import { adminHandler, getConfig, nextMaintenance, notificationTier } from '../_lib/adminlib.js'
import { rest } from '../_lib/supabase.js'

/** Riwayat maintenance + jadwal + notifikasi bertahap + pengaturan retensi. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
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
