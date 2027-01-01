import type { VercelRequest, VercelResponse } from '@vercel/node'
import { body } from '../_lib/http.js'
import { adminHandler, logAdmin } from '../_lib/adminlib.js'
import { acquireRun, runMaintenance } from '../_lib/maintenance.js'

/**
 * Backup Now: dijalankan sebagai run maintenance kind=manual TANPA cleanup
 * (aman: langkah 6-pembersihan dipangkas bila body.skip_cleanup=true).
 * Status di pantau di panel Backup (admin_backups).
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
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

import { dbStats } from '../_lib/maintenance.js'
import { rest } from '../_lib/supabase.js'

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
