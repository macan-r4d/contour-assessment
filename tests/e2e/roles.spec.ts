import { expect, test } from "@playwright/test";

import { SEED, signIn } from "./support/helpers";

/**
 * Role separation, as a user would encounter it.
 *
 * The authoritative versions of these rules are asserted against the database
 * in `tests/integration/rls.test.ts`. These confirm the application honours
 * them too, rather than leaving a student on a page the API would refuse to
 * fill.
 */
test.describe("an admin", () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, SEED.admin.email);
  });

  test("lands on the system-wide list", async ({ page }) => {
    await expect(page).toHaveURL(/\/admin\/consultations/);
    await expect(
      page.getByRole("heading", { name: "All consultations" }),
    ).toBeVisible();
  });

  test("sees consultations belonging to more than one student", async ({
    page,
  }) => {
    await expect(page.getByText(SEED.student.name).first()).toBeVisible();
    await expect(page.getByText(SEED.otherStudent.name).first()).toBeVisible();
  });

  test("is offered no way to change anything", async ({ page }) => {
    await expect(
      page.getByRole("button", { name: "Book a consultation" }),
    ).toHaveCount(0);
    await expect(page.getByRole("checkbox")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Manage consultation" }),
    ).toHaveCount(0);
  });

  test("can still read a consultation's history", async ({ page }) => {
    await page.getByRole("button", { name: "View history" }).first().click();

    await expect(page.getByRole("dialog")).toContainText("Booked");
  });

  test("is redirected away from the student dashboard", async ({ page }) => {
    await page.goto("/dashboard");

    // One role, one home — rather than an empty list with a booking button
    // the API would refuse.
    await expect(page).toHaveURL(/\/admin\/consultations/);
  });
});

test.describe("a student", () => {
  test("is redirected away from the admin area", async ({ page }) => {
    await signIn(page, SEED.student.email);
    await page.goto("/admin/consultations");

    await expect(page).toHaveURL(/\/dashboard/);
  });

  test("is refused by the admin endpoint directly", async ({ page }) => {
    await signIn(page, SEED.student.email);

    const response = await page.request.get("/api/v1/admin/consultations");

    expect(response.status()).toBe(403);
    expect(await response.json()).toMatchObject({
      errors: [{ status: "403", title: "Forbidden" }],
    });
  });

  test("sees only their own consultations", async ({ page }) => {
    await signIn(page, SEED.student.email);

    await expect(page.getByText(SEED.otherStudent.name)).toHaveCount(0);
  });
});

test.describe("a signed-out visitor", () => {
  test("is sent to sign in, and back again afterwards", async ({ page }) => {
    await page.goto("/dashboard");

    await expect(page).toHaveURL(/\/auth\/login\?next=%2Fdashboard/);

    await signIn(page, SEED.student.email);

    // The `next` parameter is honoured — and only ever as a path.
    await expect(page).toHaveURL(/\/dashboard/);
  });
});

/**
 * The admin's filters, in a browser.
 *
 * The date conversion and the select wiring are covered far more cheaply in
 * `tests/component/consultation-filters.test.tsx`. What only a browser shows
 * is that the filters reach the API and actually narrow the list.
 */
test.describe("admin filtering", () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, SEED.admin.email);
  });

  test("narrows the list to one student", async ({ page }) => {
    // Both students are present to begin with.
    await expect(page.getByText(SEED.student.name).first()).toBeVisible();
    await expect(page.getByText(SEED.otherStudent.name).first()).toBeVisible();

    await page.getByRole("combobox", { name: "Filter by student" }).click();
    await page.getByRole("option", { name: SEED.otherStudent.name }).click();

    await expect(page.getByText(SEED.otherStudent.name).first()).toBeVisible();
    await expect(page.getByText(SEED.student.name)).toHaveCount(0);
  });

  test("narrows the list to a date range, and says so when nothing matches", async ({
    page,
  }) => {
    // A window far in the past, which nothing in the seed falls into.
    // Exact labels: "To" is a substring of "View history" and of Next's own
    // dev-tools button, both of which are on this page.
    await page.getByLabel("From", { exact: true }).fill("2020-01-01");
    await page.getByLabel("To", { exact: true }).fill("2020-01-31");

    await expect(page.getByText("No consultations match these filters")).toBeVisible();
  });

  test("clears every filter at once", async ({ page }) => {
    await page.getByRole("combobox", { name: "Filter by student" }).click();
    await page.getByRole("option", { name: SEED.otherStudent.name }).click();
    await expect(page.getByText(SEED.student.name)).toHaveCount(0);

    await page.getByRole("button", { name: "Clear" }).click();

    await expect(page.getByText(SEED.student.name).first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Clear" })).toHaveCount(0);
  });

  test("combines filters rather than replacing them", async ({ page }) => {
    await page.getByRole("combobox", { name: "Filter by student" }).click();
    await page.getByRole("option", { name: SEED.student.name }).click();

    await page.getByRole("combobox", { name: "Filter by status" }).click();
    await page.getByRole("option", { name: "Cancelled" }).click();

    /*
     * Both filters hold at once: every remaining row is Jordan's *and*
     * cancelled.
     *
     * Asserted as a property rather than an exact count, because the specs
     * share a database and run in order — an earlier one cancels a
     * consultation, so the count depends on what ran before this. A test that
     * encodes that ordering breaks the moment anybody reorders the file.
     */
    const rows = page.getByRole("row").filter({ hasText: "Jordan Blake" });
    await expect(rows.first()).toBeVisible();

    await expect(page.getByText(SEED.otherStudent.name)).toHaveCount(0);
    await expect(page.getByRole("row").filter({ hasText: "Scheduled" })).toHaveCount(0);
    await expect(page.getByRole("row").filter({ hasText: "Completed" })).toHaveCount(0);
  });
});
