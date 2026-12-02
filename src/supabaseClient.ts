import { createClient, SupabaseClient } from '@supabase/supabase-js';

declare const __LIMUR_SUPABASE_URL__: string | undefined;
declare const __LIMUR_SUPABASE_ANON_KEY__: string | undefined;

export const DEFAULT_SUPABASE_URL = 'https://iufvrdvwrcwyfokdvpeb.supabase.co';
export const DEFAULT_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Iml1ZnZyZHZ3cmN3eWZva2R2cGViIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTUzNjkyMDEsImV4cCI6MjExMDk0NTIwMX0.UMOLSYGZcx3V4RrQz4WMd4e1Mn9rFLakGVhS06mELg4';
export const BACKUP_PUBLISHABLE_KEY = 'sb_publishable_7lVcUR1YgUpediExSLBa1w_beRAcd4f';

export const SUPABASE_CONFIG_STORAGE_KEY = 'limur_supabase_config_v1';

export type SupabaseConfigSource = 'custom' | 'env' | 'default';

export interface SupabaseConfig {
  url: string;
  anonKey: string;
  source: SupabaseConfigSource;
}

function readNonEmpty(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function normalizeSupabaseUrl(rawUrl: string): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  let cleaned = rawUrl.trim();
  cleaned = cleaned.replace(/\/+$/, '');
  cleaned = cleaned.replace(/\/rest\/v1\/?$/i, '');
  return cleaned.replace(/\/+$/, '');
}

function isValidSupabaseUrl(url: string): boolean {
  const clean = normalizeSupabaseUrl(url);
  if (!clean) return false;
  const lower = clean.toLowerCase();
  if (
    lower.includes('your-project') ||
    lower.includes('your_project') ||
    lower.includes('example.com') ||
    lower.includes('placeholder')
  ) {
    return false;
  }
  try {
    const parsed = new URL(clean);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isValidSupabaseKey(key: string): boolean {
  const clean = key.trim();
  if (!clean || clean.length < 15) return false;
  const lower = clean.toLowerCase();
  if (
    lower.startsWith('sb_secret_') ||
    lower.includes('your-anon-key') ||
    lower.includes('your_key') ||
    lower.includes('placeholder')
  ) {
    return false;
  }
  return true;
}

function isPublishableKey(key: string): boolean {
  return key.trim().toLowerCase().startsWith('sb_publishable_');
}

function readCustomConfigFromStorage(): { url: string; anonKey: string } | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(SUPABASE_CONFIG_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { url?: unknown; anonKey?: unknown };
    const rawUrl = readNonEmpty(parsed.url);
    const anonKey = readNonEmpty(parsed.anonKey);
    const url = normalizeSupabaseUrl(rawUrl);

    if (!isValidSupabaseUrl(url) || !isValidSupabaseKey(anonKey)) {
      window.localStorage.removeItem(SUPABASE_CONFIG_STORAGE_KEY);
      return null;
    }

    // Always prefer the working canonical JWT anon key if localStorage has a publishable or non-JWT key for default project
    if (isPublishableKey(anonKey) || (url === DEFAULT_SUPABASE_URL && !anonKey.startsWith('eyJ'))) {
      window.localStorage.removeItem(SUPABASE_CONFIG_STORAGE_KEY);
      return null;
    }

    return { url, anonKey };
  } catch {
    return null;
  }
}

export function getBuildSupabaseConfig(): {
  url: string;
  anonKey: string;
  source: 'env' | 'default';
} {
  const rawEnvUrl =
    readNonEmpty(import.meta.env.VITE_SUPABASE_URL) ||
    readNonEmpty(typeof __LIMUR_SUPABASE_URL__ !== 'undefined' ? __LIMUR_SUPABASE_URL__ : '');
  const rawEnvKey =
    readNonEmpty(import.meta.env.VITE_SUPABASE_ANON_KEY) ||
    readNonEmpty(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY) ||
    readNonEmpty(typeof __LIMUR_SUPABASE_ANON_KEY__ !== 'undefined' ? __LIMUR_SUPABASE_ANON_KEY__ : '');

  const envUrl = isValidSupabaseUrl(rawEnvUrl) ? normalizeSupabaseUrl(rawEnvUrl) : '';
  const envKey = isValidSupabaseKey(rawEnvKey) ? rawEnvKey : '';

  if (envUrl && envKey) {
    // If env points to this project with an outdated publishable key, prefer the working JWT anon key
    if (envUrl === DEFAULT_SUPABASE_URL && isPublishableKey(envKey)) {
      return {
        url: DEFAULT_SUPABASE_URL,
        anonKey: DEFAULT_SUPABASE_ANON_KEY,
        source: 'default',
      };
    }
    const isDefault =
      envUrl === DEFAULT_SUPABASE_URL && envKey === DEFAULT_SUPABASE_ANON_KEY;
    return {
      url: envUrl,
      anonKey: envKey,
      source: isDefault ? 'default' : 'env',
    };
  }

  return {
    url: envUrl || DEFAULT_SUPABASE_URL,
    anonKey: envKey || DEFAULT_SUPABASE_ANON_KEY,
    source: 'default',
  };
}

export function getActiveSupabaseConfig(): SupabaseConfig {
  const custom = readCustomConfigFromStorage();
  if (custom) {
    return {
      url: custom.url,
      anonKey: custom.anonKey,
      source: 'custom',
    };
  }
  return getBuildSupabaseConfig();
}

export function createSupabaseClientForConfig(
  url: string,
  anonKey: string
): SupabaseClient | null {
  try {
    const cleanUrl = normalizeSupabaseUrl(url);
    const cleanKey = anonKey.trim();

    if (!isValidSupabaseUrl(cleanUrl) || !isValidSupabaseKey(cleanKey)) {
      console.error('[LIMUR PROJECT][Supabase] Invalid or missing Project URL / Anon Key.', {
        hasUrl: Boolean(cleanUrl),
        hasAnonKey: Boolean(cleanKey),
      });
      return null;
    }

    return createClient(cleanUrl, cleanKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    });
  } catch (err) {
    console.error(
      '[LIMUR PROJECT][Supabase] Failed to initialize client, falling back to localStorage:',
      err
    );
    return null;
  }
}

