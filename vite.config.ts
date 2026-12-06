import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: process.env.EYECARE_BASE_PATH ?? '/',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/apple-touch.png', 'icons/icon.svg', 'images/kitten.webp'],
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,webp,webmanifest}'] },
      manifest: {
        id: './',
        name: 'EyeCare · 术后用药管理',
        short_name: 'EyeCare',
        description: '半飞秒术后眼药水、疗程和复查记录',
        lang: 'zh-CN',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#fff0f5',
        theme_color: '#fff0f5',
        icons: [
          { src: 'icons/pwa-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
});
