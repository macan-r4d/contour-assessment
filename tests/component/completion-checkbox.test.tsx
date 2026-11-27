import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { CompletionCheckbox } from "@/components/consultations/completion-checkbox";
import { ConsultationStatus } from "@/domain/enums/consultation-status";
import type { ConsultationResource } from "@/server/resources/consultation-resource";

import { ok, renderWithProviders, stubFetch } from "./support/render";

const scheduled: ConsultationResource = {
  id: "consultation-1",
  studentId: "student-1",
  firstName: "Jordan",
  lastName: "Blake",
  fullName: "Jordan Blake",
  reason: "Course selection advice",
  scheduledAt: "2027-01-01T10:00:00.000Z",
  status: ConsultationStatus.Scheduled,
  isComplete: false,
  isCancelled: false,
  completedAt: null,
  cancelledAt: null,
  createdAt: "2026-11-01T10:00:00.000Z",
  updatedAt: "2026-11-01T10:00:00.000Z",
  can: {
    update: true,
    reschedule: true,
    complete: true,
    uncomplete: false,
    cancel: true,
  },
};

const cancelled: ConsultationResource = {
  ...scheduled,
  status: ConsultationStatus.Cancelled,
  isCancelled: true,
  cancelledAt: "2026-11-02T10:00:00.000Z",
  can: {
    update: false,
    reschedule: false,
    complete: false,
    uncomplete: false,
    cancel: false,
  },
};

describe("the completion checkbox", () => {
  /**
   * `PUT` of the desired state rather than a toggle, so two quick clicks
   * cannot leave the row in whichever state happened to arrive last.
   */
  it("sends the state to apply, not a toggle", async () => {
    const { requests } = stubFetch([
      ok({ ...scheduled, status: "completed", isComplete: true }),
    ]);
    const { user } = renderWithProviders(
      <CompletionCheckbox consultation={scheduled} />,
    );

    await user.click(screen.getByRole("checkbox"));

    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0].method).toBe("PUT");
    expect(requests[0].url).toContain(
      "/api/v1/consultations/consultation-1/completion",
    );
    expect(requests[0].body).toEqual({ isComplete: true });
  });

  it("is disabled when neither transition is permitted", () => {
    stubFetch([ok(cancelled)]);
    renderWithProviders(<CompletionCheckbox consultation={cancelled} />);

    expect(screen.getByRole("checkbox")).toBeDisabled();
  });

  it("describes the action it would perform", () => {
    stubFetch([ok(scheduled)]);
    renderWithProviders(<CompletionCheckbox consultation={scheduled} />);

    expect(
      screen.getByRole("checkbox", { name: "Mark as complete" }),
    ).toBeInTheDocument();
  });

  /**
   * The failure path for the optimistic update.
   *
   * Nearly impossible to provoke in a browser — it needs the request to fail
   * at exactly the right moment — and precisely where an optimistic UI goes
   * wrong: the tick stays on, and the user believes something was saved that
   * never was.
   */
  it("rolls the tick back when the request fails", async () => {
    stubFetch([
      {
        status: 500,
        envelope: {
          meta: {},
          errors: [
            { detail: "Something broke.", status: "500", title: "Error" },
          ],
        },
      },
    ]);

    const { user } = renderWithProviders(
      <CompletionCheckbox consultation={scheduled} />,
    );

    const checkbox = screen.getByRole("checkbox");
    expect(checkbox).not.toBeChecked();

    await user.click(checkbox);

    // Settles back to unchecked rather than stranding an optimistic tick.
    await waitFor(() => expect(screen.getByRole("checkbox")).not.toBeChecked());
  });
});
