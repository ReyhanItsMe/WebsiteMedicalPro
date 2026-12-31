import type { VercelRequest, VercelResponse } from '@vercel/node'
import { emailMatches, verifyPassword } from './_lib/admin.js'
import { allow, body, fail, noStore, ok, str } from './_lib/http.js'
import { verifyLicense } from './_lib/license.js'
import { clearCookies, requireSession } from './_lib/session.js'
import { rpc } checkRate, clientIp } from './_lib/supabase.js'

const MONTHS = [1, 3, 6, 12]

interface GrantResult {
  action: 'CREATE' | 'RENEW'
  school_id: string
  school_name: string
  license_id: string
  plan: string
  duration_days: number
  starts_at: string
  expires_at: string
  grace_until: string
  grace_days?: number
  renewed_count: number
  /** Token yang dibagikan ke sekolah (dipakai di aplikasi → Verifikasi). */
  cloud_token?: string
}

/**
 * Eksekusi penulisan ke Supabase: buat sekolah + lisensi Cloud, atau perpanjang
 * dari tanggal berakhir yang sedang berjalan. Wajib konfirmasi password admin.
 */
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
  if (!MONTHS.includes(months)) return fail(res, 400, 'Durasi langganan tidak valid')
  if (!(await verifyPassword(str(input, 'password', 200)))) {
    return fail(res, 401, 'Password admin salah')
  }

  try {
    const license = verifyLicense(licenseCode)
    const result = await rpc<GrantResult>('admin_grant_cloud_license', {
      p_school_name: license.school,
      p_offline_license_id: license.id,
      p_username: str(input, 'username', 60) || 'admin-uks',
      p_plan: license.tier === 'PMR' ? 'PMR' : 'SCHOOL',
      p_duration_days: months * 30,
      p_level: str(input, 'level', 10) || 'SMA',
    })
    return ok(res, { result })
  } catch (e) {
    return fail(res, 400, (e as Error).message)
  }
}
