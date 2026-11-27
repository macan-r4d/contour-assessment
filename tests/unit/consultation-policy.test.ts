import { describe, expect, it } from "vitest";

import { Role } from "@/domain/enums/role";
import type { Actor } from "@/server/auth/actor";
import { consultationPolicy } from "@/server/policies/consultation-policy";
import { authorize } from "@/server/policies/gate";
import { ForbiddenException } from "@/server/http/exceptions";

const actor = (id: string, role: Role): Actor => ({
  id,
  email: `${id}@example.test`,
  firstName: "Test",
  lastName: "User",
  name: "Test User",
  role,
  isAdmin: role === Role.Admin,
  roleSource: "claim",
});

const student = actor("student-1", Role.Student);
const otherStudent = actor("student-2", Role.Student);
const admin = actor("admin-1", Role.Admin);

const ownedByStudent = { student_id: "student-1" };

/**
 * The policies answer *who*, and only who — whether the record's state permits
 * the action belongs to the lifecycle. Keeping the two apart is what lets the
 * API answer 403 for "not yours" and 409 for "already cancelled" instead of
 * conflating them, so these tests assert ownership and role alone.
 */
describe("consultation policy", () => {
  describe("a student", () => {
    it("may act on their own consultation", () => {
      expect(consultationPolicy.view(student, ownedByStudent)).toBe(true);
      expect(consultationPolicy.update(student, ownedByStudent)).toBe(true);
      expect(consultationPolicy.reschedule(student, ownedByStudent)).toBe(true);
      expect(consultationPolicy.setCompletion(student, ownedByStudent)).toBe(
        true,
      );
      expect(consultationPolicy.cancel(student, ownedByStudent)).toBe(true);
    });

    it("may not touch another student's consultation", () => {
      expect(consultationPolicy.view(otherStudent, ownedByStudent)).toBe(false);
      expect(consultationPolicy.update(otherStudent, ownedByStudent)).toBe(
        false,
      );
      expect(consultationPolicy.cancel(otherStudent, ownedByStudent)).toBe(
        false,
      );
    });

    it("may book, and may not read the system-wide list", () => {
      expect(consultationPolicy.create(student)).toBe(true);
      expect(consultationPolicy.viewAll(student)).toBe(false);
    });
  });

  describe("an admin", () => {
    it("may read anything", () => {
      expect(consultationPolicy.viewAll(admin)).toBe(true);
      expect(consultationPolicy.view(admin, ownedByStudent)).toBe(true);
    });

    // The read-only rule, asserted rather than assumed. RLS enforces the same
    // thing independently — see tests/integration/rls.test.ts.
    it("may write nothing", () => {
      expect(consultationPolicy.create(admin)).toBe(false);
      expect(consultationPolicy.update(admin, ownedByStudent)).toBe(false);
      expect(consultationPolicy.reschedule(admin, ownedByStudent)).toBe(false);
      expect(consultationPolicy.setCompletion(admin, ownedByStudent)).toBe(
        false,
      );
      expect(consultationPolicy.cancel(admin, ownedByStudent)).toBe(false);
    });
  });
});

describe("gate", () => {
  it("passes a permitted action through", () => {
    expect(() => authorize(true)).not.toThrow();
  });

  it("turns a refusal into a 403", () => {
    expect(() => authorize(false)).toThrow(ForbiddenException);

    try {
      authorize(false, "Nope.");
    } catch (error) {
      expect((error as ForbiddenException).status).toBe(403);
      expect((error as ForbiddenException).message).toBe("Nope.");
    }
  });
});
