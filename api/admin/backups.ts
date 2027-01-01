import type { VercelRequest, VercelResponse } from '@vercel/node'
import { adminHandler } from '../_lib/adminlib.js'
import { rest } from '../_lib/supabase.js'

/** Daftar backup: waktu, jenis, status, ukuran, verifikasi, galat. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  await adminHandler(req, res, ['GET'], async () => {
    const rows = await rest<Record<string, unknown>[]>('admin_backups?order=created_at.desc&limit=100&select=*')
    return void res.status(200).json({ ok: true, backups: rows })
  })
}
