import { describe, expect, it } from "vitest";

import {
  MAX_BOOKING_HORIZON_DAYS,
  bookConsultationSchema,
  listConsultationsSchema,
  scheduledAtLocal,
  setCompletionSchema,
} from "@/domain/validation/consultation";

const inDays = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString();

const booking = (overrides: Record<string, unknown> = {}) => ({
  firstName: "Jordan",
  lastName: "Blake",
  reason: "Course selection advice for next semester",
  scheduledAt: inDays(7),
  ...overrides,
});

const messagesFor = (result: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }, field: string) =>
  result.error?.issues
    .filter((issue) => issue.path[0] === field)
    .map((issue) => issue.message) ?? [];

/**
 * These rules are shared: the API's form requests compose them and the booking
 * form resolves against them, so what is asserted here is what both sides
 * enforce.
 */
describe("book consultation schema", () => {
  it("accepts a well-formed booking", () => {
    expect(bookConsultationSchema.safeParse(booking()).success).toBe(true);
  });

  it("trims names rather than rejecting padded input", () => {
    const result = bookConsultationSchema.safeParse(
      booking({ firstName: "  Jordan  " }),
    );

    expect(result.success && result.data.firstName).toBe("Jordan");
  });

  it.each([
    ["an empty first name", { firstName: "" }, "firstName"],
    ["whitespace as a name", { firstName: "   " }, "firstName"],
    ["an over-long name", { firstName: "x".repeat(101) }, "firstName"],
    ["a too-short reason", { reason: "too short" }, "reason"],
    ["an over-long reason", { reason: "x".repeat(1001) }, "reason"],
  ])("rejects %s", (_label, overrides, field) => {
    const result = bookConsultationSchema.safeParse(booking(overrides));

    expect(result.success).toBe(false);
    expect(messagesFor(result, field).length).toBeGreaterThan(0);
  });

  describe("the appointment time", () => {
    it("rejects a time in the past", () => {
      const result = bookConsultationSchema.safeParse(
        booking({ scheduledAt: inDays(-1) }),
      );

      expect(messagesFor(result, "scheduledAt")).toContain(
        "The consultation must be scheduled in the future.",
      );
    });

    it("rejects a time beyond the booking horizon", () => {
      const result = bookConsultationSchema.safeParse(
        booking({ scheduledAt: inDays(MAX_BOOKING_HORIZON_DAYS + 1) }),
      );

      expect(messagesFor(result, "scheduledAt")).toContain(
        `The consultation must be within ${MAX_BOOKING_HORIZON_DAYS} days.`,
      );
    });

    /**
     * The wire format requires an offset. A bare local time would be read in
     * whatever zone the server runs in, so the same booking would land at a
     * different instant in development and production.
     */
    it("rejects a datetime with no timezone offset", () => {
      const result = bookConsultationSchema.safeParse(
        booking({ scheduledAt: "2027-12-01T10:30" }),
      );

      expect(result.success).toBe(false);
    });

    it("accepts a non-UTC offset", () => {
      const withOffset = new Date(Date.now() + 86_400_000)
        .toISOString()
        .replace("Z", "+00:00");

      expect(
        bookConsultationSchema.safeParse(booking({ scheduledAt: withOffset }))
          .success,
      ).toBe(true);
    });

    it("reports an unparseable value once, not three times", () => {
      const result = bookConsultationSchema.safeParse(
        booking({ scheduledAt: "not a date" }),
      );

      // The checks short-circuit, so "that isn't a date" is not accompanied by
      // "and it must be in the future".
      expect(messagesFor(result, "scheduledAt")).toHaveLength(1);
    });
  });

  it("ignores a client-supplied studentId", () => {
    const result = bookConsultationSchema.safeParse(
      booking({ studentId: "somebody-else" }),
    );

    // The owner comes from the session. An unknown key is stripped, never
    // carried through to the insert.
    expect(result.success && "studentId" in result.data).toBe(false);
  });
});

describe("the form's own time rules", () => {
  it("accepts a datetime-local value, which carries no offset", () => {
    const local = new Date(Date.now() + 2 * 86_400_000)
      .toISOString()
      .slice(0, 16);

    expect(scheduledAtLocal.safeParse(local).success).toBe(true);
  });

  it("applies the same future rule the API does", () => {
    expect(scheduledAtLocal.safeParse("2020-01-01T10:00").success).toBe(false);
  });
});

describe("completion schema", () => {
  it("takes the state to apply, not a toggle", () => {
    expect(setCompletionSchema.safeParse({ isComplete: true }).success).toBe(
      true,
    );
    expect(setCompletionSchema.safeParse({ isComplete: false }).success).toBe(
      true,
    );
  });

  it.each([["yes"], [1], [null], [undefined]])(
    "rejects %p as a completion state",
    (value) => {
      expect(setCompletionSchema.safeParse({ isComplete: value }).success).toBe(
        false,
      );
    },
  );
});

describe("list query", () => {
  it("defaults to the first page", () => {
    const result = listConsultationsSchema.safeParse({});

    expect(result.success && result.data).toMatchObject({
      page: 1,
      perPage: 20,
    });
  });

  it("coerces query-string numbers", () => {
    const result = listConsultationsSchema.safeParse({
      page: "3",
      perPage: "50",
    });

    expect(result.success && result.data).toMatchObject({
      page: 3,
      perPage: 50,
    });
  });

  it("caps the page size, so a caller cannot ask for everything", () => {
    expect(listConsultationsSchema.safeParse({ perPage: "1000" }).success).toBe(
      false,
    );
  });

  it("rejects a status it does not recognise", () => {
    expect(
      listConsultationsSchema.safeParse({ status: "pending" }).success,
    ).toBe(false);
  });
});
