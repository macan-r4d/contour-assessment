import { bookConsultationSchema } from "@/domain/validation/consultation";
import { formRequest } from "@/server/http/form-request";

/**
 * `POST /api/v1/consultations`
 *
 * The field rules live in `src/domain/validation/consultation.ts` so the
 * booking form resolves against the same schema the endpoint enforces. This
 * layer names the endpoint's contract: these fields and no others. Notably
 * absent is `studentId` — the owner comes from the session, never the body.
 */
export const bookConsultationRequest = formRequest(
  "BookConsultation",
  bookConsultationSchema,
);
