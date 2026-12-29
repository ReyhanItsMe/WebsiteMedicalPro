import { env, unseal } from './crypto.js'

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
