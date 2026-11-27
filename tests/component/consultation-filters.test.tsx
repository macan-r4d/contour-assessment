import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ConsultationFilters } from "@/components/admin/consultation-filters";

import { ok, renderWithProviders, stubFetch } from "./support/render";

const students = [
  { id: "11111111-1111-4111-8111-111111111111", fullName: "Jordan Blake", email: "jordan@example.test" },
  { id: "22222222-2222-4222-8222-222222222222", fullName: "Priya Nair", email: "priya@example.test" },
];

describe("the admin's filters", () => {
  it("offers every student, plus an any-student option", async () => {
    stubFetch([ok(students)]);
    const { user } = renderWithProviders(
      <ConsultationFilters filters={{}} onChange={vi.fn()} />,
    );

    await user.click(screen.getByRole("combobox", { name: "Filter by student" }));

    expect(await screen.findByRole("option", { name: "All students" })).toBeVisible();
    expect(screen.getByRole("option", { name: "Jordan Blake" })).toBeVisible();
  });

  it("reports the chosen student", async () => {
    stubFetch([ok(students)]);
    const onChange = vi.fn();
    const { user } = renderWithProviders(
      <ConsultationFilters filters={{}} onChange={onChange} />,
    );

    await user.click(screen.getByRole("combobox", { name: "Filter by student" }));
    await user.click(await screen.findByRole("option", { name: "Priya Nair" }));

    expect(onChange).toHaveBeenCalledWith({ studentId: students[1].id });
  });

  /**
   * The conversion worth testing: an admin picks a *day*, the API filters on
   * a `timestamptz`. The browser decides what that day means, because only it
   * knows the viewer's timezone — `from` becomes the first instant of the day
   * and `to` the last, so a one-day range includes everything booked that day
   * rather than only midnight.
   */
  it("turns a chosen day into the first instant of that day, locally", async () => {
    stubFetch([ok(students)]);
    const onChange = vi.fn();
    renderWithProviders(
      <ConsultationFilters filters={{}} onChange={onChange} />,
    );

    // `fireEvent.change` rather than setting `.value` directly: React tracks
    // the previous value on the DOM node and ignores a native event it did
    // not see change it.
    fireEvent.change(screen.getByLabelText("From"), {
      target: { value: "2027-03-01" },
    });

    await waitFor(() => expect(onChange).toHaveBeenCalled());

    const { from } = onChange.mock.calls.at(-1)![0];
    expect(new Date(from).getTime()).toBe(
      new Date("2027-03-01T00:00:00").getTime(),
    );
  });

  it("turns the end of the range into the last instant of that day", async () => {
    stubFetch([ok(students)]);
    const onChange = vi.fn();
    renderWithProviders(
      <ConsultationFilters filters={{}} onChange={onChange} />,
    );

    fireEvent.change(screen.getByLabelText("To"), {
      target: { value: "2027-03-01" },
    });

    await waitFor(() => expect(onChange).toHaveBeenCalled());

    const { to } = onChange.mock.calls.at(-1)![0];
    expect(new Date(to).getTime()).toBe(
      new Date("2027-03-01T23:59:59.999").getTime(),
    );
  });

  it("only offers to clear once something is filtered", async () => {
    stubFetch([ok(students)]);

    const { rerender } = renderWithProviders(
      <ConsultationFilters filters={{}} onChange={vi.fn()} />,
    );
    expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();

    rerender(
      <ConsultationFilters
        filters={{ studentId: students[0].id }}
        onChange={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: "Clear" })).toBeVisible();
  });
});
