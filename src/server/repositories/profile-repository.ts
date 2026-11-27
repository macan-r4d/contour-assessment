import { Role } from "@/domain/enums/role";
import type { Database } from "@/domain/types/database";
import type { AppSupabaseClient } from "@/server/supabase/server-client";

import { unwrap } from "./query";

export type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];

/**
 * Every read and write of `profiles`.
 *
 * The client is passed in rather than created here, so the caller decides
 * whose permissions the query runs with — in practice always the request's own
 * user, which is how RLS keeps a student from reading another student's
 * profile even if a bug sent the wrong id.
 */
export const profileRepository = {
  /**
   * Every student, for the admin's filter.
   *
   * Visible only to an admin: RLS on `profiles` lets a student read their own
   * row and nobody else's, so this returns a single row for them and the
   * whole list for an admin. The role filter is a narrowing, not the
   * protection.
   */
  async listStudents(db: AppSupabaseClient): Promise<ProfileRow[]> {
    return (
      unwrap(
        await db
          .from("profiles")
          .select("*")
          .eq("role", Role.Student)
          .order("first_name", { ascending: true })
          .order("last_name", { ascending: true }),
        "profiles.listStudents",
      ) ?? []
    );
  },

  async findById(
    db: AppSupabaseClient,
    id: string,
  ): Promise<ProfileRow | null> {
    return unwrap(
      await db.from("profiles").select("*").eq("id", id).maybeSingle(),
      "profiles.findById",
    );
  },
};
