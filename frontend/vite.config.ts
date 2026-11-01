import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    fs: { allow: ['..'] }, // thresholds.json is shared with backend/barshape
    proxy: {
      '/api': { target: (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.R2R_API_URL ?? 'http://127.0.0.1:8000', changeOrigin: true, rewrite: (p) => p.replace(/^\/api/, '') },
    },
  },
  build: {
    chunkSizeWarningLimit: 1500,
  },
})
