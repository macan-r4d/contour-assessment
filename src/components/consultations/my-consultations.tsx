"use client";

import { CalendarX2 } from "lucide-react";
import { useState } from "react";

import { BookConsultationDialog } from "@/components/consultations/book-consultation-dialog";
import { CancelConsultationDialog } from "@/components/consultations/cancel-consultation-dialog";
import { CompletionCheckbox } from "@/components/consultations/completion-checkbox";
import { ConsultationRowActions } from "@/components/consultations/consultation-row-actions";
import { ConsultationHistoryDialog } from "@/components/consultations/consultation-history-dialog";
import { ConsultationStatusBadge } from "@/components/consultations/consultation-status-badge";
import { EditConsultationDialog } from "@/components/consultations/edit-consultation-dialog";
import { RescheduleConsultationDialog } from "@/components/consultations/reschedule-consultation-dialog";
import { StatusFilter } from "@/components/consultations/status-filter";
import { PaginationControls } from "@/components/pagination-controls";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { ConsultationStatus } from "@/domain/enums/consultation-status";
import { useMyConsultations } from "@/lib/api/hooks/use-consultations";
import { formatDateTime, formatRelative } from "@/lib/format-date";
import type { ConsultationResource } from "@/server/resources/consultation-resource";

type ActiveDialog = "edit" | "reschedule" | "cancel" | "history";

/**
 * The student dashboard.
 *
 * One component owns the list's state — filter, page, and which dialog is open
 * over which record — and the dialogs are rendered from it rather than one per
 * row. A dialog per row would mount a form for every consultation on the page
 * and keep stale copies of records the list has since refetched.
 */
export function MyConsultations({
  firstName,
  lastName,
}: {
  firstName: string;
  lastName: string;
}) {
  const [status, setStatus] = useState<ConsultationStatus | undefined>();
  const [page, setPage] = useState(1);
  const [active, setActive] = useState<{
    dialog: ActiveDialog;
    consultation: ConsultationResource;
  } | null>(null);

  const { data, isPending, isError, error } = useMyConsultations({
    status,
    page,
  });

  const consultations = data?.consultations ?? [];

  const open = (dialog: ActiveDialog) => (consultation: ConsultationResource) =>
    setActive({ dialog, consultation });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            My consultations
          </h1>
          <p className="text-sm text-muted-foreground">
            Book a consultation, mark it complete, or manage one you have
            already booked.
          </p>
        </div>

        <BookConsultationDialog
          defaultFirstName={firstName}
          defaultLastName={lastName}
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <StatusFilter
          value={status}
          onChange={(next) => {
            setStatus(next);
            // A filter change makes the old page number meaningless.
            setPage(1);
          }}
        />
      </div>

      <Card>
        <CardContent className="p-0">
          {isPending ? (
            <div className="space-y-3 p-6">
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-2/3" />
            </div>
          ) : isError ? (
            <p className="p-6 text-sm text-destructive" role="alert">
              {error instanceof Error
                ? error.message
                : "Your consultations could not be loaded."}
            </p>
          ) : consultations.length === 0 ? (
            <div className="flex flex-col items-center gap-2 p-12 text-center">
              <CalendarX2
                className="size-8 text-muted-foreground"
                aria-hidden
              />
              <p className="font-medium">No consultations to show</p>
              <p className="text-sm text-muted-foreground">
                {status
                  ? "Try a different status filter."
                  : "Book your first consultation to get started."}
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12">Done</TableHead>
                  <TableHead>When</TableHead>
                  <TableHead className="hidden sm:table-cell">For</TableHead>
                  <TableHead className="hidden md:table-cell">Reason</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-12" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {consultations.map((consultation) => (
                  <TableRow key={consultation.id}>
                    <TableCell>
                      <CompletionCheckbox consultation={consultation} />
                    </TableCell>
                    <TableCell>
                      <span className="font-medium">
                        {formatDateTime(consultation.scheduledAt)}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {formatRelative(consultation.scheduledAt)}
                      </span>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">
                      {consultation.fullName}
                    </TableCell>
                    <TableCell className="hidden max-w-xs md:table-cell">
                      <span className="line-clamp-2 text-muted-foreground">
                        {consultation.reason}
                      </span>
                    </TableCell>
                    <TableCell>
                      <ConsultationStatusBadge status={consultation.status} />
                    </TableCell>
                    <TableCell>
                      <ConsultationRowActions
                        consultation={consultation}
                        onEdit={() => open("edit")(consultation)}
                        onReschedule={() => open("reschedule")(consultation)}
                        onCancel={() => open("cancel")(consultation)}
                        onViewHistory={() => open("history")(consultation)}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <PaginationControls
        pagination={data?.pagination}
        onPageChange={setPage}
      />

      {/*
        Keyed by record so each dialog mounts fresh with that consultation's
        values as its defaults, instead of needing an effect to reset the form
        when the selection changes.
      */}
      {active?.dialog === "edit" && (
        <EditConsultationDialog
          key={active.consultation.id}
          consultation={active.consultation}
          onOpenChange={(open) => !open && setActive(null)}
        />
      )}

      {active?.dialog === "reschedule" && (
        <RescheduleConsultationDialog
          key={active.consultation.id}
          consultation={active.consultation}
          onOpenChange={(open) => !open && setActive(null)}
        />
      )}

      {active?.dialog === "cancel" && (
        <CancelConsultationDialog
          key={active.consultation.id}
          consultation={active.consultation}
          onOpenChange={(open) => !open && setActive(null)}
        />
      )}

      {active?.dialog === "history" && (
        <ConsultationHistoryDialog
          key={active.consultation.id}
          consultationId={active.consultation.id}
          onOpenChange={(open) => !open && setActive(null)}
        />
      )}
    </div>
  );
}
