import { ConsultationStatus } from "@/domain/enums/consultation-status";

/**
 * What may happen to a consultation, and from which state.
 *
 *     scheduled ──complete──▶ completed
 *     scheduled ◀─uncomplete─ completed
 *     scheduled ──cancel────▶ cancelled   (terminal)
 *
 * Rescheduling and editing stay inside `scheduled`; a consultation that has
 * already happened is marked incomplete first, which puts it back on the
 * calendar and makes the intent explicit rather than letting a date edit
 * quietly undo a completion.
 *
 * Declared here, outside both the API and the UI, because two different
 * callers need the same answer: the service, to refuse an illegal transition
 * with a 409, and the resource, to tell the client which buttons to render.
 * One table means the dashboard can never offer an action the API will reject.
 */
export type ConsultationAction =
  | "updateDetails"
  | "reschedule"
  | "complete"
  | "uncomplete"
  | "cancel";

const ALLOWED_FROM: Record<ConsultationAction, readonly ConsultationStatus[]> =
  {
    updateDetails: [ConsultationStatus.Scheduled, ConsultationStatus.Completed],
    reschedule: [ConsultationStatus.Scheduled],
    complete: [ConsultationStatus.Scheduled],
    uncomplete: [ConsultationStatus.Completed],
    cancel: [ConsultationStatus.Scheduled],
  };

const CONFLICT_MESSAGES: Record<ConsultationAction, string> = {
  updateDetails: "A cancelled consultation can no longer be edited.",
  reschedule:
    "Only a scheduled consultation can be rescheduled. Mark it incomplete first if it has already been completed.",
  complete: "Only a scheduled consultation can be marked complete.",
  uncomplete: "Only a completed consultation can be marked incomplete.",
  cancel:
    "Only a scheduled consultation can be cancelled. Mark it incomplete first if it has already been completed.",
};

export function isActionAllowed(
  action: ConsultationAction,
  status: ConsultationStatus,
): boolean {
  return ALLOWED_FROM[action].includes(status);
}

export function conflictMessageFor(action: ConsultationAction): string {
  return CONFLICT_MESSAGES[action];
}
