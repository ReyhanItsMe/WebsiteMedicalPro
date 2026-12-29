import type { VercelRequest, VercelResponse } from '@vercel/node'
import { allow, noStore, ok } from './_lib/http.js'
import { clearCookies } from './_lib/session.js'

export default function handler(req: VercelRequest, res: VercelResponse) {
  noStore(res)
  if (!allow(req, res, ['POST'])) return
  clearCookies(res)
  return ok(res)
}
