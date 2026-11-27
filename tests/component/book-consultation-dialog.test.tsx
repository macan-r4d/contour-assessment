import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { BookConsultationDialog } from "@/components/consultations/book-consultation-dialog";

import { invalid, ok, renderWithProviders, stubFetch } from "./support/render";

const booked = {
  id: "consultation-1",
  studentId: "student-1",
  firstName: "Jordan",
  lastName: "Blake",
  fullName: "Jordan Blake",
  reason: "Course selection advice for next semester",
  scheduledAt: "2027-01-01T10:00:00.000Z",
  status: "scheduled",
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

/** A `datetime-local` value a week out, in the test machine's timezone. */
function nextWeekLocal(): string {
  const date = new Date(Date.now() + 7 * 86_400_000);
  const pad = (value: number) => String(value).padStart(2, "0");

  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}

async function openDialog() {
  const result = renderWithProviders(
    <BookConsultationDialog defaultFirstName="Jordan" defaultLastName="Blake" />,
  );

  await result.user.click(
    screen.getByRole("button", { name: "Book a consultation" }),
  );

  return result;
}

describe("booking a consultation", () => {
  it("prefills the name from the profile, since booking for yourself is the common case", async () => {
    stubFetch([ok(booked)]);
    await openDialog();

    expect(screen.getByLabelText("First name")).toHaveValue("Jordan");
    expect(screen.getByLabelText("Last name")).toHaveValue("Blake");
  });

  it("refuses to send an invalid form, and says why on the field", async () => {
    const { requests } = stubFetch([ok(booked)]);
    const { user } = await openDialog();

    await user.type(
      screen.getByLabelText("Reason for consultation"),
      "too short",
    );
    await user.click(screen.getByRole("button", { name: "Book consultation" }));

    expect(
      await screen.findByText(/at least 10 characters/i),
    ).toBeInTheDocument();
    // Nothing was sent: the client enforces the same rules the API would.
    expect(requests).toHaveLength(0);
  });

  /**
   * The conversion that is invisible from the rendered output and easy to get
   * wrong: a `datetime-local` value carries no timezone, so the browser turns
   * it into an instant before sending. A bare local string would be read in
   * the server's timezone.
   */
  it("sends the appointment time as an ISO instant", async () => {
    const { requests } = stubFetch([ok(booked)]);
    const { user } = await openDialog();

    const local = nextWeekLocal();
    await user.type(
      screen.getByLabelText("Reason for consultation"),
      "Course selection advice for next semester",
    );
    await user.type(screen.getByLabelText("Date and time"), local);
    await user.click(screen.getByRole("button", { name: "Book consultation" }));

    await waitFor(() => expect(requests).toHaveLength(1));

    const [request] = requests;
    expect(request.method).toBe("POST");
    expect(request.url).toContain("/api/v1/consultations");

    const body = request.body as { scheduledAt: string };
    // Offset-bearing, and the same instant the local value denotes.
    expect(body.scheduledAt).toMatch(/Z$|[+-]\d{2}:\d{2}$/);
    expect(new Date(body.scheduledAt).getTime()).toBe(
      new Date(local).getTime(),
    );
  });

  it("never sends a studentId — the owner comes from the session", async () => {
    const { requests } = stubFetch([ok(booked)]);
    const { user } = await openDialog();

    await user.type(
      screen.getByLabelText("Reason for consultation"),
      "Course selection advice for next semester",
    );
    await user.type(screen.getByLabelText("Date and time"), nextWeekLocal());
    await user.click(screen.getByRole("button", { name: "Book consultation" }));

    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0].body).not.toHaveProperty("studentId");
  });

  /**
   * The error-mapping path: a 422 carries a JSON:API pointer per error, and
   * `applyApiErrors` puts each one back on the field of the same name. This
   * is the reason the envelope carries pointers at all, and it was previously
   * only exercised through a full browser.
   */
  it("puts a server-side field error back on the field that caused it", async () => {
    stubFetch([invalid("reason", "That reason is not acceptable.")]);
    const { user } = await openDialog();

    await user.type(
      screen.getByLabelText("Reason for consultation"),
      "Course selection advice for next semester",
    );
    await user.type(screen.getByLabelText("Date and time"), nextWeekLocal());
    await user.click(screen.getByRole("button", { name: "Book consultation" }));

    expect(
      await screen.findByText("That reason is not acceptable."),
    ).toBeInTheDocument();
    // The dialog stays open so the error can actually be acted on.
    expect(screen.getByRole("dialog")).toBeVisible();
  });

  it("falls back to the form root when the error names an unknown field", async () => {
    stubFetch([invalid("somethingElse", "Something was wrong.")]);
    const { user } = await openDialog();

    await user.type(
      screen.getByLabelText("Reason for consultation"),
      "Course selection advice for next semester",
    );
    await user.type(screen.getByLabelText("Date and time"), nextWeekLocal());
    await user.click(screen.getByRole("button", { name: "Book consultation" }));

    // Surfaced rather than swallowed, even though no field matches it.
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Something was wrong.",
    );
  });

  it("closes once the booking succeeds", async () => {
    stubFetch([ok(booked)]);
    const { user } = await openDialog();

    await user.type(
      screen.getByLabelText("Reason for consultation"),
      "Course selection advice for next semester",
    );
    await user.type(screen.getByLabelText("Date and time"), nextWeekLocal());
    await user.click(screen.getByRole("button", { name: "Book consultation" }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });
});
