/// <reference types="vite/client" />

// TypeScript 7 mewajibkan deklarasi tipe untuk impor efek-samping seperti
// `import './styles.css'`. Vite menangani modul ini saat build.
declare module '*.css' {
  const css: string
  export default css
}
