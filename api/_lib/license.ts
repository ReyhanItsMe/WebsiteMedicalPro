import crypto from 'node:crypto'
import { env, fromB64url } from './crypto.js'

export interface LicensePayload {
  school: string
  tier: string
  issued_at: string
  id: string
}

function publicKey(): crypto.KeyObject {
  const raw = env('LICENSE_PUBLIC_KEY')
  if (raw.includes('BEGIN PUBLIC KEY')) {
    return crypto.createPublicKey(raw)
  }
  const bytes = /^[0-9a-fA-F]{64}$/.test(raw)
    ? Buffer.from(raw, 'hex')
    : fromB64url(raw.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''))
  if (bytes.length !== 32) {
    throw new Error('LICENSE_PUBLIC_KEY harus 32 byte Ed25519 (base64/base64url/hex) atau PEM')
  }
  return crypto.createPublicKey({
    key: { kty: 'OKP', crv: 'Ed25519', x: bytes.toString('base64url') },
    format: 'jwk',
  })
}

/** Kode lisensi offline MedicalPro: `MEDPRO.<payload>.<tanda tangan Ed25519>`. */
export function verifyLicense(code: string): LicensePayload {
  const parts = code.trim().split('.')
  if (parts.length !== 3 || parts[0] !== 'MEDPRO') {
    throw new Error('Format kode lisensi tidak valid (harus MEDPRO.…)')
  }
  const payloadBytes = fromB64url(parts[1])
  const sig = fromB64url(parts[2])
  if (sig.length !== 64) throw new Error('Panjang tanda tangan lisensi tidak valid')
  const valid = crypto.verify(null, payloadBytes, publicKey(), sig)
  if (!valid) throw new Error('Tanda tangan lisensi tidak valid atau kode telah diubah')

  const payload = JSON.parse(payloadBytes.toString('utf8')) as LicensePayload
  const school = (payload.school ?? '').trim()
  const tier = (payload.tier ?? '').trim()
  const id = (payload.id ?? '').trim()
  if (!school) throw new Error('Nama sekolah pada lisensi kosong')
  if (!id) throw new Error('ID lisensi pada kode kosong')
  if (tier !== 'SCHOOL' && tier !== 'PMR') throw new Error(`Tier lisensi '${tier}' tidak dikenal`)
  return { school, tier, issued_at: (payload.issued_at ?? '').trim(), id }
}
