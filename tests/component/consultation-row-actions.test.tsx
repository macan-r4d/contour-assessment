import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ConsultationRowActions } from "@/components/consultations/consultation-row-actions";
import { ConsultationStatus } from "@/domain/enums/consultation-status";
import type { ConsultationResource } from "@/server/resources/consultation-resource";

import { renderWithProviders } from "./support/render";

const consultation = (
  can: Partial<ConsultationResource["can"]> = {},
): ConsultationResource => ({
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
    update: false,
    reschedule: false,
    complete: false,
    uncomplete: false,
    cancel: false,
    ...can,
  },
});

const noop = () => {};

/**
 * The row menu renders from the `can` flags the API sent, and from nothing
 * else. That is the mechanism which stops the UI offering an action the
 * endpoint would refuse, so it is worth asserting directly rather than only
 * through a browser.
 */
describe("consultation row actions", () => {
  const open = async () => {
    const { user } = renderWithProviders(
      <ConsultationRowActions
        consultation={consultation({ update: true, reschedule: true, cancel: true })}
        onEdit={noop}
        onReschedule={noop}
        onCancel={noop}
        onViewHistory={noop}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Manage consultation" }));
    return user;
  };

  it("offers every permitted action", async () => {
    await open();

    expect(screen.getByRole("menuitem", { name: "Edit details" })).toBeVisible();
    expect(screen.getByRole("menuitem", { name: "Reschedule" })).toBeVisible();
    expect(screen.getByRole("menuitem", { name: "Cancel" })).toBeVisible();
  });

  it("omits an action the API did not permit", async () => {
    const { user } = renderWithProviders(
      <ConsultationRowActions
        consultation={consultation({ update: true })}
        onEdit={noop}
        onReschedule={noop}
        onCancel={noop}
        onViewHistory={noop}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Manage consultation" }));

    expect(screen.getByRole("menuitem", { name: "Edit details" })).toBeVisible();
    expect(screen.queryByRole("menuitem", { name: "Reschedule" })).toBeNull();
    expect(screen.queryByRole("menuitem", { name: "Cancel" })).toBeNull();
  });

  /** History is a read, so it survives cancellation — when it is most wanted. */
  it("always offers the history, even with no write actions left", async () => {
    const { user } = renderWithProviders(
      <ConsultationRowActions
        consultation={consultation()}
        onEdit={noop}
        onReschedule={noop}
        onCancel={noop}
        onViewHistory={noop}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Manage consultation" }));

    expect(screen.getByRole("menuitem", { name: "View history" })).toBeVisible();
  });

  it("calls back with the action chosen", async () => {
    const onCancel = vi.fn();
    const { user } = renderWithProviders(
      <ConsultationRowActions
        consultation={consultation({ cancel: true })}
        onEdit={noop}
        onReschedule={noop}
        onCancel={onCancel}
        onViewHistory={noop}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Manage consultation" }));
    await user.click(screen.getByRole("menuitem", { name: "Cancel" }));

    expect(onCancel).toHaveBeenCalledOnce();
  });
});
