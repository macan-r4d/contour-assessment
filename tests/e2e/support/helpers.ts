import { type APIRequestContext, type Page, expect } from "@playwright/test";

export const SEED = {
  student: { email: "student@contour.test", name: "Jordan Blake" },
  otherStudent: { email: "student2@contour.test", name: "Priya Nair" },
  admin: { email: "admin@contour.test", name: "Avery Admin" },
} as const;

/**
 * The seed accounts' shared local-development password.
 *
 * Only good for *signing in*. Seeded users are inserted straight into
 * `auth.users`, so they never passed through the sign-up form and were never
 * scored. Creating an account with this would be refused — see below.
 */
export const PASSWORD = "Password123!";

/**
 * A password good enough to actually register with.
 *
 * Satisfies the character requirements *and* clears the strength gate, which
 * `Password123!` does not: it matches a well-known pattern, so zxcvbn rates it
 * guessable however many character classes it contains. That is the whole
 * reason the estimate exists alongside the rules, and it is why signing up and
 * signing in need different fixtures here.
 */
export const STRONG_PASSWORD = "Correct Horse Battery Staple 7";

export async function signIn(page: Page, email: string): Promise<void> {
  await page.goto("/auth/login");

  await page.getByLabel("Email").fill(email);
  // Exact, because the reveal toggle's accessible name ("Show password")
  // also contains "Password" and a substring match would hit both.
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page.getByRole("button", { name: /sign out/i })).toBeVisible();
}

/** A reason long enough to clear the ten-character minimum. */
export function uniqueReason(label: string): string {
  return `${label} — automated check ${Date.now()}`;
}

/** A `datetime-local` value a given number of days ahead. */
export function daysAhead(days: number): string {
  const date = new Date(Date.now() + days * 86_400_000);
  const pad = (value: number) => String(value).padStart(2, "0");

  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}

/** The table row showing a given reason. */
export function rowFor(page: Page, reason: string) {
  return page.getByRole("row").filter({ hasText: reason });
}

/**
 * Toggle a consultation's completion and wait for the server to confirm it.
 *
 * Two things make this more than a click.
 *
 * `click()` with a retrying assertion, rather than Playwright's `check()`:
 * `check()` re-reads the control's state synchronously after clicking, which
 * is too early for a React-controlled checkbox — it reports "clicking the
 * checkbox did not change its state" for a checkbox that changes state twenty
 * milliseconds later.
 *
 * And it waits for the response, not just the UI. The checkbox is optimistic,
 * so the box ticks before the request is sent: an assertion on the tick alone
 * passes, the test ends, and closing the browser context aborts the PUT that
 * was still in flight. The test goes green while the database never changed —
 * which is exactly what happened here, and was only caught because a later
 * assertion on the audit trail found no record of it. With an optimistic UI,
 * a passing UI assertion is not evidence that anything was written.
 *
 * Safe to call when already in the desired state, mirroring the endpoint:
 * `PUT .../completion` takes the state to apply rather than toggling, so a
 * repeated request is harmless.
 */
export async function setCompletion(
  page: Page,
  reason: string,
  complete: boolean,
): Promise<void> {
  const checkbox = rowFor(page, reason).getByRole("checkbox");

  if ((await checkbox.getAttribute("aria-checked")) === String(complete)) {
    return;
  }

  const confirmed = page.waitForResponse(
    (response) =>
      /\/api\/v1\/consultations\/[^/]+\/completion$/.test(response.url()) &&
      response.request().method() === "PUT",
  );

  await checkbox.click();

  expect((await confirmed).status()).toBe(200);
  await expect(checkbox).toHaveAttribute("aria-checked", String(complete));
}

export async function bookConsultation(
  page: Page,
  reason: string,
  when = daysAhead(10),
): Promise<void> {
  await page.getByRole("button", { name: "Book a consultation" }).click();

  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Reason for consultation").fill(reason);
  await dialog.getByLabel("Date and time").fill(when);
  await dialog.getByRole("button", { name: "Book consultation" }).click();

  await expect(dialog).toBeHidden();
  await expect(rowFor(page, reason)).toBeVisible();
}

/**
 * Mailpit catches every email the local stack sends.
 *
 * Overridable so the suite can be pointed at a stack on other ports.
 */
const MAILPIT = process.env.E2E_MAILPIT_URL ?? "http://127.0.0.1:54324";

type MailpitMessage = { ID: string; To: { Address: string }[] };

/**
 * Wait for an email to an address and pull the link out of it.
 *
 * Polled rather than waited on with a fixed delay: delivery is usually
 * instant, but a fixed sleep is either flaky or slow, and this is neither.
 * `containing` picks between several emails to the same person — a
 * confirmation and a later password reset, say.
 */
export async function emailLinkFor(
  request: APIRequestContext,
  email: string,
  containing: string,
): Promise<string> {
  const deadline = Date.now() + 15_000;

  while (Date.now() < deadline) {
    const inbox = await request.get(`${MAILPIT}/api/v1/messages`);
    const { messages = [] } = (await inbox.json()) as {
      messages?: MailpitMessage[];
    };

    for (const message of messages) {
      if (!message.To?.some((recipient) => recipient.Address === email)) {
        continue;
      }

      const detail = await request.get(`${MAILPIT}/api/v1/message/${message.ID}`);
      const { HTML = "", Text = "" } = (await detail.json()) as {
        HTML?: string;
        Text?: string;
      };

      const link = [...(HTML || Text).matchAll(/https?:\/\/[^\s"'<>]+/g)]
        .map((match) => match[0].replace(/&amp;/g, "&"))
        .find((candidate) => candidate.includes(containing));

      if (link) {
        return link;
      }
    }

    await new Promise((resolve) => setTimeout(resolve, 400));
  }

  throw new Error(`No email containing "${containing}" arrived for ${email}`);
}
