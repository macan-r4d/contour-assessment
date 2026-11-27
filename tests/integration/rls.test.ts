import { beforeAll, describe, expect, it } from "vitest";

import {
  SEED,
  consultationFor,
  rest,
  signIn,
} from "./support/client";
import { isStackReachable } from "./support/env";

const stackIsUp = await isStackReachable();

/**
 * What the database permits, independent of the application.
 *
 * Everything here speaks to PostgREST directly, with the publishable key — the
 * same key that ships to every browser. That is the whole point: the API's
 * policy layer is not in the path, so these assertions are about RLS and
 * nothing else.
 *
 * This suite exists because of a real bug. The first version of the schema let
 * an admin insert a consultation for themselves: they satisfy
 * `auth.uid() = student_id` like anybody else, and only the application layer
 * said otherwise — a layer a direct Data API call never reaches. Every case
 * below is written from the matrix in the README.
 */
describe.skipIf(!stackIsUp)("RLS: consultations", () => {
  let studentToken: string;
  let otherStudentToken: string;
  let adminToken: string;

  beforeAll(async () => {
    [studentToken, otherStudentToken, adminToken] = await Promise.all([
      signIn(SEED.student.email),
      signIn(SEED.otherStudent.email),
      signIn(SEED.admin.email),
    ]);
  });

  describe("reading", () => {
    it("shows a student only their own consultations", async () => {
      const { status, body } = await rest<{ student_id: string }[]>(
        "consultations?select=student_id",
        { token: studentToken },
      );

      expect(status).toBe(200);
      expect(body.length).toBeGreaterThan(0);
      expect(
        body.every((row) => row.student_id === SEED.student.id),
      ).toBe(true);
    });

    it("shows an admin every consultation", async () => {
      const { body: asAdmin } = await rest<unknown[]>(
        "consultations?select=id",
        { token: adminToken },
      );
      const { body: asStudent } = await rest<unknown[]>(
        "consultations?select=id",
        { token: studentToken },
      );

      expect(asAdmin.length).toBeGreaterThan(asStudent.length);
    });

    it("shows an anonymous caller nothing at all", async () => {
      const { status, body } = await rest<unknown[]>("consultations?select=id");

      // Not an error — an empty result. RLS filters rather than refuses, so
      // an unauthenticated reader learns nothing, not even that rows exist.
      expect(status).toBe(200);
      expect(body).toEqual([]);
    });

    it("hides another student's consultation rather than refusing it", async () => {
      const { body: theirs } = await rest<{ id: string }[]>(
        "consultations?select=id&limit=1",
        { token: otherStudentToken },
      );

      const { status, body } = await rest<unknown[]>(
        `consultations?select=id&id=eq.${theirs[0].id}`,
        { token: studentToken },
      );

      // Indistinguishable from "no such row", which is what lets the API
      // answer 404 instead of confirming the id exists.
      expect(status).toBe(200);
      expect(body).toEqual([]);
    });
  });

  describe("writing", () => {
    it("lets a student book for themselves", async () => {
      const { status } = await rest("consultations", {
        token: studentToken,
        method: "POST",
        body: consultationFor(SEED.student.id),
      });

      expect(status).toBe(201);
    });

    it("refuses a student booking in another student's name", async () => {
      const { status, body } = await rest<{ message: string }>(
        "consultations",
        {
          token: studentToken,
          method: "POST",
          body: consultationFor(SEED.otherStudent.id),
        },
      );

      expect(status).toBe(403);
      expect(body.message).toMatch(/row-level security/i);
    });

    // The regression test for the bug described above.
    it("refuses an admin booking, even for themselves", async () => {
      const { status, body } = await rest<{ message: string }>(
        "consultations",
        {
          token: adminToken,
          method: "POST",
          body: consultationFor(SEED.admin.id),
        },
      );

      expect(status).toBe(403);
      expect(body.message).toMatch(/row-level security/i);
    });

    it("refuses an admin editing someone else's consultation", async () => {
      const { body: updated } = await rest<unknown[]>(
        "consultations?student_id=eq." + SEED.student.id,
        {
          token: adminToken,
          method: "PATCH",
          body: { reason: "An admin should not be able to write this" },
          prefer: "return=representation",
        },
      );

      // The UPDATE policy excludes admins, so no row matches and nothing
      // changes — a silent no-op at this layer, a deliberate 403 at the API.
      expect(updated).toEqual([]);
    });

    it("refuses a student editing another student's consultation", async () => {
      const { body: updated } = await rest<unknown[]>(
        `consultations?student_id=eq.${SEED.otherStudent.id}`,
        {
          token: studentToken,
          method: "PATCH",
          body: { reason: "Another student should not be able to write this" },
          prefer: "return=representation",
        },
      );

      expect(updated).toEqual([]);
    });

    it("refuses a student reassigning their consultation to someone else", async () => {
      const { body: mine } = await rest<{ id: string }[]>(
        "consultations?select=id&limit=1",
        { token: studentToken },
      );

      const { status } = await rest(
        `consultations?id=eq.${mine[0].id}`,
        {
          token: studentToken,
          method: "PATCH",
          body: { student_id: SEED.otherStudent.id },
        },
      );

      // Caught by `with check` on the UPDATE policy — `using` alone would
      // have allowed the row out of the caller's own set.
      expect(status).toBe(403);
    });

    it("lets nobody delete a consultation", async () => {
      for (const [who, token] of [
        ["student", studentToken],
        ["admin", adminToken],
      ] as const) {
        const { body: deleted } = await rest<unknown[]>(
          `consultations?student_id=eq.${SEED.student.id}`,
          { token, method: "DELETE", prefer: "return=representation" },
        );

        expect(deleted, `${who} deleted a consultation`).toEqual([]);
      }
    });
  });
});

