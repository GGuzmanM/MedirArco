import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import './index.css'
import App from './App'
import { useEscaneo } from './escaneo/estado'
import { abrirArchivos, arcoAutomatico, panel } from './escaneo/paneles'

// Solo en desarrollo: abrir escaneos de prueba y medir desde la consola (window.__escaneo)
if (import.meta.env.DEV) {
  ;(window as unknown as Record<string, unknown>).__escaneo = { useEscaneo, abrirArchivos, arcoAutomatico, panel }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
