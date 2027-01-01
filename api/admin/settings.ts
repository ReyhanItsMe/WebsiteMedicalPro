import type { VercelRequest, VercelResponse } from '@vercel/node'
import { body } from '../_lib/http.js'
import { adminHandler, getConfig, logAdmin, setConfig } from '../_lib/adminlib.js'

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

export default async function handler(req: VercelRequest, res: VercelResponse) {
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
