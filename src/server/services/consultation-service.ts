import {
  type ConsultationAction,
  conflictMessageFor,
  isActionAllowed,
} from "@/domain/consultation-lifecycle";
import { ConsultationStatus } from "@/domain/enums/consultation-status";
import type {
  BookConsultationInput,
  ListAllConsultationsInput,
  ListConsultationsInput,
  RescheduleConsultationInput,
  UpdateConsultationInput,
} from "@/domain/validation/consultation";
import type { Actor } from "@/server/auth/actor";
import {
  ConflictException,
  NotFoundException,
} from "@/server/http/exceptions";
import {
  type ConsultationEventWithActor,
  consultationEventRepository,
} from "@/server/repositories/consultation-event-repository";
import {
  type ConsultationRow,
  type ConsultationWithStudent,
  consultationRepository,
} from "@/server/repositories/consultation-repository";
import {
  type ProfileRow,
  profileRepository,
} from "@/server/repositories/profile-repository";
import type { Paginated } from "@/server/repositories/query";
import type { AppSupabaseClient } from "@/server/supabase/server-client";

/**
 * Consultation business rules.
 *
 * The service owns state transitions and the timestamps that go with them;
 * route handlers own HTTP, and repositories own SQL. That split is why a
 * status and its `completed_at` / `cancelled_at` can never drift: there is
 * exactly one function that writes each transition, and the check constraints
 * in the schema would reject anything else that tried.
 *
 * Authorisation is not here — it is checked in the handler, against the loaded
 * record, before any of these are called (see `src/server/policies/`).
 */
export const consultationService = {
  // -------------------------------------------------------------------------
  // Reads
  // -------------------------------------------------------------------------

  listForStudent(
    db: AppSupabaseClient,
    actor: Actor,
    input: ListConsultationsInput,
  ): Promise<Paginated<ConsultationRow>> {
    return consultationRepository.paginateForStudent(db, actor.id, input);
  },

  listAll(
    db: AppSupabaseClient,
    input: ListAllConsultationsInput,
  ): Promise<Paginated<ConsultationWithStudent>> {
    return consultationRepository.paginateAll(db, input);
  },

  /** The students an admin can filter by. */
  listStudents(db: AppSupabaseClient): Promise<ProfileRow[]> {
    return profileRepository.listStudents(db);
  },

  /**
   * Load a consultation or fail with a 404.
   *
   * RLS already hides other students' rows, so "not yours" and "not there"
   * arrive here as the same empty result and leave as the same 404. That is
   * the intent: a 403 on someone else's id would confirm the id exists.
   */
  async findOrFail(
    db: AppSupabaseClient,
    id: string,
  ): Promise<ConsultationRow> {
    const consultation = await consultationRepository.findById(db, id);

    if (!consultation) {
      throw new NotFoundException("This consultation could not be found.");
    }

    return consultation;
  },

  /**
   * A consultation's history.
   *
   * The caller must already have been authorised to view the consultation
   * itself; RLS enforces the same thing again, since the events policy keys
   * off whether the parent row is visible.
   */
  history(
    db: AppSupabaseClient,
    consultationId: string,
  ): Promise<ConsultationEventWithActor[]> {
    return consultationEventRepository.listForConsultation(db, consultationId);
  },

  // -------------------------------------------------------------------------
  // Writes
  //
  // Each of these is recorded in `consultation_events` by a database trigger,
  // inside the same transaction — so the history cannot drift from the row it
  // describes, and a writer bypassing this service is still audited.
  // -------------------------------------------------------------------------

  book(
    db: AppSupabaseClient,
    actor: Actor,
    input: BookConsultationInput,
  ): Promise<ConsultationRow> {
    return consultationRepository.insert(db, {
      // Never from the request body. A client-supplied student_id would be
      // refused by the INSERT policy anyway, but it should not be possible to
      // send one in the first place.
      student_id: actor.id,
      first_name: input.firstName,
      last_name: input.lastName,
      reason: input.reason,
      scheduled_at: input.scheduledAt,
      status: ConsultationStatus.Scheduled,
    });
  },

  updateDetails(
    db: AppSupabaseClient,
    consultation: ConsultationRow,
    input: UpdateConsultationInput,
  ): Promise<ConsultationRow> {
    ensureAllowed("updateDetails", consultation);

    return consultationRepository.update(db, consultation.id, {
      first_name: input.firstName,
      last_name: input.lastName,
      reason: input.reason,
    });
  },

  reschedule(
    db: AppSupabaseClient,
    consultation: ConsultationRow,
    input: RescheduleConsultationInput,
  ): Promise<ConsultationRow> {
    ensureAllowed("reschedule", consultation);

    return consultationRepository.update(db, consultation.id, {
      scheduled_at: input.scheduledAt,
    });
  },

  /**
   * Mark complete, or put it back.
   *
   * Idempotent: asking for the state it is already in returns the record
   * untouched rather than a 409, so a double-click or a retried request is not
   * an error. That is also what `PUT` on a sub-resource ought to mean.
   */
  async setCompletion(
    db: AppSupabaseClient,
    consultation: ConsultationRow,
    isComplete: boolean,
  ): Promise<ConsultationRow> {
    const alreadyComplete =
      consultation.status === ConsultationStatus.Completed;

    if (isComplete === alreadyComplete) {
      return consultation;
    }

    ensureAllowed(isComplete ? "complete" : "uncomplete", consultation);

    return consultationRepository.update(db, consultation.id, {
      status: isComplete
        ? ConsultationStatus.Completed
        : ConsultationStatus.Scheduled,
      // Kept in step with the status by the same write, which the
      // consultations_completed_at_matches_status constraint insists on.
      completed_at: isComplete ? new Date().toISOString() : null,
    });
  },

  /**
   * Cancel, keeping the record.
   *
   * There is no DELETE anywhere in this application: a cancelled consultation
   * is part of a student's history and part of what an admin reports on, so it
   * becomes a status rather than a missing row.
   */
  cancel(
    db: AppSupabaseClient,
    consultation: ConsultationRow,
  ): Promise<ConsultationRow> {
    ensureAllowed("cancel", consultation);

    return consultationRepository.update(db, consultation.id, {
      status: ConsultationStatus.Cancelled,
      cancelled_at: new Date().toISOString(),
      // A cancelled consultation is not a completed one; clearing this keeps
      // the row inside consultations_completed_at_matches_status.
      completed_at: null,
    });
  },
};

function ensureAllowed(
  action: ConsultationAction,
  consultation: ConsultationRow,
): void {
  if (!isActionAllowed(action, consultation.status)) {
    throw new ConflictException(conflictMessageFor(action));
  }
}
