import { ApiResponse } from "@/server/http/api-response";
import { defineRoute } from "@/server/http/define-route";
import { IP_RATE_LIMITS, RATE_LIMITS } from "@/server/http/rate-limit";
import { validateBody } from "@/server/http/form-request";
import { uuidParam } from "@/server/http/params";
import { consultationPolicy } from "@/server/policies/consultation-policy";
import { authorize } from "@/server/policies/gate";
import { setCompletionRequest } from "@/server/requests/consultation/set-completion-request";
import { consultationResource } from "@/server/resources/consultation-resource";
import { consultationService } from "@/server/services/consultation-service";

type Params = { consultation: string };

/**
 * PUT /api/v1/consultations/:consultation/completion
 *
 * Completion is modelled as a sub-resource with its own endpoint rather than a
 * field on PATCH. It has its own authorisation rule and its own legal
 * transitions, and a `PUT` of the desired state is idempotent — the dashboard
 * checkbox can be clicked twice without the second click meaning something
 * different from the first.
 */
export const PUT = defineRoute<Params>(
  async ({ request, params, actor, db }) => {
    const consultation = await consultationService.findOrFail(
      db,
      uuidParam(params.consultation),
    );

    authorize(consultationPolicy.setCompletion(actor, consultation));

    const { isComplete } = await validateBody(request, setCompletionRequest);
    const updated = await consultationService.setCompletion(
      db,
      consultation,
      isComplete,
    );

    return ApiResponse.success(
      isComplete ? "Marked as complete" : "Marked as incomplete",
      consultationResource(updated, actor),
    );
  },
  { rateLimit: RATE_LIMITS.completion, ipRateLimit: IP_RATE_LIMITS.write },
);
