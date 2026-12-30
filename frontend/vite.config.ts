import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// https://vite.dev/config/
export default defineConfig({
  // Read VITE_SUPABASE_* from the single root CiviConnect/.env file.
  // Vite's default envPrefix ('VITE_') guarantees server-only secrets like
  // SUPABASE_SERVICE_ROLE_KEY are never bundled into frontend code.
  envDir: '..',
  plugins: [react(), tailwindcss()],
  server: { proxy: { '/api': 'http://127.0.0.1:8000' } },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
})
