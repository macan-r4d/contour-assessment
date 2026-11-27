"use client";

import type {
  FieldValues,
  Path,
  UseFormReturn,
} from "react-hook-form";

import { ApiError } from "./client";

/**
 * Push a 422 back onto the form that caused it.
 *
 * The API reports field errors keyed by field name, and the form's fields are
 * named the same, so the mapping is direct — which is the whole reason the
 * envelope carries a pointer per error instead of one flattened message. Any
 * error naming a field the form does not have falls back to the root, so it is
 * still shown rather than swallowed.
 *
 * Returns true when the error was a field-level one and has been handled.
 */
export function applyApiErrors<TFieldValues extends FieldValues>(
  error: unknown,
  form: UseFormReturn<TFieldValues>,
): boolean {
  if (!(error instanceof ApiError)) {
    return false;
  }

  const entries = Object.entries(error.fieldErrors);

  if (entries.length === 0) {
    return false;
  }

  const known = new Set(Object.keys(form.getValues()));

  for (const [field, messages] of entries) {
    const [message] = messages;

    if (known.has(field)) {
      form.setError(field as Path<TFieldValues>, { type: "server", message });
    } else {
      form.setError("root", { type: "server", message });
    }
  }

  return true;
}
