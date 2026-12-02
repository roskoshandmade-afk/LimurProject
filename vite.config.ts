import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {defineConfig, loadEnv} from 'vite';

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));

const DEFAULT_SUPABASE_URL = 'https://iufvrdvwrcwyfokdvpeb.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Iml1ZnZyZHZ3cmN3eWZva2R2cGViIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTUzNjkyMDEsImV4cCI6MjExMDk0NTIwMX0.UMOLSYGZcx3V4RrQz4WMd4e1Mn9rFLakGVhS06mELg4';

function normalizeUrl(raw: string): string {
  if (!raw || typeof raw !== 'string') return DEFAULT_SUPABASE_URL;
  let cleaned = raw.trim();
  cleaned = cleaned.replace(/\/+$/, '');
  cleaned = cleaned.replace(/\/rest\/v1\/?$/i, '');
  cleaned = cleaned.replace(/\/+$/, '');
  const lower = cleaned.toLowerCase();
  if (
    !cleaned ||
    lower.includes('your-project') ||
    lower.includes('your_project') ||
    lower.includes('placeholder') ||
    lower.includes('example.com')
  ) {
    return DEFAULT_SUPABASE_URL;
  }
  return cleaned;
}

function resolvePublicKey(raw: string): string {
  if (!raw || typeof raw !== 'string') return DEFAULT_SUPABASE_ANON_KEY;
  const cleaned = raw.trim();
  const lower = cleaned.toLowerCase();
  if (
    !cleaned ||
    cleaned.length < 15 ||
    lower.startsWith('sb_secret_') ||
    lower.startsWith('sb_publishable_') ||
    lower.includes('your-anon-key') ||
    lower.includes('your_key') ||
    lower.includes('placeholder')
  ) {
    return DEFAULT_SUPABASE_ANON_KEY;
  }
  return cleaned;
}

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, process.cwd(), '');
  const supabaseUrl = normalizeUrl(
    env.VITE_SUPABASE_URL || env.SUPABASE_URL || DEFAULT_SUPABASE_URL
  );
  const supabaseAnonKey = resolvePublicKey(
    env.VITE_SUPABASE_ANON_KEY ||
      env.SUPABASE_ANON_KEY ||
      env.VITE_SUPABASE_PUBLISHABLE_KEY ||
      DEFAULT_SUPABASE_ANON_KEY
  );

  return {
    base: './',
    define: {
      __LIMUR_SUPABASE_URL__: JSON.stringify(supabaseUrl),
      __LIMUR_SUPABASE_ANON_KEY__: JSON.stringify(supabaseAnonKey),
    },
    build: {
      outDir: 'dist',
      assetsDir: 'assets',
      chunkSizeWarningLimit: 2000,
    },
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(ROOT_DIR, 'dist');
          const srcAssets = path.resolve(ROOT_DIR, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(ROOT_DIR, '.'),
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
