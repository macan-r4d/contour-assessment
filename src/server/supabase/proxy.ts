import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/** Reachable without a session. Everything else requires one. */
const PUBLIC_PATHS = ["/auth"];

/** Pointless to visit while signed in. */
const GUEST_ONLY_PATHS = ["/auth/login", "/auth/sign-up"];

const matches = (pathname: string, prefixes: string[]) =>
  prefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

/**
 * Refresh the session cookie on every request, and keep signed-out visitors
 * out of the application.
 *
 * This is a coarse gate and nothing more. It knows whether there is a valid
 * token, not what the user is allowed to do: the role lives in the database,
 * and querying it here would add a round trip to every request for static
 * assets included. Role checks therefore happen where the data is loaded — the
 * `/admin` layout for pages, `defineRoute` for the API — and this function's
 * job is to make sure an unauthenticated request never reaches either.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // Do not put code between createServerClient and getClaims(): the call is
  // what refreshes an expiring session, and anything that returns early in
  // between will log users out at apparently random moments.
  const { data } = await supabase.auth.getClaims();
  const isAuthenticated = Boolean(data?.claims?.sub);

  const { pathname } = request.nextUrl;

  if (!isAuthenticated && !matches(pathname, PUBLIC_PATHS)) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth/login";
    // So the user lands where they were going once they have signed in.
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  if (isAuthenticated && matches(pathname, GUEST_ONLY_PATHS)) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return NextResponse.redirect(url);
  }

  // Must be returned as-is. Building a different response object drops the
  // refreshed cookies set above, which desynchronises the browser from the
  // server and ends the session early.
  return response;
}
