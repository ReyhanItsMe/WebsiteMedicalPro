import type { VercelRequest, VercelResponse } from '@vercel/node'
import * as H from './_handlers.js'

/**
 * Dispatcher tunggal untuk semua endpoint /api/admin/* (batas Hobby Vercel:
 * maks 12 serverless functions per deployment — 10 endpoint digabung 1 fungsi).
 * Semua handler tetap memvalidasi sesi + email admin di server masing-masing.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  const fromQuery = String((req.query as Record<string, unknown>).action ?? '')
  const fromPath = ((req.headers['x-vercel-rewrite'] as string) ?? req.url ?? '').replace(/^.*\/api\/admin\//, '').replace(/[/?#].*$/, '')
  const action = fromQuery || fromPath
  const map: Record<string, (req: VercelRequest, res: VercelResponse) => Promise<void>> = {
    overview: H.overview,
    database: H.database,
    storage: H.storage,
    maintenance: H.maintenanceGet,
    'maintenance-run': H.maintenanceRun,
    'backup-run': H.backupRun,
    backups: H.backups,
    logs: H.logs,
    settings: H.settings,
    cron: H.cron,
  }
  const fn = map[action]
  if (!fn) {
    res.setHeader('Cache-Control', 'no-store, max-age=0')
    return void res.status(404).json({ ok: false, error: 'Endpoint admin tidak dikenal' })
  }
  return void fn(req, res)
}
