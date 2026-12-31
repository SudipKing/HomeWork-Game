import { defineConfig } from '@playwright/test'

/** Real browser checks: `npm run checks`. They use the Chrome that is already installed, drawing without a graphics card so every machine gives the same result. */
export default defineConfig({
  testDir: 'checks',
  testMatch: '*.check.ts',
  outputDir: 'node_modules/.checks',
  fullyParallel: true,
  workers: 1,
  retries: 1,
  timeout: 240_000,
  expect: { timeout: 20_000 },
  reporter: 'list',
  use: {
    channel: 'chrome',
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
    screenshot: 'only-on-failure',
  },
  webServer: [
    // The preview page only exists in development. The game itself is checked as it will be published.
    { command: 'npx vite --port 5181 --strictPort', url: 'http://localhost:5181/src/world/preview.html' },
    { command: 'npx vite preview --port 5182 --strictPort', url: 'http://localhost:5182/' },
  ],
})
