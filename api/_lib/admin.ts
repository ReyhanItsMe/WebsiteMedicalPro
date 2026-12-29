import bcrypt from 'bcryptjs'
import { argon2Verify } from 'hash-wasm'
import { env } from './crypto.js'

/**
 * Verifikasi password admin.
 * `ADMIN_PASSWORD_HASH` boleh bcrypt (`$2a$/$2b$`) atau argon2 (`$argon2id$...`).
 * Keduanya diverifikasi di server; hash tidak pernah dikirim ke browser.
 */
export async function verifyPassword(password: string): Promise<boolean> {
  const hash = env('ADMIN_PASSWORD_HASH')
  if (!password) return false
  try {
    if (hash.startsWith('$argon2')) return await argon2Verify({ password, hash })
    return await bcrypt.compare(password, hash)
  } catch {
    return false
  }
}

/** True bila env admin (email + hash password) sudah lengkap di Vercel. */
export function adminConfigured(): boolean {
  return Boolean(
    (process.env.ADMIN_EMAIL ?? '').trim() && (process.env.ADMIN_PASSWORD_HASH ?? '').trim(),
  )
}

/** Email admin dibandingkan tanpa membocorkan panjang/isi. */
export function emailMatches(email: string): boolean {
  const expected = env('ADMIN_EMAIL').toLowerCase()
  return email.trim().toLowerCase() === expected
}
