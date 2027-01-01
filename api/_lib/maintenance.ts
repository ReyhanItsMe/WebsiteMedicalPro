import { deleteObject, downloadText, ensureBucket, getConfigInt, logAdmin, uploadText } from './adminlib.js'
import { rest, rpc, type Json } from './supabase.js'

// ============================================================
// ENGINE MAINTENANCE (dipakai tombol manual & scheduler cron).
// Urutan wajib sesuai spesifikasi; tiap langkah dicatat di
// admin_maintenance_runs.steps; bersifat idempoten:
//   * pembersihan = DELETE dengan filter retensi (0 baris saat diulang),
//   * backup baru diberi nama unik per waktu (tidak menimpa).
// Aturan kegagalan: cleanup TIDAK dijalankan bila backup gagal;
// retry otomatis (cron tiap 6 jam) tidak mengulang yang sudah berhasil.
// ============================================================

const RUNS = 'admin_maintenance_runs'
const BACKUPS = 'admin_backups'

interface Step {
  step: string
  status: 'ok' | 'failed' | 'skipped'
  ms: number
  detail?: string
}

interface DbStats {
  db_size: number
  version: string
  connections: number
  max_connections: number
  tables: { table: string; total_bytes: number; est_rows: number }[]
}

export async function dbStats(): Promise<DbStats> {
  return await rpc<DbStats>('admin_database_stats', {})
}

/** Buat baris run RUNNING. Kembalikan null bila sudah ada run berjalan (lock terdistribusi). */
export async function acquireRun(kind: 'scheduled' | 'manual' | 'retry', trigger: string): Promise<number | null> {
  try {
    const rows = await rest<Array<{ id: number }>>(RUNS, {
      method: 'POST',
      headers: { prefer: 'return=representation', 'prefer-reason': 'integrity violation' },
      body: JSON.stringify([{ kind, trigger, status: 'RUNNING', size_before: (await dbStats()).db_size }]),
    })
    return rows[0]?.id ?? null
  } catch {
    // Pelanggaran unique partial index = sudah ada maintenance berjalan.
    return null
  }
}

async function finishRun(id: number, patch: Json): Promise<void> {
  await rest(`${RUNS}?id=eq.${id}`, { method: 'PATCH', headers: { prefer: 'return=minimal' }, body: JSON.stringify(patch) })
}

// ---------- Backup ----------

/** Tabel wajib dalam backup: data operasional sekolah (TIDAK boleh hilang). */
const BACKUP_TABLES = [
  'schools',
  'school_account',
  'school_members',
  'licenses',
  'school_settings',
  'classes',
  'patients',
  'patient_flags',
  'emergency_contacts',
  'volunteers',
  'treatments',
  'treatment_items',
  'treatment_handlers',
  'inventory_items',
  'inventory_batches',
  'stock_mutations',
  'duty_schedules',
  'duty_attendances',
  'duty_holidays',
  'duty_active_days',
  'sanction_logs',
  'cash_transactions',
  'rab_plans',
  'rab_items',
  'medical_assets',
  'calendar_events',
  'notifications',
  'letters',
  'daily_checklists',
  'shopping_items',
]

