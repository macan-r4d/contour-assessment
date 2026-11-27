import { format, formatDistanceToNowStrict, isPast } from "date-fns";

/**
 * Date formatting, in one place.
 *
 * Instants are stored as `timestamptz` and arrive as ISO strings in UTC; these
 * helpers render them in the viewer's own timezone. Calling `toLocaleString`
 * ad hoc around the app is how two screens end up disagreeing about what time
 * an appointment is.
 */

const DATE_TIME_FORMAT = "d MMM yyyy, h:mm a";

export function formatDateTime(value: string | Date): string {
  return format(new Date(value), DATE_TIME_FORMAT);
}

/** "in 3 days" / "2 hours ago" */
export function formatRelative(value: string | Date): string {
  const date = new Date(value);
  const distance = formatDistanceToNowStrict(date);

  return isPast(date) ? `${distance} ago` : `in ${distance}`;
}

/**
 * An ISO instant as a `datetime-local` input value.
 *
 * The input has no timezone, so the value has to be the viewer's wall-clock
 * time, not UTC — otherwise opening the reschedule dialog would show an
 * appointment at the wrong hour and silently save it that way.
 */
export function toDateTimeLocalValue(value: string | Date): string {
  return format(new Date(value), "yyyy-MM-dd'T'HH:mm");
}

/** The earliest value a booking input should accept: now, to the minute. */
export function nowAsDateTimeLocalValue(): string {
  return format(new Date(), "yyyy-MM-dd'T'HH:mm");
}

/**
 * A `<input type="date">` value as the first instant of that day, locally.
 *
 * The API filters on a `timestamptz`, and a date carries no time or zone, so
 * somebody has to decide what "the 3rd" means. The browser is the only party
 * that knows the viewer's timezone, so it decides here — the same reason
 * booking converts its wall-clock input before sending it.
 */
export function startOfLocalDay(value: string): string | undefined {
  if (!value) {
    return undefined;
  }

  const date = new Date(`${value}T00:00:00`);

  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

/** The same, for the last instant of the day, so the range is inclusive. */
export function endOfLocalDay(value: string): string | undefined {
  if (!value) {
    return undefined;
  }

  const date = new Date(`${value}T23:59:59.999`);

  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

/** An ISO instant back as a `type="date"` value, for a controlled input. */
export function toDateInputValue(value: string | undefined): string {
  if (!value) {
    return "";
  }

  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? "" : format(date, "yyyy-MM-dd");
}
