"use client";

import { zodResolver } from "@hookform/resolvers/zod";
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
} from "@/components/ui/dialog";
import { Form } from "@/components/ui/form";
import {
  type RescheduleConsultationFormValues,
  rescheduleConsultationFormSchema,
} from "@/domain/validation/consultation";
import { applyApiErrors } from "@/lib/api/form-errors";
import { useRescheduleConsultation } from "@/lib/api/hooks/use-consultations";
import { formatDateTime, toDateTimeLocalValue } from "@/lib/format-date";
import type { ConsultationResource } from "@/server/resources/consultation-resource";

/**
 * Controlled by the row that opened it, with the consultation passed in — so
 * the dialog holds no copy of the record and cannot show a stale one after the
 * list refetches.
 */
export function RescheduleConsultationDialog({
  consultation,
  onOpenChange,
}: {
  consultation: ConsultationResource | null;
  onOpenChange: (open: boolean) => void;
}) {
  const reschedule = useRescheduleConsultation();

  const form = useForm<RescheduleConsultationFormValues>({
    resolver: zodResolver(rescheduleConsultationFormSchema),
    // Remounted per consultation by the `key` below, so the default is read
    // once from the record being edited rather than needing a reset effect.
    defaultValues: {
      scheduledAt: consultation
        ? toDateTimeLocalValue(consultation.scheduledAt)
        : "",
    },
  });

  if (!consultation) {
    return null;
  }

  const onSubmit = async (values: RescheduleConsultationFormValues) => {
    try {
      await reschedule.mutateAsync({
        id: consultation.id,
        input: { scheduledAt: new Date(values.scheduledAt).toISOString() },
      });

      onOpenChange(false);
    } catch (error) {
      applyApiErrors(error, form);
    }
  };

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Reschedule consultation</DialogTitle>
          <DialogDescription>
            Currently {formatDateTime(consultation.scheduledAt)}. Choose a new
            time.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="flex flex-col gap-5"
            noValidate
          >
            <DateTimeField form={form} name="scheduledAt" label="New time" />

            {form.formState.errors.root && (
              <p className="text-sm text-destructive" role="alert">
                {form.formState.errors.root.message}
              </p>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                Keep current time
              </Button>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Rescheduling…" : "Reschedule"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
