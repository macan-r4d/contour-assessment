import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/domain/types/database";

export type AppSupabaseClient = SupabaseClient<Database>;

/**
 * The request-scoped Supabase client.
 *
 * It carries the caller's session from the cookie jar, so every query it makes
 * runs as that user and RLS applies. This is the only client the API layer
 * ever uses — repositories take it as an argument rather than reaching for a
 * client of their own, which is what keeps "this query runs as the caller"
 * true by construction instead of by convention.
 *
 * Never cache it in a module-level variable: one instance would end up shared
 * between two users' requests.
 */
export async function createServerSupabaseClient(): Promise<AppSupabaseClient> {
  const cookieStore = await cookies();

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Called from a Server Component, which may not set cookies. The
            // proxy refreshes the session on every request, so the refreshed
            // tokens are not lost — they were already written there.
          }
        },
      },
    },
  );
}
