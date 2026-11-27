import { rescheduleConsultationSchema } from "@/domain/validation/consultation";
import { formRequest } from "@/server/http/form-request";

/**
 * `POST /api/v1/consultations/:consultation/reschedule`
 *
 * One field, and the same future-date rules the original booking had — a
 * reschedule into the past is exactly as wrong as a booking into the past.
 */
export const rescheduleConsultationRequest = formRequest(
  "RescheduleConsultation",
  rescheduleConsultationSchema,
);
