import type { VercelRequest, VercelResponse } from '@vercel/node'
import { emailMatches, verifyPassword } from './_lib/admin'
import { allow, body, fail, noStore, ok, str } from './_lib/http'
import { issuePending } from './_lib/session'
import { loadTotpSecret } from './_lib/supabase'

/** Langkah 1: email + password admin. Belum memberi sesi penuh. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  noStore(res)
  if (!allow(req, res, ['POST'])) return
  const input = body(req)
  const email = str(input, 'email', 200)
  const password = str(input, 'password', 200)
  if (!email || !password) return fail(res, 400, 'Email dan password wajib diisi')

  const emailOk = emailMatches(email)
  // Password selalu diperiksa walau email salah, supaya waktu balasan tidak membocorkan apa pun.
  const passwordOk = await verifyPassword(password)
  if (!emailOk || !passwordOk) {
    await new Promise((r) => setTimeout(r, 350))
    return fail(res, 401, 'Email atau password admin salah')
  }

  issuePending(res, email)
  const secret = await loadTotpSecret()
  return ok(res, { next: secret ? 'totp' : 'setup' })
}
