import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    globals: true,
    include: ['**/*.test.ts', '**/*.property.test.ts'],
    reporters: ['verbose'],
    setupFiles: ['./scripts/vitest-setup.ts']
  }
})
