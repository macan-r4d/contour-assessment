import type { NextRequest, NextResponse } from "next/server";

import type { Role } from "@/domain/enums/role";
import { type Actor, authenticate } from "@/server/auth/actor";
import {
  type AppSupabaseClient,
  createServerSupabaseClient,
} from "@/server/supabase/server-client";

import { ApiResponse } from "./api-response";
import { HttpException, ValidationException } from "./exceptions";
import {
  type RateLimit,
  TooManyRequestsException,
  clientIpFrom,
  enforceIpRateLimit,
  enforceRateLimit,
} from "./rate-limit";

/**
 * Everything a route handler is given.
 *
 * `db` is already bound to the caller's session and `actor` is already
 * resolved, so a handler reads as the controller it is: validate, authorise,
 * call the service, return a resource.
 */
export type RouteContext<TParams> = {
  request: NextRequest;
  url: URL;
  params: TParams;
  actor: Actor;
  db: AppSupabaseClient;
};

export type RouteOptions = {
  /**
   * Require this role to even enter the handler.
   *
   * A coarse gate for whole route groups (`/api/v1/admin/*`). Per-record
   * decisions stay in the policies — this only avoids repeating "is this an
   * admin at all" in every admin handler.
   */
  role?: Role;

  /**
   * Count this request against the caller's allowance before running it.
   *
   * Applied to the endpoints that write. Reads are left alone: they are
   * cheap, idempotent, and limiting them mostly punishes a user with a flaky
   * connection whose client is retrying.
   */
  rateLimit?: RateLimit;

  /**
   * Count this request against the client *network* too.
   *
   * Applied before authentication, because an unauthenticated flood should
   * be turned away before it costs a token verification and a database round
   * trip. Skipped silently when the client cannot be identified — see
   * `clientIpFrom`.
   */
  ipRateLimit?: RateLimit;
};

/** What Next.js passes as the second argument to a route handler. */
type NextRouteContext = {
  params: Promise<Record<string, string | string[] | undefined>>;
};

const INTERNAL_ERROR =
  "An unexpected error occurred. Please try again, and quote the incident id if it persists.";

/**
 * Map a thrown value onto the response envelope.
 *
 * Expected failures (`HttpException` and its subclasses) carry their own
 * status and message. Anything else is a bug: it gets an incident id, the real
 * error goes to the server log, and the client is told nothing about it —
 * stack traces and Postgres messages are not the client's business.
 */
function toErrorResponse(error: unknown): ApiResponse<never> {
  if (error instanceof ValidationException) {
    return ApiResponse.invalid(error.fields, error.message);
  }

  if (error instanceof TooManyRequestsException) {
    return ApiResponse.error(error.message, error.status).meta({
      retryAfter: error.retryAfterSeconds,
    });
  }

  if (error instanceof HttpException) {
    return ApiResponse.error(error.message, error.status);
  }

  const incident = crypto.randomUUID();
  console.error(`[incident ${incident}]`, error);

  return ApiResponse.error(INTERNAL_ERROR, 500).incident(incident);
}

/**
 * Wrap a route handler with the things every endpoint needs: a session-bound
 * Supabase client, an authenticated actor, optional role gating, and one place
 * where failures become responses.
 *
 * Authentication is opt-*out* by absence: there is no unauthenticated variant,
 * because every endpoint in this application needs a user. A public endpoint
 * would get its own wrapper rather than a boolean flag here, so "this route is
 * public" has to be written deliberately and is visible in a diff.
 */
export function defineRoute<
  TParams extends Record<string, string> = Record<string, string>,
>(
  handler: (context: RouteContext<TParams>) => Promise<ApiResponse<unknown>>,
  options: RouteOptions = {},
) {
  return async function route(
    request: NextRequest,
    context: NextRouteContext,
  ): Promise<NextResponse> {
    try {
      // Before authentication: the cheapest possible rejection for a flood,
      // and the only limit that applies to a caller with no session at all.
      if (options.ipRateLimit) {
        const ip = clientIpFrom(request);

        if (ip) {
          await enforceIpRateLimit(ip, options.ipRateLimit);
        }
      }

      const db = await createServerSupabaseClient();
      const actor = await authenticate(db);

      if (options.role && actor.role !== options.role) {
        return ApiResponse.forbidden().toResponse();
      }

      // After authentication, so the bucket is the user rather than an IP —
      // and so an unauthenticated flood is rejected before it can cost a
      // database round trip.
      if (options.rateLimit) {
        await enforceRateLimit(db, options.rateLimit);
      }

      const params = ((await context?.params) ?? {}) as TParams;

      const response = await handler({
        request,
        url: new URL(request.url),
        params,
        actor,
        db,
      });

      return response.toResponse();
    } catch (error) {
      const response = toErrorResponse(error).toResponse();

      // The one header a client genuinely needs from us, and the standard
      // place for it.
      if (error instanceof TooManyRequestsException) {
        response.headers.set("Retry-After", String(error.retryAfterSeconds));
      }

      return response;
    }
  };
}
