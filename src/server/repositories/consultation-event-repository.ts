import type { Database } from "@/domain/types/database";
import type { AppSupabaseClient } from "@/server/supabase/server-client";

import { unwrap } from "./query";

export type ConsultationEventRow =
  Database["public"]["Tables"]["consultation_events"]["Row"];

export type ConsultationEventActor = {
  id: string;
  first_name: string;
  last_name: string;
};

export type ConsultationEventWithActor = ConsultationEventRow & {
  actor: ConsultationEventActor | null;
};

const COLUMNS =
  "*, actor:profiles!consultation_events_actor_id_fkey(id, first_name, last_name)";

/**
 * Reads of the audit trail. There are no writes here — and there is no write
 * path anywhere in the application — because the rows are produced by the
 * `consultations_record_event` trigger and the table is append-only.
 */
export const consultationEventRepository = {
  /**
   * One consultation's history, oldest first so it reads as a narrative.
   *
   * Capped rather than paginated: a consultation accrues a handful of events,
   * and a limit keeps a pathological row from becoming an unbounded response.
   */
  async listForConsultation(
    db: AppSupabaseClient,
    consultationId: string,
    limit = 100,
  ): Promise<ConsultationEventWithActor[]> {
    const rows = unwrap(
      await db
        .from("consultation_events")
        .select(COLUMNS)
        .eq("consultation_id", consultationId)
        .order("created_at", { ascending: true })
        .limit(limit),
      "consultation_events.listForConsultation",
    );

    return (rows ?? []) as unknown as ConsultationEventWithActor[];
  },
};
