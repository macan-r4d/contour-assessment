import { z } from "zod";

import { passwordSchema } from "@/domain/validation/password";

/**
 * Credential rules.
 *
 * The password requirements live in `./password.ts`, because they are shared
 * with the strength meter and are mirrored by GoTrue's own configuration.
 * This module is about the shape of each form.
 */

export const email = z
  .string({ error: "An email address is required." })
  .trim()
  .min(1, "An email address is required.")
  .email("Enter a valid email address.")
  .max(255, "That email address is too long.");

export const loginSchema = z.object({
  email,
  // Not length-checked on login: the rule may have changed since the account
  // was created, and rejecting a correct password for being short would lock
  // a real user out of their own account.
  password: z.string().min(1, "A password is required."),
});

export const signUpSchema = z
  .object({
    firstName: z
      .string({ error: "First name is required." })
      .trim()
      .min(1, "First name is required.")
      .max(100, "First name may not be longer than 100 characters."),
    lastName: z
      .string({ error: "Last name is required." })
      .trim()
      .min(1, "Last name is required.")
      .max(100, "Last name may not be longer than 100 characters."),
    email,
    password: passwordSchema,
    passwordConfirmation: z.string(),
  })
  .refine((values) => values.password === values.passwordConfirmation, {
    error: "The passwords do not match.",
    // Attached to the field the user has to fix, so the message appears there
    // rather than at the top of the form.
    path: ["passwordConfirmation"],
  });

/** Asking for a recovery link. */
export const forgotPasswordSchema = z.object({ email });

/** Setting a new password after a recovery link. */
export const updatePasswordSchema = z
  .object({
    password: passwordSchema,
    passwordConfirmation: z.string(),
  })
  .refine((values) => values.password === values.passwordConfirmation, {
    error: "The passwords do not match.",
    path: ["passwordConfirmation"],
  });

export type LoginFormValues = z.infer<typeof loginSchema>;
export type SignUpFormValues = z.infer<typeof signUpSchema>;
export type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>;
export type UpdatePasswordFormValues = z.infer<typeof updatePasswordSchema>;