export let supabase: SupabaseClient | null = null;

export function reinitializeSupabaseClient(): SupabaseClient | null {
  const config = getActiveSupabaseConfig();
  supabase = createSupabaseClientForConfig(config.url, config.anonKey);
  return supabase;
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!supabase) {
    return reinitializeSupabaseClient();
  }
  return supabase;
}

/**
 * Automatically clears a stale/invalid custom override (e.g. sb_publishable_... causing HTTP 401)
 * and switches the active client to the working default JWT anon key.
 * Returns the recovered client if a fallback was performed, or null if already using default.
 */
export function recoverFromInvalidApiKey(): SupabaseClient | null {
  const current = getActiveSupabaseConfig();
  const currentUrlNormalized = normalizeSupabaseUrl(current.url);
  const alreadyUsingDefaultJwt =
    currentUrlNormalized === DEFAULT_SUPABASE_URL && current.anonKey === DEFAULT_SUPABASE_ANON_KEY;

  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(SUPABASE_CONFIG_STORAGE_KEY);
    }
  } catch {
    // Ignore storage removal errors
  }

  if (alreadyUsingDefaultJwt) {
    return null;
  }

  console.warn(
    '[LIMUR PROJECT][Supabase] Cleared invalid API key override and switched to default working JWT anon key.'
  );
  supabase = createSupabaseClientForConfig(DEFAULT_SUPABASE_URL, DEFAULT_SUPABASE_ANON_KEY);
  return supabase;
}

export function saveCustomSupabaseConfig(url: string, anonKey: string): SupabaseClient | null {
  const cleanUrl = normalizeSupabaseUrl(url);
  const cleanKey = anonKey.trim();
  const effectiveKey =
    cleanUrl === DEFAULT_SUPABASE_URL && isPublishableKey(cleanKey)
      ? DEFAULT_SUPABASE_ANON_KEY
      : cleanKey;
  try {
    window.localStorage.setItem(
      SUPABASE_CONFIG_STORAGE_KEY,
      JSON.stringify({ url: cleanUrl, anonKey: effectiveKey })
    );
  } catch (err) {
    console.error(
      '[LIMUR PROJECT][Supabase] Failed to persist custom config in localStorage:',
      err
    );
  }
  return reinitializeSupabaseClient();
}

export function clearCustomSupabaseConfig(): SupabaseClient | null {
  try {
    window.localStorage.removeItem(SUPABASE_CONFIG_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors
  }
  return reinitializeSupabaseClient();
}

// Initial safe creation at module load
reinitializeSupabaseClient();

export const SUPABASE_URL = getActiveSupabaseConfig().url;
export const SUPABASE_ANON_KEY = getActiveSupabaseConfig().anonKey;
