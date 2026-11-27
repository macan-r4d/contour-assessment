import { expect, test } from "@playwright/test";

import { STRONG_PASSWORD, emailLinkFor } from "./support/helpers";

const NEW_PASSWORD = "Entirely Different Passphrase 42";

/**
 * Password reset, end to end.
 *
 * Uses an account of its own rather than a seeded one: the specs share a
 * database, and changing a seeded user's password would break every spec that
 * signs in as them afterwards.
 *
 * This flow was broken until a test was written for it. The recovery email
 * used Supabase's default template, which returns the session in a URL
 * fragment — so the user arrived at "choose a new password" with no session
 * and the form could not work. The same defect as sign-up confirmation, in
 * the one auth flow nobody had clicked through.
 */
test("a user who forgot their password can set a new one from the emailed link", async ({
  page,
  request,
}) => {
  const email = `e2e-reset-${Date.now()}@contour.test`;

  // An account to reset: sign up and confirm.
  await page.goto("/auth/sign-up");
  await page.getByLabel("First name").fill("Robin");
  await page.getByLabel("Last name").fill("Hale");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(STRONG_PASSWORD);
  await page.getByLabel("Confirm password").fill(STRONG_PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/auth\/sign-up-success/);

  await page.goto(await emailLinkFor(request, email, "type=email"));
  await expect(page).toHaveURL(/\/dashboard/);
  await page.getByRole("button", { name: /sign out/i }).click();
  await expect(page).toHaveURL(/\/auth\/login/);

  // Ask for a reset.
  await page.getByRole("link", { name: "Forgot your password?" }).click();
  // Both pages have an "Email" field; wait for the right one before typing.
  await expect(page).toHaveURL(/\/auth\/forgot-password/);
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText("Check your inbox")).toBeVisible();

  // The link is ours, and lands on the form with a session.
  const link = await emailLinkFor(request, email, "type=recovery");
  expect(link).toContain("/auth/confirm?token_hash=");

  await page.goto(link);
  await expect(page).toHaveURL(/\/auth\/update-password/);

  // The reset form is held to the same policy as sign-up.
  await page.getByLabel("New password", { exact: true }).fill("Password12");
  await page.getByLabel("Confirm new password").fill("Password12");
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page.getByText(/harder to guess/i)).toBeVisible();

  await page.getByLabel("New password", { exact: true }).fill(NEW_PASSWORD);
  await page.getByLabel("Confirm new password").fill(NEW_PASSWORD);
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page).toHaveURL(/\/dashboard/);

  // And the new password is the one that works.
  await page.getByRole("button", { name: /sign out/i }).click();
  await expect(page).toHaveURL(/\/auth\/login/);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(NEW_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
});

test("asking for a reset does not reveal whether an account exists", async ({
  page,
}) => {
  await page.goto("/auth/forgot-password");
  await page.getByLabel("Email").fill(`nobody-${Date.now()}@contour.test`);
  await page.getByRole("button", { name: "Send reset link" }).click();

  // Identical to the response for a real account.
  await expect(page.getByText("Check your inbox")).toBeVisible();
});
