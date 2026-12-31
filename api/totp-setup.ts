import type { VercelRequest, VercelResponse } from '@vercel/node'
import { env, seal } from './_lib/crypto.js'
import { emailMatches } from './_lib/admin.js'
import { allow, body, fail, noStore, ok, str } from './_lib/http.js'
import { issueSession, pendingEmail } from './_lib/session.js'
import { checkRate, clearPendingTotp, clientIp, loadPendingTotp, loadTotpSecret, logAttempt, RateLimited, savePendingTotp, saveTotpSecret } from './_lib/supabase.js'
import { otpauthUrl, randomSecret, verifyTotp } from './_lib/totp.js'

/**
 * Setup Authenticator pada login pertama, atau verifikasi kode 6 digit pada login
 * berikutnya. `action = "start"` menerbitkan rahasia baru (hanya bila belum ada),
 * `action = "confirm"` menyimpan rahasia + kode yang sudah cocok.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  noStore(res)
  if (!allow(req, res, ['POST'])) return
  const email = pendingEmail(req)
  if (!email || !emailMatches(email)) return fail(res, 401, 'Sesi login kedaluwarsa. Masuk ulang.')

  const input = body(req)
  const action = str(input, 'action', 20) || 'confirm'
  const code = str(input, 'code', 10)

  try {
    // Rahasia dari env (bila diisi) selalu menang atas penyimpanan database.
    const fromEnv = (process.env.ADMIN_TOTP_SECRET ?? '').trim()
    const stored = fromEnv || (await loadTotpSecret())

    if (action === 'start') {
      if (stored) return fail(res, 400, 'Authenticator sudah pernah disiapkan. Masukkan kode 6 digit.')
      const secret = randomSecret(20)
      // Rahasia MENUNGGU di server (terenkripsi) — tidak pernah diterima
      // kembali dari body klien saat konfirmasi.
      await savePendingTotp(secret)
      return ok(res, { secret, otpauth: otpauthUrl(secret, email), issuer: 'MedicalPro' })
    }

    if (action === 'confirm') {
      // Rate limit: maks 10 gagal / 15 menit per IP (TOTP 6 digit bisa diforce).
      const ip = clientIp(req)
      try {
        await checkRate('totp', ip, 10, 15)
      } catch (e) {
        if (e instanceof RateLimited) return fail(res, 429, (e as Error).message)
        console.error('totp: rate check gagal (lanjut)', (e as Error).message)
      }
      const pending = await loadPendingTotp()
      const secret = stored || pending || ''
      if (!secret) return fail(res, 400, 'Authenticator belum disiapkan')
      if (!verifyTotp(secret, code)) {
        await logAttempt('totp', ip, false)
        return fail(res, 401, 'Kode OTP salah atau sudah kedaluwarsa')
      }
      if (!stored) {
        env('SESSION_SECRET') // memastikan kunci enkripsi tersedia
        await saveTotpSecret(seal(secret))
      }
      await clearPendingTotp()
      await logAttempt('totp', ip, true)
      issueSession(res, email)
      return ok(res, { state: 'authenticated' })
    }

    return fail(res, 400, 'Aksi tidak dikenal')
  } catch (e) {
    return fail(res, 500, (e as Error).message)
  }
}
