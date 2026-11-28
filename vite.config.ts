import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { handleSearchRequest } from './shared/supermarkets/handler.ts';

/** Proxy local de supermercados: el mismo código que la Edge Function de Supabase. */
function superProxy(): Plugin {
  const mw = async (req: any, res: any, next: () => void) => {
    if (!req.url?.startsWith('/api/super-search')) return next();
    const url = new URL(req.url, 'http://localhost');
    const r = await handleSearchRequest(url.searchParams, fetch);
    res.statusCode = r.status;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(r.body));
  };
  return {
    name: 'super-proxy',
    configureServer: (s) => void s.middlewares.use(mw),
    configurePreviewServer: (s) => void s.middlewares.use(mw),
  };
}

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    superProxy(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Recetario CL',
        short_name: 'Recetario',
        description: 'Recetas chilenas, modo cocina y compras con precios de Jumbo y Líder',
        lang: 'es-CL',
        theme_color: '#c2410c',
        background_color: '#fffaf5',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => /walmartimages|vteximg|vtexassets/.test(url.hostname),
            handler: 'CacheFirst',
            options: { cacheName: 'product-images', expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 30 } },
          },
        ],
      },
    }),
  ],
  server: { host: true, port: 5173 },
  test: { environment: 'node' },
} as any);
