import type { VercelRequest, VercelResponse } from '@vercel/node'
import { env } from './crypto.js'
import { fail, noStore } from './http.js'
import { requireSession } from './session.js'
import { rest, type Json } from './supabase.js'

// ============================================================
// Helper khusus dashboard /admin — memakai autentikasi yang SUDAH ADA
// (sesi cookie `mp_admin` dari api/login). Tidak ada sistem login baru.
// "Role admin" di website ini = sesi penuh milik ADMIN_EMAIL; setiap
// endpoint memvalidasi ulang di server (bukan hanya menyembunyikan menu).
// ============================================================

/** 401 bila belum login; 403 bila login tapi bukan email admin. Mengembalikan email atau null. */
export function requireAdmin(req: VercelRequest, res: VercelResponse): string | null {
  const email = requireSession(req, res)
  if (!email) {
    fail(res, 401, 'Belum masuk. Buka halaman login admin.')
    return null
  }
  const expected = env('ADMIN_EMAIL').toLowerCase()
  if (email.trim().toLowerCase() !== expected) {
    fail(res, 403, 'Akun ini tidak memiliki hak admin.')
    return null
  }
  return email
}

/** Pembungkus endpoint admin: no-store + metode + guard admin + penanganan galat. */
// ---------- Rate limiting (anti-brute-force, backend-only) ----------
// Sliding window per-IP per-warm-instance: 40 permintaan / 60 detik untuk
// /api/admin/*. Cukup untuk admin page (polling 3 dtk = ~20 req/menit).

const WINDOW_MS = 60_000
const MAX_REQ = 40
const hits = new Map<string, number[]>()

export function rateLimit(req: VercelRequest, res: VercelResponse): boolean {
  const fwd = String(req.headers['x-forwarded-for'] ?? '')
  const ip = fwd.split(',')[0].trim() || 'unknown'
  const now = Date.now()
  const arr = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS)
  arr.push(now)
  hits.set(ip, arr)
  if (hits.size > 5000) hits.clear() // pengaman memori
  if (arr.length > MAX_REQ) {
    res.setHeader('Retry-After', '60')
    fail(res, 429, 'Terlalu banyak permintaan — coba lagi sebentar.')
    return false
  }
  return true
}

export async function adminHandler(
  req: VercelRequest,
  res: VercelResponse,
  methods: string[],
  fn: () => Promise<void>,
): Promise<void> {
  noStore(res)
  if (!rateLimit(req, res)) return
  if (methods.length && !methods.includes(req.method ?? 'GET')) {
    res.setHeader('Allow', methods.join(', '))
    fail(res, 405, 'Metode tidak diizinkan')
    return
  }
  try {
    if (!requireAdmin(req, res)) return
    await fn()
  } catch (e) {
    fail(res, 500, (e as Error).message || 'Terjadi kesalahan di server')
  }
}

// ---------- Log admin ----------

export async function logAdmin(
  activity: string,
  status: 'ok' | 'failed' | 'info' | 'warning',
  message: string,
  actor?: string,
  meta?: Json,
): Promise<void> {
  try {
    await rest('admin_logs', {
      method: 'POST',
      headers: { prefer: 'return=minimal' },
      body: JSON.stringify([{ activity, status, message, actor: actor ?? null, meta: meta ?? null }]),
    })
  } catch (e) {
    console.error('logAdmin:', (e as Error).message)
  }
}

// ---------- Config (admin_config) ----------

export async function getConfig(key: string, fallback: string): Promise<string> {
  const rows = await rest<Array<{ value: string }>>(`admin_config?key=eq.${encodeURIComponent(key)}&select=value`)
  return rows[0]?.value ?? fallback
}

export async function getConfigInt(key: string, fallback: number): Promise<number> {
  const v = parseInt(await getConfig(key, String(fallback)), 10)
  return Number.isFinite(v) ? v : fallback
}

export async function setConfig(key: string, value: string): Promise<void> {
  await rest('admin_config?key=eq.' + encodeURIComponent(key), {
    method: 'PATCH',
    headers: { prefer: 'return=minimal' },
    body: JSON.stringify({ value, updated_at: new Date().toISOString() }),
  })
}

// ---------- Waktu & jadwal (timezone Asia/Jakarta) ----------

const WIB_OFFSET_MS = 7 * 3600 * 1000

/** "YYYY-MM-DD HH:mm" dalam WIB dari sebuah timestamp. */
export function wib(d: Date): string {
  return new Date(d.getTime() + WIB_OFFSET_MS)
    .toISOString()
    .slice(0, 16)
    .replace('T', ' ')
}

/** Tanggal-tanggal 1 bulan berikutnya pukul 02:00 WIB, mulai dari sekarang. */
function nextMaintenanceDate(now = new Date()): Date {
  // Cari tanggal 1 pukul 02:00 WIB berikutnya (19:00 UTC) yang belum lewat.
  for (let i = 0; i < 62; i++) {
    const probe = new Date(now.getTime() + i * 86400_000)
    const local = new Date(probe.getTime() + WIB_OFFSET_MS)
    if (local.getUTCDate() === 1) {
      const candidate = new Date(`${local.toISOString().slice(0, 10)}T02:00:00.000Z`)
      // candidate saat ini masih "naif" dalam konteks tanggal WIB: susun ulang
      // sebagai UTC 19:00 pada hari sebelumnya (02:00 WIB = 19:00 UTC sebelumnya).
      const asUtc = new Date(candidate.getTime() - WIB_OFFSET_MS)
      if (asUtc > now) return asUtc
    }
  }
  return new Date(now.getTime() + 86400_000)
}

