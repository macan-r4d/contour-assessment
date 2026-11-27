import { QueryClient } from "@tanstack/react-query";

import type { ConsultationStatus } from "@/domain/enums/consultation-status";
import { consultationKeys } from "@/lib/api/query-keys";
import type { Actor } from "@/server/auth/actor";
import {
  adminConsultationCollection,
  consultationCollection,
} from "@/server/resources/consultation-resource";
import { paginationMeta } from "@/server/resources/pagination";
import { consultationService } from "@/server/services/consultation-service";
import { createServerSupabaseClient } from "@/server/supabase/server-client";

/**
 * Server-side prefetching, so a list arrives with the page instead of after it.
 *
 * Without this the first paint is a skeleton: the page renders, hydrates, then
 * issues the request the server could have answered while it was already
 * talking to the database. Prefetching here puts the first page of data into a
 * dehydrated cache that `HydrationBoundary` hands to the client, and because
 * the key matches exactly what `useMyConsultations` asks for, the hook finds
 * it already present and never enters a loading state.
 *
 * These call the service directly rather than fetching our own HTTP endpoint.
 * Issuing a loopback request from the server to itself would cost a second
 * round trip, re-authenticate a user we have already resolved, and fail
 * wherever the app's public URL is not reachable from inside the container.
 * The shape is identical because it is produced by the same resources the
 * route handlers use.
 */
function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Matches the client's default, so hydrated data is considered fresh
        // on arrival and the hook does not immediately refetch it.
        staleTime: 30 * 1000,
      },
    },
  });
}

type ListFilters = {
  status?: ConsultationStatus;
  page: number;
  perPage: number;
};

/** The default view of each list: first page, no status filter. */
const FIRST_PAGE: ListFilters = { page: 1, perPage: 20 };

export async function prefetchMyConsultations(
  actor: Actor,
): Promise<QueryClient> {
  const queryClient = createQueryClient();
  const db = await createServerSupabaseClient();

  await queryClient.prefetchQuery({
    // `perPage` is omitted deliberately: the component does not send it, so
    // including it here would produce a different key and hydrate nothing.
    queryKey: consultationKeys.mine({ page: FIRST_PAGE.page }),
    queryFn: async () => {
      const result = await consultationService.listForStudent(
        db,
        actor,
        FIRST_PAGE,
      );

      return {
        consultations: consultationCollection(result.rows, actor),
        ...paginationMeta(result),
      };
    },
  });

  return queryClient;
}

export async function prefetchAllConsultations(
  actor: Actor,
): Promise<QueryClient> {
  const queryClient = createQueryClient();
  const db = await createServerSupabaseClient();

  await queryClient.prefetchQuery({
    queryKey: consultationKeys.admin({ page: FIRST_PAGE.page }),
    queryFn: async () => {
      const result = await consultationService.listAll(db, FIRST_PAGE);

      return {
        consultations: adminConsultationCollection(result.rows, actor),
        ...paginationMeta(result),
      };
    },
  });

  return queryClient;
}
