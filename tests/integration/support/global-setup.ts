import { execFileSync } from "node:child_process";

import { assertLocalStack, isStackReachable } from "./env";

/**
 * Reset the database once before the integration suite.
 *
 * The assertions are about what the database permits, so they need a known
 * starting point — and because nothing in this schema can delete a
 * consultation, tests cannot tidy up after themselves. One reset up front is
 * both cheaper and more honest than per-test cleanup that the schema is
 * designed to prevent.
 *
 * Skipped entirely when the stack is not running, so `npm test` still works
 * without Docker; the integration files then skip themselves with a message.
 */
export default async function setup() {
  if (!(await isStackReachable())) {
    console.warn(
      "\n  Supabase is not reachable — integration tests will be skipped.\n" +
        "  Run `npm run db:start` to include them.\n",
    );
    return;
  }

  assertLocalStack();

  execFileSync("npx", ["supabase", "db", "reset"], {
    stdio: "ignore",
    timeout: 180_000,
  });
}
