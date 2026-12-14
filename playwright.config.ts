import { defineConfig, devices } from '@playwright/test'
export default defineConfig({
  testDir: 'tests/e2e',
  testIgnore: process.env.REFLECTIO_PRIOR_BUILD ? [] : ['**/upgrade.spec.ts'],
  timeout: 40000,
  workers: 2,
  reporter: 'list',
  use: {
    baseURL: process.env.TEST_URL ?? 'http://127.0.0.1:4194',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'desktop',
      use: {
        ...devices['Desktop Chrome'],
        channel: process.env.PW_CHANNEL || undefined,
        viewport: { width: 1360, height: 900 },
      },
    },
    {
      name: 'mobile',
      use: {
        ...devices['Pixel 7'],
        channel: process.env.PW_CHANNEL || undefined,
        defaultBrowserType: 'chromium',
        viewport: { width: 390, height: 844 },
      },
    },
    { name: 'webkit', use: { ...devices['iPhone 13'], browserName: 'webkit' } },
  ],
  webServer: process.env.TEST_URL
    ? undefined
    : {
        command: 'npm run preview -- --host 127.0.0.1 --port 4194 --strictPort',
        url: 'http://127.0.0.1:4194',
        reuseExistingServer: false,
      },
})
