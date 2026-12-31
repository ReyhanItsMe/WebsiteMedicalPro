import crypto from 'node:crypto'
import type { VercelRequest, VercelResponse } from '@vercel/node'
import { emailMatches, verifyPassword } from './_lib/admin.js'
import { allow, body, fail, noStore, ok, str } from './_lib/http.js'
import { clearCookies, requireSession } from './_lib/session.js'
import { verifyLicense, type LicensePayload } from './_lib/license.js'
import { rest } checkRate, clientIp } from './_lib/supabase.js'

/**
 * Penerbitan kode lisensi offline (`MEDPRO.<payload>.<tanda tangan Ed25519>`)
 * langsung dari website — memindahkan alur yang dulu manual lewat GitHub Actions.
 *
 * Private key dibaca dari env `LICENSE_PRIVATE_KEY` (PEM PKCS8, atau seed 32 byte
 * dalam hex/base64/base64url — format yang sama dengan `tools/keygen/private.key`).
 * Bila `LICENSE_PUBLIC_KEY` juga tersedia, hasil tanda tangan diperiksa silang
 * sebelum dikirim supaya kode yang salah tidak pernah keluar dari server.
 */

interface Issued {
  code: string
  license_id: string
  school: string
  tier: string
  issued_at: string
}

function b64url(b: Buffer): string {
  return b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromB64(raw: string): Buffer {
  const norm = raw.trim().replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '')
  return Buffer.from(norm, 'base64')
}

/** Private key Ed25519 dari env; menerima PEM atau seed mentah 32 byte. */
function privateKey(): crypto.KeyObject {
  const raw = (process.env.LICENSE_PRIVATE_KEY ?? '').trim()
  if (!raw) {
    throw new Error('LICENSE_PRIVATE_KEY belum diisi di Vercel Environment Variables')
  }
  if (raw.includes('BEGIN')) {
    return crypto.createPrivateKey(raw)
  }
  const bytes = /^[0-9a-fA-F]{64}$/.test(raw) ? Buffer.from(raw, 'hex') : fromB64(raw)
  if (bytes.length !== 32) {
    throw new Error('LICENSE_PRIVATE_KEY harus PEM Ed25519 atau seed 32 byte (hex/base64)')
  }
  // PKCS8 DER = prefix tetap + seed 32 byte. JWK privat yang hanya memuat `d`
  // ditolak Node ("Invalid JWK OKP key") karena JWK OKP privat wajib memuat `x`;
  // menghitung `x` berarti menurunkan kunci publik dulu — jadi langsung DER saja.
  const der = Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), bytes])
  return crypto.createPrivateKey({ key: der, format: 'der', type: 'pkcs8' })
}

/** Pemeriksaan silang dengan public key tertanam di aplikasi (bila env tersedia). */
function crossCheck(code: string): void {
  const pub = (process.env.LICENSE_PUBLIC_KEY ?? '').trim()
  if (!pub) return
  const parts = code.split('.')
  const payloadBytes = fromB64(parts[1])
  const sig = fromB64(parts[2])
  let key: crypto.KeyObject
  if (pub.includes('BEGIN PUBLIC KEY')) {
    key = crypto.createPublicKey(pub)
  } else {
    const bytes = /^[0-9a-fA-F]{64}$/.test(pub) ? Buffer.from(pub, 'hex') : fromB64(pub)
    if (bytes.length !== 32) throw new Error('LICENSE_PUBLIC_KEY tidak valid (bukan Ed25519 32 byte)')
    key = crypto.createPublicKey({
      key: { kty: 'OKP', crv: 'Ed25519', x: bytes.toString('base64url') },
      format: 'jwk',
    })
  }
  if (!crypto.verify(null, payloadBytes, key, sig)) {
    throw new Error('Tanda tangan gagal diperiksa silang dengan LICENSE_PUBLIC_KEY — kode TIDAK diterbitkan')
  }
}

function slug(school: string): string {
  const s = school
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
  return s || 'sekolah'
}

function issue(school: string, tier: 'SCHOOL' | 'PMR', licenseId: string, issuedAt: string): Issued {
  const id = licenseId.trim() || `medpro-${slug(school)}-${issuedAt.replace(/-/g, '')}`
  // Payload identik dengan tools/keygen: kunci school, tier, issued_at, id —
  // aplikasi mem-parse JSON sehingga urutan hanya memengaruhi kebiasaan tampil.
  const payload: LicensePayload = { school, tier, issued_at: issuedAt, id }
  const bytes = Buffer.from(JSON.stringify(payload), 'utf8')
  const sig = crypto.sign(null, bytes, privateKey())
  const code = `MEDPRO.${b64url(bytes)}.${b64url(sig)}`
  crossCheck(code)
  // Pemeriksaan kedua: jalankan verifier yang sama dengan endpoint /api/grant.
  const checked = verifyLicense(code)
  if (checked.school !== school || checked.tier !== tier || checked.id !== id) {
    throw new Error('Pemeriksaan silang isi lisensi gagal — kode TIDAK diterbitkan')
  }
  return { code, license_id: id, school, tier, issued_at: issuedAt }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  noStore(res)
  if (!allow(req, res, ['POST'])) return
  const email = requireSession(req, res)
  const ip = clientIp(req)
  try {
    await checkRate('grant', ip, 60, 15)
  } catch {
    /* rate check gagal: lanjut (sesi + password + TOTP tetap melindungi) */
  }
  if (!email || !emailMatches(email)) {
    clearCookies(res)
    return fail(res, 401, 'Sesi berakhir. Masuk ulang.')
  }

  const input = body(req)
  const password = str(input, 'password', 200)
  if (!(await verifyPassword(password))) {
    await new Promise((r) => setTimeout(r, 350))
    return fail(res, 401, 'Password admin salah')
  }

  const school = str(input, 'school', 120).trim()
  if (school.length < 4) return fail(res, 400, 'Nama sekolah minimal 4 karakter')

  const tierInput = str(input, 'tier', 10).toUpperCase()
  const tier: 'SCHOOL' | 'PMR' = tierInput === 'PMR' ? 'PMR' : 'SCHOOL'

  const issuedAt = (() => {
    const raw = str(input, 'issued_at', 10).trim()
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw
    return new Date().toISOString().slice(0, 10)
  })()

  const licenseId = str(input, 'license_id', 80)
  if (licenseId && !/^[a-zA-Z0-9._-]{3,80}$/.test(licenseId)) {
    return fail(res, 400, 'ID lisensi hanya boleh huruf, angka, titik, garis, dan strip (3–80 karakter)')
  }

  try {
    const result = issue(school, tier, licenseId, issuedAt)
    // Kode wajib tercatat di daftar resmi server (license_codes) — aplikasi
    // menolak aktivasi kode yang tidak ada di daftar itu.
    let registered = true
    let warning: string | null = null
    try {
      await rest('license_codes', {
        method: 'POST',
        headers: { prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify([
          {
            code: result.code,
            kind: 'OFFLINE',
            tier: result.tier,
            note: `${result.license_id} · ${result.school} · terbit ${result.issued_at}`,
          },
        ]),
      })
    } catch {
      registered = false
      warning =
        'Kode terbit tetapi GAGAL dicatat ke daftar resmi server; aktivasi di aplikasi akan ditolak. Terbitkan ulang dengan data yang sama (kode yang sama akan terbentuk kembali).'
    }
    return ok(res, { result, registered, warning })
  } catch (e) {
    return fail(res, 503, (e as Error).message)
  }
}
