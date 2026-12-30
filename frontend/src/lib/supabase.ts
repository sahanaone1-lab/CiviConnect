import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/supabase'

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim()
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim()

export const COMPLAINT_IMAGES_BUCKET =
  (import.meta.env.VITE_SUPABASE_COMPLAINT_BUCKET ?? '').trim() ||
  'complaint-images'

export const RESOLUTION_IMAGES_BUCKET =
  (import.meta.env.VITE_SUPABASE_RESOLUTION_BUCKET ?? '').trim() ||
  'resolution-images'

function isPlaceholder(value: string): boolean {
  if (!value) return true
  const lower = value.toLowerCase()
  return (
    lower.includes('your_supabase') ||
    lower.includes('your-project') ||
    lower.includes('replace-with')
  )
}

function looksLikeSecretKey(key: string): boolean {
  // Reject new Supabase secret keys in browser bundles
  if (key.startsWith('sb_secret_')) return true
  // Reject legacy service_role JWTs if accidentally placed in frontend env
  const parts = key.split('.')
  if (parts.length === 3) {
    try {
      const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')))
      if (payload?.role === 'service_role') return true
    } catch {
      return false
    }
  }
  return false
}

function validateConfig(): { valid: boolean; error: string } {
  if (isPlaceholder(supabaseUrl) || isPlaceholder(supabaseAnonKey)) {
    return {
      valid: false,
      error:
        'Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in CiviConnect/.env.',
    }
  }
  try {
    const parsed = new URL(supabaseUrl)
    if (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') {
      return { valid: false, error: 'VITE_SUPABASE_URL must use HTTPS.' }
    }
  } catch {
    return { valid: false, error: 'VITE_SUPABASE_URL is not a valid URL.' }
  }
  if (looksLikeSecretKey(supabaseAnonKey)) {
    return {
      valid: false,
      error:
        'SECURITY ERROR: A service_role or secret key was detected in VITE_SUPABASE_ANON_KEY. Use only the publishable or anon key in the frontend.',
    }
  }
  return { valid: true, error: '' }
}

const validation = validateConfig()

export const isSupabaseConfigured = validation.valid
export const supabaseConfigError = validation.error

export const supabase: SupabaseClient<Database> | null = isSupabaseConfigured
  ? createClient<Database>(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null

export function requireSupabase(): SupabaseClient<Database> {
  if (!supabase) {
    throw new Error(supabaseConfigError || 'Supabase client is unavailable.')
  }
  return supabase
}

export interface SupabaseConnectionStatus {
  configured: boolean
  connected: boolean
  message: string
  latencyMs?: number
}

/**
 * Tests connectivity against Supabase PostgreSQL using a lightweight read
 * against the public departments table. Never reports a fake success.
 */
export async function testSupabaseConnection(): Promise<SupabaseConnectionStatus> {
  if (!supabase) {
    return {
      configured: false,
      connected: false,
      message: supabaseConfigError,
    }
  }
  const started = performance.now()
  try {
    const { error } = await supabase
      .from('departments')
      .select('id', { count: 'exact', head: true })
    if (error) {
      return {
        configured: true,
        connected: false,
        message: `Supabase query failed: ${error.message}`,
      }
    }
    return {
      configured: true,
      connected: true,
      message: 'Connected to Supabase PostgreSQL successfully.',
      latencyMs: Math.round(performance.now() - started),
    }
  } catch (err) {
    return {
      configured: true,
      connected: false,
      message:
        err instanceof Error
          ? `Supabase connection error: ${err.message}`
          : 'Unexpected Supabase connection error.',
    }
  }
}
