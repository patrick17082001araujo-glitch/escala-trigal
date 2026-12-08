import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const base = '/escala-trigal/';

export default defineConfig({
  base,
  preview: {
    allowedHosts: true,
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icons/*.png'],
      manifest: {
        name: 'Escala Trigal',
        short_name: 'Escala',
        description: 'Escala da Trigal Padaria em Sapiranga. Quem trabalha de manhã e de tarde.',
        lang: 'pt-BR',
        start_url: base,
        scope: base,
        display: 'standalone',
        background_color: '#FBF6EF',
        theme_color: '#3E2418',
        icons: [
          { src: `${base}icons/icon-192.png`, sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: `${base}icons/icon-512.png`, sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: `${base}icons/icon-maskable-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff,woff2}'],
        navigateFallback: `${base}index.html`,
        // O app nunca guarda em cache as chamadas de entrada e de dados do Firebase.
        navigateFallbackDenylist: [/^\/__\//, /googleapis\.com/, /firebaseapp\.com/],
        modifyURLPrefix: {
          '': base,
        },
      },
    }),
  ],
});
