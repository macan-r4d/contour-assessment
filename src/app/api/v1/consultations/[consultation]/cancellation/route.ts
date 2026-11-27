import { ApiResponse } from "@/server/http/api-response";
import { defineRoute } from "@/server/http/define-route";
import { IP_RATE_LIMITS, RATE_LIMITS } from "@/server/http/rate-limit";
import { uuidParam } from "@/server/http/params";
import { consultationPolicy } from "@/server/policies/consultation-policy";
import { authorize } from "@/server/policies/gate";
import { consultationResource } from "@/server/resources/consultation-resource";
import { consultationService } from "@/server/services/consultation-service";

type Params = { consultation: string };

/**
 * POST /api/v1/consultations/:consultation/cancellation
 *
 * Deliberately not `DELETE /consultations/:id`. Cancelling does not remove the
 * consultation — the student keeps it in their history and the admin view
 * still reports on it — so an endpoint that reads as a deletion would be
 * lying about what it does. Nothing in this application deletes a
 * consultation, and the schema grants no DELETE to anyone.
 */
export const POST = defineRoute<Params>(async ({ params, actor, db }) => {
  const consultation = await consultationService.findOrFail(
    db,
    uuidParam(params.consultation),
  );

  authorize(consultationPolicy.cancel(actor, consultation));

  const updated = await consultationService.cancel(db, consultation);

  return ApiResponse.success(
    "Consultation cancelled",
    consultationResource(updated, actor),
  );
}, { rateLimit: RATE_LIMITS.mutate, ipRateLimit: IP_RATE_LIMITS.write });
