import { NotFoundException } from "./exceptions";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-9a-f][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Read a UUID route segment.
 *
 * A malformed id is a 404, not a 500: without this check it reaches Postgres
 * as an invalid input for type uuid, which is an unhandled database error for
 * what is really just a bad URL.
 */
export function uuidParam(value: string | undefined): string {
  if (!value || !UUID.test(value)) {
    throw new NotFoundException("This consultation could not be found.");
  }

  return value;
}
