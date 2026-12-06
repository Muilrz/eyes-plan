import { defineConfig, devices } from '@playwright/test';

const chromium = { channel: process.env.EYECARE_CHROMIUM_CHANNEL ?? 'chromium' };

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  workers: 3,
  use: { baseURL: 'http://localhost:4173', timezoneId: 'Asia/Singapore', locale: 'zh-CN', trace: 'retain-on-failure' },
  projects: [
    { name: '安卓 Chromium', use: { ...devices['Pixel 7'], ...chromium } },
    { name: 'iPhone WebKit', use: { ...devices['iPhone 13'] } },
    { name: '桌面 Chromium', use: { ...devices['Desktop Chrome'], ...chromium, viewport: { width: 1440, height: 1000 } } },
  ],
  webServer: { command: 'npm run preview -- --port 4173 --strictPort --bypass-lock', url: 'http://localhost:4173', reuseExistingServer: false },
});

