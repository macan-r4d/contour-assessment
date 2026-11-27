"use client";

import { CalendarX2, Eye, History } from "lucide-react";
import { useState } from "react";

import {
  type AdminFilters,
  ConsultationFilters,
} from "@/components/admin/consultation-filters";
import { ConsultationHistoryDialog } from "@/components/consultations/consultation-history-dialog";
import { ConsultationStatusBadge } from "@/components/consultations/consultation-status-badge";
import { PaginationControls } from "@/components/pagination-controls";
import { Button } from "@/components/ui/button";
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
import { useAllConsultations } from "@/lib/api/hooks/use-consultations";
import { formatDateTime } from "@/lib/format-date";

/**
 * The admin view: every consultation in the system, read-only.
 *
 * There are no actions in this table, and that is a decision rather than an
 * omission — the API publishes no admin write endpoints and the schema grants
 * admins no UPDATE. Adding a button here would produce a 403, which is the
 * right failure but the wrong experience, so the affordance is simply absent.
 */
export function AllConsultations() {
  const [filters, setFilters] = useState<AdminFilters>({});
  const [page, setPage] = useState(1);
  const [historyFor, setHistoryFor] = useState<string | null>(null);

  const { data, isPending, isError, error } = useAllConsultations({
    ...filters,
    page,
  });

  const hasFilters = Object.values(filters).some(Boolean);

  const consultations = data?.consultations ?? [];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          All consultations
        </h1>
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Eye className="size-3.5" aria-hidden />
          Every consultation booked across the system. Read-only.
        </p>
      </div>

      <ConsultationFilters
        filters={filters}
        onChange={(next) => {
          setFilters(next);
          // Any filter change makes the current page number meaningless.
          setPage(1);
        }}
      />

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
                : "The consultations could not be loaded."}
            </p>
          ) : consultations.length === 0 ? (
            <div className="flex flex-col items-center gap-2 p-12 text-center">
              <CalendarX2
                className="size-8 text-muted-foreground"
                aria-hidden
              />
              <p className="font-medium">No consultations to show</p>
              <p className="text-sm text-muted-foreground">
                {hasFilters
                  ? "No consultations match these filters."
                  : "Nothing has been booked yet."}
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>Student</TableHead>
                  <TableHead className="hidden sm:table-cell">
                    Booked for
                  </TableHead>
                  <TableHead className="hidden lg:table-cell">Reason</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-12" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {consultations.map((consultation) => (
                  <TableRow key={consultation.id}>
                    <TableCell className="font-medium">
                      {formatDateTime(consultation.scheduledAt)}
                    </TableCell>
                    <TableCell>
                      {consultation.student ? (
                        <>
                          <span className="block">
                            {consultation.student.fullName}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {consultation.student.email}
                          </span>
                        </>
                      ) : (
                        <span className="text-muted-foreground">Unknown</span>
                      )}
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">
                      {consultation.fullName}
                    </TableCell>
                    <TableCell className="hidden max-w-sm lg:table-cell">
                      <span className="line-clamp-2 text-muted-foreground">
                        {consultation.reason}
                      </span>
                    </TableCell>
                    <TableCell>
                      <ConsultationStatusBadge status={consultation.status} />
                    </TableCell>
                    <TableCell>
                      {/* Reading the audit trail is the one thing this view
                          can do beyond listing — and it is still a read. */}
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="View history"
                        onClick={() => setHistoryFor(consultation.id)}
                      >
                        <History className="size-4" aria-hidden />
                      </Button>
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

      {historyFor && (
        <ConsultationHistoryDialog
          key={historyFor}
          consultationId={historyFor}
          onOpenChange={(open) => !open && setHistoryFor(null)}
        />
      )}
    </div>
  );
}
