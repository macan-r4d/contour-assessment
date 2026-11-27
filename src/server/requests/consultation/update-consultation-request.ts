import { updateConsultationSchema } from "@/domain/validation/consultation";
import { formRequest } from "@/server/http/form-request";

/**
 * `PATCH /api/v1/consultations/:consultation`
 *
 * The details only. `scheduledAt` and `status` are absent on purpose: moving
 * and cancelling a consultation are state transitions with their own
 * endpoints, so this request cannot be used to reach one of them sideways.
 */
export const updateConsultationRequest = formRequest(
  "UpdateConsultation",
  updateConsultationSchema,
);
