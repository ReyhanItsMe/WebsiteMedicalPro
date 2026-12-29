import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Semua aset lokal (tanpa CDN/font eksternal) supaya halaman tetap utuh offline.
export default defineConfig({
  plugins: [react()],
  server: { host: true, allowedHosts: true, port: 5173 },
  preview: { host: true, allowedHosts: true, port: 4173 },
  build: { outDir: 'dist', assetsInlineLimit: 4096 },
})
