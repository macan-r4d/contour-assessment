import { beforeAll, describe, expect, it } from "vitest";

import { SEED, consultationFor, rest, rpc, signIn } from "./support/client";
import { isStackReachable } from "./support/env";
import { sql } from "./support/sql";

const stackIsUp = await isStackReachable();

/**
 * Audit-trail retention.
 *
 * The table only ever grows, so a policy has to exist before the data does.
 * What matters is not just that old rows go, but that a consultation's
 * history is removed whole: a half-pruned trail showing a cancellation with
 * no booking before it reads as though the earlier events never happened,
 * which is worse than no history at all.
 */
describe.skipIf(!stackIsUp)("retention", () => {
  let studentToken: string;

  beforeAll(async () => {
    studentToken = await signIn(SEED.student.email);
  });

  /**
   * Age every event of a consultation.
   *
   * Done in SQL deliberately: the append-only trigger refuses updates from
   * `service_role` as well as from users, so there is no way to do this over
   * the Data API — which is the behaviour the audit trail is supposed to
   * have, and is asserted directly in `audit-trail.test.ts`.
   */
  const age = (consultationId: string, days: number) =>
    sql(
      `update public.consultation_events
          set created_at = now() - make_interval(days => $2)
        where consultation_id = $1`,
      [consultationId, days],
    );

  const eventCountFor = async (consultationId: string) => {
    const { body } = await rest<unknown[]>(
      `consultation_events?select=id&consultation_id=eq.${consultationId}`,
      { asServiceRole: true },
    );

    return body.length;
  };

  const book = async () => {
    const { body } = await rest<{ id: string }[]>("consultations", {
      token: studentToken,
      method: "POST",
      body: consultationFor(SEED.student.id),
      prefer: "return=representation",
    });

    return body[0].id;
  };

  it("removes a consultation's history once all of it has aged out", async () => {
    const id = await book();
    await age(id, 400);

    expect(await eventCountFor(id)).toBeGreaterThan(0);

    const { body } = await rpc<number>(
      "prune_consultation_events",
      { p_retain_days: 365 },
      { asServiceRole: true },
    );

    expect(body).toBeGreaterThan(0);
    expect(await eventCountFor(id)).toBe(0);
  });

  it("leaves a consultation alone while any of its history is recent", async () => {
    const id = await book();

    // Age the booking but add a recent event, so the trail straddles the
    // retention boundary — the case a naive per-row prune would mangle.
    await age(id, 400);
    await rest(`consultations?id=eq.${id}`, {
      token: studentToken,
      method: "PATCH",
      body: { reason: "An edit that happened only moments ago" },
    });

    const before = await eventCountFor(id);
    expect(before).toBeGreaterThan(1);

    await rpc("prune_consultation_events", { p_retain_days: 365 }, {
      asServiceRole: true,
    });

    // All of it kept, including the old booking: whole or nothing.
    expect(await eventCountFor(id)).toBe(before);
  });

  it("refuses a retention window short enough to be a typo", async () => {
    const { status, body } = await rpc<{ message: string }>(
      "prune_consultation_events",
      { p_retain_days: 1 },
      { asServiceRole: true },
    );

    expect(status).toBeGreaterThanOrEqual(400);
    expect(body.message).toMatch(/less than 30 days/i);
  });

  it("is not reachable by a signed-in user", async () => {
    const { status } = await rpc(
      "prune_consultation_events",
      { p_retain_days: 365 },
      { token: studentToken },
    );

    expect(status).toBe(403);
  });

  it("is scheduled to run without anybody remembering to", async () => {
    // A retention policy nobody runs is a comment. pg_cron lives in the
    // database, so the schedule cannot drift away from the schema it keeps.
    const [job] = await sql<{ schedule: string; active: boolean; command: string }>(
      `select schedule, active, command
         from cron.job
        where jobname = 'prune-consultation-events'`,
    );

    expect(job).toBeDefined();
    expect(job.active).toBe(true);
    expect(job.command).toContain("prune_consultation_events");
  });
});
