import { setCompletionSchema } from "@/domain/validation/consultation";
import { formRequest } from "@/server/http/form-request";

/**
 * `PUT /api/v1/consultations/:consultation/completion`
 *
 * Takes the state to put the consultation in (`{ "isComplete": true }`) rather
 * than toggling. A toggle depends on what the server currently holds, so two
 * clicks that race leave the row in whichever state arrived last; stating the
 * target makes the request idempotent and the outcome independent of ordering.
 */
export const setCompletionRequest = formRequest(
  "SetCompletion",
  setCompletionSchema,
);
