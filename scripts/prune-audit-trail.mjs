/**
 * Run the audit-trail retention policy by hand.
 *
 *   npm run db:prune            # default 365 days
 *   npm run db:prune -- 180
 *
 * pg_cron runs this nightly inside the database, so this script is for
 * operators who want it now — before a migration, say, or to check what a
 * retention change would remove. The policy itself lives in SQL
 * (`prune_consultation_events`) rather than here, so the scheduled run and
 * the manual one cannot diverge.
 */
const DEFAULT_RETAIN_DAYS = 365;

const retainDays = Number(process.argv[2] ?? DEFAULT_RETAIN_DAYS);

function fail(message) {
  console.error(`\n  ${message}\n`);
  process.exit(1);
}

if (!Number.isInteger(retainDays) || retainDays < 30) {
  fail(
    "Retention must be a whole number of days, at least 30. The database refuses anything shorter.",
  );
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;

if (!url || !secretKey) {
  fail("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY must be set (see .env.local).");
}

const response = await fetch(`${url}/rest/v1/rpc/prune_consultation_events`, {
  method: "POST",
  headers: {
    apikey: secretKey,
    Authorization: `Bearer ${secretKey}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ p_retain_days: retainDays }),
});

const body = await response.text();

if (!response.ok) {
  fail(`Supabase returned ${response.status}: ${body}`);
}

const deleted = JSON.parse(body);

console.log(
  `\n  Pruned ${deleted} audit event${deleted === 1 ? "" : "s"} ` +
    `(retaining ${retainDays} days).\n`,
);
console.log(
  "  Histories are removed whole: a consultation is only eligible once all\n" +
    "  of its activity has aged out.\n",
);
