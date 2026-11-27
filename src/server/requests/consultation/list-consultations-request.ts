import { listConsultationsSchema } from "@/domain/validation/consultation";
import { formRequest } from "@/server/http/form-request";

/**
 * `GET /api/v1/consultations` and `GET /api/v1/admin/consultations`.
 *
 * Both lists take the same query, so they share one request: the difference
 * between them is which rows they may see, which is a policy question, not a
 * validation one.
 */
export const listConsultationsRequest = formRequest(
  "ListConsultations",
  listConsultationsSchema,
);
