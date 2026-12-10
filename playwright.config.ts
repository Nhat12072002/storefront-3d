import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests run against a server that is already running (the dev server, or a production
 * build started with `npm run start`). Set E2E_BASE_URL to point somewhere else, or
 * E2E_START_SERVER=1 to let Playwright start `npm run start` itself (requires `npm run build` first).
 *
 * The suite uses the system Chrome (`channel: "chrome"`) so no browser download is needed, and keeps
 * the GPU enabled because the 3D surfaces are part of what is tested.
 *
 * Rate limits: every browser context sends its own one-entry `x-forwarded-for` (tests/e2e/fixtures.ts),
 * standing in for a reverse proxy. Start the server with TRUSTED_PROXY_HOPS unset, 0 or 1, and with
 * CLIENT_IP_HEADER unset, or every test is counted as the same client. The counts are kept in the
 * database (src/lib/rate-limit), so they survive a server restart: run each full pass against a fresh
 * copy of the seeded database, since sign-in allows 8 attempts per email address every 15 minutes.
 */
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";

export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results",
  // Every test talks to the same database (carts, orders, accounts), so tests run one at a time.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["html", { outputFolder: "playwright-report", open: "never" }]],
  use: {
    baseURL,
    channel: "chrome",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: { args: ["--ignore-gpu-blocklist"] },
  },
  projects: [
    {
      name: "desktop",
      grepInvert: /@mobile/,
      use: { viewport: { width: 1440, height: 900 } },
    },
    {
      name: "mobile",
      grep: /@mobile/,
      use: { ...devices["Pixel 7"], channel: "chrome" },
    },
  ],
  webServer: process.env.E2E_START_SERVER
    ? { command: "npm run start", url: baseURL, reuseExistingServer: true, timeout: 120_000 }
    : undefined,
});
