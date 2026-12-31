import { env, seal, unseal } from './crypto.js'

export type Json = Record<string, unknown>

function base(): { url: string; key: string } {
  return { url: env('SUPABASE_URL').replace(/\/+$/, ''), key: env('SUPABASE_SERVICE_ROLE_KEY') }
}

/** Panggilan REST dengan service role — HANYA boleh di server, jangan pernah ke browser. */
export async function rest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { url, key } = base()
  const res = await fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: key,
      authorization: `Bearer ${key}`,
      'content-type': 'application/json',
      accept: 'application/json',
      ...(init.headers ?? {}),
    },
    cache: 'no-store',
  })
  const text = await res.text()
  if (!res.ok) {
    throw new Error(`Supabase menolak permintaan (${res.status}): ${text.slice(0, 300)}`)
  }
  return (text ? JSON.parse(text) : null) as T
}

export function rpc<T>(name: string, args: Json): Promise<T> {
  return rest<T>(`rpc/${name}`, { method: 'POST', body: JSON.stringify(args) })
}

/**
 * Rahasia TOTP admin (base32) atau null bila belum pernah disiapkan.
 * Nilai di database tersegel AES-256-GCM, jadi selalu dibuka dulu sebelum dipakai.
 */
/** IP klien dari proxy Vercel (dipakai rate limiter terdistribusi di bawah). */
export function clientIp(req: { headers: Record<string, unknown> }): string {
  const xf = typeof req.headers['x-forwarded-for'] === 'string' ? (req.headers['x-forwarded-for'] as string) : ''
  return xf.split(',')[0].trim() || 'unknown'
}

/** Dilempar checkRate saat batas percobaan terlampaui → balas 429. */
export class RateLimited extends Error {}

/**
 * Rate limit terdistribusi via tabel `admin_login_attempts` (serverless Vercel
 * tidak punya memori bersama). Hanya kegagalan yang dihitung.
 */
export async function checkRate(action: string, ip: string, maxFails: number, windowMin: number): Promise<void> {
  try {
    await rest('admin_login_attempts?at=lt.' + new Date(Date.now() - 86400_000).toISOString(), { method: 'DELETE' })
  } catch {
    /* kegagalan pembersihan diabaikan */
  }
  const since = new Date(Date.now() - windowMin * 60000).toISOString()
  const rows = await rest<Array<{ at: string }>>(
    `admin_login_attempts?action=eq.${action}&ip=eq.${encodeURIComponent(ip)}&ok=eq.false&at=gte.${since}&select=at`,
  )
  if (rows.length >= maxFails) {
    throw new RateLimited('Terlalu banyak percobaan gagal. Coba lagi dalam beberapa menit.')
  }
}

/** Catat satu percobaan; kegagalan pencatatan tidak boleh memutus alur login. */
export async function logAttempt(action: string, ip: string, ok: boolean): Promise<void> {
  try {
    await rest('admin_login_attempts', {
      method: 'POST',
      headers: { prefer: 'return=minimal' },
      body: JSON.stringify([{ action, ip, ok }]),
    })
  } catch (e) {
    console.error('logAttempt:', (e as Error).message)
  }
}

/** Rahasia TOTP yang MENUNGGU konfirmasi (disimpan server, bukan dari body klien). */
export async function loadPendingTotp(): Promise<string | null> {
  const rows = await rest<Array<{ pending_totp_secret_enc: string | null }>>('admin_state?select=pending_totp_secret_enc&id=eq.1')
  if (!rows.length || !rows[0].pending_totp_secret_enc) return null
  return unseal(rows[0].pending_totp_secret_enc).trim() || null
}

export async function savePendingTotp(secret: string): Promise<void> {
  await rest('admin_state?id=eq.1', {
    method: 'PATCH',
    headers: { prefer: 'return=minimal' },
    body: JSON.stringify({ pending_totp_secret_enc: seal(secret), updated_at: new Date().toISOString() }),
  })
}

export async function clearPendingTotp(): Promise<void> {
  await rest('admin_state?id=eq.1', {
    method: 'PATCH',
    headers: { prefer: 'return=minimal' },
    body: JSON.stringify({ pending_totp_secret_enc: null, updated_at: new Date().toISOString() }),
  })
}

export async function loadTotpSecret(): Promise<string | null> {
  const rows = await rest<Array<{ totp_secret_enc: string }>>('admin_state?select=totp_secret_enc&id=eq.1')
  if (rows.length === 0) return null
  return unseal(rows[0].totp_secret_enc).trim() || null
}

export async function saveTotpSecret(sealed: string): Promise<void> {
  await rest('admin_state', {
    method: 'POST',
    headers: { prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify([{ id: 1, totp_secret_enc: sealed, updated_at: new Date().toISOString() }]),
  })
}
