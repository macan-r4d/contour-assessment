"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";

import { isActionAllowed } from "@/domain/consultation-lifecycle";
import { ConsultationStatus } from "@/domain/enums/consultation-status";
import type {
  BookConsultationInput,
  RescheduleConsultationInput,
  UpdateConsultationInput,
} from "@/domain/validation/consultation";
import { ApiError, api } from "@/lib/api/client";
import {
  type AdminConsultationFilters,
  adminKeys,
  type ConsultationFilters,
  consultationKeys,
} from "@/lib/api/query-keys";
import type { ConsultationEventResource } from "@/server/resources/consultation-event-resource";
import type { PaginationMeta } from "@/server/resources/pagination";
import type { StudentOptionResource } from "@/server/resources/student-option-resource";
import type {
  AdminConsultationResource,
  ConsultationResource,
} from "@/server/resources/consultation-resource";

/**
 * Server state for consultations.
 *
 * The resource types are imported from the API layer rather than redeclared
 * here, so the wire format has exactly one definition: change a field in
 * `consultation-resource.ts` and every consumer fails to compile until it is
 * updated. Hand-written mirror types are how a client quietly starts reading a
 * field the server stopped sending.
 */

type ListResult<TResource> = {
  consultations: TResource[];
  pagination: PaginationMeta | undefined;
};

export function useMyConsultations(filters: ConsultationFilters = {}) {
  return useQuery({
    queryKey: consultationKeys.mine(filters),
    queryFn: async (): Promise<ListResult<ConsultationResource>> => {
      const { data, meta } = await api.get<ConsultationResource[]>(
        "/api/v1/consultations",
        filters,
      );

      return {
        consultations: data,
        pagination: meta.pagination as PaginationMeta | undefined,
      };
    },
    // Paging without the table emptying itself between requests.
    placeholderData: keepPreviousData,
  });
}

export function useAllConsultations(filters: AdminConsultationFilters = {}) {
  return useQuery({
    queryKey: consultationKeys.admin(filters),
    queryFn: async (): Promise<ListResult<AdminConsultationResource>> => {
      const { data, meta } = await api.get<AdminConsultationResource[]>(
        "/api/v1/admin/consultations",
        filters,
      );

      return {
        consultations: data,
        pagination: meta.pagination as PaginationMeta | undefined,
      };
    },
    placeholderData: keepPreviousData,
  });
}

/**
 * Invalidate every consultation list after a write.
 *
 * Deliberately coarse. A booking changes which page a row falls on and the
 * counts beside every filter, so patching one cached entry by hand would be
 * both fiddlier and easier to get wrong than refetching what is on screen.
 */
function useInvalidateConsultations() {
  const queryClient = useQueryClient();

  return () =>
    queryClient.invalidateQueries({ queryKey: consultationKeys.all });
}

/**
 * Field errors are rethrown for the form to render; everything else is a toast.
 * A 422 belongs next to the input that caused it, not in the corner of the
 * screen.
 */
function reportUnlessFieldError(error: unknown) {
  if (error instanceof ApiError && Object.keys(error.fieldErrors).length > 0) {
    return;
  }

  toast.error(
    error instanceof Error ? error.message : "Something went wrong.",
  );
}

export function useBookConsultation() {
  const invalidate = useInvalidateConsultations();

  return useMutation({
    mutationFn: async (input: BookConsultationInput) =>
      (await api.post<ConsultationResource>("/api/v1/consultations", input))
        .data,
    onSuccess: () => {
      invalidate();
      toast.success("Consultation booked");
    },
    onError: reportUnlessFieldError,
  });
}

export function useUpdateConsultation() {
  const invalidate = useInvalidateConsultations();

  return useMutation({
    mutationFn: async ({
      id,
      input,
    }: {
      id: string;
      input: UpdateConsultationInput;
    }) =>
      (
        await api.patch<ConsultationResource>(
          `/api/v1/consultations/${id}`,
          input,
        )
      ).data,
    onSuccess: () => {
      invalidate();
      toast.success("Consultation updated");
    },
    onError: reportUnlessFieldError,
  });
}

export function useRescheduleConsultation() {
  const invalidate = useInvalidateConsultations();

  return useMutation({
    mutationFn: async ({
      id,
      input,
    }: {
      id: string;
      input: RescheduleConsultationInput;
    }) =>
      (
        await api.post<ConsultationResource>(
          `/api/v1/consultations/${id}/reschedule`,
          input,
        )
      ).data,
    onSuccess: () => {
      invalidate();
      toast.success("Consultation rescheduled");
    },
    onError: reportUnlessFieldError,
  });
}

