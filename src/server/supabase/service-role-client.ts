import { createClient } from "@supabase/supabase-js";

import type { Database } from "@/domain/types/database";

/**
 * A client that bypasses RLS completely.
 *
 * Used by `scripts/set-user-role.ts` and by nothing else. Assigning a role is
 * the one operation with no legitimate in-app actor: a student must not be able
 * to promote themselves, and an admin view that is read-only by design has no
 * business writing to `profiles` either.
 *
 * It is deliberately awkward to reach — a separate module, a separate env var
 * with no `NEXT_PUBLIC_` prefix, and a hard failure if that var is missing —
 * because the cost of this key leaking into a bundle is every row in the
 * database.
 */
export function createServiceRoleClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;

  if (!url || !secretKey) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY must be set to use the service-role client.",
    );
  }

  return createClient<Database>(url, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