describe.skipIf(!stackIsUp)("RLS: profiles", () => {
  let studentToken: string;
  let adminToken: string;

  beforeAll(async () => {
    [studentToken, adminToken] = await Promise.all([
      signIn(SEED.student.email),
      signIn(SEED.admin.email),
    ]);
  });

  it("shows a student only their own profile", async () => {
    const { body } = await rest<{ id: string }[]>("profiles?select=id", {
      token: studentToken,
    });

    expect(body).toEqual([{ id: SEED.student.id }]);
  });

  it("shows an admin every profile", async () => {
    const { body } = await rest<unknown[]>("profiles?select=id", {
      token: adminToken,
    });

    expect(body.length).toBeGreaterThan(1);
  });

  it("lets a student rename themselves", async () => {
    const { status } = await rest("profiles?id=eq." + SEED.student.id, {
      token: studentToken,
      method: "PATCH",
      body: { first_name: "Jordan" },
    });

    expect(status).toBe(204);
  });

  // The reason `profiles_prevent_role_change` exists: the UPDATE policy above
  // has to allow a profile edit, and a row-level policy cannot say which
  // columns an update may touch.
  it("refuses a student promoting themselves to admin", async () => {
    const { status, body } = await rest<{ message: string }>(
      `profiles?id=eq.${SEED.student.id}`,
      { token: studentToken, method: "PATCH", body: { role: "admin" } },
    );

    expect(status).toBe(403);
    expect(body.message).toMatch(/cannot be changed through the Data API/i);
  });

  it("leaves a role untouched when an admin tries to promote somebody else", async () => {
    await rest(`profiles?id=eq.${SEED.student.id}`, {
      token: adminToken,
      method: "PATCH",
      body: { role: "admin" },
    });

    // Note this is a no-op rather than a refusal: the UPDATE policy only
    // covers the caller's own row, so nothing matches and the role-change
    // trigger is never even reached. Asserted on the role rather than the
    // status code, because "did the privilege change" is the property that
    // matters and the status is an artefact of how it was prevented.
    const { body } = await rest<{ role: string }[]>(
      `profiles?select=role&id=eq.${SEED.student.id}`,
      { token: adminToken },
    );

    expect(body).toEqual([{ role: "student" }]);
  });
});
