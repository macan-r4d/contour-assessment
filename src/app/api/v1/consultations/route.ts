import { ApiResponse } from "@/server/http/api-response";
import { defineRoute } from "@/server/http/define-route";
import { IP_RATE_LIMITS, RATE_LIMITS } from "@/server/http/rate-limit";
import { validateBody, validateQuery } from "@/server/http/form-request";
import { consultationPolicy } from "@/server/policies/consultation-policy";
import { authorize } from "@/server/policies/gate";
import { bookConsultationRequest } from "@/server/requests/consultation/book-consultation-request";
import { listConsultationsRequest } from "@/server/requests/consultation/list-consultations-request";
import {
  consultationCollection,
  consultationResource,
} from "@/server/resources/consultation-resource";
import { paginationMeta } from "@/server/resources/pagination";
import { consultationService } from "@/server/services/consultation-service";

/**
 * GET /api/v1/consultations — the caller's own consultations.
 *
 * Always scoped to the caller, whatever their role. An admin wanting every
 * consultation asks `/api/v1/admin/consultations`; this endpoint never changes
 * meaning based on who is asking, which is what keeps the client's cache keys
 * honest.
 */
export const GET = defineRoute(async ({ url, actor, db }) => {
  authorize(consultationPolicy.viewAny());

  const input = validateQuery(url, listConsultationsRequest);
  const result = await consultationService.listForStudent(db, actor, input);

  return ApiResponse.success(
    "Success",
    consultationCollection(result.rows, actor),
  ).meta(paginationMeta(result));
});

/** POST /api/v1/consultations — book a consultation. */
export const POST = defineRoute(async ({ request, actor, db }) => {
  authorize(
    consultationPolicy.create(actor),
    "Administrator accounts cannot book consultations.",
  );

  const input = await validateBody(request, bookConsultationRequest);
  const consultation = await consultationService.book(db, actor, input);

  return ApiResponse.created(
    "Consultation booked",
    consultationResource(consultation, actor),
  );
}, { rateLimit: RATE_LIMITS.book, ipRateLimit: IP_RATE_LIMITS.write });
