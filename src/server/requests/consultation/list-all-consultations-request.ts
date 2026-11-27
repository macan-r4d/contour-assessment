import { listAllConsultationsSchema } from "@/domain/validation/consultation";
import { formRequest } from "@/server/http/form-request";

/**
 * `GET /api/v1/admin/consultations`
 *
 * The student list's query plus the filters only an admin has any use for:
 * a specific student, and a date range. Kept separate from
 * `listConsultationsRequest` so the student endpoint cannot be handed a
 * `studentId` and quietly accept it.
 */
export const listAllConsultationsRequest = formRequest(
  "ListAllConsultations",
  listAllConsultationsSchema,
);
