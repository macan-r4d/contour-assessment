/**
 * Where a consultation stands.
 *
 * Mirrors the `public.consultation_status` Postgres enum.
 *
 * One column rather than a pair of booleans (`is_complete`, `is_cancelled`):
 * the states are mutually exclusive, and two booleans make the nonsensical
 * fourth combination representable. The check constraints on
 * `consultations.completed_at` / `cancelled_at` keep the timestamps in step
 * with whichever state the row is in.
 */
export const ConsultationStatus = {
  Scheduled: "scheduled",
  Completed: "completed",
  Cancelled: "cancelled",
} as const;

export type ConsultationStatus =
  (typeof ConsultationStatus)[keyof typeof ConsultationStatus];

export const CONSULTATION_STATUSES = Object.values(ConsultationStatus);

export const CONSULTATION_STATUS_LABELS: Record<ConsultationStatus, string> = {
  [ConsultationStatus.Scheduled]: "Scheduled",
  [ConsultationStatus.Completed]: "Completed",
  [ConsultationStatus.Cancelled]: "Cancelled",
};
