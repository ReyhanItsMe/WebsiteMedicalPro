import type { VercelRequest, VercelResponse } from '@vercel/node'
import { body, str } from '../_lib/http.js'
import { adminHandler } from '../_lib/adminlib.js'
import { rest } from '../_lib/supabase.js'

/** System Logs: aktivitas maintenance/backup/db/scheduler/admin (tanpa rahasia). */
export default async function handler(req: VercelRequest, res: VercelResponse) {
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
