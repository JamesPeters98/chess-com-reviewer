import { defineConfig, devices } from '@playwright/test'

const baseURL = process.env.BASE_URL || 'http://127.0.0.1:4173'
export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  timeout: 45000,
  workers: 1,
  use: { baseURL },
  webServer: process.env.BASE_URL ? undefined : {
    command: 'HOST=127.0.0.1 PORT=4173 node server.mjs',
    url: baseURL + '/health',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 } } },
    { name: 'iPhone', use: { ...devices['iPhone 13'], browserName: 'webkit' } },
  ],
})
