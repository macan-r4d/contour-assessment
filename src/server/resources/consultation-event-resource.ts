import type { ConsultationEvent } from "@/domain/enums/consultation-event";
import type { ConsultationEventWithActor } from "@/server/repositories/consultation-event-repository";

/**
 * A single entry in a consultation's history.
 *
 * `actor` is null for anything the system did without a signed-in user — the
 * seed, a migration, an operator using the service-role key. Published as null
 * rather than invented, because "we don't know who" is the honest answer and
 * the UI says so.
 */
export type ConsultationEventResource = {
  id: string;
  event: ConsultationEvent;
  data: Record<string, unknown>;
  createdAt: string;
  actor: {
    id: string;
    fullName: string;
  } | null;
};

export function consultationEventResource(
  row: ConsultationEventWithActor,
): ConsultationEventResource {
  const { actor } = row;

  return {
    id: row.id,
    event: row.event,
    data: (row.data ?? {}) as Record<string, unknown>,
    createdAt: row.created_at,
    actor: actor
      ? {
          id: actor.id,
          fullName: `${actor.first_name} ${actor.last_name}`.trim(),
        }
      : null,
  };
}

export function consultationEventCollection(
  rows: ConsultationEventWithActor[],
): ConsultationEventResource[] {
  return rows.map(consultationEventResource);
}
