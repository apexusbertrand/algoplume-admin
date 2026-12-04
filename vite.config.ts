/// <reference types="vitest/config" />
import { copyFileSync } from 'node:fs';
import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';

/**
 * Politique de sécurité du contenu, ajoutée au build seulement (le serveur de développement a
 * besoin de scripts et de connexions que la politique refuserait). GitHub Pages ne permet pas
 * d'en-têtes HTTP : la politique passe par une balise meta.
 */
function politiqueDeSecurite(supabaseUrl: string): Plugin {
  const politique = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    `connect-src 'self' ${supabaseUrl}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
  return {
    name: 'politique-de-securite',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: politique },
        injectTo: 'head-prepend',
      },
    ],
  };
}

/**
 * GitHub Pages ne sait pas renvoyer index.html pour une adresse inconnue : 404.html en est une
 * copie, pour qu'un lien direct vers /signalements/<id> ouvre quand même le site.
 */
function pageIntrouvable(): Plugin {
  return {
    name: 'page-introuvable',
    apply: 'build',
    closeBundle() {
      copyFileSync(resolve('dist/index.html'), resolve('dist/404.html'));
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    plugins: [react(), politiqueDeSecurite(env.VITE_SUPABASE_URL ?? ''), pageIntrouvable()],
    server: { port: 5173, strictPort: true },
    preview: { port: 4173, strictPort: true },
    test: {
      environment: 'jsdom',
      include: ['src/**/*.test.{ts,tsx}'],
    },
  };
});
