import { beforeAll, describe, expect, it } from "vitest";

import { SEED, decodeClaims, rest, rpc, signIn } from "./support/client";
import { isStackReachable } from "./support/env";

const stackIsUp = await isStackReachable();

type Allowance = {
  allowed: boolean;
  remaining: number;
  reset_at: string;
};

const consume = (token: string, action: string, limit = 3) =>
  rpc<Allowance[]>(
    "consume_rate_limit",
    { p_action: action, p_limit: limit, p_window_seconds: 60 },
    { token },
  );

/** A fresh action name per test, so each gets its own window and counter. */
const uniqueAction = (name: string) => `${name}.${Date.now()}.${Math.random()}`;

describe.skipIf(!stackIsUp)("rate limiting", () => {
  let studentToken: string;
  let otherStudentToken: string;

  beforeAll(async () => {
    [studentToken, otherStudentToken] = await Promise.all([
      signIn(SEED.student.email),
      signIn(SEED.otherStudent.email),
    ]);
  });

  it("allows requests up to the limit and refuses the next", async () => {
    const action = uniqueAction("burst");

    for (let attempt = 1; attempt <= 3; attempt += 1) {
      const { body } = await consume(studentToken, action);

      expect(body[0].allowed, `attempt ${attempt}`).toBe(true);
      expect(body[0].remaining).toBe(3 - attempt);
    }

    const { body } = await consume(studentToken, action);

    expect(body[0].allowed).toBe(false);
    expect(body[0].remaining).toBe(0);
  });

  it("reports when the window resets", async () => {
    const { body } = await consume(studentToken, uniqueAction("reset"));

    const resetAt = new Date(body[0].reset_at).getTime();

    expect(resetAt).toBeGreaterThan(Date.now());
    // Fixed 60-second windows, so the reset is never further off than that.
    expect(resetAt - Date.now()).toBeLessThanOrEqual(60_000);
  });

  it("counts each action separately", async () => {
    const booking = uniqueAction("book");
    const editing = uniqueAction("edit");

    await consume(studentToken, booking);
    await consume(studentToken, booking);
    await consume(studentToken, booking);

    // Exhausted for one action, untouched for the other.
    expect((await consume(studentToken, booking)).body[0].allowed).toBe(false);
    expect((await consume(studentToken, editing)).body[0].allowed).toBe(true);
  });

  /**
   * The reason the bucket is derived from `auth.uid()` inside the function
   * rather than passed in: a caller who could name the bucket could exhaust
   * somebody else's allowance and lock them out.
   */
  it("gives each user their own allowance", async () => {
    const action = uniqueAction("shared");

    await consume(studentToken, action);
    await consume(studentToken, action);
    await consume(studentToken, action);

    expect((await consume(studentToken, action)).body[0].allowed).toBe(false);
    expect((await consume(otherStudentToken, action)).body[0].allowed).toBe(
      true,
    );
  });

  it("refuses an unauthenticated caller", async () => {
    const { status, body } = await rpc<{ message: string }>(
      "consume_rate_limit",
      { p_action: "anon", p_limit: 3, p_window_seconds: 60 },
    );

    expect(status).toBeGreaterThanOrEqual(400);
    expect(body.message).toMatch(/authenticated caller/i);
  });

  /**
   * Sleep until a given instant, plus a margin.
   *
   * These tests turn on where the window boundary falls, and a fixed
   * `setTimeout` drifts: under load the sleep overruns, the test lands deep
   * in the next window, and the carried-forward weight has already decayed.
   * The limiter tells us exactly when the window resets, so waiting for *that*
   * is deterministic no matter how long the previous step took.
   */
  const sleepUntil = (instant: string, marginMs = 250) =>
    new Promise((resolve) =>
      setTimeout(
        resolve,
        Math.max(0, new Date(instant).getTime() - Date.now()) + marginMs,
      ),
    );

  /**
   * The sliding window's whole point: the fixed-window counter it replaced
   * let a caller spend a full allowance either side of a boundary. Here the
   * previous window's usage is carried forward, so the allowance does not
   * reset the instant the clock ticks over.
   */
  it("carries usage across the window boundary", async () => {
    const action = uniqueAction("boundary");
    const windowSeconds = 2;

    const consume = () =>
      rpc<Allowance[]>(
        "consume_rate_limit",
        { p_action: action, p_limit: 2, p_window_seconds: windowSeconds },
        { token: studentToken },
      );

    await consume();
    const second = await consume();
    expect((await consume()).body[0].allowed).toBe(false);

    // Just past the boundary, where a fixed window would be wide open again.
    await sleepUntil(second.body[0].reset_at);

    expect((await consume()).body[0].allowed).toBe(false);
  });

  it("recovers once the window has genuinely passed", async () => {
    const action = uniqueAction("recovery");
    const windowSeconds = 2;

    const consume = () =>
      rpc<Allowance[]>(
        "consume_rate_limit",
        { p_action: action, p_limit: 1, p_window_seconds: windowSeconds },
        { token: studentToken },
      );

    const first = await consume();
    expect((await consume()).body[0].allowed).toBe(false);

    // Two full windows on from the first: the carried weight has decayed to
    // nothing, so the allowance is genuinely back.
    await sleepUntil(first.body[0].reset_at, windowSeconds * 1000 + 250);

    expect((await consume()).body[0].allowed).toBe(true);
  });

  describe("buckets named by the caller", () => {
    /**
     * `consume_rate_limit_for` takes an arbitrary subject, which is exactly
     * why only `service_role` may call it. If a browser could name a bucket,
     * any user could drain somebody else's allowance.
     */
    it("are refused to an authenticated caller", async () => {
      const { status } = await rpc(
        "consume_rate_limit_for",
        {
          p_subject: "ip:203.0.113.1",
          p_action: "write",
          p_limit: 5,
          p_window_seconds: 60,
        },
        { token: studentToken },
      );

      expect(status).toBe(403);
    });

    it("are refused even through the raw mechanism", async () => {
      const { status } = await rpc(
        "consume_sliding_window",
        { p_bucket: "anything", p_limit: 5, p_window_seconds: 60 },
        { token: studentToken },
      );

      expect(status).toBe(403);
    });

    it("work for the server, which is the only caller that may name one", async () => {
      const action = uniqueAction("ip");

      const consume = () =>
        rpc<Allowance[]>(
          "consume_rate_limit_for",
          {
            p_subject: "ip:203.0.113.1",
            p_action: action,
            p_limit: 2,
            p_window_seconds: 60,
          },
          { asServiceRole: true },
        );

      expect((await consume()).body[0].allowed).toBe(true);
      expect((await consume()).body[0].allowed).toBe(true);
      expect((await consume()).body[0].allowed).toBe(false);
    });

    it("keeps separate IPs apart", async () => {
      const action = uniqueAction("ip-isolation");

      const consume = (ip: string) =>
        rpc<Allowance[]>(
          "consume_rate_limit_for",
          {
            p_subject: `ip:${ip}`,
            p_action: action,
            p_limit: 1,
            p_window_seconds: 60,
          },
          { asServiceRole: true },
        );

      expect((await consume("203.0.113.1")).body[0].allowed).toBe(true);
      expect((await consume("203.0.113.1")).body[0].allowed).toBe(false);
      expect((await consume("203.0.113.2")).body[0].allowed).toBe(true);
    });

    it("requires a subject", async () => {
      const { status } = await rpc(
        "consume_rate_limit_for",
        { p_subject: "  ", p_action: "x", p_limit: 1, p_window_seconds: 60 },
        { asServiceRole: true },
      );

      expect(status).toBeGreaterThanOrEqual(400);
    });
  });

  it("keeps the counter table unreadable", async () => {
    const { status } = await rest("rate_limits?select=*", {
      token: studentToken,
    });

    // No grants and no policies: the SECURITY DEFINER function is the only
    // way in, and it can only ever address the caller's own bucket.
    expect(status).toBe(403);
  });
});

describe.skipIf(!stackIsUp)("custom access token hook", () => {
  it("stamps the role and name into a student's token", async () => {
    const claims = decodeClaims(await signIn(SEED.student.email));

    expect(claims.app_role).toBe("student");
    expect(claims.first_name).toBe("Jordan");
    expect(claims.last_name).toBe("Blake");
  });

  it("stamps the admin role for an admin", async () => {
    const claims = decodeClaims(await signIn(SEED.admin.email));

    expect(claims.app_role).toBe("admin");
  });

  /**
   * The claim is a convenience for the application. RLS resolves `is_admin()`
   * from `profiles`, so the database never takes a token's word for
   * privilege — which is what bounds the damage a stale claim can do.
   */
  it("keeps the database authoritative, not the claim", async () => {
    const adminToken = await signIn(SEED.admin.email);
    const { body } = await rpc<boolean>("is_admin", {}, { token: adminToken });

    expect(body).toBe(true);
  });
});
