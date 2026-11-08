/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import ports from '../ports.json' // web 8010 / api 8011 (work PC), shared with backend/app/ports.py

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {}

export default defineConfig({
  plugins: [react()],
  server: {
    port: Number(env.R2R_WEB_PORT ?? ports.web),
    strictPort: true,
    fs: { allow: ['..'] }, // ports.json at the repository root
    proxy: {
      '/api': { target: env.R2R_API_URL ?? `http://127.0.0.1:${env.R2R_API_PORT ?? ports.api}`, changeOrigin: true, rewrite: (p) => p.replace(/^\/api/, '') },
    },
  },
  build: {
    chunkSizeWarningLimit: 1500,
  },
  test: {
    setupFiles: ['src/test/settings.ts'], // GET /settings for the unit tests (lib/appSettings)
  },
})
