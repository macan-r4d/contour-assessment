"use client";

import { Check, X } from "lucide-react";
import { useEffect, useState } from "react";

import {
  MIN_PASSWORD_SCORE,
  PASSWORD_RULES,
  PASSWORD_SCORE_LABELS,
} from "@/domain/validation/password";
import {
  type PasswordStrength,
  estimatePasswordStrength,
} from "@/lib/password-strength";
import { cn } from "@/lib/utils";

/** Four segments, filled up to the score. Score 0 and 1 both show one. */
const SEGMENTS = 4;

const BAR_COLOURS = [
  "bg-destructive",
  "bg-destructive",
  "bg-yellow-500",
  "bg-emerald-500",
  "bg-emerald-500",
] as const;

/**
 * Live feedback while someone chooses a password.
 *
 * Two separate signals, because they answer different questions:
 *
 * - The **checklist** is what the server will accept. Every item maps to a
 *   rule GoTrue itself enforces, so a tick here means the sign-up will not be
 *   rejected for that reason.
 * - The **bar** is how guessable the password actually is. A password can
 *   satisfy every rule and still be terrible — `Password12` ticks all four
 *   boxes and is among the first an attacker would try. That is the gap the
 *   estimate closes.
 *
 * Deliberately not hidden until blur or submit: the point of a strength meter
 * is to influence the password while it is still being chosen.
 */
export function PasswordStrengthMeter({
  password,
  userInputs = [],
}: {
  password: string;
  /** Name and email, so a password derived from them scores badly. */
  userInputs?: string[];
}) {
  const [strength, setStrength] = useState<PasswordStrength | null>(null);

  // Joined, because a fresh array each render would restart the effect every
  // keystroke in any other field.
  const inputsKey = userInputs.join("\u0000");

  useEffect(() => {
    let cancelled = false;

    // Debounced: the estimator is loaded on first use and the scoring itself
    // walks dictionaries, so it is not worth doing on every keystroke.
    const timer = setTimeout(() => {
      if (!password) {
        setStrength(null);
        return;
      }

      estimatePasswordStrength(password, inputsKey.split("\u0000"))
        .then((result) => {
          if (!cancelled) {
            setStrength(result);
          }
        })
        .catch(() => {
          // The estimate is a nicety. If the chunk fails to load, the
          // checklist and the server-side rules still do their job.
          if (!cancelled) {
            setStrength(null);
          }
        });
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [password, inputsKey]);

  if (!password) {
    return null;
  }

  const score = strength?.score ?? 0;
  const isStrongEnough = score >= MIN_PASSWORD_SCORE;

  return (
    <div className="flex flex-col gap-2" aria-live="polite">
      <div className="flex items-center gap-2">
        <div className="flex h-1.5 flex-1 gap-1" aria-hidden>
          {Array.from({ length: SEGMENTS }, (_, index) => (
            <div
              key={index}
              className={cn(
                "h-full flex-1 rounded-full transition-colors",
                strength && index <= Math.max(score - 1, 0)
                  ? BAR_COLOURS[score]
                  : "bg-muted",
              )}
            />
          ))}
        </div>

        {strength && (
          <span
            className={cn(
              "w-24 text-right text-xs font-medium",
              isStrongEnough ? "text-emerald-600" : "text-muted-foreground",
            )}
          >
            {PASSWORD_SCORE_LABELS[score]}
          </span>
        )}
      </div>

      {/* zxcvbn's own criticism — far more specific than anything we could
          write, e.g. "This is similar to a commonly used password". */}
      {strength?.warning && (
        <p className="text-xs text-muted-foreground">{strength.warning}</p>
      )}
      {!strength?.warning && strength?.suggestions[0] && (
        <p className="text-xs text-muted-foreground">
          {strength.suggestions[0]}
        </p>
      )}

      <ul className="grid gap-1 sm:grid-cols-2">
        {PASSWORD_RULES.map((rule) => {
          const met = rule.isSatisfiedBy(password);

          return (
            <li
              key={rule.id}
              data-testid={`password-rule-${rule.id}`}
              data-met={met}
              className={cn(
                "flex items-center gap-1.5 text-xs",
                met ? "text-emerald-600" : "text-muted-foreground",
              )}
            >
              {met ? (
                <Check className="size-3 shrink-0" aria-hidden />
              ) : (
                <X className="size-3 shrink-0" aria-hidden />
              )}
              <span className="sr-only">{met ? "Met:" : "Not met:"}</span>
              {rule.label}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
