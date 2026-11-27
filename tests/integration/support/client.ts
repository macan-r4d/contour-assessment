import { PUBLISHABLE_KEY, SECRET_KEY, SUPABASE_URL } from "./env";

/**
 * A thin PostgREST/GoTrue client for the integration suite.
 *
 * Plain `fetch` rather than `supabase-js`: the tests assert on status codes
 * and error payloads, which the SDK reshapes, and the SDK's Realtime client
 * needs a native WebSocket that Node 20 does not provide.
 */

export const SEED = {
  admin: { email: "admin@contour.test", id: "11111111-1111-4111-8111-111111111111" },
  student: { email: "student@contour.test", id: "22222222-2222-4222-8222-222222222222" },
  otherStudent: { email: "student2@contour.test", id: "33333333-3333-4333-8333-333333333333" },
} as const;

export const SEED_PASSWORD = "Password123!";

export type Response<T = unknown> = {
  status: number;
  body: T;
};

async function parse<T>(response: globalThis.Response): Promise<Response<T>> {
  const text = await response.text();

  return {
    status: response.status,
    body: (text ? JSON.parse(text) : null) as T,
  };
}

export async function signIn(email: string): Promise<string> {
  const response = await fetch(
    `${SUPABASE_URL}/auth/v1/token?grant_type=password`,
    {
      method: "POST",
      headers: { apikey: PUBLISHABLE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: SEED_PASSWORD }),
    },
  );

  const { body } = await parse<{ access_token?: string; msg?: string }>(
    response,
  );

  if (!body.access_token) {
    throw new Error(`Could not sign in as ${email}: ${body.msg ?? "unknown"}`);
  }

  return body.access_token;
}

/** The claims inside an access token, without verifying it. */
export function decodeClaims(token: string): Record<string, unknown> {
  return JSON.parse(
    Buffer.from(token.split(".")[1], "base64url").toString("utf8"),
  );
}

type RestOptions = {
  /** Omit to make the request as `anon`. */
  token?: string;
  method?: string;
  body?: unknown;
  prefer?: string;
  /** Bypasses RLS. Only for arranging fixtures, never for an assertion. */
  asServiceRole?: boolean;
};

export async function rest<T = unknown>(
  path: string,
  { token, method = "GET", body, prefer, asServiceRole }: RestOptions = {},
): Promise<Response<T>> {
  const key = asServiceRole ? SECRET_KEY : PUBLISHABLE_KEY;
  const bearer = asServiceRole ? SECRET_KEY : token;

  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: key,
      ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
      "Content-Type": "application/json",
      ...(prefer ? { Prefer: prefer } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  return parse<T>(response);
}

export function rpc<T = unknown>(
  name: string,
  args: Record<string, unknown>,
  options: Omit<RestOptions, "method" | "body"> = {},
): Promise<Response<T>> {
  return rest<T>(`rpc/${name}`, { ...options, method: "POST", body: args });
}

/** A consultation payload that satisfies every check constraint. */
export function consultationFor(
  studentId: string,
  overrides: Record<string, unknown> = {},
) {
  return {
    student_id: studentId,
    first_name: "Test",
    last_name: "Student",
    reason: "A reason long enough to satisfy the check constraint",
    scheduled_at: new Date(Date.now() + 7 * 86_400_000).toISOString(),
    ...overrides,
  };
}
