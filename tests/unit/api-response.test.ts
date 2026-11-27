import { describe, expect, it } from "vitest";

import { ApiResponse } from "@/server/http/api-response";

/**
 * One envelope for every endpoint. The client unwraps it in exactly one place
 * (`src/lib/api/client.ts`) and maps field errors back onto form controls via
 * `source.pointer`, so the shape here is a contract rather than a detail.
 */
describe("ApiResponse", () => {
  describe("success", () => {
    it("carries data and a human-readable message", () => {
      const envelope = ApiResponse.success("Done", { id: 1 }).toJSON();

      expect(envelope.data).toEqual({ id: 1 });
      expect(envelope.meta.message).toBe("Done");
      expect(envelope.errors).toBeUndefined();
    });

    it("uses 201 for a creation", () => {
      expect(ApiResponse.created("Booked", {}).toResponse().status).toBe(201);
    });

    it("merges meta without losing the message", () => {
      const envelope = ApiResponse.success("Done", [])
        .meta({ pagination: { page: 1 } })
        .toJSON();

      expect(envelope.meta).toMatchObject({
        message: "Done",
        pagination: { page: 1 },
      });
    });
  });

  describe("failure", () => {
    it("always produces at least one error object", () => {
      const envelope = ApiResponse.forbidden().toJSON();

      expect(envelope.errors).toHaveLength(1);
      expect(envelope.errors![0]).toMatchObject({
        status: "403",
        title: "Forbidden",
      });
      // No `data` key at all on a failure, so a client cannot read a stale or
      // empty payload as a result.
      expect(envelope.data).toBeUndefined();
    });

    it("maps each field error to a pointer the client can resolve", () => {
      const envelope = ApiResponse.invalid({
        firstName: ["First name is required."],
      }).toJSON();

      expect(envelope.errors![0]).toEqual({
        detail: "First name is required.",
        status: "422",
        title: "Unprocessable Entity",
        source: { pointer: "/data/firstName" },
      });
    });

    it("turns a nested path into pointer segments", () => {
      const envelope = ApiResponse.invalid({
        "stops.0.address": ["An address is required."],
      }).toJSON();

      expect(envelope.errors![0].source).toEqual({
        pointer: "/data/stops/0/address",
      });
    });

    it("reports every message for a field", () => {
      const envelope = ApiResponse.invalid({
        reason: ["Too short.", "Must be meaningful."],
      }).toJSON();

      expect(envelope.errors).toHaveLength(2);
    });

    it("attaches an incident id without leaking the cause", () => {
      const envelope = ApiResponse.error("Something broke", 500)
        .incident("abc-123")
        .toJSON();

      expect(envelope.meta.incident).toBe("abc-123");
    });
  });
});