/**
 * Project a completion toggle onto a cached consultation.
 *
 * The `can` flags have to move with the status, or the row would keep offering
 * Reschedule for the instant before the server replies. They are recomputed
 * from `isActionAllowed` — the same lifecycle table the API derived them from,
 * which lives in `src/domain` precisely so both sides can read it. The
 * authoritative values still arrive with the response and overwrite this.
 */
function withCompletion(
  consultation: ConsultationResource,
  isComplete: boolean,
): ConsultationResource {
  const status = isComplete
    ? ConsultationStatus.Completed
    : ConsultationStatus.Scheduled;

  return {
    ...consultation,
    status,
    isComplete,
    completedAt: isComplete ? new Date().toISOString() : null,
    can: {
      update: isActionAllowed("updateDetails", status),
      reschedule: isActionAllowed("reschedule", status),
      complete: isActionAllowed("complete", status),
      uncomplete: isActionAllowed("uncomplete", status),
      cancel: isActionAllowed("cancel", status),
    },
  };
}

type CachedList = ListResult<ConsultationResource> | undefined;

export function useSetConsultationCompletion() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateConsultations();

  return useMutation({
    mutationFn: async ({
      id,
      isComplete,
    }: {
      id: string;
      isComplete: boolean;
    }) =>
      (
        await api.put<ConsultationResource>(
          `/api/v1/consultations/${id}/completion`,
          { isComplete },
        )
      ).data,

    /**
     * Applied optimistically: ticking a checkbox is the one action here
     * frequent enough that a round trip is felt, and it is cheap to undo
     * because the server's answer is a whole consultation.
     */
    onMutate: async ({ id, isComplete }) => {
      // Stop a request already in flight from landing after this and
      // overwriting the optimistic value with pre-toggle data.
      await queryClient.cancelQueries({ queryKey: consultationKeys.all });

      const previous = queryClient.getQueriesData<CachedList>({
        queryKey: consultationKeys.all,
      });

      queryClient.setQueriesData<CachedList>(
        { queryKey: consultationKeys.all },
        (cached) =>
          cached && {
            ...cached,
            consultations: cached.consultations.map((consultation) =>
              consultation.id === id
                ? withCompletion(consultation, isComplete)
                : consultation,
            ),
          },
      );

      return { previous };
    },

    onError: (error, _variables, context) => {
      // Put every touched cache entry back exactly as it was. Restoring from
      // a snapshot rather than re-toggling keeps this correct when two rows
      // are in flight at once.
      context?.previous.forEach(([key, data]) =>
        queryClient.setQueryData(key, data),
      );

      reportUnlessFieldError(error);
    },

    onSuccess: (consultation) => {
      toast.success(
        consultation.isComplete
          ? "Marked as complete"
          : "Marked as incomplete",
      );
    },

    // Refetch whatever the outcome, so the optimistic projection is always
    // replaced by the server's view rather than trusted indefinitely.
    onSettled: () => invalidate(),
  });
}

/**
 * The students an admin may filter by.
 *
 * Cached for the session: the list changes only when someone signs up, and
 * refetching it on every filter change would be a request per keystroke.
 */
export function useStudentOptions(enabled = true) {
  return useQuery({
    queryKey: adminKeys.students,
    queryFn: async () =>
      (await api.get<StudentOptionResource[]>("/api/v1/admin/students")).data,
    staleTime: 5 * 60 * 1000,
    enabled,
  });
}

/** One consultation's audit trail. */
export function useConsultationEvents(id: string | null) {
  return useQuery({
    queryKey: consultationKeys.events(id ?? ""),
    queryFn: async () =>
      (
        await api.get<ConsultationEventResource[]>(
          `/api/v1/consultations/${id}/events`,
        )
      ).data,
    // Only fetched when a history dialog is actually open.
    enabled: Boolean(id),
  });
}

export function useCancelConsultation() {
  const invalidate = useInvalidateConsultations();

  return useMutation({
    mutationFn: async (id: string) =>
      (
        await api.post<ConsultationResource>(
          `/api/v1/consultations/${id}/cancellation`,
        )
      ).data,
    onSuccess: () => {
      invalidate();
      toast.success("Consultation cancelled");
    },
    onError: reportUnlessFieldError,
  });
}
