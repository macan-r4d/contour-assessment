import { describe, expect, it } from "vitest";

import { signUpSchema, updatePasswordSchema } from "@/domain/validation/auth";
import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  MIN_PASSWORD_SCORE,
  PASSWORD_RULES,
  PASSWORD_SCORE_LABELS,
  meetsRequirements,
  passwordSchema,
  unmetRules,
} from "@/domain/validation/password";

const idsOf = (password: string) => unmetRules(password).map((rule) => rule.id);

/**
 * The requirements half of the policy.
 *
 * These mirror `password_requirements: "lower_upper_letters_digits"` and
 * `minimum_password_length` in `supabase/config.jsonc`, which is what GoTrue
 * actually enforces. If this file and that config disagree, the UI promises
 * something the server does not keep — which is the failure this suite exists
 * to catch.
 */
describe("password requirements", () => {
  it("accepts a password that satisfies every rule", () => {
    expect(meetsRequirements("Password123")).toBe(true);
    expect(unmetRules("Password123")).toEqual([]);
  });

  it.each([
    ["too short", "Ab3", ["length"]],
    ["no uppercase", "abcdefghij1", ["uppercase"]],
    ["no lowercase", "ABCDEFGHIJ1", ["lowercase"]],
    ["no digit", "AbcdefghijK", ["digit"]],
    ["nothing at all", "", ["length", "lowercase", "uppercase", "digit"]],
  ])("reports %s", (_label, password, expected) => {
    expect(idsOf(password)).toEqual(expected);
  });

  it("does not require a symbol", () => {
    // Deliberate: NIST advises against composition rules, and mandating
    // symbols mostly produces `Password1!`.
    expect(PASSWORD_RULES.some((rule) => rule.id === "symbol")).toBe(false);
    expect(meetsRequirements("Password123")).toBe(true);
  });

  it("counts length in characters, so a passphrase qualifies", () => {
    expect(meetsRequirements("Correct Horse Battery Staple 7")).toBe(true);
  });

  describe("the schema", () => {
    it("accepts a compliant password", () => {
      expect(passwordSchema.safeParse("Password123").success).toBe(true);
    });

    it("reports one issue per unmet rule", () => {
      const result = passwordSchema.safeParse("abc");

      expect(result.success).toBe(false);
      // length, uppercase and digit are all missing.
      expect(result.error?.issues).toHaveLength(3);
    });

    it("rejects anything past bcrypt's truncation point", () => {
      // Beyond 72 bytes the extra characters are not part of the password at
      // all, so accepting them would be a lie.
      const tooLong = `Aa1${"x".repeat(MAX_PASSWORD_LENGTH)}`;

      expect(passwordSchema.safeParse(tooLong).success).toBe(false);
    });

    it("agrees with MIN_PASSWORD_LENGTH exactly at the boundary", () => {
      const justShort = `Aa1${"x".repeat(MIN_PASSWORD_LENGTH - 4)}`;
      const justLong = `Aa1${"x".repeat(MIN_PASSWORD_LENGTH - 3)}`;

      expect(justShort).toHaveLength(MIN_PASSWORD_LENGTH - 1);
      expect(meetsRequirements(justShort)).toBe(false);
      expect(meetsRequirements(justLong)).toBe(true);
    });
  });
});

describe("strength scoring", () => {
  it("has a label for every score", () => {
    expect(Object.keys(PASSWORD_SCORE_LABELS)).toHaveLength(5);
  });

  it("sets the bar below the maximum", () => {
    // Requiring a perfect 4 mostly makes people reuse the one strong password
    // they already have elsewhere.
    expect(MIN_PASSWORD_SCORE).toBeGreaterThan(2);
    expect(MIN_PASSWORD_SCORE).toBeLessThan(4);
  });
});

describe("the forms that set a password", () => {
  const signUp = (password: string) => ({
    firstName: "Jordan",
    lastName: "Blake",
    email: "jordan@example.test",
    password,
    passwordConfirmation: password,
  });

  it("holds sign-up to the policy", () => {
    expect(signUpSchema.safeParse(signUp("Password123")).success).toBe(true);
    expect(signUpSchema.safeParse(signUp("password")).success).toBe(false);
  });

  /**
   * A rule that applies when you create an account but not when you reset it
   * is not a rule, it is a suggestion with a loophole.
   */
  it("holds password reset to the same policy", () => {
    expect(
      updatePasswordSchema.safeParse({
        password: "password",
        passwordConfirmation: "password",
      }).success,
    ).toBe(false);

    expect(
      updatePasswordSchema.safeParse({
        password: "Password123",
        passwordConfirmation: "Password123",
      }).success,
    ).toBe(true);
  });

  it("still catches a mismatched confirmation", () => {
    expect(
      updatePasswordSchema.safeParse({
        password: "Password123",
        passwordConfirmation: "Password124",
      }).success,
    ).toBe(false);
  });

  it("does not apply the policy to signing in", async () => {
    // The rules may have tightened since an account was made; refusing a
    // correct password for being old would lock a real user out.
    const { loginSchema } = await import("@/domain/validation/auth");

    expect(
      loginSchema.safeParse({ email: "a@b.test", password: "short" }).success,
    ).toBe(true);
  });
});
