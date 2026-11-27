/**
 * Write `.env.local` from the running local Supabase stack.
 *
 *   npm run setup:env
 *
 * The keys a local stack prints are fixed demo values, identical on every
 * machine and not secret — but they still have to end up in the right file
 * under the right names, and copying three values out of a wall of JSON is the
 * step people get wrong. This does it for them.
 *
 * Plain JavaScript and no dependencies, so it runs before anything is built.
 */
import { execFileSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const TARGET = resolve(process.cwd(), ".env.local");

function fail(message, hint) {
  console.error(`\n  ${message}\n`);
  if (hint) console.error(`  ${hint}\n`);
  process.exit(1);
}

let status;

try {
  // stderr is inherited so a Supabase error is visible rather than swallowed.
  const raw = execFileSync("npx", ["supabase", "status", "-o", "json"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });

  status = JSON.parse(raw);
} catch {
  fail(
    "Could not read the Supabase status.",
    "Is the local stack running? Start it with:  npm run db:start",
  );
}

const { API_URL, PUBLISHABLE_KEY, SECRET_KEY } = status;

if (!API_URL || !PUBLISHABLE_KEY || !SECRET_KEY) {
  fail(
    "Supabase is running but did not report the keys this app needs.",
    "Try:  npm run db:stop && npm run db:start",
  );
}

const contents = `# Written by \`npm run setup:env\` from the running local stack.
# These are the fixed local development values — not secrets, and identical on
# every machine. Never put real credentials in a file shaped like this.

# Public: sent to the browser. Safe to expose — RLS is what protects the data.
NEXT_PUBLIC_SUPABASE_URL=${API_URL}
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${PUBLISHABLE_KEY}

# Server-only: bypasses RLS. Used by \`npm run user:role\` and by nothing that
# runs in the browser. No NEXT_PUBLIC_ prefix, deliberately.
SUPABASE_SECRET_KEY=${SECRET_KEY}
`;

const existed = existsSync(TARGET);
writeFileSync(TARGET, contents);

console.log(`\n  ${existed ? "Updated" : "Created"} .env.local\n`);
console.log(`  NEXT_PUBLIC_SUPABASE_URL=${API_URL}`);
console.log("  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_…");
console.log("  SUPABASE_SECRET_KEY=sb_secret_…\n");
console.log("  Next:  npm run dev\n");
