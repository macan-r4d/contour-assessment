import { ApiResponse } from "@/server/http/api-response";
import { defineRoute } from "@/server/http/define-route";
import { IP_RATE_LIMITS, RATE_LIMITS } from "@/server/http/rate-limit";
import { validateBody } from "@/server/http/form-request";
import { uuidParam } from "@/server/http/params";
import { consultationPolicy } from "@/server/policies/consultation-policy";
import { authorize } from "@/server/policies/gate";
import { rescheduleConsultationRequest } from "@/server/requests/consultation/reschedule-consultation-request";
import { consultationResource } from "@/server/resources/consultation-resource";
import { consultationService } from "@/server/services/consultation-service";

type Params = { consultation: string };

/**
 * POST /api/v1/consultations/:consultation/reschedule
 *
 * `POST` on an action sub-resource, not `PATCH` on the parent: rescheduling is
 * a transition the service may refuse (409) depending on the current status,
 * which is not what a partial update of a field implies.
 */
export const POST = defineRoute<Params>(
  async ({ request, params, actor, db }) => {
    const consultation = await consultationService.findOrFail(
      db,
      uuidParam(params.consultation),
    );

    authorize(consultationPolicy.reschedule(actor, consultation));

    const input = await validateBody(request, rescheduleConsultationRequest);
    const updated = await consultationService.reschedule(
      db,
      consultation,
      input,
    );

    return ApiResponse.success(
      "Consultation rescheduled",
      consultationResource(updated, actor),
    );
  },
  { rateLimit: RATE_LIMITS.mutate, ipRateLimit: IP_RATE_LIMITS.write },
);