export function nextMaintenance(now = new Date()): { at: string; iso: string; days: number } {
  const at = nextMaintenanceDate(now)
  const days = Math.ceil((at.getTime() - now.getTime()) / 86400_000)
  return { at: wib(at), iso: at.toISOString(), days }
}

/**
 * Tingkat notifikasi H-7/H-5/H-3/H-2/H-1/HARI-H sesuai jadwal maintenance.
 * Null = tidak sedang dalam periode notifikasi.
 */
export function notificationTier(now = new Date()): { tier: string; label: string; next: string; days: number } | null {
  const n = nextMaintenance(now)
  const map: Record<number, { tier: string; label: string }> = {
    7: { tier: 'H-7', label: 'Pemberitahuan: maintenance akan datang' },
    5: { tier: 'H-5', label: 'Pengingat: lakukan backup data sekolah' },
    3: { tier: 'H-3', label: 'Pengingat: backup + periksa sinkronisasi perangkat' },
    2: { tier: 'H-2', label: 'Peringatan: maintenance mendatang' },
    1: { tier: 'H-1', label: 'Peringatan terakhir sebelum maintenance' },
    0: { tier: 'HARI-H', label: 'Maintenance otomatis dimulai 02:00 WIB' },
  }
  const hit = map[n.days]
  return hit ? { tier: hit.tier, label: hit.label, next: n.at, days: n.days } : null
}

// ---------- Supabase Storage (server saja) ----------

function storageHeaders(): Record<string, string> {
  const key = env('SUPABASE_SERVICE_ROLE_KEY')
  return { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json' }
}

export interface BucketInfo {
  id: string
  name: string
  public?: boolean
  created_at?: string
  file_size_limit?: number | null
}

export async function listBuckets(): Promise<BucketInfo[]> {
  const res = await fetch(`${env('SUPABASE_URL').replace(/\/+$/, '')}/storage/v1/bucket`, { headers: storageHeaders() })
  if (!res.ok) throw new Error(`Storage: ${res.status}`)
  return (await res.json()) as BucketInfo[]
}

export interface StorageObject {
  name: string
  id?: string
  metadata?: { size?: number; mimetype?: string } | null
}

/** Daftar objek satu bucket (hanya level prefix, maks `limit`). */
export async function listObjects(bucket: string, limit = 500): Promise<StorageObject[]> {
  const res = await fetch(`${env('SUPABASE_URL').replace(/\/+$/, '')}/storage/v1/object/list/${bucket}`, {
    method: 'POST',
    headers: storageHeaders(),
    body: JSON.stringify({ limit, sortBy: { column: 'created_at', order: 'desc' } }),
  })
  if (!res.ok) return []
  return (await res.json()) as StorageObject[]
}

export async function ensureBucket(name: string): Promise<void> {
  const buckets = await listBuckets()
  if (buckets.some((b) => b.id === name || b.name === name)) return
  await fetch(`${env('SUPABASE_URL').replace(/\/+$/, '')}/storage/v1/bucket`, {
    method: 'POST',
    headers: storageHeaders(),
    body: JSON.stringify({ id: name, name, public: false }),
  })
}

/** Unggah teks (JSON) ke Storage dan kembalikan path-nya. */
export async function deleteObject(bucket: string, path: string): Promise<void> {
  const base = env('SUPABASE_URL').replace(/\/+$/, '')
  // 1) Endpoint hapus-satu-objek.
  let res = await fetch(`${base}/storage/v1/object/${bucket}/${encodeURIComponent(path)}`, {
    method: 'DELETE',
    headers: storageHeaders(),
  })
  if (res.ok || res.status === 404) return
  const body = (await res.text().catch(() => '')).slice(0, 180)
  // 2) Fallback: endpoint bulk delete (DELETE /object/{bucket} + prefixes) —
  //    beberapa versi storage menolak hapus-satu (400) tapi menerima bulk.
  res = await fetch(`${base}/storage/v1/object/${bucket}`, {
    method: 'DELETE',
    headers: storageHeaders(),
    body: JSON.stringify({ prefixes: [path] }),
  })
  if (res.ok || res.status === 404) return
  throw new Error(`Hapus objek gagal: ${res.status} ${body}`)
}

export async function uploadText(bucket: string, path: string, content: string): Promise<void> {
  const res = await fetch(`${env('SUPABASE_URL').replace(/\/+$/, '')}/storage/v1/object/${bucket}/${path}`, {
    method: 'POST',
    headers: { ...storageHeaders(), 'content-type': 'application/json', 'x-upsert': 'true' },
    body: content,
  })
  if (!res.ok) throw new Error(`Upload backup gagal: ${res.status} ${await res.text().catch(() => '')}`)
}

export async function downloadText(bucket: string, path: string): Promise<string> {
  const res = await fetch(`${env('SUPABASE_URL').replace(/\/+$/, '')}/storage/v1/object/${bucket}/${path}`, {
    headers: storageHeaders(),
  })
  if (!res.ok) throw new Error(`Baca backup gagal: ${res.status}`)
  return await res.text()
}
