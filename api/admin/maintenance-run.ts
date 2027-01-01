import type { VercelRequest, VercelResponse } from '@vercel/node'
import { body, str } from '../_lib/http.js'
import { adminHandler, logAdmin } from '../_lib/adminlib.js'
import { acquireRun, runMaintenance } from '../_lib/maintenance.js'

/**
 * Maintenance Now / Retry. Konfirmasi wajib (confirm=true) + ringkasan tindakan
 * dikirim balik di GET; proses berjalan di latar (waitUntil) supaya serverless
 * tidak timeout — UI memantau lewat GET maintenance.
 * Idempotensi: lock partial-unique (satu run RUNNING); retry mengulang langkah
 * aman (DELETE berfilter → 0 baris saat sudah dibersihkan; backup baru unik).
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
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
