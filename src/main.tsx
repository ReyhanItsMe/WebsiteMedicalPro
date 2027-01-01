import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { AddLicensePage } from './pages/AddLicense'
import { AddSchoolPage } from './pages/AddSchool'
import { AdminPage } from './pages/AdminPage'
import { PrivacyPage, TermsPage } from './pages/Legal'
import './styles.css'

/**
 * Rute situs: `/` (landing), `/terms` & `/privacy` (legal publik, ditautkan dari
 * footer dan dari checkbox persetujuan di aplikasi), serta `/addschoolpage` dan
 * `/addlicensepage` (admin internal, tidak ditautkan publik). Rute lain dialihkan
 * ke beranda.
 */
const path = window.location.pathname.replace(/\/+$/, '') || '/'
const isAdmin = path === '/addschoolpage' || path === '/addlicensepage'
const isLegal = path === '/privacy' || path === '/terms'
const isDashboard = path === '/admin'

if (!isAdmin && !isLegal && !isDashboard && path !== '/') {
  window.location.replace('/')
}

const root = document.getElementById('root')
if (!root) throw new Error('Elemen #root tidak ditemukan')

createRoot(root).render(
  <StrictMode>
    {isAdmin ? (
      path === '/addlicensepage' ? (
        <AddLicensePage />
      ) : (
        <AddSchoolPage />
      )
    ) : isDashboard ? (
      <AdminPage />
    ) : isLegal ? (
      path === '/privacy' ? (
        <PrivacyPage />
      ) : (
        <TermsPage />
      )
    ) : (
      <App />
    )}
  </StrictMode>,
)
