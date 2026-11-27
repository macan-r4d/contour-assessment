import { CalendarClock, CheckCircle2, XCircle } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  CONSULTATION_STATUS_LABELS,
  ConsultationStatus,
} from "@/domain/enums/consultation-status";

const PRESENTATION: Record<
  ConsultationStatus,
  { variant: "default" | "secondary" | "outline"; Icon: typeof CalendarClock }
> = {
  [ConsultationStatus.Scheduled]: {
    variant: "secondary",
    Icon: CalendarClock,
  },
  [ConsultationStatus.Completed]: { variant: "default", Icon: CheckCircle2 },
  [ConsultationStatus.Cancelled]: { variant: "outline", Icon: XCircle },
};

/**
 * The status, rendered from the enum rather than from a string the API
 * happened to send. A new status cannot ship without this map failing to
 * compile.
 */
export function ConsultationStatusBadge({
  status,
}: {
  status: ConsultationStatus;
}) {
  const { variant, Icon } = PRESENTATION[status];

  return (
    <Badge variant={variant} className="gap-1 whitespace-nowrap">
      <Icon className="size-3" aria-hidden />
      {CONSULTATION_STATUS_LABELS[status]}
    </Badge>
  );
}
