import type { VercelRequest, VercelResponse } from '@vercel/node'
import { b64url, env, fromB64url, hmac, timingSafeEqual } from './crypto.js'

const COOKIE = 'mp_admin'
const PENDING = 'mp_admin_pending'
/** Sesi berakhir otomatis setelah 1 jam tanpa aktivitas (sliding window). */
export const IDLE_SECONDS = 3600

type Claims = { v: 1; sub: string; iat: number; exp: number; stage: 'pending' | 'full' }

/** Umur absolut maksimum sesi (jam berjalan terus tidak memperpanjang). */
const MAX_AGE_SECONDS = 8 * 3600

function secret(): string {
  return env('SESSION_SECRET')
}

function sign(claims: Claims): string {
  const payload = b64url(Buffer.from(JSON.stringify(claims), 'utf8'))
  return `${payload}.${hmac(payload, secret())}`
}

function read(token: string | undefined): Claims | null {
  if (!token) return null
  const [payload, sig] = token.split('.')
  if (!payload || !sig) return null
  if (!timingSafeEqual(sig, hmac(payload, secret()))) return null
  try {
    const claims = JSON.parse(fromB64url(payload).toString('utf8')) as Claims
    if (claims.v !== 1 || typeof claims.exp !== 'number') return null
    if (claims.exp * 1000 < Date.now()) return null
    if (typeof claims.iat === 'number' && Date.now() / 1000 - claims.iat > MAX_AGE_SECONDS) return null
    return claims
  } catch {
    return null
  }
}

function readCookie(req: VercelRequest, name: string): string | undefined {
  const raw = req.headers.cookie ?? ''
  for (const part of raw.split(';')) {
    const [k, ...rest] = part.trim().split('=')
    if (k === name) return rest.join('=')
  }
  return undefined
}

/**
 * Menambahkan satu `Set-Cookie` tanpa menghapus yang sudah ada.
 *
 * Penting: `res.setHeader('Set-Cookie', ...)` **mengganti** nilai sebelumnya.
 * Sebelumnya `issueSession()` menulis cookie sesi lalu cookie "hapus pending",
 * sehingga cookie sesi `mp_admin` terbuang dan setiap permintaan sesudah login
 * selalu dijawab "Sesi berakhir. Masuk ulang." — akar masalah bug admin.
 */
function pushCookie(res: VercelResponse, cookie: string) {
  const prev = res.getHeader('Set-Cookie')
  const list: string[] = Array.isArray(prev) ? [...prev].map(String) : prev ? [String(prev)] : []
  list.push(cookie)
  res.setHeader('Set-Cookie', list)
}

function secureFlag(): string {
  return process.env.VERCEL_ENV === 'production' || process.env.NODE_ENV === 'production' ? '; Secure' : ''
}

function write(res: VercelResponse, name: string, value: string, maxAge: number) {
  pushCookie(res, `${name}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secureFlag()}`)
}

export function clearCookies(res: VercelResponse) {
  pushCookie(res, `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secureFlag()}`)
  pushCookie(res, `${PENDING}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secureFlag()}`)
}

/** Sesi sementara setelah password benar, hanya boleh dipakai untuk verifikasi TOTP. */
export function issuePending(res: VercelResponse, email: string) {
  const now = Math.floor(Date.now() / 1000)
  write(res, PENDING, sign({ v: 1, sub: email, iat: now, exp: now + 300, stage: 'pending' }), 300)
}

export function issueSession(res: VercelResponse, email: string) {
  const now = Math.floor(Date.now() / 1000)
  // Cookie sesi penuh + pembersihan cookie pending, keduanya harus sampai ke browser.
  write(res, COOKIE, sign({ v: 1, sub: email, iat: now, exp: now + IDLE_SECONDS, stage: 'full' }), IDLE_SECONDS)
  write(res, PENDING, '', 0)
}

export function pendingEmail(req: VercelRequest): string | null {
  const claims = read(readCookie(req, PENDING))
  return claims && claims.stage === 'pending' ? claims.sub : null
}

/** Sesi penuh + perpanjangan otomatis (setiap aktivitas menggeser batas 1 jam). */
export function requireSession(req: VercelRequest, res: VercelResponse): string | null {
  const claims = read(readCookie(req, COOKIE))
  if (!claims || claims.stage !== 'full') return null
  const now = Math.floor(Date.now() / 1000)
  write(res, COOKIE, sign({ ...claims, iat: now, exp: now + IDLE_SECONDS }), IDLE_SECONDS)
  return claims.sub
}
