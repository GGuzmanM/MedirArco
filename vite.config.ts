import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Puertos propios (5180 y 4180) para poder abrirlo junto al Visor de Pisada, que usa 5173 y 4173
export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: './',
  server: { port: 5180 },
  preview: { port: 4180 },
})
