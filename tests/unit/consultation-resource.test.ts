import { describe, expect, it } from "vitest";

import { ConsultationStatus } from "@/domain/enums/consultation-status";
import { Role } from "@/domain/enums/role";
import type { Actor } from "@/server/auth/actor";
import type { ConsultationRow } from "@/server/repositories/consultation-repository";
import {
  adminConsultationResource,
  consultationResource,
} from "@/server/resources/consultation-resource";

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
const admin = actor("admin-1", Role.Admin);

const row = (overrides: Partial<ConsultationRow> = {}): ConsultationRow => ({
  id: "consultation-1",
  student_id: "student-1",
  first_name: "Jordan",
  last_name: "Blake",
  reason: "Course selection advice",
  scheduled_at: "2027-01-01T10:00:00.000Z",
  status: ConsultationStatus.Scheduled,
  completed_at: null,
  cancelled_at: null,
  created_at: "2026-11-01T10:00:00.000Z",
  updated_at: "2026-11-01T10:00:00.000Z",
  ...overrides,
});

/**
 * The resource is the boundary between the database's snake_case and the
 * application's camelCase, and the place the `can` flags are computed. Both
 * matter to the client, so both are asserted.
 */
describe("consultation resource", () => {
  it("publishes the row in the wire format", () => {
    const resource = consultationResource(row(), student);

    expect(resource).toMatchObject({
      id: "consultation-1",
      studentId: "student-1",
      firstName: "Jordan",
      lastName: "Blake",
      fullName: "Jordan Blake",
      status: ConsultationStatus.Scheduled,
      isComplete: false,
      isCancelled: false,
    });
  });

  it("derives completeness from the status rather than storing it twice", () => {
    expect(
      consultationResource(row({ status: ConsultationStatus.Completed }), student)
        .isComplete,
    ).toBe(true);

    expect(
      consultationResource(row({ status: ConsultationStatus.Cancelled }), student)
        .isCancelled,
    ).toBe(true);
  });

  it("publishes no raw column names", () => {
    const keys = Object.keys(consultationResource(row(), student));

    // A column added to the table must not appear in the API by accident.
    expect(keys.some((key) => key.includes("_"))).toBe(false);
  });

  describe("abilities", () => {
    it("offers a scheduled consultation every action", () => {
      expect(consultationResource(row(), student).can).toEqual({
        update: true,
        reschedule: true,
        complete: true,
        uncomplete: false,
        cancel: true,
      });
    });

    it("offers a completed consultation only an edit or a reopen", () => {
      expect(
        consultationResource(
          row({
            status: ConsultationStatus.Completed,
            completed_at: "2026-11-02T10:00:00.000Z",
          }),
          student,
        ).can,
      ).toEqual({
        update: true,
        reschedule: false,
        complete: false,
        uncomplete: true,
        cancel: false,
      });
    });

    it("offers a cancelled consultation nothing", () => {
      const { can } = consultationResource(
        row({
          status: ConsultationStatus.Cancelled,
          cancelled_at: "2026-11-02T10:00:00.000Z",
        }),
        student,
      );

      expect(Object.values(can).every((allowed) => !allowed)).toBe(true);
    });

    it("offers an admin nothing, on any status", () => {
      for (const status of Object.values(ConsultationStatus)) {
        const { can } = consultationResource(
          row({
            status,
            completed_at:
              status === ConsultationStatus.Completed
                ? "2026-11-02T10:00:00.000Z"
                : null,
            cancelled_at:
              status === ConsultationStatus.Cancelled
                ? "2026-11-02T10:00:00.000Z"
                : null,
          }),
          admin,
        );

        expect(Object.values(can).every((allowed) => !allowed)).toBe(true);
      }
    });

    it("offers another student nothing", () => {
      const { can } = consultationResource(
        row(),
        actor("student-2", Role.Student),
      );

      expect(Object.values(can).every((allowed) => !allowed)).toBe(true);
    });
  });

  describe("the admin variant", () => {
    it("adds the booking student", () => {
      const resource = adminConsultationResource(
        {
          ...row(),
          student: {
            id: "student-1",
            first_name: "Jordan",
            last_name: "Blake",
            email: "jordan@example.test",
          },
        },
        admin,
      );

      expect(resource.student).toEqual({
        id: "student-1",
        firstName: "Jordan",
        lastName: "Blake",
        fullName: "Jordan Blake",
        email: "jordan@example.test",
      });
    });

    it("tolerates a missing student rather than inventing one", () => {
      expect(
        adminConsultationResource({ ...row(), student: null }, admin).student,
      ).toBeNull();
    });
  });
});
