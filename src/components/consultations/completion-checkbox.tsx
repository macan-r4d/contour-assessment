"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { useSetConsultationCompletion } from "@/lib/api/hooks/use-consultations";
import type { ConsultationResource } from "@/server/resources/consultation-resource";

/**
 * Mark a consultation complete, or put it back.
 *
 * The checkbox sends the state it wants (`isComplete: true | false`) rather
 * than a toggle, so two quick clicks cannot leave the row in whichever state
 * happened to arrive last. It is disabled when neither transition is available
 * — a cancelled consultation — using the abilities the API published.
 */
export function CompletionCheckbox({
  consultation,
}: {
  consultation: ConsultationResource;
}) {
  const setCompletion = useSetConsultationCompletion();

  const canChange = consultation.isComplete
    ? consultation.can.uncomplete
    : consultation.can.complete;

  return (
    <Checkbox
      checked={consultation.isComplete}
      disabled={!canChange || setCompletion.isPending}
      onCheckedChange={(checked) =>
        setCompletion.mutate({
          id: consultation.id,
          isComplete: checked === true,
        })
      }
      aria-label={
        consultation.isComplete
          ? "Mark as incomplete"
          : "Mark as complete"
      }
    />
  );
}
