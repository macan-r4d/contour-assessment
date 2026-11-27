import { HydrationBoundary, dehydrate } from "@tanstack/react-query";

import { AllConsultations } from "@/components/admin/all-consultations";
import { prefetchAllConsultations } from "@/lib/api/prefetch";
import { requireAdmin } from "@/server/auth/page-guards";

export const metadata = {
  title: "All consultations — Contour Learning",
};

/**
 * Role enforcement lives in `src/app/admin/layout.tsx`, so this page does not
 * repeat it. The API endpoint it calls checks the role again regardless.
 */
export default async function Page() {
  const actor = await requireAdmin();
  const queryClient = await prefetchAllConsultations(actor);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <AllConsultations />
    </HydrationBoundary>
  );
}
