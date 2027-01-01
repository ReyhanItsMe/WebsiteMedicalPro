import type { VercelRequest, VercelResponse } from '@vercel/node'
import { adminHandler, listBuckets, listObjects } from '../_lib/adminlib.js'
import { rest } from '../_lib/supabase.js'

/**
 * Storage Management: bucket, jumlah & ukuran file, kategori, kandidat file
 * tanpa referensi. TANPA penghapusan otomatis — hanya identifikasi (aturan:
 * jangan hapus file hanya karena usia; pembersihan file = keputusan admin).
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  await adminHandler(req, res, ['GET'], async () => {
    const buckets = await listBuckets()
    const perBucket: { bucket: string; files: number; bytes: number; truncated: boolean }[] = []
    const largest: { bucket: string; name: string; size: number; mimetype?: string }[] = []
    for (const b of buckets) {
      const objs = await listObjects(b.name, 1000)
      let bytes = 0
      for (const o of objs) {
        const sz = o.metadata?.size ?? 0
        bytes += sz
        largest.push({ bucket: b.name, name: o.name, size: sz, mimetype: o.metadata?.mimetype ?? undefined })
      }
      perBucket.push({ bucket: b.name, files: objs.length, bytes, truncated: objs.length >= 1000 })
      // Ukuran foto yang TERCATAT di DB (photos.size_bytes) untuk pembanding orphan.
      if (b.name === 'photos') {
        const photos = await rest<{ storage_path: string }[]>('photos?select=storage_path&limit=5000')
        const known = new Set(photos.map((p) => p.storage_path.split('/').pop() ?? ''))
        const orphans = objs.filter((o) => !known.has(o.name)).slice(0, 50).map((o) => ({ name: o.name, size: o.metadata?.size ?? 0 }))
        return void res.status(200).json({
          ok: true,
          buckets,
          per_bucket: perBucket,
          largest: largest.sort((a, b) => b.size - a.size).slice(0, 10),
          photos_orphan_candidates: orphans,
          note: 'Kandidat orphan hanya LAPORAN — tidak dihapus otomatis. Verifikasi manual dulu.',
        })
      }
    }
    return void res.status(200).json({ ok: true, buckets, per_bucket: perBucket, largest: largest.sort((a, b) => b.size - a.size).slice(0, 10), photos_orphan_candidates: [], note: '' })
  })
}
