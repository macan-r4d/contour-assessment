import { expect, test } from "@playwright/test";

import {
  SEED,
  bookConsultation,
  daysAhead,
  rowFor,
  setCompletion,
  signIn,
  uniqueReason,
} from "./support/helpers";

/**
 * The student's whole journey, in one browser.
 *
 * Written as a single ordered spec rather than independent tests: each step
 * depends on the consultation the previous one left behind, and nothing in
 * this schema can delete a consultation to reset between them.
 */
test.describe.serial("a student manages a consultation", () => {
  const reason = uniqueReason("Research proposal review");

  test.beforeEach(async ({ page }) => {
    await signIn(page, SEED.student.email);
  });

  test("books one", async ({ page }) => {
    await bookConsultation(page, reason);

    await expect(rowFor(page, reason)).toContainText("Scheduled");
  });

  test("marks it complete, and the actions that no longer apply disappear", async ({
    page,
  }) => {
    await setCompletion(page, reason, true);

    const row = rowFor(page, reason);
    await expect(row).toContainText("Completed");

    // The `can` flags came from the API; the menu is rendered from them, so
    // this asserts the UI cannot offer something the endpoint would refuse.
    await row.getByRole("button", { name: "Manage consultation" }).click();
    await expect(page.getByRole("menuitem", { name: "Edit details" })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Reschedule" })).toBeHidden();
    await expect(page.getByRole("menuitem", { name: "Cancel" })).toBeHidden();
    await page.keyboard.press("Escape");
  });

  test("marks it incomplete again, restoring those actions", async ({ page }) => {
    await setCompletion(page, reason, false);

    const row = rowFor(page, reason);
    await expect(row).toContainText("Scheduled");

    await row.getByRole("button", { name: "Manage consultation" }).click();
    await expect(page.getByRole("menuitem", { name: "Reschedule" })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Cancel" })).toBeVisible();
    await page.keyboard.press("Escape");
  });

  test("reschedules it", async ({ page }) => {
    const row = rowFor(page, reason);
    const before = (await row.textContent()) ?? "";

    await row.getByRole("button", { name: "Manage consultation" }).click();
    await page.getByRole("menuitem", { name: "Reschedule" }).click();

    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("New time").fill(daysAhead(21));
    await dialog.getByRole("button", { name: "Reschedule" }).click();

    await expect(dialog).toBeHidden();
    await expect(rowFor(page, reason)).not.toHaveText(before);
  });

  test("sees the reschedule in the history", async ({ page }) => {
    await rowFor(page, reason)
      .getByRole("button", { name: "Manage consultation" })
      .click();
    await page.getByRole("menuitem", { name: "View history" }).click();

    const dialog = page.getByRole("dialog");

    // Written by a database trigger, so this is the audit trail end to end.
    await expect(dialog).toContainText("Booked");
    await expect(dialog).toContainText("Marked complete");
    await expect(dialog).toContainText("Marked incomplete");
    await expect(dialog).toContainText("Rescheduled");
    await expect(dialog).toContainText(SEED.student.name);
  });

  test("cancels it, after confirming", async ({ page }) => {
    await rowFor(page, reason)
      .getByRole("button", { name: "Manage consultation" })
      .click();
    await page.getByRole("menuitem", { name: "Cancel" }).click();

    const confirmation = page.getByRole("alertdialog");
    await expect(confirmation).toContainText("cannot be reinstated");
    await confirmation.getByRole("button", { name: "Cancel consultation" }).click();

    await expect(rowFor(page, reason)).toContainText("Cancelled");
  });

  test("can do nothing further with a cancelled consultation", async ({
    page,
  }) => {
    const row = rowFor(page, reason);

    // Terminal: the checkbox is disabled and only the history remains.
    await expect(row.getByRole("checkbox")).toBeDisabled();

    await row.getByRole("button", { name: "Manage consultation" }).click();
    await expect(page.getByRole("menuitem", { name: "View history" })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Reschedule" })).toBeHidden();
    await expect(page.getByRole("menuitem", { name: "Edit details" })).toBeHidden();
    await page.keyboard.press("Escape");
  });
});

test.describe("booking validation", () => {
  test("reports a short reason and a past date on the fields themselves", async ({
    page,
  }) => {
    await signIn(page, SEED.student.email);
    await page.getByRole("button", { name: "Book a consultation" }).click();

    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Reason for consultation").fill("too short");
    await dialog.getByLabel("Date and time").fill("2020-01-01T10:00");
    await dialog.getByRole("button", { name: "Book consultation" }).click();

    await expect(dialog).toContainText("at least 10 characters");
    await expect(dialog).toContainText("must be scheduled in the future");
    // Still open: nothing was submitted.
    await expect(dialog).toBeVisible();
  });
});

test.describe("filtering", () => {
  test("narrows the list to one status", async ({ page }) => {
    await signIn(page, SEED.student.email);

    await page.getByRole("combobox", { name: "Filter by status" }).click();
    await page.getByRole("option", { name: "Cancelled" }).click();

    await expect(page.getByRole("row").filter({ hasText: "Scheduled" })).toHaveCount(0);
    await expect(page.getByText(/Showing \d+/)).toBeVisible();
  });
});
