"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  CONSULTATION_STATUSES,
  CONSULTATION_STATUS_LABELS,
  type ConsultationStatus,
} from "@/domain/enums/consultation-status";

/**
 * "All" is a sentinel rather than an empty value: Radix's Select treats the
 * empty string as "nothing selected" and would show the placeholder instead of
 * the option the user picked. It is translated back to `undefined` here, so the
 * query string simply omits `status` — which is what the API's optional filter
 * expects.
 */
const ALL = "all";

export function StatusFilter({
  value,
  onChange,
}: {
  value: ConsultationStatus | undefined;
  onChange: (status: ConsultationStatus | undefined) => void;
}) {
  return (
    <Select
      value={value ?? ALL}
      onValueChange={(next) =>
        onChange(next === ALL ? undefined : (next as ConsultationStatus))
      }
    >
      <SelectTrigger className="w-[180px]" aria-label="Filter by status">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>All statuses</SelectItem>
        {CONSULTATION_STATUSES.map((status) => (
          <SelectItem key={status} value={status}>
            {CONSULTATION_STATUS_LABELS[status]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
