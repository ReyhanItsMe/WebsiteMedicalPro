import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { AddLicensePage } from './pages/AddLicense'
import { AddSchoolPage } from './pages/AddSchool'
import './styles.css'

/**
 * Rute situs: hanya `/` (landing), `/addschoolpage` dan `/addlicensepage`
 * (admin internal). Halaman admin sengaja tidak ditautkan dari UI publik dan
 * semua rute lain langsung dialihkan ke beranda.
 */
const path = window.location.pathname.replace(/\/+$/, '') || '/'
const isAdmin = path === '/addschoolpage' || path === '/addlicensepage'

if (!isAdmin && path !== '/') {
  window.location.replace('/')
}

const root = document.getElementById('root')
if (!root) throw new Error('Elemen #root tidak ditemukan')

createRoot(root).render(
  <StrictMode>
    {isAdmin ? (path === '/addlicensepage' ? <AddLicensePage /> : <AddSchoolPage />) : <App />}
  </StrictMode>,
)
