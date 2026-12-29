import crypto from 'node:crypto'

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

export function randomSecret(bytes = 20): string {
  const buf = crypto.randomBytes(bytes)
  let out = ''
  let bits = 0
  let value = 0
  for (const byte of buf) {
    value = (value << 8) | byte
    bits += 8
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  return out
}

export function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, '')
  let bits = 0
  let value = 0
  const bytes: number[] = []
  for (const ch of clean) {
    const idx = ALPHABET.indexOf(ch)
    if (idx < 0) continue
    value = (value << 5) | idx
    bits += 5
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255)
      bits -= 8
    }
  }
  return Buffer.from(bytes)
}

function hotp(secret: string, counter: number, digits = 6): string {
  const buf = Buffer.alloc(8)
  buf.writeUInt32BE(Math.floor(counter / 2 ** 32), 0)
  buf.writeUInt32BE(counter % 2 ** 32, 4)
  const digest = crypto.createHmac('sha1', base32Decode(secret)).update(buf).digest()
  const offset = digest[digest.length - 1] & 0x0f
  const code =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff)
  return (code % 10 ** digits).toString().padStart(digits, '0')
}

/** Kode 6 digit 30 detik, toleransi ±1 langkah (jam perangkat bisa meleset sedikit). */
export function verifyTotp(secret: string, code: string): boolean {
  const digits = code.replace(/\D/g, '')
  if (digits.length !== 6) return false
  const step = 30
  const counter = Math.floor(Date.now() / 1000 / step)
  for (const drift of [-1, 0, 1]) {
    const candidate = hotp(secret, counter + drift)
    if (crypto.timingSafeEqual(Buffer.from(candidate), Buffer.from(digits))) return true
  }
  return false
}

export function otpauthUrl(secret: string, account: string): string {
  const label = encodeURIComponent(`MedicalPro Admin:${account}`)
  return `otpauth://totp/${label}?secret=${secret}&issuer=MedicalPro&algorithm=SHA1&digits=6&period=30`
}
