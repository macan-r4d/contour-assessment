import { expect, test } from "@playwright/test";

/**
 * The password meter, as a person experiences it.
 *
 * The rules themselves are asserted in `tests/unit/password-policy.test.ts`.
 * What only a browser can show is that the feedback is live — that it reacts
 * while the password is being typed, which is the entire point of a strength
 * meter — and that the strength gate actually blocks a submission.
 */
test.describe("choosing a password", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/auth/sign-up");
  });

  const rule = (page: import("@playwright/test").Page, id: string) =>
    page.getByTestId(`password-rule-${id}`);

  test("shows nothing until there is a password to judge", async ({ page }) => {
    await expect(rule(page, "length")).toBeHidden();
  });

  test("ticks each requirement as it is met", async ({ page }) => {
    const field = page.getByLabel("Password", { exact: true });

    await field.fill("abc");
    await expect(rule(page, "lowercase")).toHaveAttribute("data-met", "true");
    await expect(rule(page, "length")).toHaveAttribute("data-met", "false");
    await expect(rule(page, "uppercase")).toHaveAttribute("data-met", "false");
    await expect(rule(page, "digit")).toHaveAttribute("data-met", "false");

    await field.fill("abcdefghijK");
    await expect(rule(page, "length")).toHaveAttribute("data-met", "true");
    await expect(rule(page, "uppercase")).toHaveAttribute("data-met", "true");
    await expect(rule(page, "digit")).toHaveAttribute("data-met", "false");

    await field.fill("abcdefghijK1");
    for (const id of ["length", "lowercase", "uppercase", "digit"]) {
      await expect(rule(page, id)).toHaveAttribute("data-met", "true");
    }
  });

  /**
   * The case the composition rules cannot catch, and the reason the estimate
   * is here at all: `Password12` satisfies every requirement GoTrue can check
   * and is among the first passwords anyone would guess.
   */
  test("calls out a password that passes every rule but is still guessable", async ({
    page,
  }) => {
    await page.getByLabel("Password", { exact: true }).fill("Password12");

    for (const id of ["length", "lowercase", "uppercase", "digit"]) {
      await expect(rule(page, id)).toHaveAttribute("data-met", "true");
    }

    await expect(page.getByText(/commonly used password/i)).toBeVisible();
    await expect(page.getByText(/^(Very weak|Weak)$/)).toBeVisible();
  });

  test("rates a long passphrase highly", async ({ page }) => {
    await page
      .getByLabel("Password", { exact: true })
      .fill("Correct Horse Battery Staple 7");

    await expect(page.getByText(/^(Strong|Very strong)$/)).toBeVisible();
  });

  test("refuses to submit a weak password, and accepts a strong one", async ({
    page,
  }) => {
    const email = `e2e-strength-${Date.now()}@contour.test`;
    const weak = "Password12";
    const strong = "Correct Horse Battery Staple 7";

    await page.getByLabel("First name").fill("Casey");
    await page.getByLabel("Last name").fill("Quinn");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(weak);
    await page.getByLabel("Confirm password").fill(weak);
    await page.getByRole("button", { name: "Create account" }).click();

    await expect(page.getByText(/harder to guess/i)).toBeVisible();
    await expect(page).toHaveURL(/\/auth\/sign-up/);

    await page.getByLabel("Password", { exact: true }).fill(strong);
    await page.getByLabel("Confirm password").fill(strong);
    await page.getByRole("button", { name: "Create account" }).click();

    await expect(page).toHaveURL(/\/auth\/sign-up-success/);
  });
});

/**
 * Revealing the password.
 *
 * Worth a test rather than taking on trust: the whole feature is one
 * attribute, and the ways it breaks — submitting the form, losing the typed
 * value, being unreachable by keyboard — are all invisible until someone hits
 * them.
 */
test.describe("revealing a password", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/auth/sign-up");
  });

  test("toggles between hidden and visible, keeping what was typed", async ({
    page,
  }) => {
    const field = page.getByLabel("Password", { exact: true });
    await field.fill("Correct Horse Battery Staple 7");

    await expect(field).toHaveAttribute("type", "password");

    const toggle = page.getByRole("button", { name: "Show password" }).first();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await toggle.click();

    await expect(field).toHaveAttribute("type", "text");
    // The value survives the type change — a naive implementation remounts
    // the input and loses it.
    await expect(field).toHaveValue("Correct Horse Battery Staple 7");

    const hide = page.getByRole("button", { name: "Hide password" }).first();
    await expect(hide).toHaveAttribute("aria-pressed", "true");
    await hide.click();

    await expect(field).toHaveAttribute("type", "password");
  });

  test("does not submit the form", async ({ page }) => {
    await page.getByLabel("Password", { exact: true }).fill("anything");
    await page.getByRole("button", { name: "Show password" }).first().click();

    // Still on sign-up, and no validation errors were raised — the toggle is
    // `type="button"`, so it never acts as a submit.
    await expect(page).toHaveURL(/\/auth\/sign-up/);
    await expect(page.getByText(/First name is required/)).toHaveCount(0);
  });

  test("each field toggles independently", async ({ page }) => {
    const password = page.getByLabel("Password", { exact: true });
    const confirmation = page.getByLabel("Confirm password");

    await password.fill("Correct Horse Battery Staple 7");
    await confirmation.fill("Correct Horse Battery Staple 7");

    await page.getByRole("button", { name: "Show password" }).first().click();

    await expect(password).toHaveAttribute("type", "text");
    await expect(confirmation).toHaveAttribute("type", "password");
  });

  test("is reachable by keyboard", async ({ page }) => {
    const field = page.getByLabel("Password", { exact: true });
    await field.fill("Correct Horse Battery Staple 7");
    await field.focus();

    // The control immediately after the input, so it is not skipped by
    // anyone navigating without a mouse.
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");

    await expect(field).toHaveAttribute("type", "text");
  });
});
