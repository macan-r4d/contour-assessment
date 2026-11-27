import { redirect } from "next/navigation";

import { requireActor } from "@/server/auth/page-guards";

/**
 * The root is a signpost, not a page.
 *
 * Each role has one home, and which one it is depends on data only the server
 * has. Deciding here — rather than rendering a landing page that then
 * redirects in the browser — means a student never briefly sees an admin link,
 * and the address bar does not flicker through a page nobody meant to visit.
 */
export default async function Page() {
  const actor = await requireActor();

  redirect(actor.isAdmin ? "/admin/consultations" : "/dashboard");
}
