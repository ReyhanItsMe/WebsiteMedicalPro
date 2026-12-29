import { env } from './crypto'

/**
 * Verifikasi password admin.
 * `ADMIN_PASSWORD_HASH` boleh bcrypt (`$2a$/$2b$`) atau argon2 (`$argon2id$...`).
 * Keduanya diverifikasi di server; hash tidak pernah dikirim ke browser.
 * Pustaka diimpor dinamis agar bundle fungsi tetap kecil.
 */
export async function verifyPassword(password: string): Promise<boolean> {
  const hash = env('ADMIN_PASSWORD_HASH')
  if (!password) return false
  try {
    if (hash.startsWith('$argon2')) {
      const { argon2Verify } = await import('hash-wasm')
      return await argon2Verify({ password, hash })
    }
    const bcrypt = (await import('bcryptjs')).default
    return await bcrypt.compare(password, hash)
  } catch {
    return false
  }
}

/** Email admin dibandingkan tanpa membocorkan panjang/isi. */
export function emailMatches(email: string): boolean {
  const expected = env('ADMIN_EMAIL').toLowerCase()
  return email.trim().toLowerCase() === expected
}
