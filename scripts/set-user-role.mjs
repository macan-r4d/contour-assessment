/**
 * Assign a role to an existing user.
 *
 *   npm run user:role -- admin@contour.test admin
 *   npm run user:role -- admin@contour.test student
 *
 * This is how an admin is made. There is deliberately no in-app path:
 *
 * - `profiles.role` cannot be written through the Data API at all — the
 *   `profiles_prevent_role_change` trigger refuses any role change from the
 *   `anon` or `authenticated` roles, so neither a student nor an admin can
 *   promote anyone, including themselves.
 * - The sign-up trigger ignores any role in the user's metadata, because that
 *   metadata is whatever the browser sent.
 *
 * That leaves the service-role key, which bypasses RLS, lives only in the
 * server environment, and never reaches a browser. Granting admin is therefore
 * an operator action with a shell history behind it rather than a request
 * anyone can make.
 *
 * Because the access token now carries the role as a claim, changing the role
 * is not enough on its own: the user's existing sessions are revoked too, so
 * the old claim cannot be refreshed into a new token. See the migration
 * 20261127090400_custom_access_token_hook.sql for why that still leaves a
 * bounded window, and why RLS does not trust the claim.
 *
 * Plain JavaScript against PostgREST rather than `supabase-js`: two HTTP calls
 * need no SDK, and the SDK's Realtime client requires a native WebSocket that
 * Node 20 does not have. This runs anywhere `fetch` does.
 */

const ROLES = ["student", "admin"];

function fail(message) {
  console.error(`\n  ${message}\n`);
  console.error("  Usage: npm run user:role -- <email> <student|admin>\n");
  process.exit(1);
}

const [email, role] = process.argv.slice(2);

if (!email || !role) {
  fail("An email address and a role are required.");
}

if (!ROLES.includes(role)) {
  fail(`Unknown role "${role}". Expected one of: ${ROLES.join(", ")}.`);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;

if (!url || !secretKey) {
  fail(
    "NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY must be set (see .env.local).",
  );
}

const headers = {
  apikey: secretKey,
  Authorization: `Bearer ${secretKey}`,
  "Content-Type": "application/json",
};

async function rest(path, init = {}) {
  const response = await fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: { ...headers, ...init.headers },
  });

  const body = await response.text();

  if (!response.ok) {
    fail(`Supabase returned ${response.status}: ${body}`);
  }

  return body ? JSON.parse(body) : null;
}

const [profile] = await rest(
  `profiles?select=id,email,role&email=eq.${encodeURIComponent(email)}&limit=1`,
);

if (!profile) {
  fail(`No user found with the email "${email}".`);
}

if (profile.role === role) {
  console.log(`\n  ${email} already has the role "${role}". Nothing to do.\n`);
  process.exit(0);
}

await rest(`profiles?id=eq.${profile.id}`, {
  method: "PATCH",
  headers: { Prefer: "return=minimal" },
  body: JSON.stringify({ role }),
});

// The role lives in the access token, so the token has to go with it.
const revoked = await rest("rpc/revoke_user_sessions", {
  method: "POST",
  body: JSON.stringify({ p_user_id: profile.id }),
});

console.log(`\n  ${email}: ${profile.role} → ${role}`);
console.log(`  Revoked ${revoked ?? 0} session(s); they will need to sign in again.\n`);
console.log(
  "  RLS reads the role from the database rather than from the token, so the\n" +
    "  new role is authoritative immediately — the sign-out is what stops an\n" +
    "  old token still *rendering* as the previous role until it expires.\n",
);
