import { Role } from "@/domain/enums/role";
import { ApiResponse } from "@/server/http/api-response";
import { defineRoute } from "@/server/http/define-route";
import { validateQuery } from "@/server/http/form-request";
import { consultationPolicy } from "@/server/policies/consultation-policy";
import { authorize } from "@/server/policies/gate";
import { listAllConsultationsRequest } from "@/server/requests/consultation/list-all-consultations-request";
import { adminConsultationCollection } from "@/server/resources/consultation-resource";
import { paginationMeta } from "@/server/resources/pagination";
import { consultationService } from "@/server/services/consultation-service";

/**
 * GET /api/v1/admin/consultations — every consultation in the system.
 *
 * Guarded three times over, on purpose:
 *
 * 1. `role: Role.Admin` on the route — a non-admin never enters the handler.
 * 2. `consultationPolicy.viewAll` — the same decision expressed where every
 *    other authorisation decision in the app lives, so an audit of the
 *    policies sees this endpoint too.
 * 3. RLS — the query runs as the caller, so even a bug in (1) and (2) returns
 *    only that user's own rows rather than the whole table.
 *
 * It is read-only: there is no POST, PATCH or DELETE here, and admins hold no
 * write grant on the table.
 */
export const GET = defineRoute(
  async ({ url, actor, db }) => {
    authorize(consultationPolicy.viewAll(actor));

    const input = validateQuery(url, listAllConsultationsRequest);
    const result = await consultationService.listAll(db, input);

    return ApiResponse.success(
      "Success",
      adminConsultationCollection(result.rows, actor),
    ).meta(paginationMeta(result));
  },
  { role: Role.Admin },
);
