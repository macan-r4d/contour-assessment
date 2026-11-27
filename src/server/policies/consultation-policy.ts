import type { Actor } from "@/server/auth/actor";
import type { ConsultationRow } from "@/server/repositories/consultation-repository";

type Consultation = Pick<ConsultationRow, "student_id">;

const owns = (actor: Actor, consultation: Consultation) =>
  consultation.student_id === actor.id;

/**
 * Who may do what to a consultation.
 *
 * This layer answers *who*, and only who. Whether the record is in a state
 * that permits the action is a separate question, answered by
 * `src/domain/consultation-lifecycle.ts` — so "not yours" is a 403 and
 * "already cancelled" is a 409, and neither is mistaken for the other.
 *
 * Two rules run through all of it:
 *
 * 1. **A student acts only on their own consultations.** RLS enforces this at
 *    the database as well; this layer exists so the API answers with a
 *    deliberate 403 rather than silently updating nothing, and so the UI can
 *    be told what is permitted before the user clicks.
 *
 * 2. **An admin reads everything and writes nothing.** The brief allows a
 *    read-only admin view, and read-only is what this is: no admin branch
 *    appears in any ability below, and the schema grants admins SELECT and no
 *    UPDATE. An admin needing to change a booking does it as the student,
 *    which keeps "who changed this" unambiguous.
 */
export const consultationPolicy = {
  /** Both roles have a list; which rows it contains is decided per role. */
  viewAny(): boolean {
    return true;
  },

  /** The system-wide list. */
  viewAll(actor: Actor): boolean {
    return actor.isAdmin;
  },

  view(actor: Actor, consultation: Consultation): boolean {
    return actor.isAdmin || owns(actor, consultation);
  },

  create(actor: Actor): boolean {
    return !actor.isAdmin;
  },

  /** Editing the details: names and reason. */
  update(actor: Actor, consultation: Consultation): boolean {
    return owns(actor, consultation);
  },

  reschedule(actor: Actor, consultation: Consultation): boolean {
    return owns(actor, consultation);
  },

  /** Marking complete, and marking incomplete again. */
  setCompletion(actor: Actor, consultation: Consultation): boolean {
    return owns(actor, consultation);
  },

  cancel(actor: Actor, consultation: Consultation): boolean {
    return owns(actor, consultation);
  },
};
