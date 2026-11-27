import { describe, expect, it } from "vitest";

import {
  type ConsultationAction,
  conflictMessageFor,
  isActionAllowed,
} from "@/domain/consultation-lifecycle";
import {
  CONSULTATION_STATUSES,
  ConsultationStatus,
} from "@/domain/enums/consultation-status";

const ACTIONS: ConsultationAction[] = [
  "updateDetails",
  "reschedule",
  "complete",
  "uncomplete",
  "cancel",
];

/**
 * The state machine, exhaustively.
 *
 * This table has two readers — the service, which refuses an illegal
 * transition with a 409, and the resource, which turns it into the `can` flags
 * the UI renders from. Both inherit whatever is asserted here, which is why it
 * is worth writing out every cell rather than spot-checking.
 */
describe("consultation lifecycle", () => {
  const { Scheduled, Completed, Cancelled } = ConsultationStatus;

  const EXPECTED: Record<
    ConsultationAction,
    Record<ConsultationStatus, boolean>
  > = {
    updateDetails: {
      [Scheduled]: true,
      [Completed]: true,
      [Cancelled]: false,
    },
    reschedule: {
      [Scheduled]: true,
      // Deliberate: mark it incomplete first, so moving a consultation that
      // already happened is an explicit act rather than a side effect.
      [Completed]: false,
      [Cancelled]: false,
    },
    complete: {
      [Scheduled]: true,
      [Completed]: false,
      [Cancelled]: false,
    },
    uncomplete: {
      [Scheduled]: false,
      [Completed]: true,
      [Cancelled]: false,
    },
    cancel: {
      [Scheduled]: true,
      [Completed]: false,
      [Cancelled]: false,
    },
  };

  describe.each(ACTIONS)("%s", (action) => {
    it.each(CONSULTATION_STATUSES)("from %s", (status) => {
      expect(isActionAllowed(action, status)).toBe(EXPECTED[action][status]);
    });
  });

  it("treats cancelled as terminal for every action", () => {
    for (const action of ACTIONS) {
      expect(isActionAllowed(action, Cancelled)).toBe(false);
    }
  });

  it("gives every action a message explaining a refusal", () => {
    for (const action of ACTIONS) {
      expect(conflictMessageFor(action)).toBeTruthy();
    }
  });
});
