import { beforeAll, describe, expect, it } from "vitest";

import { SEED, consultationFor, rest, signIn } from "./support/client";
import { isStackReachable } from "./support/env";

const stackIsUp = await isStackReachable();

type EventRow = {
  event: string;
  actor_id: string | null;
  data: Record<string, unknown>;
};

/**
 * The audit trail is written by a trigger, so these assertions go through the
 * Data API and never touch the service layer — a writer that bypasses the
 * application is exactly the case the trigger exists for.
 */
describe.skipIf(!stackIsUp)("audit trail", () => {
  let studentToken: string;
  let consultationId: string;

  beforeAll(async () => {
    studentToken = await signIn(SEED.student.email);

    const { body } = await rest<{ id: string }[]>("consultations", {
      token: studentToken,
      method: "POST",
      body: consultationFor(SEED.student.id),
      prefer: "return=representation",
    });

    consultationId = body[0].id;
  });

  const history = async () => {
    const { body } = await rest<EventRow[]>(
      `consultation_events?select=event,actor_id,data&consultation_id=eq.${consultationId}&order=created_at.asc`,
      { token: studentToken },
    );

    return body;
  };

  const patch = (body: Record<string, unknown>) =>
    rest(`consultations?id=eq.${consultationId}`, {
      token: studentToken,
      method: "PATCH",
      body,
    });

  it("records the booking, attributed to the student who made it", async () => {
    const events = await history();

    expect(events).toHaveLength(1);
    expect(events[0].event).toBe("booked");
    expect(events[0].actor_id).toBe(SEED.student.id);
  });

  it("records a reschedule with the time it moved from and to", async () => {
    const before = new Date(Date.now() + 14 * 86_400_000).toISOString();
    await patch({ scheduled_at: before });

    const events = await history();
    const rescheduled = events.find((event) => event.event === "rescheduled");

    expect(rescheduled).toBeDefined();
    expect(rescheduled!.data.to).toBeTruthy();
    expect(rescheduled!.data.from).toBeTruthy();
    // The old value is the part `updated_at` could never tell you.
    expect(rescheduled!.data.from).not.toBe(rescheduled!.data.to);
  });

  it("records an edit field by field", async () => {
    await patch({ reason: "A substantially different reason for meeting" });

    const events = await history();
    const edited = events.find((event) => event.event === "details_updated");

    expect(edited).toBeDefined();
    expect(edited!.data).toHaveProperty("reason");
    // Only the field that moved — not a copy of the whole row.
    expect(edited!.data).not.toHaveProperty("first_name");
  });

  it("distinguishes completing from reopening", async () => {
    await patch({ status: "completed", completed_at: new Date().toISOString() });
    await patch({ status: "scheduled", completed_at: null });

    const events = (await history()).map((event) => event.event);

    expect(events).toContain("completed");
    expect(events).toContain("reopened");
  });

  it("records a cancellation", async () => {
    await patch({ status: "cancelled", cancelled_at: new Date().toISOString() });

    const events = (await history()).map((event) => event.event);

    expect(events).toContain("cancelled");
  });

  it("writes nothing for an update that changes nothing", async () => {
    const before = (await history()).length;

    await patch({ reason: "A substantially different reason for meeting" });

    expect((await history()).length).toBe(before);
  });

  it("builds a complete, ordered narrative", async () => {
    expect((await history()).map((event) => event.event)).toEqual([
      "booked",
      "rescheduled",
      "details_updated",
      "completed",
      "reopened",
      "cancelled",
    ]);
  });

  describe("append-only", () => {
    it("refuses an insert from a client", async () => {
      const { status } = await rest("consultation_events", {
        token: studentToken,
        method: "POST",
        body: {
          consultation_id: consultationId,
          event: "booked",
          data: {},
        },
      });

      // No INSERT grant at all: history is the trigger's to write.
      expect(status).toBeGreaterThanOrEqual(400);
    });

    it("refuses an update from a client", async () => {
      const { status } = await rest(
        `consultation_events?consultation_id=eq.${consultationId}`,
        { token: studentToken, method: "PATCH", body: { event: "booked" } },
      );

      expect(status).toBeGreaterThanOrEqual(400);
    });

    it("refuses a delete from a client", async () => {
      const { status } = await rest(
        `consultation_events?consultation_id=eq.${consultationId}`,
        { token: studentToken, method: "DELETE" },
      );

      expect(status).toBeGreaterThanOrEqual(400);
    });
  });

  describe("visibility", () => {
    it("hides another student's history", async () => {
      const otherToken = await signIn(SEED.otherStudent.email);

      const { body } = await rest<unknown[]>(
        `consultation_events?select=id&consultation_id=eq.${consultationId}`,
        { token: otherToken },
      );

      // The policy keys off whether the parent consultation is visible, so
      // this follows from the consultation being hidden.
      expect(body).toEqual([]);
    });

    it("shows an admin the history of any consultation", async () => {
      const adminToken = await signIn(SEED.admin.email);

      const { body } = await rest<unknown[]>(
        `consultation_events?select=id&consultation_id=eq.${consultationId}`,
        { token: adminToken },
      );

      expect(body.length).toBeGreaterThan(0);
    });
  });
});
