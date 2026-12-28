import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './', // works at the root of a server and inside a folder of one
  plugins: [
    react(),
    VitePWA({
      // A new version waits until the app is closed, so it never interrupts a hand.
      registerType: 'prompt',
      injectRegister: 'script-defer',
      manifest: {
        name: 'Treinador de torneio',
        short_name: 'Treinador',
        description: 'Treino de all-in ou fold para torneio, com ICM.',
        lang: 'pt-BR',
        display: 'standalone',
        background_color: '#0d1b33',
        theme_color: '#0d1b33',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Everything is stored on the first visit, scenarios included: after that, no internet.
        globPatterns: ['**/*.{js,css,html,png,bin,json}', '**/archivo-latin-wdth-normal*.woff2'],
        maximumFileSizeToCacheInBytes: 12_000_000,
      },
    }),
  ],
  test: { testTimeout: 120_000, hookTimeout: 120_000 },
});
