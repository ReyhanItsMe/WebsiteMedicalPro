import type { VercelRequest, VercelResponse } from '@vercel/node'
import { adminConfigured, emailMatches, verifyPassword } from './_lib/admin.js'
import { allow, body, fail, noStore, ok, str } from './_lib/http.js'
import { clearCookies, issuePending } from './_lib/session.js'
import { checkRate, clientIp, loadTotpSecret, logAttempt, RateLimited } from './_lib/supabase.js'

/** Langkah 1: email + password admin. Belum memberi sesi penuh. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  noStore(res)
  if (!allow(req, res, ['POST'])) return
  if (!adminConfigured()) {
    return fail(res, 503, 'Halaman admin belum dikonfigurasi: ADMIN_EMAIL / ADMIN_PASSWORD_HASH belum diisi di Vercel.')
  }
  const input = body(req)
  const email = str(input, 'email', 200)
  const password = str(input, 'password', 200)
  if (!email || !password) return fail(res, 400, 'Email dan password wajib diisi')

  // Rate limit terdistribusi (maks 8 gagal / 15 menit per IP).
  const ip = clientIp(req)
  try {
    await checkRate('login', ip, 8, 15)
  } catch (e) {
    if (e instanceof RateLimited) return fail(res, 429, (e as Error).message)
    console.error('login: rate check gagal (lanjut)', (e as Error).message)
  }

  const emailOk = emailMatches(email)
  // Password selalu diperiksa walau email salah, supaya waktu balasan tidak membocorkan apa pun.
  const passwordOk = await verifyPassword(password)
  if (!emailOk || !passwordOk) {
    await logAttempt('login', ip, false)
    await new Promise((r) => setTimeout(r, 350))
    return fail(res, 401, 'Email atau password admin salah')
  }

  await logAttempt('login', ip, true)
  issuePending(res, email)
  try {
    const secret = await loadTotpSecret()
    return ok(res, { next: secret ? 'totp' : 'setup' })
  } catch (e) {
    // Jangan biarkan login tampak berhasil bila status Authenticator tidak bisa dipastikan.
    clearCookies(res)
    console.error('login: gagal membaca admin_state', (e as Error).message)
    return fail(res, 503, 'Layanan database admin tidak dapat dihubungi. Coba lagi sebentar.')
  }
}
