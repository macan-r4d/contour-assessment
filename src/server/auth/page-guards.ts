import { redirect } from "next/navigation";

import { type Actor, resolveActor } from "@/server/auth/actor";
import { createServerSupabaseClient } from "@/server/supabase/server-client";

/**
 * Page-level access control.
 *
 * The proxy already turns away requests with no session, so these are not the
 * only line of defence — but they are the one that knows the user's *role*,
 * which the proxy deliberately does not look up. They run in the layout, so
 * every page beneath it inherits the guard instead of each page remembering to
 * check for itself.
 *
 * These protect *rendering*. They are not what protects data: that is the
 * policies in the API layer and RLS in the database, both of which apply
 * however the request arrives.
 */
export async function requireActor(): Promise<Actor> {
  const db = await createServerSupabaseClient();
  const actor = await resolveActor(db);

  if (!actor) {
    redirect("/auth/login");
  }

  return actor;
}

/**
 * The student area.
 *
 * Admins are sent to their own view rather than shown an empty consultation
 * list with a booking button that the API would refuse — `consultationPolicy`
 * does not let an admin create one. Each role has exactly one home, and this
 * is what keeps that true for someone who types the URL.
 */
export async function requireStudent(): Promise<Actor> {
  const actor = await requireActor();

  if (actor.isAdmin) {
    redirect("/admin/consultations");
  }

  return actor;
}

export async function requireAdmin(): Promise<Actor> {
  const actor = await requireActor();

  if (!actor.isAdmin) {
    // Sent to their own dashboard rather than shown a 403: a student reaching
    // this URL has almost certainly followed a stale link.
    redirect("/dashboard");
  }

  return actor;
}
