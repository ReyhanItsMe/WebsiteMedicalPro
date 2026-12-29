import type { VercelRequest, VercelResponse } from '@vercel/node'
import { adminConfigured, emailMatches } from './_lib/admin.js'
import { env } from './_lib/crypto.js'
import { allow, fail, noStore, ok } from './_lib/http.js'
import { pendingEmail, requireSession } from './_lib/session.js'
import { loadTotpSecret } from './_lib/supabase.js'

/** Status sesi untuk halaman admin: belum masuk, perlu setup TOTP, atau sudah masuk. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  noStore(res)
  if (!allow(req, res, ['GET'])) return
  try {
    env('SESSION_SECRET')
    // Halaman admin belum siap dipakai: tampilkan panduan env, bukan error mentah.
    if (!adminConfigured()) return ok(res, { state: 'offline' })
    const session = requireSession(req, res)
    if (session && emailMatches(session)) {
      return ok(res, { state: 'authenticated', email: session })
    }
    const pending = pendingEmail(req)
    if (pending && emailMatches(pending)) {
      const secret = await loadTotpSecret()
      return ok(res, { state: secret ? 'need_totp' : 'need_setup' })
    }
    return ok(res, { state: 'anonymous' })
  } catch (e) {
    return fail(res, 500, (e as Error).message)
  }
}

// Dipakai juga oleh modul lain agar tidak ada impor melingkar.
export type { VercelRequest, VercelResponse }
