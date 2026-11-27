import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * Read `.env.local` without a dotenv dependency.
 *
 * The integration suite needs the same credentials the app uses, and Vitest
 * does not take `--env-file`. The file is three lines of `KEY=value`, so
 * parsing it here is cheaper than a dependency.
 */
function loadEnvLocal(): Record<string, string> {
  try {
    const contents = readFileSync(resolve(process.cwd(), ".env.local"), "utf8");

    return Object.fromEntries(
      contents
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line && !line.startsWith("#"))
        .map((line) => {
          const separator = line.indexOf("=");
          return [
            line.slice(0, separator).trim(),
            line.slice(separator + 1).trim(),
          ];
        }),
    );
  } catch {
    return {};
  }
}

const env = { ...loadEnvLocal(), ...process.env };

export const SUPABASE_URL =
  env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
export const PUBLISHABLE_KEY = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
export const SECRET_KEY = env.SUPABASE_SECRET_KEY ?? "";

/**
 * A direct Postgres connection, for the few assertions the HTTP API cannot
 * reach.
 *
 * Needed because some things are deliberately unreachable over the Data API —
 * the audit trail refuses writes from `service_role` by design, so a test
 * cannot age a row to exercise retention without connecting as the database
 * owner. Using it is a signal the behaviour under test is below the API, not
 * a shortcut around it.
 */
export const DATABASE_URL =
  env.SUPABASE_DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

/**
 * These tests create and mutate rows, and the setup resets the database. Both
 * are only ever acceptable against a local stack, so the suite refuses to run
 * anywhere else rather than trusting whoever set the environment.
 */
export function assertLocalStack(): void {
  const host = new URL(SUPABASE_URL).hostname;

  if (!["127.0.0.1", "localhost", "::1"].includes(host)) {
    throw new Error(
      `Refusing to run integration tests against "${host}". These tests reset the database and are for a local stack only.`,
    );
  }
}

export async function isStackReachable(): Promise<boolean> {
  try {
    const response = await fetch(`${SUPABASE_URL}/auth/v1/health`, {
      headers: { apikey: PUBLISHABLE_KEY },
      signal: AbortSignal.timeout(2000),
    });

    return response.ok;
  } catch {
    return false;
  }
}
