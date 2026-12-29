import type { VercelRequest, VercelResponse } from '@vercel/node'

export type Json = Record<string, unknown>

export function ok(res: VercelResponse, body: Json = {}) {
  res.status(200).json({ ok: true, ...body })
}

export function fail(res: VercelResponse, status: number, error: string) {
  res.status(status).json({ ok: false, error })
}

/** Hanya metode tertentu yang dilayani; selain itu 405. */
export function allow(req: VercelRequest, res: VercelResponse, methods: string[]): boolean {
  if (methods.includes(req.method ?? 'GET')) return true
  res.setHeader('Allow', methods.join(', '))
  fail(res, 405, 'Metode tidak diizinkan')
  return false
}

export function body(req: VercelRequest): Json {
  const raw = req.body
  if (!raw) return {}
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw)
      return typeof parsed === 'object' && parsed !== null ? (parsed as Json) : {}
    } catch {
      return {}
    }
  }
  return typeof raw === 'object' ? (raw as Json) : {}
}

export function str(source: Json, key: string, max = 4000): string {
  const v = source[key]
  return typeof v === 'string' ? v.trim().slice(0, max) : ''
}

export function noStore(res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store, max-age=0')
  res.setHeader('X-Robots-Tag', 'noindex, nofollow')
}