/** Ekspor tabel sekolah (paginasi 5000) → satu JSON di bucket `backups`. Juga dipakai Backup Now. */
export async function createBackupStandalone(runId: number | null, kind: 'pre-maintenance' | 'manual'): Promise<{ id: number; path: string }> {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
  const path = `backup-${stamp}-${kind}.json`
  const inserts = await rest<Array<{ id: number }>>(BACKUPS, {
    method: 'POST',
    headers: { prefer: 'return=representation' },
    body: JSON.stringify([{ kind, status: 'CREATING', path, run_id: runId }]),
  })
  const id = inserts[0]?.id ?? -1
  try {
    await ensureBucket('backups')
    const payload: Record<string, unknown> = { created_at: new Date().toISOString(), kind, tables: {} }
    const rowCounts: Record<string, number> = {}
    for (const table of BACKUP_TABLES) {
      const rows: Record<string, unknown>[] = []
      let offset = 0
      for (;;) {
        const chunk = await rest<Record<string, unknown>[]>(`${table}?select=*&limit=5000&offset=${offset}`)
        if (!Array.isArray(chunk) || chunk.length === 0) break
        rows.push(...chunk)
        if (chunk.length < 5000) break
        offset += 5000
        if (offset > 100_000) break // jaring pengaman: tabel raksasa tidak menggantung
      }
      payload.tables = { ...(payload.tables as object), [table]: rows }
      rowCounts[table] = rows.length
    }
    const content = JSON.stringify(payload)
    await uploadText('backups', path, content)
    // VERIFIKASI: unduh ulang & pastikan JSON terbaca + jumlah baris cocok.
    const back = await downloadText('backups', path)
    const parsed = JSON.parse(back) as { tables: Record<string, unknown[]> }
    let okCount = 0
    for (const [t, rows] of Object.entries(parsed.tables)) if (rows.length === rowCounts[t]) okCount++
    const verified = okCount === Object.keys(rowCounts).length
    await rest(`${BACKUPS}?id=eq.${id}`, {
      method: 'PATCH',
      headers: { prefer: 'return=minimal' },
      body: JSON.stringify({
        status: verified ? 'OK' : 'FAILED',
        size_bytes: content.length,
        row_counts: rowCounts,
        verified,
        error: verified ? null : `verifikasi: ${okCount}/${Object.keys(rowCounts).length} tabel cocok`,
      }),
    })
    await logAdmin('backup', verified ? 'ok' : 'failed', `Backup ${kind} ${verified ? 'berhasil & terverifikasi' : 'gagal verifikasi'}: ${path}`, undefined, { path, size: content.length })
    if (!verified) throw new Error('Backup gagal verifikasi — cleanup dibatalkan')
    // Kebijakan retensi: simpan N backup OK terbaru (admin_config.backup_keep).
    // TIDAK PERNAH menghapus backup valid terakhir & tidak menyentuh backup gagal
    // (tetap tersimpan untuk diagnosis).
    try {
      const keep = await getConfigInt('backup_keep', 6)
      const okRows = await rest<Array<{ id: number; path: string | null }>>(
        `${BACKUPS}?status=eq.OK&order=created_at.desc&select=id,path`,
      )
      for (const b of okRows.slice(keep)) {
        if (b.path) await deleteObject('backups', b.path)
        await rest(`${BACKUPS}?id=eq.${b.id}`, { method: 'DELETE' })
        await logAdmin('backup', 'info', `Backup lama dihapus sesuai retensi (keep=${keep}): ${b.path}`)
      }
    } catch (e) {
      await logAdmin('backup', 'warning', `Retensi backup dilewati: ${(e as Error).message.slice(0, 150)}`)
    }
    return { id, path }
  } catch (e) {
    const msg = (e as Error).message
    await rest(`${BACKUPS}?id=eq.${id}`, { method: 'PATCH', headers: { prefer: 'return=minimal' }, body: JSON.stringify({ status: 'FAILED', error: msg }) })
    await logAdmin('backup', 'failed', `Backup ${kind} gagal: ${msg}`, undefined, { path })
    throw e
  }
}

// ---------- Retensi & cleanup ----------

interface Retensi {
  ret_processed_days: number
  ret_attempts_days: number
  ret_pair_days: number
  ret_pulse_days: number
  ret_logs_days: number
}

async function retensi(): Promise<Retensi> {
  return {
    ret_processed_days: await getConfigInt('ret_processed_days', 30),
    ret_attempts_days: await getConfigInt('ret_attempts_days', 90),
    ret_pair_days: await getConfigInt('ret_pair_days', 30),
    ret_pulse_days: await getConfigInt('ret_pulse_days', 30),
    ret_logs_days: await getConfigInt('ret_logs_days', 365),
  }
}

// ---------- Mesin utama ----------

