import { defineConfig } from 'vitest/config';

// Unit tests only. End-to-end tests live in e2e/ and run with Playwright.
export default defineConfig({
  oxc: {
    jsx: { runtime: 'automatic', importSource: 'react' },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    exclude: ['node_modules', 'dist', 'e2e'],
    css: false,
    restoreMocks: true,
  },
});
