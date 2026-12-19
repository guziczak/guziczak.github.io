import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4189/wireguard-qr/';
export default defineConfig({
  testDir: './browser',
  workers: 2,
  timeout: 45000,
  expect: { timeout: 8000 },
  reporter: 'list',
  use: {
    baseURL, browserName: 'chromium', viewport: { width: 1366, height: 768 },
    acceptDownloads: true, screenshot: 'only-on-failure'
  },
  webServer: {
    command: 'node tools/browser-server.mjs',
    url: baseURL,
    reuseExistingServer: false
  }
});
