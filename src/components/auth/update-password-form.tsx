"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";

import { PasswordInput } from "@/components/auth/password-input";
import { PasswordStrengthMeter } from "@/components/auth/password-strength-meter";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  type UpdatePasswordFormValues,
  updatePasswordSchema,
} from "@/domain/validation/auth";
import {
  MIN_PASSWORD_SCORE,
  PASSWORD_SCORE_LABELS,
} from "@/domain/validation/password";
import { createClient } from "@/lib/supabase/client";
import { estimatePasswordStrength } from "@/lib/password-strength";

/**
 * Setting a new password after following a recovery link.
 *
 * Holds to the same policy as sign-up — same schema, same strength gate, same
 * meter. A password rule that applies when you create an account and not when
 * you reset it is not a rule, it is a suggestion with a loophole.
 */
export function UpdatePasswordForm() {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<UpdatePasswordFormValues>({
    resolver: zodResolver(updatePasswordSchema),
    defaultValues: { password: "", passwordConfirmation: "" },
  });

  // `useWatch` rather than `form.watch`: the latter returns a function the
  // React Compiler cannot memoize, so it opts the whole component out of
  // compilation. Same value, subscribed to properly.
  const password = useWatch({ control: form.control, name: "password" });

  const onSubmit = async (values: UpdatePasswordFormValues) => {
    setFormError(null);

    const { score } = await estimatePasswordStrength(values.password);

    if (score < MIN_PASSWORD_SCORE) {
      form.setError("password", {
        type: "manual",
        message: `That password is ${PASSWORD_SCORE_LABELS[score].toLowerCase()}. Choose something harder to guess.`,
      });
      return;
    }

    const { error } = await createClient().auth.updateUser({
      password: values.password,
    });

    if (error) {
      setFormError(error.message);
      return;
    }

    router.push("/");
    router.refresh();
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-2xl">Choose a new password</CardTitle>
        <CardDescription>
          Pick something you don&apos;t use anywhere else.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="flex flex-col gap-5"
            noValidate
          >
            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>New password</FormLabel>
                  <FormControl>
                    <PasswordInput
                      autoComplete="new-password"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                  <PasswordStrengthMeter password={password} />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="passwordConfirmation"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Confirm new password</FormLabel>
                  <FormControl>
                    <PasswordInput
                      autoComplete="new-password"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {formError && (
              <p className="text-sm text-destructive" role="alert">
                {formError}
              </p>
            )}

            <Button
              type="submit"
              className="w-full"
              disabled={form.formState.isSubmitting}
            >
              {form.formState.isSubmitting ? "Saving…" : "Save new password"}
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
