import { Role, isRole } from "@/domain/enums/role";
import { UnauthorizedException } from "@/server/http/exceptions";
import {
  profileRepository,
  type ProfileRow,
} from "@/server/repositories/profile-repository";
import type { AppSupabaseClient } from "@/server/supabase/server-client";

/**
 * Who is making this request.
 *
 * Built once per request by `defineRoute` and handed to policies, services and
 * resources, so none of them has to reach for the session again — and so a
 * handler cannot accidentally authorise against a different user than the one
 * it loads data for.
 */
export type Actor = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  name: string;
  role: Role;
  isAdmin: boolean;
  /**
   * Where the role came from. `claim` is the fast path; `profile` means the
   * token predates the access-token hook, or the hook could not read a
   * profile. Useful when debugging a permissions report.
   */
  roleSource: "claim" | "profile";
};

function build(
  id: string,
  email: string,
  firstName: string,
  lastName: string,
  role: Role,
  roleSource: Actor["roleSource"],
): Actor {
  const name = [firstName, lastName].filter(Boolean).join(" ").trim();

  return {
    id,
    email,
    firstName,
    lastName,
    name: name || email,
    role,
    isAdmin: role === Role.Admin,
    roleSource,
  };
}

function fromProfile(profile: ProfileRow): Actor {
  return build(
    profile.id,
    profile.email,
    profile.first_name,
    profile.last_name,
    profile.role,
    "profile",
  );
}

/**
 * Resolve the caller, or null if there isn't one.
 *
 * The role is read from the access token, which `custom_access_token_hook`
 * stamps when GoTrue mints it — so the common path costs no database round
 * trip at all. `getClaims()` verifies the token's signature locally against
 * the project's published keys, which is what makes the claim trustworthy;
 * reading an unverified cookie would not be.
 *
 * ⚠ A claim is a snapshot, so a role revoked mid-session lingers in an
 * already-issued token until it expires. That window is bounded three ways:
 * `jwt_expiry` is 15 minutes, `npm run user:role` revokes the user's sessions
 * so the token cannot be refreshed, and — the one that actually matters — RLS
 * resolves `is_admin()` from `profiles`, never from the claim. The worst a
 * stale token can do is get an admin page to render; the database still hands
 * back only that user's own rows.
 *
 * Falls back to a profile read when the claim is missing, so tokens issued
 * before the hook existed keep working and a hook failure degrades instead of
 * locking everyone out.
 */
export async function resolveActor(
  db: AppSupabaseClient,
): Promise<Actor | null> {
  const { data, error } = await db.auth.getClaims();
  const claims = data?.claims;

  if (error || !claims?.sub) {
    return null;
  }

  const claimedRole = claims.app_role;

  if (isRole(claimedRole)) {
    return build(
      claims.sub,
      typeof claims.email === "string" ? claims.email : "",
      typeof claims.first_name === "string" ? claims.first_name : "",
      typeof claims.last_name === "string" ? claims.last_name : "",
      claimedRole,
      "claim",
    );
  }

  const profile = await profileRepository.findById(db, claims.sub);

  // A verified token whose profile is missing means the account was deleted
  // mid-session, or the on_auth_user_created trigger did not run. Either way
  // there is nothing to authorise against, so the request is anonymous.
  if (!profile) {
    return null;
  }

  return fromProfile(profile);
}

export async function authenticate(db: AppSupabaseClient): Promise<Actor> {
  const actor = await resolveActor(db);

  if (!actor) {
    throw new UnauthorizedException();
  }

  return actor;
}
