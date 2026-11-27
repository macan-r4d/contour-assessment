"use client";

import {
  CalendarClock,
  CheckCircle2,
  CirclePlus,
  Pencil,
  RotateCcw,
  XCircle,
} from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import {
  CONSULTATION_EVENT_LABELS,
  ConsultationEvent,
} from "@/domain/enums/consultation-event";
import { useConsultationEvents } from "@/lib/api/hooks/use-consultations";
import { formatDateTime } from "@/lib/format-date";
import type { ConsultationEventResource } from "@/server/resources/consultation-event-resource";

const ICONS: Record<ConsultationEvent, typeof CalendarClock> = {
  [ConsultationEvent.Booked]: CirclePlus,
  [ConsultationEvent.DetailsUpdated]: Pencil,
  [ConsultationEvent.Rescheduled]: CalendarClock,
  [ConsultationEvent.Completed]: CheckCircle2,
  [ConsultationEvent.Reopened]: RotateCcw,
  [ConsultationEvent.Cancelled]: XCircle,
};

/**
 * Describe an event from the `data` the trigger recorded.
 *
 * Only the reschedule carries detail worth a sentence; the rest are fully
 * described by their label. Written defensively because `data` is `jsonb` —
 * the shape is the database's to decide, so it is read rather than assumed.
 */
function detailFor(event: ConsultationEventResource): string | null {
  if (event.event !== ConsultationEvent.Rescheduled) {
    return null;
  }

  const { from, to } = event.data as { from?: string; to?: string };

  if (!from || !to) {
    return null;
  }

  return `${formatDateTime(from)} → ${formatDateTime(to)}`;
}

export function ConsultationHistoryDialog({
  consultationId,
  onOpenChange,
}: {
  consultationId: string | null;
  onOpenChange: (open: boolean) => void;
}) {
  const { data: events, isPending, isError } = useConsultationEvents(
    consultationId,
  );

  if (!consultationId) {
    return null;
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>History</DialogTitle>
          <DialogDescription>
            Everything that has happened to this consultation, oldest first.
          </DialogDescription>
        </DialogHeader>

        {isPending ? (
          <div className="space-y-3 py-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : isError ? (
          <p className="py-2 text-sm text-destructive" role="alert">
            The history could not be loaded.
          </p>
        ) : events.length === 0 ? (
          <p className="py-2 text-sm text-muted-foreground">
            No history recorded.
          </p>
        ) : (
          <ol className="flex flex-col gap-4 py-2">
            {events.map((event) => {
              const Icon = ICONS[event.event];
              const detail = detailFor(event);

              return (
                <li key={event.id} className="flex gap-3">
                  <Icon
                    className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                    aria-hidden
                  />
                  <div className="flex flex-col gap-0.5">
                    <p className="text-sm font-medium">
                      {CONSULTATION_EVENT_LABELS[event.event]}
                    </p>
                    {detail && (
                      <p className="text-sm text-muted-foreground">{detail}</p>
                    )}
                    <p className="text-xs text-muted-foreground">
                      {formatDateTime(event.createdAt)}
                      {" · "}
                      {/* Null for anything done without a signed-in user —
                          the seed, or an operator using the service-role key.
                          Said plainly rather than guessed at. */}
                      {event.actor ? event.actor.fullName : "System"}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </DialogContent>
    </Dialog>
  );
}
