import { z } from "zod";

/**
 * The password policy.
 *
 * Two different things live here, and the distinction matters:
 *
 * 1. **Requirements** — length and character classes. These are the floor, and
 *    they are enforced by GoTrue itself (`minimum_password_length` and
 *    `password_requirements` in `supabase/config.jsonc`). Sign-up goes from the
 *    browser straight to the auth server, so GoTrue is the only thing in that
 *    path that an attacker cannot skip. The rules below mirror its
 *    configuration exactly; if one changes, the other must.
 *
 * 2. **Strength** — an estimate of how guessable the password actually is,
 *    produced by zxcvbn in the browser (`src/lib/password-strength.ts`). This
 *    is *advisory*: it is trivially bypassed by posting to GoTrue directly, so
 *    it is not a security control. It is there because composition rules are
 *    poor at telling a good password from a bad one, and a real estimate is
 *    good at it.
 *
 * Composition rules are deliberately modest — lower, upper, digit, no symbol
 * mandate. NIST SP 800-63B advises against composition rules precisely because
 * they push people towards `Password1!`, which satisfies every rule and is
 * among the first passwords any attacker tries. Length plus a guessability
 * estimate does the real work; the character classes are only the crude part
 * the server is able to check.
 */

/** Mirrors `auth.minimum_password_length`. */
export const MIN_PASSWORD_LENGTH = 10;

/**
 * bcrypt silently truncates at 72 bytes, so anything beyond that is not
 * actually part of the password. Rejecting it is more honest than accepting a
 * passphrase and quietly ignoring half of it.
 */
export const MAX_PASSWORD_LENGTH = 72;

export type PasswordRule = {
  id: string;
  /** Shown in the checklist, phrased as the thing to do. */
  label: string;
  isSatisfiedBy: (password: string) => boolean;
};

/**
 * Mirrors `password_requirements: "lower_upper_letters_digits"`.
 *
 * Ordered as a person would work through them.
 */
export const PASSWORD_RULES: readonly PasswordRule[] = [
  {
    id: "length",
    label: `At least ${MIN_PASSWORD_LENGTH} characters`,
    isSatisfiedBy: (password) => password.length >= MIN_PASSWORD_LENGTH,
  },
  {
    id: "lowercase",
    label: "A lowercase letter",
    isSatisfiedBy: (password) => /[a-z]/.test(password),
  },
  {
    id: "uppercase",
    label: "An uppercase letter",
    isSatisfiedBy: (password) => /[A-Z]/.test(password),
  },
  {
    id: "digit",
    label: "A number",
    isSatisfiedBy: (password) => /\d/.test(password),
  },
] as const;

export function unmetRules(password: string): PasswordRule[] {
  return PASSWORD_RULES.filter((rule) => !rule.isSatisfiedBy(password));
}

export function meetsRequirements(password: string): boolean {
  return unmetRules(password).length === 0;
}

// ---------------------------------------------------------------------------
// Strength
// ---------------------------------------------------------------------------

/** zxcvbn's scale. */
export type PasswordScore = 0 | 1 | 2 | 3 | 4;

/**
 * The weakest score a new password may have.
 *
 * 3 is zxcvbn's "safely unguessable" — it survives an offline attack at
 * 10^10 guesses. Requiring 4 sounds better and in practice just makes people
 * reuse the one strong password they already have everywhere else.
 */
export const MIN_PASSWORD_SCORE: PasswordScore = 3;

export const PASSWORD_SCORE_LABELS: Record<PasswordScore, string> = {
  0: "Very weak",
  1: "Weak",
  2: "Fair",
  3: "Strong",
  4: "Very strong",
};

// ---------------------------------------------------------------------------
// Schema
// ---------------------------------------------------------------------------

/**
 * The requirements as a schema, for any form that sets a password.
 *
 * Only the requirements — the strength estimate is asynchronous (the estimator
 * is loaded on demand) and Zod's synchronous `safeParse` cannot wait for it, so
 * the forms apply that gate themselves at submit time.
 *
 * One issue per unmet rule, so a caller can see exactly which. The forms show
 * the checklist instead, which says the same thing without making the user
 * fix one rule per submission.
 */
export const passwordSchema = z
  .string({ error: "A password is required." })
  .max(
    MAX_PASSWORD_LENGTH,
    `Your password may not be longer than ${MAX_PASSWORD_LENGTH} characters.`,
  )
  .superRefine((password, ctx) => {
    for (const rule of unmetRules(password)) {
      ctx.addIssue({
        code: "custom",
        message: `Your password needs: ${rule.label.toLowerCase()}.`,
      });
    }
  });
