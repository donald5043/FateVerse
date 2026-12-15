import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

/**
 * 同一份原始碼要出兩種產物：
 * - Cloudflare Workers 掛在網域根目錄，base 是 `/`（預設）
 * - GitHub Pages 掛在 `/FateVerse/` 子路徑，由 FATEVERSE_BASE 指定
 *
 * index.html 用的是 `%BASE_URL%`，所以兩邊共用同一份，不需要各留一份。
 */
const base = process.env.FATEVERSE_BASE || '/';

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      // 舊 SW 若停在 waiting 直到所有分頁關閉才接手，手機上等同永遠不接手：
      // 舊 index.html 會繼續指向已被刪掉的 hashed chunk，回訪就是白畫面。
      registerType: 'autoUpdate',
      injectRegister: false,
      manifest: false,
      includeAssets: ['favicon.svg', 'manifest.webmanifest'],
      workbox: {
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        // Include compact year tables, with content revisions, for offline lookup.
        globPatterns: ['**/*.{js,css,html,svg,png,json,webmanifest,gz,txt,md}'],
        // 分享預覽圖只給社群平台抓，app 本身不顯示；放進預快取會讓每支手機多下載 1.6 MB。
        globIgnores: ['**/og.png', '**/og-*.png'],
        // 應用主程式包含完整命理計算資料，仍屬單一 chunk，放寬上限讓它進入預快取。
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/\/data\//, /\/assets\//],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: './tests/setup.ts',
    css: true,
  },
});
