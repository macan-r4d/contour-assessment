"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
  type UpdateConsultationFormValues,
  updateConsultationSchema,
} from "@/domain/validation/consultation";
import { applyApiErrors } from "@/lib/api/form-errors";
import { useUpdateConsultation } from "@/lib/api/hooks/use-consultations";
import type { ConsultationResource } from "@/server/resources/consultation-resource";

/**
 * Editing the details — not the time. Rescheduling has its own dialog and its
 * own endpoint, which is what keeps "I fixed a typo" and "I moved my
 * appointment" from being the same request.
 */
export function EditConsultationDialog({
  consultation,
  onOpenChange,
}: {
  consultation: ConsultationResource | null;
  onOpenChange: (open: boolean) => void;
}) {
  const update = useUpdateConsultation();

  const form = useForm<UpdateConsultationFormValues>({
    resolver: zodResolver(updateConsultationSchema),
    defaultValues: {
      firstName: consultation?.firstName ?? "",
      lastName: consultation?.lastName ?? "",
      reason: consultation?.reason ?? "",
    },
  });

  if (!consultation) {
    return null;
  }

  const onSubmit = async (values: UpdateConsultationFormValues) => {
    try {
      await update.mutateAsync({ id: consultation.id, input: values });
      onOpenChange(false);
    } catch (error) {
      applyApiErrors(error, form);
    }
  };

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit consultation</DialogTitle>
          <DialogDescription>
            Update who the consultation is for and why.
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
                    <Textarea rows={4} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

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
                Cancel
              </Button>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Saving…" : "Save changes"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
