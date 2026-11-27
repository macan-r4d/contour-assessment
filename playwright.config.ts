import { defineConfig, devices } from "@playwright/test";

const BASE_URL = process.env.E2E_BASE_URL ?? "http://localhost:3000";

/**
 * End-to-end coverage of the flows a student actually performs.
 *
 * Deliberately a thin layer over a thick one: the lifecycle rules, the
 * policies and the RLS matrix are all asserted far more cheaply in
 * `tests/unit` and `tests/integration`. What only a browser can confirm is
 * that the wiring holds — that a click reaches the API, the cache updates,
 * and the `can` flags the server sent actually change what is on screen.
 *
 * Runs serially: the specs share the seeded student's consultation list, and
 * nothing in this schema can delete a consultation to clean up after itself.
 */
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",

  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
  },

  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
  ],

  // Reuses a dev server that is already running, so a local run does not wait
  // for a second one to boot.
  webServer: {
    command: "npm run dev",
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
