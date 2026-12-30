import { defineConfig, devices } from '@playwright/test'
import './test/e2e/local-only.js'

const origin = 'http://127.0.0.1:4173'

export default defineConfig({
  testDir: './test/e2e',
  workers: 1,
  forbidOnly: true,
  reporter: [['list'], ['html', { open: 'never' }], ['junit', { outputFile: 'test-results/junit.xml' }]],
  use: {
    baseURL: origin,
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: {
      executablePath: process.env.VERIFY_BROWSER_EXECUTABLE,
      args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost'],
    },
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'node test/e2e/serve.mjs',
    url: origin + '/api/health',
    reuseExistingServer: false,
    timeout: 30_000,
    stdout: 'ignore',
  },
})
