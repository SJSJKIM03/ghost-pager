import { defineConfig, devices } from '@playwright/test'

// E2E against the production build: run `npm run build` first, then `npm run test:e2e`.
// The server starts on its own port with an in-memory database and short ghost delays.
const PORT = Number(process.env.E2E_PORT ?? 18090)

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'e2e/.artifacts/results',
  timeout: 30_000,
  expect: { timeout: 8_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'node --disable-warning=ExperimentalWarning dist/server/main.js',
    url: `http://127.0.0.1:${PORT}/healthz`,
    reuseExistingServer: false,
    timeout: 20_000,
    env: {
      PORT: String(PORT),
      HOST: '127.0.0.1',
      DB_PATH: ':memory:',
      STATIC_DIR: 'dist/app',
      RATE_REG_IP_PER_HOUR: '1000',
      GHOST_WELCOME_DELAY_MS: '400-600',
      GHOST_REPLY_DELAY_MS: '400-600',
    },
  },
  projects: [
    // System Chrome (channel) — no separate browser download needed on the build server.
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel: 'chrome' } },
    { name: 'mobile', use: { ...devices['Pixel 7'], channel: 'chrome' } },
  ],
})
