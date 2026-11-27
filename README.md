# Contour — lite LMS (consultations)

A small LMS slice: students book, manage and complete consultations; admins
read every consultation in the system.

- **Students** sign up, book a consultation, mark it complete or incomplete,
  edit its details, reschedule it and cancel it.
- **Admins** see every consultation across every student, read-only.

Stack: **Next.js 16** (App Router) · **TypeScript** · **Supabase**
(`supabase-js`, `supabase-ssr`, PostgreSQL) · **Tailwind + shadcn/ui** ·
TanStack Query · React Hook Form · Zod.

Built on the `with-supabase` starter template, then restructured as described
below.

**In a hurry?** [Four commands](#getting-it-running) and you're running.

---

## Contents

- [Getting it running](#getting-it-running) — setup, a guided tour, tests, troubleshooting
- [Architecture](#architecture) — how a request flows, and why it's layered this way
- [Security](#security) — roles, RLS, and defence in depth
- [Database](#database) — schema, migrations, constraints
- [Decisions and assumptions](#decisions-and-assumptions) — the choices worth defending
- [Tests](#tests) — what each layer covers, and the rules they hold in place
- [Performance and resilience](#performance-and-resilience) — prefetch, optimistic updates, rate limiting
- [Password policy](#password-policy) — what's enforced, what's advisory, and why
- [Audit trail](#audit-trail)
- [Roles in the access token](#roles-in-the-access-token)
- [What I'd do next](#what-id-do-next)

---

## Getting it running

Four commands, then you're in. The whole thing runs locally — there is no
account to create and nothing to sign up for.

```bash
npm install          # 1. dependencies
npm run db:start     # 2. start Postgres + Supabase in Docker  (slow first time)
npm run setup:env    # 3. write .env.local from the running stack
npm run dev          # 4. http://localhost:3000
```

Then open **http://localhost:3000** and sign in as
`student@contour.test` / `Password123!`.

If any step fails, [Troubleshooting](#troubleshooting) below covers everything
that has actually gone wrong in practice.

### Before you start

| | | How to check |
|---|---|---|
| **Node 20.9+** | 22 is better — `supabase-js` prints a deprecation warning on 20 | `node -v` |
| **Docker**, running | The local Supabase stack is containers | `docker info` (should not error) |
| **Docker can share this folder** | Only matters if the project lives outside your home directory | See below |

The Supabase CLI is a dev dependency of this project, so `npm install` brings
it; you do not need it installed globally.

> **The file-sharing one.** Two files here are mounted into containers — the
> custom confirmation email template, and Studio's scratch directory. Docker
> Desktop shares `/Users`, `/tmp` and `/private` by default, so a checkout in
> your home directory just works. If the project sits somewhere else (say
> `/Library/WebServer/...`) and `db:start` reports *"path … is not shared from
> the host"*, add the folder under **Docker Desktop → Settings → Resources →
> File Sharing**, then **Apply & Restart**.

### What each step does

**1. `npm install`** — installs dependencies, including the Supabase CLI.

**2. `npm run db:start`** — starts Postgres, the API gateway, auth and a mail
catcher in Docker, then applies the migrations in `supabase/migrations/` and
the seed in `supabase/seed.sql`. The first run downloads several container
images and can take five minutes or more; later runs take seconds. It finishes
by printing a blob of JSON containing the local URLs and keys.

**3. `npm run setup:env`** — reads that same information and writes
`.env.local` for you, so you never have to copy keys by hand. It prints what it
wrote. You can also copy `.env.example` and fill it in manually if you prefer.

> The keys a local stack prints are **not secrets**. They are fixed development
> values, identical on every machine. `.env.local` is gitignored regardless.

**4. `npm run dev`** — starts Next.js on http://localhost:3000.

### Sign in and look around

Every seeded account uses the password **`Password123!`**.

| Email | Role | What you'll see |
|---|---|---|
| `student@contour.test` | Student | Jordan Blake — four consultations, one in each state |
| `student2@contour.test` | Student | Priya Nair — two consultations; proves a student sees only their own |
| `admin@contour.test` | Admin | Avery Admin — all six, read-only |

A five-minute tour that exercises most of the app:

1. Sign in as **`student@contour.test`**. You land on *My consultations*.
2. **Book a consultation** — try submitting a one-word reason and a date in the
   past first, to see validation land on the right fields.
3. **Tick the checkbox** on a row to mark it complete. The status changes
   instantly (optimistically), then reconciles with the server.
4. Open the **⋯ menu** on that same row. *Reschedule* and *Cancel* are gone —
   a completed consultation can't be moved or cancelled until you mark it
   incomplete again. The buttons come from permissions the API sent, so the UI
   cannot offer something the endpoint would refuse.
5. Untick it, then **Reschedule** it, then open **View history** — the audit
   trail, written by a database trigger.
6. **Cancel** it, confirm, and note the row stays. Nothing deletes a
   consultation.
7. Sign out and sign in as **`admin@contour.test`**. Every student's
   consultations, no checkboxes and no ⋯ menu — the admin view is read-only by
   design. *View history* still works.
8. While signed in as the admin, visit `/dashboard` — you get redirected. Each
   role has exactly one home.

Want a second admin? `npm run user:role -- student2@contour.test admin`, then
sign in as them again (the command signs them out, because the role lives in
their token).

#### Signing up as a brand-new user

New accounts have to confirm their email address before they can sign in.
There is no real mail server locally — **Mailpit catches everything** at
**http://127.0.0.1:54324**.

1. Sign out, then **Sign up** with any address, e.g. `you@example.test`.
   Watch the strength meter as you type — try `Password12` first: it ticks
   every requirement and is still rated *Weak*, and the form will refuse it.
   Something like `Correct Horse Battery Staple 7` sails through.
   (The seeded `Password123!` won't work here: seeded accounts were inserted
   straight into the database and never went through this gate.)
2. You land on *Check your inbox* rather than being let straight in.
3. Open **http://127.0.0.1:54324** and click the newest message.
4. Click **Confirm my email address** — you are verified and signed in,
   landing on your (empty) dashboard.

Try signing in before clicking the link and you'll be turned away: the
account exists but is not confirmed.

### Running the tests

The unit and integration suites need nothing extra:

```bash
npm test             # unit + component + integration
```

The browser tests need Playwright's browser downloaded once:

```bash
npx playwright install chromium
npm run test:e2e     # 35 tests — starts the dev server itself
```

Everything at once, the way CI would:

```bash
npm run test:all     # typecheck → lint → vitest → playwright
```

> ⚠️ **`npm test` resets the database.** The integration suite needs a known
> starting point, so it re-applies migrations and the seed before running. Any
> consultation you booked by hand will be gone. That is also how to get back to
> a clean slate deliberately: `npm run db:reset`.
>
> If Docker isn't running, the integration tests skip themselves with a message
> and the unit tests still run.

### Stopping

```bash
# Ctrl-C in the terminal running `npm run dev`
npm run db:stop      # stops the containers; your data survives
```

`npm run db:stop` keeps the database. To wipe it and start over, run
`npm run db:reset` after starting again.

### All the scripts

| | |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm run setup:env` | Write `.env.local` from the running stack |
| `npm run lint` / `typecheck` | ESLint (flat config) / `tsc --noEmit` |
| `npm test` | Unit + integration (Vitest) |
| `npm run test:unit` / `test:component` / `test:integration` / `test:e2e` | One layer at a time |
| `npm run test:all` | Typecheck, lint, Vitest, Playwright |
| `npm run db:start` / `db:stop` | Start / stop the local Supabase stack |
| `npm run db:start:no-studio` | Same, minus Studio (see Troubleshooting) |
| `npm run db:reset` | Re-apply migrations + seed (wipes local data) |
| `npm run db:prune -- [days]` | Run the audit-trail retention policy by hand |
| `npm run db:types` | Regenerate `src/domain/types/database.ts` from the live schema |
| `npm run user:role -- <email> <student\|admin>` | Grant or revoke the admin role |

### Troubleshooting

**`npm run db:start` fails: "path … is not shared from the host"**
Docker Desktop isn't sharing the folder this project lives in. It shares
`/Users`, `/tmp` and `/private` by default, so this only bites when the
checkout sits somewhere else.

Add the project's folder under **Docker Desktop → Settings → Resources → File
Sharing**, hit **Apply & Restart**, then `npm run db:start` again.

If the path it names ends in `/supabase/snippets`, that is only Studio and you
can skip it with `npm run db:start:no-studio`. If it names
`/supabase/templates/confirmation.html`, that is the confirmation email and
there is no skipping it — sign-up verification needs that file mounted.

**A page loads but nothing on it works — buttons dead, dropdowns blank**
React hasn't hydrated. In development this is almost always an origin
mismatch: `localhost:3000` and `127.0.0.1:3000` are the same machine but
different origins, and Next's dev server answers **403** to `/_next/*`
requests from an origin it wasn't started on, so the HTML arrives and not one
line of JavaScript does. The giveaway in the console is a failed
`ws://…/_next/hmr` connection.

Both hosts are allowed via `allowedDevOrigins` in `next.config.ts`, and
`site_url` in `supabase/config.jsonc` points at `localhost:3000` so email links
stay on one origin. If you change either, change them together — and note that
the two origins keep **separate cookie jars**, so signing in on one leaves you
signed out on the other.

**I never get the confirmation email**
There is no real mail server locally. Every email is caught by Mailpit at
**http://127.0.0.1:54324** — open that rather than your own inbox.

**The app loads but every page errors, or `Could not find the table 'public.profiles'`**
The API cached an empty schema, usually because a `db:start` or `db:reset` was
interrupted part-way. Fix it with:

```bash
npm run db:reset
```

If that alone doesn't clear it, `npm run db:stop && npm run db:start`.

**`npm run setup:env` says it can't read the status**
The stack isn't running. `npm run db:start` first.

**Sign-in says "Those credentials do not match our records"**
The seed hasn't been applied, or the database was reset without it. Run
`npm run db:reset` and try `student@contour.test` / `Password123!` again.

**Port 3000 is already in use**
Something else is on it. Stop that, or run Next on another port:
`npm run dev -- -p 3001`.

**Ports 54321/54322 are already in use**
Another Supabase project is running. `npx supabase stop --all`, or change the
ports in `supabase/config.jsonc`.

**`npm run test:e2e` fails immediately with a missing browser**
`npx playwright install chromium`.

**Node prints a `supabase-js` deprecation warning**
Harmless on Node 20 — everything works. It goes away on Node 22.

**I want to see the database**
Supabase Studio runs at **http://127.0.0.1:54323** when it starts (see the
file-sharing note above if it didn't). Emails the app "sends" are caught at
**http://127.0.0.1:54324**.

---

## Architecture

### The shape

The brief asked for APIs over Server Actions, so there is a real API with a
real boundary. It is layered the way a Laravel application is, because the
layers each answer a different question and keeping them apart is what stops a
route handler from growing into everything:

```
src/
├── app/
│   ├── api/v1/…                 Route handlers — thin controllers
│   ├── auth/…                   Sign in, sign up, recovery
│   ├── dashboard/               Student view
│   └── admin/                   Admin view
├── domain/                      Shared, framework-free
│   ├── enums/                   Role, ConsultationStatus, ConsultationEvent
│   ├── validation/              Zod field rules — used by the API *and* the forms
│   ├── consultation-lifecycle   The state machine
│   └── types/database.ts        Generated from the live schema
├── server/                      Never reaches the browser
│   ├── http/                    ApiResponse, exceptions, defineRoute, form requests, rate limiting
│   ├── requests/                One form request per endpoint
│   ├── policies/                Who may do what
│   ├── services/                Business rules and state transitions
│   ├── repositories/            The only code that touches tables
│   ├── resources/               Rows → wire format
│   ├── auth/                    Actor resolution, page guards
│   └── supabase/                Request-scoped and service-role clients
├── lib/api/                     Typed fetch client, query keys, hooks, server prefetch
├── components/                  UI
└── tests/                       unit · integration (RLS) · e2e (Playwright)
```

A request goes: **route handler → form request → policy → service →
repository → resource.**

```ts
export const POST = defineRoute<Params>(async ({ request, params, actor, db }) => {
  const consultation = await consultationService.findOrFail(db, uuidParam(params.consultation));

  authorize(consultationPolicy.reschedule(actor, consultation));

  const input   = await validateBody(request, rescheduleConsultationRequest);
  const updated = await consultationService.reschedule(db, consultation, input);

  return ApiResponse.success("Consultation rescheduled", consultationResource(updated, actor));
});
```

`defineRoute` supplies the session-bound client and the resolved actor, and is
the single place a thrown failure becomes a response. Authentication is opt-out
by absence — there is no `{ auth: false }` flag, so a public endpoint would need
its own wrapper and would be visible in a diff.

### One response envelope

Modelled on JSON:API, so a field error and a request-level error are read the
same way:

```jsonc
{ "data": { … }, "meta": { "message": "Consultation booked" } }

{ "errors": [{ "detail": "First name is required.",
               "status": "422",
               "title":  "Unprocessable Entity",
               "source": { "pointer": "/data/firstName" } }],
  "meta": {} }
```

That pointer is why a 422 lands on the right form control: `src/lib/api/client.ts`
unwraps the envelope into `{ data, meta }` or throws a typed `ApiError`, and
`applyApiErrors` maps each pointer onto the field of the same name. Unexpected
errors get an incident id in `meta`, logged server-side; the client is never
shown the underlying message.

### Validation declared once

Field rules live in `src/domain/validation/consultation.ts`. The API's form
requests compose them, and the booking form resolves against them. A rule
cannot be tightened in the browser while the endpoint still accepts the old
value. The database then repeats the significant ones as check constraints,
because the API is the only *intended* writer, not the only possible one.

### Endpoints

| | |
|---|---|
| `GET /api/v1/consultations` | The caller's own, paginated, `?status=` |
| `POST /api/v1/consultations` | Book |
| `GET /api/v1/consultations/:id` | One consultation |
| `PATCH /api/v1/consultations/:id` | Edit details |
| `POST /api/v1/consultations/:id/reschedule` | Move it |
| `PUT /api/v1/consultations/:id/completion` | `{ "isComplete": true \| false }` |
| `POST /api/v1/consultations/:id/cancellation` | Cancel |
| `GET /api/v1/consultations/:id/events` | That consultation's audit trail |
| `GET /api/v1/admin/consultations` | Every consultation. Admin only, read-only. Filter by `status`, `studentId`, `from`, `to` |
| `GET /api/v1/admin/students` | The students an admin can filter by |

Completion, rescheduling and cancellation are sub-resources rather than fields
on `PATCH`. Each has its own authorisation rule and its own legal transitions;
folding them into one endpoint would mean inferring the caller's intent from
which fields happen to be present. `PUT …/completion` takes the state to apply
rather than toggling, so it is idempotent and a double-click is harmless.

### The lifecycle

```
scheduled ──complete──▶ completed
scheduled ◀─uncomplete─ completed
scheduled ──cancel────▶ cancelled   (terminal)
```

Rescheduling and editing stay inside `scheduled`; a completed consultation is
marked incomplete first, which makes the intent explicit rather than letting a
date edit quietly undo a completion.

The table lives in `src/domain/consultation-lifecycle.ts` and has two readers:
the service, which refuses an illegal transition with a **409**, and the
resource, which publishes a `can` object per consultation. The dashboard renders
its buttons from `can`, so **the UI can never offer an action the API would
reject** — mark a consultation complete and its Reschedule and Cancel items
disappear on the next refetch.

---

## Security

### Roles

`profiles.role` is the single source of truth, and it is not writable through
the Data API at all:

- The `profiles_prevent_role_change` trigger raises `insufficient_privilege` on
  any role change from `anon` or `authenticated`. This matters because the
  UPDATE policy lets a user edit their own profile — RLS is row-level and
  cannot restrict *which columns* an update touches, so without the trigger
  "edit your own name" would also mean "make yourself an admin".
- The sign-up trigger copies first and last name from user metadata and
  **deliberately ignores any role there**: metadata is whatever the browser
  sent, so reading a role from it would let anyone sign up as an admin.
- That leaves the service-role key, which never reaches a browser:
  `npm run user:role -- someone@example.com admin`.

Verified: a student PATCHing their own `role` to `admin` through the Data API
gets `403 profiles.role cannot be changed through the Data API`.

### RBAC: RLS *and* an application policy layer

Both, and they are not redundant — they defend different things.

**RLS** is the backstop. The publishable key is in the browser, so anyone with
a session can call PostgREST directly and never touch our API. RLS is therefore
the only control that cannot be bypassed:

| Table | Student | Admin |
|---|---|---|
| `consultations` | SELECT/INSERT/UPDATE own rows | SELECT everything |
| `profiles` | SELECT/UPDATE own (minus `role`) | SELECT everything |

There is **no DELETE policy for anyone**, on either table. Cancelling sets a
status; nothing in the application deletes a consultation.

**Policies** (`src/server/policies/`) are what the application reasons with.
They give deliberate 403s instead of silently-empty result sets, and they
produce the `can` flags the UI renders from. They answer *who*, and only who —
whether the record is in a state that permits the action is the lifecycle's
question, so "not yours" is a 403 and "already cancelled" is a 409.

Three helper functions make the RLS side work: `current_app_role()` and
`is_admin()` are `SECURITY DEFINER` with `search_path = ''`, so a policy on
`profiles` can read `profiles` without recursing into itself, and no caller can
shadow the table with one of their own.

> **Why the admin write exclusion sits in the database.** The `and not
> public.is_admin()` clauses on the INSERT and UPDATE policies are not
> redundant with the policy layer. An admin satisfies `auth.uid() =
> student_id` like anybody else, so without them the Data API would accept an
> admin's own consultation directly: `consultationPolicy.create` refuses it,
> but a direct call never reaches that code, and the publishable key is in the
> browser. The rule is "admins read and do not write", so the database is
> where it has to live.

### The rest

- **Cross-student access returns 404, not 403.** RLS hides other students' rows,
  so "not yours" and "not there" arrive as the same empty result and leave as
  the same 404. A 403 would confirm the id exists.
- **Defence in depth on the admin list**: a role gate on the route, a policy
  check, and RLS. Even with the first two broken, the query returns only the
  caller's own rows.
- **`student_id` always comes from the session**, never the request body.
- **No open redirects**: the `next` parameter after sign-in and the one in
  confirmation emails are honoured only when they are paths on this site.
- **Sign-in failures are deliberately vague** — "those credentials do not match
  our records", never "no account with that email", which would confirm which
  addresses are registered.
- **Malformed UUIDs in a route are a 404**, not an unhandled database error.
- **The service-role key** has no `NEXT_PUBLIC_` prefix, lives in its own
  module, and throws if missing rather than falling back.
- **The password policy is enforced where it cannot be skipped.** Sign-up goes
  from the browser straight to GoTrue, so the floor is GoTrue's own
  `minimum_password_length` (10) and `password_requirements`
  (lower + upper + digit) in `supabase/config.jsonc`. Verified by posting
  directly to `/auth/v1/signup` with the UI out of the picture. See
  [Password policy](#password-policy).
- **Password reset reveals nothing.** The response is identical whether or
  not the address belongs to an account, and the new password is held to the
  same policy as sign-up.
- **One origin, end to end.** `site_url` matches the host the README tells you
  to browse, so a confirmation link never drops the user on a second origin
  with its own cookie jar — verified there, signed out here.
- **Email addresses are verified before an account can be used.** The link in
  the confirmation email points at this app's own `/auth/confirm`, which
  exchanges the token server-side. Supabase's default template instead bounces
  through GoTrue and returns the session in a **URL fragment** — which lands in
  browser history and referrer headers, and which a cookie-based server-rendered
  app cannot read anyway, so the user would end up confirmed but still signed
  out. The custom template at `supabase/templates/confirmation.html` is what
  avoids both problems.
- **Write endpoints are rate limited per user**, counted in the database rather
  than in process memory.
- **The role claim in the access token is never trusted by RLS** — see *Roles
  in the access token*.

---

## Database

Six migrations in `supabase/migrations/`:

| | |
|---|---|
| `…_create_profiles` | The `app_role` enum, `profiles`, the `on_auth_user_created` trigger (so a user can never exist without a profile), the role-change guard, the `SECURITY DEFINER` role helpers, and RLS |
| `…_create_consultations` | The `consultation_status` enum, `consultations`, indexes, and RLS |
| `…_create_consultation_events` | The append-only audit trail, the trigger that writes it, and the one that refuses to let it be rewritten |
| `…_create_rate_limits` | The sliding-window counters, and the two functions that decide who may name a bucket |
| `…_custom_access_token_hook` | The hook that stamps the role into a token, and `revoke_user_sessions()` |
| `…_prune_consultation_events` | The retention policy and its nightly pg_cron schedule |

```sql
consultations (
  id            uuid primary key,
  student_id    uuid not null references profiles(id) on delete cascade,
  first_name    text not null,
  last_name     text not null,
  reason        text not null,
  scheduled_at  timestamptz not null,
  status        consultation_status not null default 'scheduled',
  completed_at  timestamptz,
  cancelled_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
)
```

- **One `status` column, not two booleans.** The states are mutually exclusive;
  two booleans make a nonsensical fourth combination representable. Check
  constraints tie `completed_at` / `cancelled_at` to the status —
  `(status = 'completed') = (completed_at is not null)` — so the timestamp and
  the state cannot disagree, whichever client wrote the row.
- **Names are captured per booking**, not copied from the profile at read time.
  A student may book on behalf of someone, and the name a consultation was
  booked under should not change retroactively when a profile is edited.
- Indexes: `(student_id, scheduled_at desc)` for the student list,
  `(scheduled_at desc)` for the admin list, `(status)` for the filter.
- `updated_at` is stamped by a trigger, so no caller can forget to.

```sql
consultation_events (
  id              uuid primary key,
  consultation_id uuid not null references consultations(id) on delete cascade,
  actor_id        uuid references profiles(id) on delete set null,
  event           consultation_event_type not null,
  data            jsonb not null default '{}',
  created_at      timestamptz not null default now()
)
```

- **No write path from the application.** No INSERT grant, no policy; the
  trigger is the only writer, which is what makes "append-only" true rather
  than merely intended.
- **`data` holds the change, not a row copy** — the two times a reschedule
  moved between, the fields an edit touched. A history of changes, not a
  shadow table.
- The privileged roles are exempt from the rewrite guard, so deleting an
  account still cascades. The `on delete set null` and the cascade a deletion
  performs are themselves writes, and a guard that refused them would leave an
  audit trail that preserved history by making a deletion request impossible to
  honour. `anon`, `authenticated` and `service_role` are still refused.

`src/domain/types/database.ts` is generated from the live schema
(`npm run db:types`), so a column rename fails the typecheck rather than
surfacing as `undefined` at runtime.

---

## Decisions and assumptions

**The admin view is read-only**, which the brief permits. An admin who needs to
change a booking does it as the student would, which keeps "who changed this"
unambiguous. Admins are also excluded from *booking* — one role, one home, so
`/dashboard` redirects an admin to their own view rather than showing them a
booking button the API refuses.

**Cancel is a status, not a delete.** A cancelled consultation is part of a
student's history and part of what an admin reports on. There is no `DELETE`
endpoint and no DELETE grant.

**The role travels in the access token, but the database still decides.** The
application reads it from a claim, so no request pays for a profile lookup;
RLS resolves it from `profiles`, so no privilege decision depends on a
snapshot. The section *Roles in the access token* sets out the window that
leaves and the three things that bound it.

**camelCase on the wire, snake_case in the database.** The resource layer is
exactly the boundary where the two meet, and it is the only place that sees a
raw row — so adding a column does not accidentally publish it.

**Both lists are paginated from the first request.** An admin view over every
consultation in the system is the one query guaranteed to grow without bound.

**`cacheComponents` is switched off** (it came from the template). It asks
routes to be prerenderable; every page here sits behind authentication and
resolves the user's role before deciding what to render, so there is nothing to
prerender. The reasoning is in `next.config.ts`.

**Authentication goes through `supabase-js` directly, not our API.** It is the
one thing the API layer does not own: `supabase-ssr` sets the session cookies
every subsequent request is authenticated by, and proxying that through our own
route handler would mean re-implementing token handling for no gain. Everything
after sign-in goes through `/api/v1`.

**Timezones.** Instants are `timestamptz`; the wire format requires an ISO 8601
offset. The browser converts its `datetime-local` value with `toISOString()`
before sending, so a wall-clock time is interpreted in exactly one place — the
student's own browser. A bare `2026-12-01T10:30` would be read in whatever zone
the server runs in, which is how the same booking lands at different moments in
development and production.

**Sign-up requires email verification.** The brief asks for authentication, and
an account you can use without proving you own the address is not really
authenticated — it also lets anyone register under someone else's email. The
cost is one extra step for whoever reviews this, which is why the README points
at Mailpit rather than leaving you wondering where the email went. Turning it
off is one flag (`auth.email.enable_confirmations`).

**Assumed, as the brief invites:** consultations have no duration, no
assigned staff member and no availability or double-booking rules — only the
four fields specified. Bookings are capped at 365 days ahead to catch typos.

---

## Tests

188 tests across four layers, each asserting what only that layer can.

| Suite | Tests |
|---|---|
| Unit | 84 |
| Component | 20 |
| Integration | 49 |
| E2E | 35 |

```bash
npm test               # unit + integration  (103)
npm run test:e2e       # Playwright          (18)
npm run test:all       # typecheck, lint, both suites
```

| Layer | What it covers |
|---|---|
| **Unit** (`tests/unit`) | The lifecycle table exhaustively — every action against every status. The policies, for ownership and role. The resources, including the `can` flags and that no `snake_case` key is ever published. The response envelope and its error pointers. The validation rules shared by the API and the forms. No database, no network, no DOM: these layers are pure functions, which is what makes them cheap enough to test exhaustively. |
| **Integration** (`tests/integration`) | What the **database** enforces, over HTTP with the publishable key — the same key every browser gets — so the application's policy layer is not in the path. The full RLS matrix, the audit trail, the rate limiter, and the access-token hook. |
| **Component** (`tests/component`) | React in happy-dom with `fetch` stubbed — the layer between pure logic and a full browser. Dialog behaviour, permission-driven rendering, the 422-to-form error mapping, the date-to-instant conversions, and the optimistic rollback when a write fails. That last one is nearly impossible to provoke in a browser and is exactly where an optimistic UI goes wrong: the tick stays on and the user believes something was saved. |
| **E2E** (`tests/e2e`) | The wiring, in a real browser: book → complete → uncomplete → reschedule → view history → cancel, plus validation, filtering, role separation, and the full sign-up → confirmation email → verified flow via Mailpit. Deliberately thin, because the rules it exercises are asserted far more cheaply below it. |

The integration suite resets the database once up front and refuses to run
against anything but a local host. If Supabase is not running it skips with a
message rather than failing, so `npm test` still works without Docker.

### What the tests hold in place

Four rules that only the layer below could enforce, each with the test that
keeps it there.

**Admin writes are refused by the database, not only by the policy layer.** An
admin satisfies `auth.uid() = student_id` like anybody else, so a direct Data
API call with the publishable key — the one in the browser — bypasses
`consultationPolicy.create` entirely. `and not public.is_admin()` on the write
policies is what actually closes it; `tests/integration/rls.test.ts` is the
regression test.

**The append-only trigger exempts the privileged roles.** Deleting a user
account performs the `on delete set null` and cascade that a blanket rewrite
guard would refuse, so the exemption is what lets an append-only audit trail
coexist with honouring a deletion request. `anon`, `authenticated` and
`service_role` are still refused, and the integration suite asserts both halves.

**Query keys live outside the `"use client"` boundary.** A `"use client"`
module imported by a server component resolves to a client *reference*, so a
key factory exported from the hooks file is not callable during server-side
prefetch — something neither the type checker nor `next build` reports. The
keys live in `src/lib/api/query-keys.ts`, which is also the right home for
something both sides must agree on character-for-character.

**With an optimistic UI, a passing UI assertion is not evidence of a write.**
The completion checkbox ticks before the `PUT` is sent, so a test that asserts
on the tick can go green and tear down the browser context before the request
leaves. The E2E helper waits for the response rather than the tick, and the
audit-trail assertion is the independent check that the row actually changed.

---

## Performance and resilience

### Server-side prefetch

Each list is fetched on the server and handed to the client in a dehydrated
cache (`src/lib/api/prefetch.ts` → `HydrationBoundary`), so the first paint
includes the data instead of a skeleton. The prefetch calls the service layer
directly rather than fetching our own endpoint: a loopback request would cost a
second round trip, re-authenticate a user already resolved, and fail wherever
the app's public URL is not reachable from inside the container. The shape
matches because it comes from the same resources the route handlers use.

Query keys are shared, normalised, and defined once — a key differing by one
character hydrates nothing and refetches on mount, which is the flash the
prefetch exists to remove.

### Optimistic completion

The completion checkbox applies its change before the request is sent, and the
`can` flags move with it — recomputed from `isActionAllowed`, the same
lifecycle table the API derived them from, which is exactly why that table
lives in `src/domain` rather than on the server. In-flight queries are
cancelled first, the previous cache is snapshotted for rollback, and every
outcome ends in a refetch, so the optimistic projection is always replaced by
the server's view rather than trusted.

Only this one action is optimistic. It is the only one frequent enough for the
round trip to be noticeable, and the only one cheap enough to undo cleanly.

### Rate limiting

Write endpoints are limited twice: per user, and per client network.

| | Limit | Keyed by |
|---|---|---|
| Booking | 10/min | user |
| Edits and reschedules | 30/min | user |
| Completion toggles | 60/min | user |
| Any write | 120/min | IP |

The counter lives in **Postgres**, not in the Next.js process — an in-memory
counter is per-instance, so it resets on deploy and counts separately on every
serverless invocation, which is to say it limits nothing once the app runs
anywhere real.

It is a **weighted sliding window**: the previous window's count is carried
forward in proportion to how much of it still falls inside the trailing
window.

```
estimate = previous × (1 − elapsed_fraction) + current
```

Two rows and one upsert per request — the same cost as the fixed window it
replaced — without the boundary burst, where a caller could spend a full
allowance at the end of one window and again at the start of the next. It is
an approximation, assuming the previous window's requests were evenly spread;
a per-request log would be exact at the cost of a row per request.

**Who may name a bucket is the security boundary.** `consume_rate_limit`
derives the bucket from `auth.uid()` and is callable by any signed-in user —
the worst they can do is exhaust their own quota. `consume_rate_limit_for`
accepts an arbitrary subject and is granted to `service_role` alone, so the
IP key is always chosen by our server and never by a browser. Both are
verified in the integration suite, including that an authenticated caller is
refused.

⚠ `x-forwarded-for` is only as trustworthy as the proxy in front of the app.
Behind a platform that overwrites it this is sound; exposed directly to the
internet it is attacker-controlled. The app **declines to limit at all when it
cannot identify a client**, rather than putting every unidentifiable caller —
including every request in local development — into one shared bucket.

Both limiters fail **open**: a broken counter should not take the application
down with it.

---

## Audit trail

`updated_at` says a consultation changed. It does not say what changed, who
changed it, or what the value used to be. `consultation_events` records each
transition as its own immutable row — `booked`, `details_updated`,
`rescheduled`, `completed`, `reopened`, `cancelled` — with the actor and, for a
reschedule, the times it moved between.

Written by a **trigger**, not by the service layer, for two reasons: a writer
going straight to the Data API is recorded too, and the event is written in the
same transaction as the change it describes, so the two cannot come apart.
There is no write path from the application at all — no INSERT grant, no
policy, and a trigger that refuses rewrites.

Visibility follows the parent consultation rather than restating it: a student
sees their own history because they can see the booking, and an admin sees
everything, which is what makes the read-only view able to answer "when was
this moved, and by whom". Both roles reach it from the UI.

`actor_id` is null for anything done without a signed-in user — the seed, a
migration, an operator with the service-role key — and the UI says "System"
rather than inventing a name.

### Retention

The table only ever grows, so a policy exists before the data does.
`prune_consultation_events(retain_days)` removes a consultation's history
**in whole or not at all**: pruning by individual event age would leave
records showing a cancellation with no booking before it, which reads as
though the earlier events never happened — worse than keeping nothing. A
consultation becomes eligible only once *all* of its activity has aged out.

Scheduled nightly with **pg_cron**, inside the database, so it needs no
deployment of ours and cannot drift from the schema it maintains. It refuses
a window shorter than 30 days, because a typo in a retention policy is a data
loss event. `npm run db:prune` runs it by hand.

Note that `service_role` cannot age or delete these rows either — the
append-only trigger exempts only the database owner. The retention tests
therefore connect to Postgres directly, which is a deliberate signal that the
behaviour under test sits below the API rather than a shortcut around it.

---

## Roles in the access token

`custom_access_token_hook` stamps `app_role`, `first_name` and `last_name` into
every access token as GoTrue mints it, so resolving the caller costs no
database round trip — where before every single request read `profiles` to
learn a value that changes perhaps once in an account's lifetime.

A claim is a snapshot, so this is a trade and the mitigations are the
interesting part:

1. **RLS does not read the claim.** `public.is_admin()` still resolves from
   `profiles`, so the database never takes a token's word about privilege. A
   demoted admin inside the stale window can get an admin page to render; the
   database still hands back only their own rows. Trusting the claim in RLS
   too — which is what Supabase's own RBAC guide does — would make revocation
   take up to 15 minutes to reach the data. Not worth it for one indexed read
   on a primary key.
2. **Role changes revoke sessions.** `npm run user:role` calls
   `revoke_user_sessions`, so the old claim cannot be refreshed into a new
   token. Verified: the old refresh token is rejected and a fresh sign-in
   carries the new role.
3. **`jwt_expiry` is 15 minutes**, down from an hour, which is what bounds the
   window to begin with.

`resolveActor` falls back to reading `profiles` when the claim is absent, so
tokens issued before the hook existed keep working and a hook failure degrades
instead of locking everyone out.

---

## What I'd do next

Everything above is built and tested. These are the things that are not:

- **A CI pipeline.** The suites are scripted (`npm run test:all`); what is
  missing is something that runs them on every push, with the Supabase stack
  brought up as a service container.
- **Breached-password screening.** zxcvbn catches *guessable* passwords; it
  does not know whether a specific strong-looking password has appeared in a
  breach. A k-anonymity lookup against Have I Been Pwned would close that.
- **Profile editing.** The schema already allows a user to update their own
  profile and guards the role column while they do. There is no UI for it,
  deliberately: the name is carried in the access token, so an edit needs a
  session refresh to show up, and the brief does not ask for it.
- **Search and sort on the admin list.** It filters by status, student and
  date; free-text search over the reason would be the next thing an admin
  reaches for.
