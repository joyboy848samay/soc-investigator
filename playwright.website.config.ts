import { defineConfig } from 'playwright/test'
export default defineConfig({
  testDir: './website-tests',
  workers: 1,
  reporter: [['list'], ['json', { outputFile: 'test-results/website-report.json' }]],
  outputDir: 'test-results/website',
  webServer: { command: 'npm run dev -- --host 127.0.0.1 --port 5174 --strictPort', url: 'http://127.0.0.1:5174', reuseExistingServer: false },
  use: { baseURL: 'http://127.0.0.1:5174', headless: true, screenshot: 'only-on-failure', trace: 'retain-on-failure', launchOptions: { executablePath: process.env.BROWSER_EXECUTABLE_PATH || '/usr/bin/chromium', chromiumSandbox: true } },
})
