import type { VercelRequest, VercelResponse } from '@vercel/node'
import { emailMatches, verifyPassword } from './_lib/admin.js'
import { allow, body, fail, noStore, ok, str } from './_lib/http.js'
import { verifyLicense } from './_lib/license.js'
import { clearCookies, requireSession } from './_lib/session.js'
import { rpc , checkRate, clientIp } from './_lib/supabase.js'

interface PreviewResult {
  action: 'CREATE' | 'RENEW'
  school_name: string
  school_id: string | null
  current_expires_at: string | null
  new_expires_at: string
  new_grace_until: string
  duration_days: number
  plan: string
}

const MONTHS = [1, 3, 6, 12]

/** Ringkasan sebelum konfirmasi: nama sekolah (dari lisensi), aksi, dan tanggal berakhir baru. */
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
    // Sesi tidak valid/kedaluwarsa: buang cookie basi supaya browser tidak mengirim token rusak.
    clearCookies(res)
    return fail(res, 401, 'Sesi berakhir. Masuk ulang.')
  }

  const input = body(req)
  const licenseCode = str(input, 'license_code', 4000)
  const months = Number(input.months ?? 12)

  // Konfirmasi ulang password admin juga diperlukan di langkah pratinjau
  // agar ringkasan hanya terbuka untuk admin yang benar.
  if (!(await verifyPassword(str(input, 'password', 200)))) {
    return fail(res, 401, 'Password admin salah')
  }
  if (!MONTHS.includes(months)) return fail(res, 400, 'Durasi langganan tidak valid')

  try {
    const license = verifyLicense(licenseCode)
    const durationDays = months * 30
    const preview = await rpc<PreviewResult>('admin_license_preview', {
      p_school_name: license.school,
      p_offline_license_id: license.id,
      p_duration_days: durationDays,
    })
    return ok(res, { preview, license })
  } catch (e) {
    return fail(res, 400, (e as Error).message)
  }
}
