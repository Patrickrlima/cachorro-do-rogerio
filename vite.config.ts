import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath, URL } from 'node:url';

// Dados PÚBLICOS do Supabase do Cachorro do Rogério (já vão para o navegador de qualquer forma).
// Usados quando o build não recebe as variáveis (ex.: build da Cloudflare). Um .env local tem prioridade.
// NUNCA coloque a chave service_role aqui.
process.env.VITE_SUPABASE_URL ??= 'https://agvxwxbczzpdoephccar.supabase.co';
process.env.VITE_SUPABASE_ANON_KEY ??= 'sb_publishable_xLJbIoTscEyIstVlN8aLyw_nLaaw9yX';

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.png', 'apple-touch-icon.png', 'brand/logo.webp', 'offline.html'],
      manifest: {
        name: 'Cachorro do Rogério',
        short_name: 'Rogério',
        description: 'Cardápio digital e pedidos do Cachorro do Rogério.',
        lang: 'pt-BR',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#D50000',
        theme_color: '#D50000',
        icons: [
          { src: '/icons-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/admin/],
        globPatterns: ['**/*.{js,css,html,png,webp,jpg,svg,woff2}'],
        globIgnores: ['**/admin-*.js', '**/*cyrillic*', '**/*greek*', '**/*vietnamese*', '**/*.woff', '**/og-image.jpg'],
        runtimeCaching: [
          {
            // Fotos públicas do cardápio (Supabase Storage)
            urlPattern: ({ url }) => url.pathname.includes('/storage/v1/object/public/'),
            handler: 'CacheFirst',
            options: { cacheName: 'imagens-cardapio', expiration: { maxEntries: 150, maxAgeSeconds: 60 * 60 * 24 * 14 } }
          }
          // Chamadas à API do Supabase (dados, pedidos, painel) NUNCA são cacheadas.
        ]
      }
    })
  ],
  build: {
    target: 'es2020',
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          // código só do painel
          if (/\/src\/(pages\/admin|components\/admin)\//.test(id) || /\/src\/(services\/adminApi|hooks\/useAdminSettings|hooks\/usePeriodOrders|lib\/analytics|lib\/sound|lib\/csv)/.test(id)) return 'admin';
          // código compartilhado (cardápio e painel): fica fora do pacote do painel
          if (/\/src\/(lib|types|store|services|hooks|components\/ui)\//.test(id)) return 'core';
          if (/node_modules\/(react|react-dom|react-router|react-router-dom|scheduler)\//.test(id)) return 'react';
          if (id.includes('node_modules/@supabase/')) return 'supabase';
          return undefined;
        }
      }
    }
  },
  test: { environment: 'jsdom', include: ['src/**/*.test.{ts,tsx}'] }
} as never);
