"use client";

import { Eye, EyeOff } from "lucide-react";
import * as React from "react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * A password field that can be revealed.
 *
 * Typing a password you cannot see, twice, with a strength meter judging you,
 * is a reliable way to make people pick something short. Letting them check
 * what they typed is one of the few UX changes that makes passwords *better*
 * rather than worse.
 *
 * Details that matter:
 *
 * - `type="button"`, so hitting it never submits the form it sits in.
 * - It stays in the tab order. Putting `tabIndex={-1}` on it is a common
 *   shortcut to keep the form flow quick, and it makes the control
 *   unreachable for anyone navigating by keyboard — the people most likely to
 *   want it.
 * - `aria-pressed` communicates the toggle state, and the label changes with
 *   it, so a screen reader announces "Show password" / "Hide password" rather
 *   than an unlabelled icon.
 * - Visibility is component state and resets on unmount. Nothing is persisted:
 *   a revealed password is a shoulder-surfing risk, so it should never
 *   survive a navigation.
 *
 * Forwards its ref, because React Hook Form needs it to focus the field when
 * validation fails.
 */
export const PasswordInput = React.forwardRef<
  HTMLInputElement,
  Omit<React.ComponentProps<"input">, "type">
>(({ className, ...props }, ref) => {
  const [isVisible, setIsVisible] = React.useState(false);

  return (
    <div className="relative">
      <Input
        {...props}
        ref={ref}
        type={isVisible ? "text" : "password"}
        // Room for the button, so a long password never runs underneath it.
        className={cn("pr-10", className)}
      />

      <button
        type="button"
        onClick={() => setIsVisible((visible) => !visible)}
        aria-label={isVisible ? "Hide password" : "Show password"}
        aria-pressed={isVisible}
        disabled={props.disabled}
        className={cn(
          "absolute inset-y-0 right-0 flex items-center rounded-md px-3",
          "text-muted-foreground transition-colors hover:text-foreground",
          "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
          "disabled:cursor-not-allowed disabled:opacity-50",
        )}
      >
        {isVisible ? (
          <EyeOff className="size-4" aria-hidden />
        ) : (
          <Eye className="size-4" aria-hidden />
        )}
      </button>
    </div>
  );
});

PasswordInput.displayName = "PasswordInput";
