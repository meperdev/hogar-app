import { readFileSync } from 'node:fs';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA, type ManifestOptions } from 'vite-plugin-pwa';

/**
 * Rutas que nunca deben servirse desde caché ni caer en el shell de la PWA.
 * Supabase (API y auth) vive en otro origen y tampoco se cachea: la única regla
 * de `runtimeCaching` guarda los logos de marcas de la propia app.
 */
export const RUTAS_SIN_CACHE = [
  /^\/api\//,
  /^\/auth\//,
  /^\/rest\/v1\//,
  /^\/functions\/v1\//,
];

/**
 * El manifiesto vive versionado en `public/manifest.webmanifest` (una sola
 * fuente de verdad, también testeable). VitePWA lo recibe como objeto para
 * inyectar el `<link rel="manifest">` en el build; `index.html` no lleva
 * enlaces manuales a assets servidos para que el verificador de enlaces del
 * repo no confunda rutas públicas con archivos fuente.
 */
function cargarManifiesto(): Partial<ManifestOptions> {
  try {
    const crudo = readFileSync(
      new URL('./public/manifest.webmanifest', import.meta.url),
      'utf8',
    );
    return JSON.parse(crudo) as Partial<ManifestOptions>;
  } catch (error) {
    throw new Error('No se pudo leer public/manifest.webmanifest', {
      cause: error,
    });
  }
}

const manifiesto = cargarManifiesto();

function inyectarIconosPwa(): Plugin {
  return {
    name: 'inyectar-iconos-pwa',
    transformIndexHtml() {
      return [
        {
          tag: 'link',
          attrs: { rel: 'icon', type: 'image/png', sizes: '192x192', href: '/icons/icon-192.png' },
          injectTo: 'head',
        },
        {
          tag: 'link',
          attrs: { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
          injectTo: 'head',
        },
        {
          tag: 'link',
          attrs: {
            rel: 'apple-touch-icon',
            sizes: '180x180',
            href: '/icons/apple-touch-icon.png',
          },
          injectTo: 'head',
        },
      ];
    },
  };
}

function inyectarPreloadFuente(): Plugin {
  return {
    name: 'inyectar-preload-fuente',
    transformIndexHtml() {
      return [
        {
          tag: 'link',
          attrs: {
            rel: 'preload',
            href: '/fonts/geist-latin.woff2',
            as: 'font',
            type: 'font/woff2',
            crossorigin: 'anonymous',
          },
          injectTo: 'head',
        },
      ];
    },
  };
}

export const RECURSOS_INCLUIDOS = ['favicon.svg', 'apple-touch-icon.png', 'icons/*.png'];

export const OPCIONES_WORKBOX = {
  globPatterns: ['**/*.{js,css,html,svg,png,webmanifest,woff2}'],
  // Los logos no se descargan al instalar: cada teléfono guarda los que muestra.
  globIgnores: ['logos/**'],
  navigateFallback: '/index.html',
  navigateFallbackDenylist: RUTAS_SIN_CACHE,
  // Sin caché de respuestas de API ni de auth: solo el shell y los logos vistos.
  runtimeCaching: [
    {
      urlPattern: ({ url, sameOrigin }: { url: URL; sameOrigin: boolean }) =>
        sameOrigin && /^\/logos\/[a-z0-9-]+\.png$/.test(url.pathname),
      handler: 'CacheFirst' as const,
      options: {
        cacheName: 'logos-marcas',
        expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 180 },
        cacheableResponse: { statuses: [200] },
      },
    },
  ],
  cleanupOutdatedCaches: true,
  clientsClaim: true,
  skipWaiting: true,
};

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    inyectarIconosPwa(),
    inyectarPreloadFuente(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      manifest: manifiesto,
      includeAssets: RECURSOS_INCLUIDOS,
      workbox: OPCIONES_WORKBOX,
    }),
  ],
});
