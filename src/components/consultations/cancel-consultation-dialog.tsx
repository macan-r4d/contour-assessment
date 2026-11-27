"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useCancelConsultation } from "@/lib/api/hooks/use-consultations";
import { formatDateTime } from "@/lib/format-date";
import type { ConsultationResource } from "@/server/resources/consultation-resource";

/**
 * Cancelling is irreversible — the lifecycle has no transition out of
 * `cancelled` — so it is confirmed first, and the copy says what will actually
 * happen: the record stays, it just stops being an appointment.
 */
export function CancelConsultationDialog({
  consultation,
  onOpenChange,
}: {
  consultation: ConsultationResource | null;
  onOpenChange: (open: boolean) => void;
}) {
  const cancel = useCancelConsultation();

  if (!consultation) {
    return null;
  }

  const onConfirm = async () => {
    try {
      await cancel.mutateAsync(consultation.id);
    } finally {
      onOpenChange(false);
    }
  };

  return (
    <AlertDialog open onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Cancel this consultation?</AlertDialogTitle>
          <AlertDialogDescription>
            Your consultation on {formatDateTime(consultation.scheduledAt)} will
            be cancelled. It stays in your history, but it cannot be reinstated
            — you would need to book a new one.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            disabled={cancel.isPending}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {cancel.isPending ? "Cancelling…" : "Cancel consultation"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
