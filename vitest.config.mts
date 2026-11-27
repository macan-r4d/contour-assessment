import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const alias = { "@": fileURLToPath(new URL("./src", import.meta.url)) };

/**
 * Three suites, one runner, because they need different environments.
 *
 * - **unit** — pure logic: the lifecycle table, the policies, the resources,
 *   the validation schemas. No database, no network, no DOM.
 * - **component** — React in happy-dom, with `fetch` stubbed. The layer between
 *   the pure tests and a full browser: dialogs, the 422-to-form error
 *   mapping, and permission-driven rendering, all of which were previously
 *   only reachable through Playwright at roughly fifty times the cost.
 * - **integration** — the local Supabase stack over HTTP, asserting what the
 *   *database* enforces. These are the ones that caught the admin-write gap.
 *
 * `.mts`, not `.ts`: the package is CommonJS (Next's configs rely on that),
 * so a `.ts` config is loaded through vitest's CJS build and then requires an
 * ESM-only dependency. The extension forces the ESM loader.
 */
export default defineConfig({
  test: {
    projects: [
      {
        plugins: [react()],
        resolve: { alias },
        test: {
          name: "unit",
          environment: "node",
          include: ["tests/unit/**/*.test.ts"],
        },
      },
      {
        plugins: [react()],
        resolve: { alias },
        test: {
          name: "component",
          environment: "happy-dom",
          include: ["tests/component/**/*.test.tsx"],
          setupFiles: ["tests/component/support/setup.ts"],
          // Relative fetch URLs need a base to resolve against.
          environmentOptions: { happyDOM: { url: "http://localhost:3000" } },
        },
      },
      {
        plugins: [react()],
        resolve: { alias },
        test: {
          name: "integration",
          environment: "node",
          include: ["tests/integration/**/*.test.ts"],
          globalSetup: ["tests/integration/support/global-setup.ts"],
          // Database-backed assertions on shared rows must not interleave.
          fileParallelism: false,
          hookTimeout: 120_000,
          testTimeout: 30_000,
        },
      },
    ],
  },
});
