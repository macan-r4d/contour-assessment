/**
 * What happened to a consultation.
 *
 * Mirrors the `public.consultation_event_type` Postgres enum. The rows are
 * written by a database trigger, so this is the application's reading of a
 * vocabulary the schema owns.
 */
export const ConsultationEvent = {
  Booked: "booked",
  DetailsUpdated: "details_updated",
  Rescheduled: "rescheduled",
  Completed: "completed",
  Reopened: "reopened",
  Cancelled: "cancelled",
} as const;

export type ConsultationEvent =
  (typeof ConsultationEvent)[keyof typeof ConsultationEvent];

export const CONSULTATION_EVENT_LABELS: Record<ConsultationEvent, string> = {
  [ConsultationEvent.Booked]: "Booked",
  [ConsultationEvent.DetailsUpdated]: "Details updated",
  [ConsultationEvent.Rescheduled]: "Rescheduled",
  [ConsultationEvent.Completed]: "Marked complete",
  [ConsultationEvent.Reopened]: "Marked incomplete",
  [ConsultationEvent.Cancelled]: "Cancelled",
};
