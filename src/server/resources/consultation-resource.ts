import { isActionAllowed } from "@/domain/consultation-lifecycle";
import { ConsultationStatus } from "@/domain/enums/consultation-status";
import type { Actor } from "@/server/auth/actor";
import { consultationPolicy } from "@/server/policies/consultation-policy";
import type {
  ConsultationRow,
  ConsultationWithStudent,
} from "@/server/repositories/consultation-repository";

/**
 * How a consultation is published.
 *
 * The resource layer is the boundary between the database's `snake_case` and
 * the application's `camelCase`: columns are named one way, the TypeScript
 * that consumes them the other, and this is the single place the two meet.
 * Nothing else in the app sees a raw row, so adding a column does not
 * accidentally publish it.
 *
 * `can` is the other reason this layer exists. The client renders buttons
 * from it instead of re-deriving permissions in the browser, so the UI and
 * the API cannot disagree about what is allowed — and a user who edits the
 * response still gets a 403 from the endpoint.
 */
export type ConsultationAbilities = {
  update: boolean;
  reschedule: boolean;
  complete: boolean;
  uncomplete: boolean;
  cancel: boolean;
};

export type ConsultationResource = {
  id: string;
  studentId: string;
  firstName: string;
  lastName: string;
  fullName: string;
  reason: string;
  scheduledAt: string;
  status: ConsultationStatus;
  /** Derived, not stored — `status` is the one source of truth. */
  isComplete: boolean;
  isCancelled: boolean;
  completedAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
  can: ConsultationAbilities;
};

export type AdminConsultationResource = ConsultationResource & {
  student: {
    id: string;
    firstName: string;
    lastName: string;
    fullName: string;
    email: string;
  } | null;
};

function abilities(
  actor: Actor,
  consultation: ConsultationRow,
): ConsultationAbilities {
  const { status } = consultation;

  return {
    update:
      consultationPolicy.update(actor, consultation) &&
      isActionAllowed("updateDetails", status),
    reschedule:
      consultationPolicy.reschedule(actor, consultation) &&
      isActionAllowed("reschedule", status),
    complete:
      consultationPolicy.setCompletion(actor, consultation) &&
      isActionAllowed("complete", status),
    uncomplete:
      consultationPolicy.setCompletion(actor, consultation) &&
      isActionAllowed("uncomplete", status),
    cancel:
      consultationPolicy.cancel(actor, consultation) &&
      isActionAllowed("cancel", status),
  };
}

export function consultationResource(
  consultation: ConsultationRow,
  actor: Actor,
): ConsultationResource {
  return {
    id: consultation.id,
    studentId: consultation.student_id,
    firstName: consultation.first_name,
    lastName: consultation.last_name,
    fullName: `${consultation.first_name} ${consultation.last_name}`.trim(),
    reason: consultation.reason,
    scheduledAt: consultation.scheduled_at,
    status: consultation.status,
    isComplete: consultation.status === ConsultationStatus.Completed,
    isCancelled: consultation.status === ConsultationStatus.Cancelled,
    completedAt: consultation.completed_at,
    cancelledAt: consultation.cancelled_at,
    createdAt: consultation.created_at,
    updatedAt: consultation.updated_at,
    can: abilities(actor, consultation),
  };
}

export function consultationCollection(
  consultations: ConsultationRow[],
  actor: Actor,
): ConsultationResource[] {
  return consultations.map((consultation) =>
    consultationResource(consultation, actor),
  );
}

/**
 * The admin list's shape: the same consultation plus who booked it.
 *
 * A separate resource rather than a conditional field on the student one.
 * Admins are the only readers who need the student's identity, and a resource
 * that sometimes includes an email is a resource whose shape the client has to
 * guess at.
 */
export function adminConsultationResource(
  consultation: ConsultationWithStudent,
  actor: Actor,
): AdminConsultationResource {
  const { student } = consultation;

  return {
    ...consultationResource(consultation, actor),
    student: student
      ? {
          id: student.id,
          firstName: student.first_name,
          lastName: student.last_name,
          fullName: `${student.first_name} ${student.last_name}`.trim(),
          email: student.email,
        }
      : null,
  };
}

export function adminConsultationCollection(
  consultations: ConsultationWithStudent[],
  actor: Actor,
): AdminConsultationResource[] {
  return consultations.map((consultation) =>
    adminConsultationResource(consultation, actor),
  );
}
