import { expect, test } from "@playwright/test";

import { STRONG_PASSWORD, emailLinkFor } from "./support/helpers";

/**
 * Sign-up requires confirming the email address.
 *
 * The whole point of the custom template (`supabase/templates/confirmation.html`)
 * is that the link lands on this app's own `/auth/confirm`, which verifies the
 * token server-side and sets the session cookie. The default Supabase template
 * would instead bounce through GoTrue and hand back tokens in a URL fragment,
 * which a cookie-based server-rendered app cannot read — the user would be
 * confirmed but still signed out. This test is what keeps that distinction
 * from silently regressing.
 */
test("a new student must confirm their email, and is signed in by the link", async ({
  page,
  request,
}) => {
  const email = `e2e-signup-${Date.now()}@contour.test`;

  await page.goto("/auth/sign-up");

  await page.getByLabel("First name").fill("Casey");
  await page.getByLabel("Last name").fill("Quinn");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(STRONG_PASSWORD);
  await page.getByLabel("Confirm password").fill(STRONG_PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();

  // No session yet, so they are told to go and look rather than let in.
  await expect(page).toHaveURL(/\/auth\/sign-up-success/);
  await expect(page.getByText(/check your inbox/i)).toBeVisible();

  const link = await emailLinkFor(request, email, "/auth/confirm");

  // The link must be ours, not GoTrue's verify endpoint.
  expect(link).toContain("/auth/confirm?token_hash=");

  await page.goto(link);

  // Verified server-side and signed straight in.
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByRole("button", { name: /sign out/i })).toBeVisible();
  await expect(page.getByText("Casey Quinn")).toBeVisible();

  /*
   * And the page actually works.
   *
   * Everything above is satisfied by the server-rendered HTML alone, which is
   * how an earlier version of this test passed against a dashboard that was
   * completely inert: the confirmation link pointed at a different origin to
   * the one the app was being browsed on, Next's dev server answered 403 to
   * every `/_next/*` request, and React never hydrated. The page looked
   * perfect and responded to nothing.
   *
   * These two assertions need hydration and cannot be faked by SSR — the
   * theme control is disabled until `useSyncExternalStore` reports mounted,
   * and the dialog only exists once a click handler is attached.
   */
  await expect(page.getByRole("button", { name: "Change theme" })).toBeEnabled();

  await page.getByRole("button", { name: "Book a consultation" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("an unconfirmed account cannot sign in", async ({ page, request }) => {
  const email = `e2e-unconfirmed-${Date.now()}@contour.test`;

  await page.goto("/auth/sign-up");
  await page.getByLabel("First name").fill("Unconfirmed");
  await page.getByLabel("Last name").fill("User");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(STRONG_PASSWORD);
  await page.getByLabel("Confirm password").fill(STRONG_PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/auth\/sign-up-success/);

  // Without clicking the link, the account is not usable.
  await page.goto("/auth/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(STRONG_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page).toHaveURL(/\/auth\/login/);

  // Make sure the email really was waiting — i.e. this failed for the right
  // reason, not because sign-up itself broke.
  expect(await emailLinkFor(request, email, "/auth/confirm")).toContain("/auth/confirm");
});
