"use client";

import {
  CalendarClock,
  History,
  MoreHorizontal,
  Pencil,
  XCircle,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ConsultationResource } from "@/server/resources/consultation-resource";

/**
 * The per-row menu.
 *
 * Every item is gated on `consultation.can.*`, which the API derived from the
 * same policy and lifecycle rules the endpoint will apply. Nothing here
 * re-decides what is allowed — if the menu offers an action, the endpoint
 * accepts it, and if the record moves on in another tab the next refetch
 * removes the option.
 */
export function ConsultationRowActions({
  consultation,
  onEdit,
  onReschedule,
  onCancel,
  onViewHistory,
}: {
  consultation: ConsultationResource;
  onEdit: () => void;
  onReschedule: () => void;
  onCancel: () => void;
  onViewHistory: () => void;
}) {
  const { can } = consultation;
  const hasWriteAction = can.update || can.reschedule || can.cancel;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Manage consultation">
          <MoreHorizontal className="size-4" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {can.update && (
          <DropdownMenuItem onClick={onEdit}>
            <Pencil className="size-4" aria-hidden />
            Edit details
          </DropdownMenuItem>
        )}
        {can.reschedule && (
          <DropdownMenuItem onClick={onReschedule}>
            <CalendarClock className="size-4" aria-hidden />
            Reschedule
          </DropdownMenuItem>
        )}
        {can.cancel && (
          <DropdownMenuItem onClick={onCancel} className="text-destructive">
            <XCircle className="size-4" aria-hidden />
            Cancel
          </DropdownMenuItem>
        )}

        {/* Always available: history is a read, so it survives cancellation —
            which is when someone is most likely to want it. */}
        {hasWriteAction && <DropdownMenuSeparator />}
        <DropdownMenuItem onClick={onViewHistory}>
          <History className="size-4" aria-hidden />
          View history
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
