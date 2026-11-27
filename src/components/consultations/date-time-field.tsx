"use client";

import type { FieldPath, FieldValues, UseFormReturn } from "react-hook-form";

import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { MAX_BOOKING_HORIZON_DAYS } from "@/domain/validation/consultation";
import { nowAsDateTimeLocalValue } from "@/lib/format-date";

/**
 * The appointment time input, shared by booking and rescheduling so both
 * behave identically.
 *
 * `min` stops the native picker offering past times, which is a convenience,
 * not a control: the value is still validated by the schema in the browser and
 * again by the same schema at the endpoint, because an attribute on an input
 * is trivially removed.
 */
export function DateTimeField<
  TFieldValues extends FieldValues,
  TName extends FieldPath<TFieldValues>,
>({
  form,
  name,
  label = "Date and time",
}: {
  form: UseFormReturn<TFieldValues>;
  name: TName;
  label?: string;
}) {
  return (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Input
              type="datetime-local"
              min={nowAsDateTimeLocalValue()}
              {...field}
            />
          </FormControl>
          <FormDescription>
            In your local timezone, up to {MAX_BOOKING_HORIZON_DAYS} days ahead.
          </FormDescription>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
