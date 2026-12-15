import { defineConfig, devices } from '@playwright/test'
import { initializeIsolatedLocalD1 } from './tests/helpers/local-d1'

const baseURL = 'http://127.0.0.1:3000'
const localD1StateDirectory = initializeIsolatedLocalD1('playwright')
process.env.SPARKDOT_D1_STATE_DIR = localD1StateDirectory

export default defineConfig({
  testDir: './tests',
  workers: 1,
  reporter: 'list',
  use: {
    baseURL,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1',
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      SPARKDOT_D1_STATE_DIR: localD1StateDirectory,
    },
  },
})
