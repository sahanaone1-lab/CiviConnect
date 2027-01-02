import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const root = path.dirname(fileURLToPath(import.meta.url))

function publicSupabaseKey(key: string) {
  if (!key || key.startsWith('sb_publishable_')) return key
  try {
    const payload = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString())
    if (payload.role === 'anon') return key
  } catch {
    // Reject invalid or privileged credentials before Vite writes a bundle.
  }
  throw new Error('VITE_SUPABASE_ANON_KEY must be a publishable key or an anon JWT.')
}

export default defineConfig(({ mode, command }) => {
  // Existing local checkouts may still keep public Supabase settings in ../.env.
  const legacy = mode === 'development' ? loadEnv(mode, path.dirname(root), 'VITE_SUPABASE_') : {}
  const env = { ...legacy, ...loadEnv(mode, root, ['VITE_', 'DEV_API_ORIGIN']) }
  const base = (env.VITE_API_BASE_URL?.trim() || '/api').replace(/\/+$/, '')
  if (base !== '/api') {
    const url = new URL(base)
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    if ((command === 'build' && local) || (url.protocol !== 'https:' && !(local && url.protocol === 'http:'))
        || url.username || url.password || url.search || url.hash
        || !['/', '/api'].includes(url.pathname) || process.env.VERCEL) {
      throw new Error('Use VITE_API_BASE_URL=/api on Vercel or an HTTPS API origin for a same-site deployment.')
    }
  }
  const supabaseUrl = env.VITE_SUPABASE_URL?.trim() || ''
  if (supabaseUrl) {
    const url = new URL(supabaseUrl)
    if (url.username || url.password || url.search || url.hash || url.pathname !== '/'
        || (command === 'build' && url.protocol !== 'https:')) {
      throw new Error('VITE_SUPABASE_URL must be the public Supabase project origin.')
    }
  }
  return {
    // Only explicitly selected public values may enter browser code.
    envPrefix: [],
    define: {
      'import.meta.env.VITE_API_BASE_URL': JSON.stringify(base),
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(supabaseUrl),
      'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(publicSupabaseKey(env.VITE_SUPABASE_ANON_KEY?.trim() || '')),
    },
    plugins: [react(), tailwindcss()],
    server: { proxy: { '/api': env.DEV_API_ORIGIN || 'http://127.0.0.1:8000' } },
    resolve: { alias: { '@': path.resolve(root, './src') } },
  }
})
