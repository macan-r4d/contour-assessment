import { z } from "zod";

import { CONSULTATION_STATUSES } from "@/domain/enums/consultation-status";

/**
 * Field rules for a consultation, declared once.
 *
 * The API layer builds its form requests from these (`src/server/requests/`)
 * and the booking form builds its resolver from them too, so a rule cannot be
 * tightened in the browser while the endpoint still accepts the old value —
 * the usual way validation drifts. The database repeats the important ones as
 * check constraints, because the API is the only *intended* writer, not the
 * only possible one.
 */

/** How far ahead a consultation may be booked. Keeps obvious typos out. */
export const MAX_BOOKING_HORIZON_DAYS = 365;

const HORIZON_MS = MAX_BOOKING_HORIZON_DAYS * 24 * 60 * 60 * 1000;

const name = (field: string) =>
  z
    .string({ error: `${field} is required.` })
    .trim()
    .min(1, `${field} is required.`)
    .max(100, `${field} may not be longer than 100 characters.`);

export const firstName = name("First name");
export const lastName = name("Last name");

export const reason = z
  .string({ error: "A reason for the consultation is required." })
  .trim()
  .min(10, "Please describe the reason in at least 10 characters.")
  .max(1000, "The reason may not be longer than 1000 characters.");

const INVALID_DATE_MESSAGE = "Enter a valid date and time.";

/**
 * Is this a date at all?
 *
 * Only needed by the form schema: the API schema's ISO format check has
 * already established it, and running this there too would report the same
 * complaint twice for one field.
 */
function checkParseable(value: string, ctx: z.RefinementCtx): void {
  if (Number.isNaN(Date.parse(value))) {
    ctx.addIssue({ code: "custom", message: INVALID_DATE_MESSAGE });
  }
}

/**
 * Is it a time a consultation may be booked for?
 *
 * Returns silently on an unparseable value rather than adding an issue of its
 * own — whichever check established the format has already said so, and
 * "that isn't a date" plus "it must be in the future" is one complaint too
 * many for one mistake.
 *
 * A `superRefine` rather than chained `.refine()` calls so the two rules
 * short-circuit: a date in the past is not also reported as outside the
 * booking horizon.
 */
function checkBookingWindow(value: string, ctx: z.RefinementCtx): void {
  const time = Date.parse(value);

  if (Number.isNaN(time)) {
    return;
  }

  if (time <= Date.now()) {
    ctx.addIssue({
      code: "custom",
      message: "The consultation must be scheduled in the future.",
    });
    return;
  }

  if (time > Date.now() + HORIZON_MS) {
    ctx.addIssue({
      code: "custom",
      message: `The consultation must be within ${MAX_BOOKING_HORIZON_DAYS} days.`,
    });
  }
}

/**
 * The wire format for an appointment time: an ISO 8601 instant, offset
 * required.
 *
 * Requiring the offset is the point. A bare `2026-12-01T10:30` would be read
 * in whatever timezone the *server* happens to run in, so the same booking
 * would land at a different moment in local development and in production.
 * The client converts its `datetime-local` value with `toISOString()` before
 * sending, which is the one place a wall-clock time is interpreted — in the
 * browser, where the student's own timezone is.
 */
export const scheduledAt = z.iso
  .datetime({ offset: true, error: INVALID_DATE_MESSAGE })
  .superRefine(checkBookingWindow);

/**
 * The same rules against a `datetime-local` input value, which carries no
 * offset by design.
 */
export const scheduledAtLocal = z
  .string({ error: "A date and time is required." })
  .trim()
  .min(1, "A date and time is required.")
  .superRefine(checkParseable)
  .superRefine(checkBookingWindow);

// ---------------------------------------------------------------------------
// API payloads
// ---------------------------------------------------------------------------

/** `POST /api/v1/consultations` */
export const bookConsultationSchema = z.object({
  firstName,
  lastName,
  reason,
  scheduledAt,
});

/**
 * `PATCH /api/v1/consultations/:id` — the details only.
 *
 * Moving the appointment and cancelling it are separate endpoints: each has
 * its own authorisation rule and its own legal state transitions, and folding
 * them into one PATCH would mean inferring the caller's intent from which
 * fields happen to be present.
 */
export const updateConsultationSchema = z.object({
  firstName,
  lastName,
  reason,
});

/** `POST /api/v1/consultations/:id/reschedule` */
export const rescheduleConsultationSchema = z.object({
  scheduledAt,
});

/** `PUT /api/v1/consultations/:id/completion` */
export const setCompletionSchema = z.object({
  isComplete: z.boolean({ error: "isComplete must be true or false." }),
});

/** Query string of the student's own list. */
export const listConsultationsSchema = z.object({
  status: z.enum(CONSULTATION_STATUSES).optional(),
  /**
   * Both lists are paginated from the first request rather than retrofitted
   * later: an admin view over every consultation in the system is the one
   * query guaranteed to grow without bound.
   */
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(20),
});

/**
 * An optional instant bounding a date range.
 *
 * Offset required, for the same reason `scheduledAt` requires one: the client
 * turns the day a person picked into the exact instant that day starts or ends
 * *in their timezone*, because only the browser knows what that is. A bare
 * date would be resolved against the server's clock and quietly shift the
 * boundary by hours.
 */
const rangeBoundary = z.iso
  .datetime({ offset: true, error: "Enter a valid date." })
  .optional();

/**
 * Query string of the admin list — the student's filters plus the two an
 * admin needs to actually use the view rather than glance at it.
 */
export const listAllConsultationsSchema = listConsultationsSchema
  .extend({
    /** Narrow to one student. */
    studentId: z.uuid({ error: "Select a valid student." }).optional(),
    /** Inclusive lower bound on `scheduledAt`. */
    from: rangeBoundary,
    /** Inclusive upper bound on `scheduledAt`. */
    to: rangeBoundary,
  })
  .refine(
    (filters) =>
      !filters.from || !filters.to || Date.parse(filters.from) <= Date.parse(filters.to),
    {
      error: "The end of the range must be on or after the start.",
      // Reported against the field the admin would change to fix it.
      path: ["to"],
    },
  );

// ---------------------------------------------------------------------------
// Form payloads
// ---------------------------------------------------------------------------

/** What the booking form holds, before `scheduledAt` becomes an instant. */
export const bookConsultationFormSchema = z.object({
  firstName,
  lastName,
  reason,
  scheduledAt: scheduledAtLocal,
});

export const rescheduleConsultationFormSchema = z.object({
  scheduledAt: scheduledAtLocal,
});

export type BookConsultationInput = z.infer<typeof bookConsultationSchema>;
export type UpdateConsultationInput = z.infer<typeof updateConsultationSchema>;
export type RescheduleConsultationInput = z.infer<
  typeof rescheduleConsultationSchema
>;
export type ListConsultationsInput = z.infer<typeof listConsultationsSchema>;
export type ListAllConsultationsInput = z.infer<
  typeof listAllConsultationsSchema
>;

export type BookConsultationFormValues = z.infer<
  typeof bookConsultationFormSchema
>;
export type UpdateConsultationFormValues = z.infer<
  typeof updateConsultationSchema
>;
export type RescheduleConsultationFormValues = z.infer<
  typeof rescheduleConsultationFormSchema
>;
