import type { ConsultationStatus } from "@/domain/enums/consultation-status";

/**
 * Query keys, shared by the hooks that read them and the server that
 * prefetches them.
 *
 * Deliberately in a module of its own, with no `"use client"` directive. A
 * `"use client"` module imported from a server component resolves to a client
 * *reference* rather than the module itself, so the exported functions are not
 * callable there — the prefetch fails at runtime with
 * `consultationKeys.mine is not a function`, which is how this came to be
 * its own file.
 *
 * Keeping it here also means there is exactly one definition of each key.
 * Server and client agreeing on it is the whole mechanism by which hydration
 * works: a key that differs by one character hydrates nothing and refetches on
 * mount, which is the loading flash the prefetch exists to remove.
 */

export type ConsultationFilters = {
  status?: ConsultationStatus;
  page?: number;
  perPage?: number;
};

/** The admin list's filters: the student's, plus who and when. */
export type AdminConsultationFilters = ConsultationFilters & {
  studentId?: string;
  from?: string;
  to?: string;
};

/**
 * Drop undefined entries before a filter object reaches a key.
 *
 * `{ status: undefined, page: 1 }` and `{ page: 1 }` already hash alike, but
 * relying on that is relying on an implementation detail of the hasher.
 */
function normalize(
  filters: AdminConsultationFilters,
): AdminConsultationFilters {
  return Object.fromEntries(
    Object.entries(filters).filter(([, value]) => value !== undefined),
  );
}

export const consultationKeys = {
  all: ["consultations"] as const,
  mine: (filters: ConsultationFilters = {}) =>
    ["consultations", "mine", normalize(filters)] as const,
  admin: (filters: AdminConsultationFilters = {}) =>
    ["consultations", "admin", normalize(filters)] as const,
  events: (id: string) => ["consultations", "events", id] as const,
};

export const adminKeys = {
  students: ["admin", "students"] as const,
};
