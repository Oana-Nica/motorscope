import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:4193'
export default defineConfig({
  testDir: './e2e',
  workers: 1,
  timeout: 60_000,
  reporter: 'list',
  use: {
    baseURL,
    browserName: 'chromium',
    channel: process.env.PW_CHANNEL || undefined,
    viewport: { width: 1280, height: 800 },
    screenshot: 'only-on-failure',
  },
  webServer: { command: 'npm start', url: baseURL + '/healthz', env: { PORT: '4193' } },
})
