import { defineConfig, devices } from '@playwright/test';

/*
 * End-to-end tests run against the real static build.
 * The web server step builds dist/ and serves it with "astro preview" on port 4399.
 *
 * Two people can run the tests at the same time in one checkout:
 * set E2E_PORT to another port. That run then builds into .e2e/dist-<port>
 * and leaves dist/ alone.
 */
const customPort = process.env.E2E_PORT;
const port = Number(customPort ?? 4399);
const outDir = customPort ? `.e2e/dist-${port}` : 'dist';
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './e2e',
  outputDir: customPort ? `.e2e/results-${port}` : 'test-results',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: {
    command: `npx astro build --outDir ${outDir} && npx astro preview --outDir ${outDir} --port ${port} --host 127.0.0.1`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 180_000,
    stdout: 'pipe',
    stderr: 'pipe',
  },
});
