import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    globals: true,
    include: ['**/*.test.ts', '**/*.property.test.ts'],
    // e2e/ holds Playwright tests (npm run test:e2e); they need a browser and a built server.
    exclude: ['**/node_modules/**', 'dist/**', 'e2e/**', '.npm-cache/**'],
    reporters: ['verbose'],
    setupFiles: ['./scripts/vitest-setup.ts']
  }
})