/** Jalankan seluruh alur maintenance untuk run yang sudah diakuisisi. */
export async function runMaintenance(runId: number, kind: 'scheduled' | 'manual' | 'retry'): Promise<void> {
  const t0 = Date.now()
  const steps: Step[] = []
  const rec = (step: string, status: Step['status'], ms: number, detail?: string) => steps.push({ step, status, ms, detail })

  // 1) Koneksi database.
  let s: DbStats | null = null
  let mt = Date.now()
  try {
    s = await dbStats()
    if (!s.db_size) throw new Error('db_size kosong')
    rec('1-koneksi', 'ok', Date.now() - mt, `db ${s.version} · ${s.connections}/${s.max_connections} koneksi`)
  } catch (e) {
    rec('1-koneksi', 'failed', Date.now() - mt, (e as Error).message)
    await finishRun(runId, { status: 'FAILED', finished_at: new Date().toISOString(), duration_ms: Date.now() - t0, steps: JSON.parse(JSON.stringify(steps)), error: 'Database tidak dapat dihubungi' })
    return
  }

  // 2) Integritas dasar (ukuran & statistik tersedia — Postgres tak punya PRAGMA).
  mt = Date.now()
  const tables = s.tables?.length ?? 0
  rec('2-integritas', tables > 0 ? 'ok' : 'failed', Date.now() - mt, `${tables} tabel terstatistik`)
  if (tables === 0) {
    await finishRun(runId, { status: 'FAILED', finished_at: new Date().toISOString(), duration_ms: Date.now() - t0, steps: JSON.parse(JSON.stringify(steps)), error: 'Statistik tabel kosong' })
    return
  }

  // 3) Status operasi & sinkronisasi berjalan: tidak boleh ada run lain.
  mt = Date.now()
  const running = await rest<Array<{ id: number }>>(`${RUNS}?status=eq.RUNNING&id=neq.${runId}&select=id`)
  rec('3-operasi-berjalan', running.length ? 'skipped' : 'ok', Date.now() - mt, running.length ? `ada ${running.length} run lain berjalan` : 'tidak ada sinkronisasi yang tertahan')

  // 4+5) Backup sebelum cleanup + verifikasi.
  let backupId: number | null = null
  mt = Date.now()
  try {
    const b = await createBackupStandalone(runId, 'pre-maintenance')
    backupId = b.id
    rec('4-backup', 'ok', Date.now() - mt, b.path)
    rec('5-verifikasi-backup', 'ok', 0, 'unduh ulang + jumlah baris cocok')
  } catch (e) {
    rec('4-backup', 'failed', Date.now() - mt, (e as Error).message)
    await finishRun(runId, {
      status: 'FAILED',
      finished_at: new Date().toISOString(),
      duration_ms: Date.now() - t0,
      steps: JSON.parse(JSON.stringify(steps)),
      error: 'Backup gagal — cleanup dibatalkan (aturan: jangan hapus tanpa backup)',
      backup_id: backupId,
    })
    await logAdmin('maintenance', 'failed', `Maintenance run #${runId} berhenti: backup gagal`, undefined, { steps })
    return
  }

  // 6) Pembersihan sesuai retensi (idempoten).
  mt = Date.now()
  let cleaned: Json = {}
  try {
    const r = await retensi()
    cleaned = await rpc<Json>('admin_maintenance_cleanup', {
      p_processed_days: r!.ret_processed_days,
      p_attempts_days: r!.ret_attempts_days,
      p_pair_days: r!.ret_pair_days,
      p_pulse_days: r!.ret_pulse_days,
      p_logs_days: r!.ret_logs_days,
    })
    const total = Object.values(cleaned as Record<string, number>).reduce((a, b) => a + (Number(b) || 0), 0)
    rec('6-pembersihan', 'ok', Date.now() - mt, `${total} baris teknis dibersihkan (${Object.keys(cleaned as object).join(', ')})`)
  } catch (e) {
    rec('6-pembersihan', 'failed', Date.now() - mt, (e as Error).message)
    await finishRun(runId, {
      status: 'FAILED',
      finished_at: new Date().toISOString(),
      duration_ms: Date.now() - t0,
      steps: JSON.parse(JSON.stringify(steps)),
      error: `Pembersihan gagal: ${(e as Error).message}`,
      backup_id: backupId,
      cleaned: JSON.parse(JSON.stringify(cleaned)),
    })
    return
  }

  // 7) Optimasi ringan (ANALYZE).
  mt = Date.now()
  try {
    await rpc<boolean>('admin_maintenance_analyze', {})
    rec('7-optimasi', 'ok', Date.now() - mt, 'ANALYZE selesai (VACUUM = autovacuum)')
  } catch (e) {
    rec('7-optimasi', 'failed', Date.now() - mt, (e as Error).message)
  }

  // 8) Integritas setelah maintenance.
  mt = Date.now()
  let sizeAfter = s.db_size
  try {
    const s2 = await dbStats()
    sizeAfter = s2.db_size
    rec('8-integritas-akhir', 'ok', Date.now() - mt, `db_size ${(sizeAfter / 1048576).toFixed(2)} MB · ${(s2.tables?.length ?? 0)} tabel`)
  } catch (e) {
    rec('8-integritas-akhir', 'failed', Date.now() - mt, (e as Error).message)
  }

  // 9) Catat hasil + 10) laporan tersimpan (UI membaca tabel ini).
  await finishRun(runId, {
    status: 'SUCCESS',
    finished_at: new Date().toISOString(),
    duration_ms: Date.now() - t0,
    size_after: sizeAfter,
    steps: JSON.parse(JSON.stringify(steps)),
    cleaned: JSON.parse(JSON.stringify(cleaned)),
    backup_id: backupId,
    error: null,
  })
  await logAdmin('maintenance', 'ok', `Maintenance ${kind} run #${runId} selesai dalam ${((Date.now() - t0) / 1000).toFixed(1)} dtk`, undefined, {
    cleaned,
    backup_id: backupId,
    size_after: sizeAfter,
  })
}

/** Ambil run RUNNING yang macet (>15 mnt) dan tandai gagal — server restart safety. */
export async function reapStaleRuns(): Promise<number> {
  const stale = await rest<Array<{ id: number }>>(
    `${RUNS}?status=eq.RUNNING&started_at=lt.${new Date(Date.now() - 15 * 60000).toISOString()}&select=id`,
  )
  if (!stale.length) return 0
  for (const r of stale) {
    await finishRun(r.id, { status: 'FAILED', finished_at: new Date().toISOString(), error: 'Run macet >15 menit (instance restart) — siap di-retry' })
    await logAdmin('maintenance', 'warning', `Run #${r.id} macet ditandai gagal (restart server)`)
  }
  return stale.length
}

export { BACKUP_TABLES }
