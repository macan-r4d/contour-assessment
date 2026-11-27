import { HttpException } from "./exceptions";
import { createServiceRoleClient } from "@/server/supabase/service-role-client";
import type { AppSupabaseClient } from "@/server/supabase/server-client";

/**
 * Per-user rate limiting for write endpoints.
 *
 * The counter lives in Postgres (`public.consume_rate_limit`), not in this
 * process. An in-memory counter would be per-instance: it resets on deploy and
 * counts separately on every serverless invocation, which means it does not
 * limit anything once the app runs on more than one machine. The database is
 * the state every instance already shares.
 *
 * The caller's identity is NOT passed to the function — it derives the bucket
 * from `auth.uid()` itself, so no client can spend somebody else's allowance.
 */
export type RateLimit = {
  /** Namespaces the bucket, so booking and rescheduling have separate quotas. */
  action: string;
  /** Requests permitted per window. */
  limit: number;
  windowSeconds: number;
};

/**
 * Per-IP limits, applied before authentication.
 *
 * Looser than the per-user limits on purpose. An IP is a poor identity —
 * an office, a university campus or a mobile carrier NAT can put hundreds of
 * genuine users behind one address — so these are set to catch a flood, not
 * to shape normal use. The per-user limits do the precise work.
 */
export const IP_RATE_LIMITS = {
  write: { action: "ip.write", limit: 120, windowSeconds: 60 },
} as const satisfies Record<string, RateLimit>;

/** Sensible defaults, kept together so the limits can be read in one place. */
export const RATE_LIMITS = {
  /** Booking is the only endpoint that creates rows, so it is the tightest. */
  book: { action: "consultations.book", limit: 10, windowSeconds: 60 },
  /** Edits and reschedules: generous enough for a user fixing a typo twice. */
  mutate: { action: "consultations.mutate", limit: 30, windowSeconds: 60 },
  /** The completion checkbox gets more headroom — it is one click per row. */
  completion: { action: "consultations.completion", limit: 60, windowSeconds: 60 },
} as const satisfies Record<string, RateLimit>;

export class TooManyRequestsException extends HttpException {
  constructor(
    message: string,
    /** Seconds until the window resets, for the `Retry-After` header. */
    readonly retryAfterSeconds: number,
  ) {
    super(message, 429);
  }
}

/**
 * Count one request against the caller's allowance, or throw a 429.
 *
 * Fails *open* if the limiter itself errors: a broken counter should not take
 * the application down with it. The refusal is logged so it is visible rather
 * than silent.
 */
export async function enforceRateLimit(
  db: AppSupabaseClient,
  { action, limit, windowSeconds }: RateLimit,
): Promise<void> {
  const { data, error } = await db.rpc("consume_rate_limit", {
    p_action: action,
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });

  if (error) {
    console.error(`[rate-limit] ${action} could not be evaluated`, error);
    return;
  }

  const result = data?.[0];

  if (!result || result.allowed) {
    return;
  }

  const retryAfterSeconds = retryAfterFrom(result.reset_at);

  throw new TooManyRequestsException(
    `Too many requests. Try again in ${retryAfterSeconds} second${retryAfterSeconds === 1 ? "" : "s"}.`,
    retryAfterSeconds,
  );
}

/** Seconds until a window resets, never less than one. */
function retryAfterFrom(resetAt: string): number {
  return Math.max(1, Math.ceil((new Date(resetAt).getTime() - Date.now()) / 1000));
}

/**
 * The client's address, as far as we can tell.
 *
 * Returns null when it cannot be established, and the caller then skips IP
 * limiting entirely. The alternative — bucketing every unidentifiable caller
 * together under "unknown" — is worse than not limiting: one noisy client
 * would lock out everybody else the app could not identify, including every
 * request in local development.
 *
 * ⚠ `x-forwarded-for` is attacker-controlled unless something in front of the
 * app overwrites it. This is safe behind a platform that does (Vercel,
 * Cloudflare, an ingress you control) and worthless if the app is exposed
 * directly. Treat it as defence in depth, never as the only control — the
 * per-user limits and RLS are what actually hold.
 */
export function clientIpFrom(request: Request): string | null {
  const forwarded = request.headers.get("x-forwarded-for");

  if (forwarded) {
    // Left-most entry is the original client; the rest are proxies.
    const [first] = forwarded.split(",");
    const ip = first?.trim();

    if (ip) {
      return ip;
    }
  }

  return request.headers.get("x-real-ip")?.trim() || null;
}

/**
 * Count one request against an IP's allowance, or throw a 429.
 *
 * Uses the service-role client, because the bucket is named by us rather than
 * derived from the caller's session — `consume_rate_limit_for` is granted to
 * `service_role` alone precisely so a browser cannot nominate a bucket and
 * drain somebody else's.
 *
 * Fails open, like the per-user limiter: a broken counter should not take the
 * application down with it.
 */
export async function enforceIpRateLimit(
  ip: string,
  { action, limit, windowSeconds }: RateLimit,
): Promise<void> {
  let result;

  try {
    const { data, error } = await createServiceRoleClient().rpc(
      "consume_rate_limit_for",
      {
        p_subject: `ip:${ip}`,
        p_action: action,
        p_limit: limit,
        p_window_seconds: windowSeconds,
      },
    );

    if (error) {
      console.error(`[rate-limit] ${action} could not be evaluated`, error);
      return;
    }

    result = data?.[0];
  } catch (error) {
    // A missing service-role key, say. Logged, not fatal.
    console.error(`[rate-limit] ${action} could not be evaluated`, error);
    return;
  }

  if (!result || result.allowed) {
    return;
  }

  throw new TooManyRequestsException(
    "Too many requests from this network. Please try again shortly.",
    retryAfterFrom(result.reset_at),
  );
}
