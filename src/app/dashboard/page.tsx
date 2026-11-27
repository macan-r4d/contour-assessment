import { HydrationBoundary, dehydrate } from "@tanstack/react-query";

import { MyConsultations } from "@/components/consultations/my-consultations";
import { prefetchMyConsultations } from "@/lib/api/prefetch";
import { requireStudent } from "@/server/auth/page-guards";

export const metadata = {
  title: "My consultations — Contour Learning",
};

/**
 * The actor is resolved on the server, the first page of consultations is
 * fetched alongside it, and both are handed to the client — so the table is
 * painted on first render rather than after a round trip.
 *
 * The list is still a client query: it has to be, because filtering and paging
 * happen in the browser. Prefetching only removes the first fetch.
 */
export default async function Page() {
  const actor = await requireStudent();
  const queryClient = await prefetchMyConsultations(actor);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <MyConsultations
        firstName={actor.firstName}
        lastName={actor.lastName}
      />
    </HydrationBoundary>
  );
}
