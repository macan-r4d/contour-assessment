import { ApiResponse } from "@/server/http/api-response";
import { defineRoute } from "@/server/http/define-route";
import { uuidParam } from "@/server/http/params";
import { consultationPolicy } from "@/server/policies/consultation-policy";
import { authorize } from "@/server/policies/gate";
import { consultationEventCollection } from "@/server/resources/consultation-event-resource";
import { consultationService } from "@/server/services/consultation-service";

type Params = { consultation: string };

/**
 * GET /api/v1/consultations/:consultation/events
 *
 * The audit trail for one consultation. Authorised with
 * `consultationPolicy.view` — whoever may see the consultation may see what
 * happened to it, which includes an admin, for whom this is the point: the
 * read-only view can answer "when was this moved, and by whom".
 */
export const GET = defineRoute<Params>(async ({ params, actor, db }) => {
  const consultation = await consultationService.findOrFail(
    db,
    uuidParam(params.consultation),
  );

  authorize(consultationPolicy.view(actor, consultation));

  const events = await consultationService.history(db, consultation.id);

  return ApiResponse.success("Success", consultationEventCollection(events));
});
