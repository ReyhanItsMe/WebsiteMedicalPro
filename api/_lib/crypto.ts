import crypto from 'node:crypto'

/** Rahasia dari env; gagal cepat bila belum diisi. */
export function env(name: string): string {
  const v = process.env[name]
  if (!v || !v.trim()) throw new Error(`Environment variable ${name} belum diisi`)
  return v.trim()
}

export function b64url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function fromB64url(text: string): Buffer {
  return Buffer.from(text.replace(/-/g, '+').replace(/_/g, '/'), 'base64')
}

export function hmac(value: string, secret: string): string {
  return b64url(crypto.createHmac('sha256', secret).update(value).digest())
}

export function timingSafeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && crypto.timingSafeEqual(x, y)
}

/** Kunci AES-256-GCM diturunkan dari SESSION_SECRET (HKDF-SHA256). */
function key(): Buffer {
  return Buffer.from(crypto.hkdfSync('sha256', env('SESSION_SECRET'), 'medicalpro-admin', 'totp-secret', 32))
}

/** Enkripsi rahasia TOTP sebelum disimpan di database. */
export function seal(plain: string): string {
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv)
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  return `${b64url(iv)}.${b64url(enc)}.${b64url(cipher.getAuthTag())}`
}

export function unseal(sealed: string): string {
  const [iv, data, tag] = sealed.split('.')
  if (!iv || !data || !tag) throw new Error('Data rahasia rusak')
  const decipher = crypto.createDecipheriv('aes-256-gcm', key(), fromB64url(iv))
  decipher.setAuthTag(fromB64url(tag))
  return Buffer.concat([decipher.update(fromB64url(data)), decipher.final()]).toString('utf8')
}
