import { Role } from "@/domain/enums/role";
import { ApiResponse } from "@/server/http/api-response";
import { defineRoute } from "@/server/http/define-route";
import { consultationPolicy } from "@/server/policies/consultation-policy";
import { authorize } from "@/server/policies/gate";
import { studentOptionCollection } from "@/server/resources/student-option-resource";
import { consultationService } from "@/server/services/consultation-service";

/**
 * GET /api/v1/admin/students — the students an admin can filter by.
 *
 * Its own endpoint rather than a field on the consultations response: the
 * filter needs every student, including ones with no consultations, and a
 * list derived from the current page of results would quietly change as the
 * admin filtered.
 *
 * Guarded exactly like the consultation list — role on the route, policy in
 * the handler, RLS underneath.
 */
export const GET = defineRoute(
  async ({ actor, db }) => {
    authorize(consultationPolicy.viewAll(actor));

    const students = await consultationService.listStudents(db);

    return ApiResponse.success("Success", studentOptionCollection(students));
  },
  { role: Role.Admin },
);
