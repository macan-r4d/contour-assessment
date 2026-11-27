import { ApiResponse } from "@/server/http/api-response";
import { defineRoute } from "@/server/http/define-route";
import { IP_RATE_LIMITS, RATE_LIMITS } from "@/server/http/rate-limit";
import { validateBody } from "@/server/http/form-request";
import { uuidParam } from "@/server/http/params";
import { consultationPolicy } from "@/server/policies/consultation-policy";
import { authorize } from "@/server/policies/gate";
import { updateConsultationRequest } from "@/server/requests/consultation/update-consultation-request";
import { consultationResource } from "@/server/resources/consultation-resource";
import { consultationService } from "@/server/services/consultation-service";

type Params = { consultation: string };

/** GET /api/v1/consultations/:consultation */
export const GET = defineRoute<Params>(async ({ params, actor, db }) => {
  const consultation = await consultationService.findOrFail(
    db,
    uuidParam(params.consultation),
  );

  authorize(consultationPolicy.view(actor, consultation));

  return ApiResponse.success(
    "Success",
    consultationResource(consultation, actor),
  );
});

/**
 * PATCH /api/v1/consultations/:consultation — edit the details.
 *
 * Load, authorise against the loaded record, then act. Authorising before the
 * record exists would mean guessing at ownership from the URL.
 */
export const PATCH = defineRoute<Params>(
  async ({ request, params, actor, db }) => {
    const consultation = await consultationService.findOrFail(
      db,
      uuidParam(params.consultation),
    );

    authorize(consultationPolicy.update(actor, consultation));

    const input = await validateBody(request, updateConsultationRequest);
    const updated = await consultationService.updateDetails(
      db,
      consultation,
      input,
    );

    return ApiResponse.success(
      "Consultation updated",
      consultationResource(updated, actor),
    );
  },
  { rateLimit: RATE_LIMITS.mutate, ipRateLimit: IP_RATE_LIMITS.write },
);
