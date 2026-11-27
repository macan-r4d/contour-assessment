"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { DateTimeField } from "@/components/consultations/date-time-field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  type BookConsultationFormValues,
  bookConsultationFormSchema,
} from "@/domain/validation/consultation";
import { applyApiErrors } from "@/lib/api/form-errors";
import { useBookConsultation } from "@/lib/api/hooks/use-consultations";

/**
 * The booking form.
 *
 * It resolves against `bookConsultationFormSchema`, which shares every field
 * rule with the schema `POST /api/v1/consultations` enforces — so the message
 * a student sees for a too-short reason is the message the API would have
 * given. A 422 that arrives anyway (a rule the client could not evaluate, or a
 * stale tab) is mapped back onto the offending field by `applyApiErrors`.
 */
export function BookConsultationDialog({
  defaultFirstName,
  defaultLastName,
}: {
  defaultFirstName: string;
  defaultLastName: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const book = useBookConsultation();

  const form = useForm<BookConsultationFormValues>({
    resolver: zodResolver(bookConsultationFormSchema),
    defaultValues: {
      // Prefilled from the profile because booking for yourself is the common
      // case, but still editable: the brief captures the name per booking.
      firstName: defaultFirstName,
      lastName: defaultLastName,
      reason: "",
      scheduledAt: "",
    },
  });

  const onSubmit = async (values: BookConsultationFormValues) => {
    try {
      await book.mutateAsync({
        ...values,
        // The only place a wall-clock time becomes an instant: here, in the
        // student's own browser, where their timezone is.
        scheduledAt: new Date(values.scheduledAt).toISOString(),
      });

      form.reset();
      setIsOpen(false);
    } catch (error) {
      applyApiErrors(error, form);
    }
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        setIsOpen(open);

        // Clear a half-finished booking rather than leaving its errors to
        // greet whoever opens the dialog next.
        if (!open) {
          form.reset();
        }
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <Plus className="size-4" aria-hidden />
          Book a consultation
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Book a consultation</DialogTitle>
          <DialogDescription>
            Tell us who the consultation is for, why, and when suits you.
          </DialogDescription>
        </DialogHeader>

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
                      <Input {...field} />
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
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="reason"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Reason for consultation</FormLabel>
                  <FormControl>
                    <Textarea
                      rows={4}
                      placeholder="What would you like to discuss?"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <DateTimeField form={form} name="scheduledAt" />

            {form.formState.errors.root && (
              <p className="text-sm text-destructive" role="alert">
                {form.formState.errors.root.message}
              </p>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Booking…" : "Book consultation"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
