"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";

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
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/auth/password-input";
import { PasswordStrengthMeter } from "@/components/auth/password-strength-meter";
import { type SignUpFormValues, signUpSchema } from "@/domain/validation/auth";
import {
  MIN_PASSWORD_SCORE,
  PASSWORD_SCORE_LABELS,
} from "@/domain/validation/password";
import { estimatePasswordStrength } from "@/lib/password-strength";
import { createClient } from "@/lib/supabase/client";

/**
 * Sign-up.
 *
 * The name goes into the user's metadata, which the `on_auth_user_created`
 * trigger copies into `profiles`. Note what is *not* sent: a role. Metadata is
 * whatever the browser chose to put there, so a role read from it would let
 * anyone sign up as an admin. Every new account is a student, and promotion is
 * a privileged operation run with the service-role key.
 */
export function SignUpForm() {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<SignUpFormValues>({
    resolver: zodResolver(signUpSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      email: "",
      password: "",
      passwordConfirmation: "",
    },
  });

  /*
   * Watched so the meter re-scores as it is typed, and so a password built
   * out of the person's own name or email is penalised.
   *
   * `useWatch` rather than `form.watch`: the latter returns a function the
   * React Compiler cannot memoize, so it opts the whole component out of
   * compilation. Same values, subscribed to properly.
   */
  const [password, firstName, lastName, emailValue] = useWatch({
    control: form.control,
    name: ["password", "firstName", "lastName", "email"],
  });

  const onSubmit = async (values: SignUpFormValues) => {
    setFormError(null);

    /*
     * The strength gate.
     *
     * Applied here rather than in the schema because the estimator is loaded
     * on demand and Zod's synchronous parse cannot await it. Re-scored at
     * submit rather than read off the meter's state, so a fast typist who
     * submits inside the debounce window is still checked.
     *
     * This is a UX guard, not a security control — sign-up goes from the
     * browser straight to GoTrue, so the enforced floor is the configured
     * password requirements. It exists to stop people choosing `Password12`,
     * which satisfies every rule GoTrue can check.
     */
    const { score } = await estimatePasswordStrength(values.password, [
      values.firstName,
      values.lastName,
      values.email,
    ]);

    if (score < MIN_PASSWORD_SCORE) {
      form.setError("password", {
        type: "manual",
        message: `That password is ${PASSWORD_SCORE_LABELS[score].toLowerCase()}. Choose something harder to guess.`,
      });
      return;
    }

    const { data, error } = await createClient().auth.signUp({
      email: values.email,
      password: values.password,
      options: {
        data: {
          first_name: values.firstName,
          last_name: values.lastName,
        },
        emailRedirectTo: `${window.location.origin}/auth/confirm`,
      },
    });

    if (error) {
      setFormError(error.message);
      return;
    }

    // With email confirmation off (the local default) sign-up returns a
    // session and the user is already in. With it on, there is no session
    // until they click the link, so they are told to go and look.
    if (data.session) {
      router.push("/");
      router.refresh();
      return;
    }

    router.push("/auth/sign-up-success");
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-2xl">Create an account</CardTitle>
        <CardDescription>
          Sign up to book and manage your consultations.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="flex flex-col gap-5"
            noValidate
          >
            <div className="grid gap-5 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="firstName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>First name</FormLabel>
                    <FormControl>
                      <Input autoComplete="given-name" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="lastName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Last name</FormLabel>
                    <FormControl>
                      <Input autoComplete="family-name" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Email</FormLabel>
                  <FormControl>
                    <Input
                      type="email"
                      autoComplete="email"
                      placeholder="you@example.com"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Password</FormLabel>
                  <FormControl>
                    <PasswordInput
                      autoComplete="new-password"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                  <PasswordStrengthMeter
                    password={password}
                    userInputs={[firstName, lastName, emailValue]}
                  />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="passwordConfirmation"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Confirm password</FormLabel>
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
              {form.formState.isSubmitting
                ? "Creating your account…"
                : "Create account"}
            </Button>

            <p className="text-center text-sm text-muted-foreground">
              Already have an account?{" "}
              <Link href="/auth/login" className="underline underline-offset-4">
                Sign in
              </Link>
            </p>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
