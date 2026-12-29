// Nomor WhatsApp tujuan semua tombol (format internasional tanpa tanda +).
export const WA_NUMBER = '6283177694170'

/** Pesan chat yang sudah terisi otomatis saat tombol WhatsApp diklik. */
export function waLink(message: string): string {
  return `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(message)}`
}

export const WA_GENERAL = `Halo MedicalPro 👋

Saya ingin bertanya soal MedicalPro untuk UKS sekolah.

• Nama sekolah / instansi:
• Perkiraan jumlah relawan (HP):
• Rencana pakai: Offline / LAN atau Cloud:
• Ingin coba dulu atau langsung aktivasi:

Mohon dibantu info paket, kode lisensi, dan invoice/SPJ-nya. Terima kasih.`

export function waMessageFor(planName: string, note: string): string {
  return `Halo MedicalPro 👋

Saya ingin mengambil lisensi *${planName}* (${note}).

• Nama sekolah / instansi:
• Alamat / kota:
• Perkiraan jumlah relawan (HP):
• Perangkat host (laptop UKS) sudah siap:
• Kebutuhan khusus (kop surat, logo sekolah, invoice SPJ):

Mohon info kode lisensi + cara aktivasi, dan invoice SPJ-nya. Terima kasih.`
}
