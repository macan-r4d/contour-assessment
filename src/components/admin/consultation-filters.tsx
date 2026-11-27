"use client";

import { X } from "lucide-react";

import { StatusFilter } from "@/components/consultations/status-filter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { ConsultationStatus } from "@/domain/enums/consultation-status";
import { useStudentOptions } from "@/lib/api/hooks/use-consultations";
import { endOfLocalDay, startOfLocalDay, toDateInputValue } from "@/lib/format-date";

/**
 * Radix treats the empty string as "nothing selected", so "any student" needs
 * a sentinel of its own; it is translated back to `undefined` on the way out.
 */
const ANY_STUDENT = "any";

export type AdminFilters = {
  status?: ConsultationStatus;
  studentId?: string;
  /** ISO instants, derived from the two date inputs. */
  from?: string;
  to?: string;
};

/**
 * The admin list's filters.
 *
 * The date inputs are `type="date"` — an admin thinks in days, not instants —
 * but the API filters on a `timestamptz`. The conversion happens here, in the
 * browser, because the browser is the only thing that knows which timezone
 * "the 3rd" means. `from` becomes the first instant of that day and `to` the
 * last, so a range of one day includes everything booked that day rather than
 * only the midnight boundary.
 */
export function ConsultationFilters({
  filters,
  onChange,
}: {
  filters: AdminFilters;
  onChange: (filters: AdminFilters) => void;
}) {
  const { data: students } = useStudentOptions();

  const update = (patch: Partial<AdminFilters>) =>
    onChange({ ...filters, ...patch });

  const hasAny = Boolean(
    filters.status || filters.studentId || filters.from || filters.to,
  );

  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="filter-status">Status</Label>
        <StatusFilter
          value={filters.status}
          onChange={(status) => update({ status })}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="filter-student">Student</Label>
        <Select
          value={filters.studentId ?? ANY_STUDENT}
          onValueChange={(value) =>
            update({ studentId: value === ANY_STUDENT ? undefined : value })
          }
        >
          <SelectTrigger
            id="filter-student"
            className="w-[220px]"
            aria-label="Filter by student"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY_STUDENT}>All students</SelectItem>
            {(students ?? []).map((student) => (
              <SelectItem key={student.id} value={student.id}>
                {student.fullName}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="filter-from">From</Label>
        <Input
          id="filter-from"
          type="date"
          className="w-[160px]"
          value={toDateInputValue(filters.from)}
          onChange={(event) =>
            update({ from: startOfLocalDay(event.target.value) })
          }
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="filter-to">To</Label>
        <Input
          id="filter-to"
          type="date"
          className="w-[160px]"
          value={toDateInputValue(filters.to)}
          onChange={(event) => update({ to: endOfLocalDay(event.target.value) })}
        />
      </div>

      {hasAny && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onChange({})}
          className="mb-0.5"
        >
          <X className="size-4" aria-hidden />
          Clear
        </Button>
      )}
    </div>
  );
}
