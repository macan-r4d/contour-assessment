import { Client } from "pg";

import { DATABASE_URL, assertLocalStack } from "./env";

/**
 * Run SQL as the database owner.
 *
 * Reserved for assertions the HTTP API genuinely cannot make: inspecting
 * pg_cron's catalogue, or ageing rows in a table that refuses writes from
 * every role reachable over the Data API. Anything testable through PostgREST
 * is tested through PostgREST, because that is the surface the application
 * actually uses.
 */
export async function sql<TRow extends Record<string, unknown>>(
  text: string,
  values: unknown[] = [],
): Promise<TRow[]> {
  assertLocalStack();

  const client = new Client({ connectionString: DATABASE_URL });
  await client.connect();

  try {
    const { rows } = await client.query<TRow>(text, values);
    return rows;
  } finally {
    await client.end();
  }
}
