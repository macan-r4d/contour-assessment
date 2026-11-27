import type { PostgrestError } from "@supabase/supabase-js";

import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
  ValidationException,
} from "@/server/http/exceptions";

export type Paginated<TRow> = {
  rows: TRow[];
  meta: {
    page: number;
    perPage: number;
    total: number;
    lastPage: number;
  };
};

/** Translate a page number into the `.range()` bounds PostgREST wants. */
export function rangeFor(page: number, perPage: number): [number, number] {
  const from = (page - 1) * perPage;
  return [from, from + perPage - 1];
}

export function paginate<TRow>(
  rows: TRow[],
  total: number,
  page: number,
  perPage: number,
): Paginated<TRow> {
  return {
    rows,
    meta: {
      page,
      perPage,
      total,
      lastPage: Math.max(1, Math.ceil(total / perPage)),
    },
  };
}

/**
 * Turn a Postgres error into the HTTP failure it actually represents.
 *
 * Everything in the schema that the API also validates is enforced twice, so a
 * constraint that fires here is either (a) a client that went straight to the
 * Data API, or (b) a gap between the two sets of rules. Both deserve a precise
 * status rather than a 500:
 *
 * - `42501` is an RLS refusal — the caller may not write this row.
 * - `23514` is a check constraint, which mirrors a validation rule.
 * - `23503` is a dangling foreign key: the thing being referenced is gone.
 *
 * Anything unrecognised is rethrown untouched, so it surfaces as a logged 500
 * with an incident id instead of being flattened into a misleading 4xx.
 */
function translate(error: PostgrestError, context: string): never {
  switch (error.code) {
    case "42501":
      throw new ForbiddenException("This action is unauthorized.");
    case "23514":
      throw new ValidationException(
        { _: ["The data did not satisfy a database constraint."] },
        "The given data was invalid.",
      );
    case "23503":
      throw new NotFoundException("A referenced record no longer exists.");
    case "23505":
      throw new ConflictException("That record already exists.");
    default:
      throw new Error(
        `${context} failed: ${error.message} (code ${error.code ?? "unknown"})`,
      );
  }
}

/** Unwrap a PostgREST result, or fail with the right status. */
export function unwrap<TData>(
  result: { data: TData; error: PostgrestError | null },
  context: string,
): TData {
  if (result.error) {
    translate(result.error, context);
  }

  return result.data;
}

/**
 * Unwrap a result that must contain exactly one row.
 *
 * `.single()` is typed as nullable because the query could have failed, but
 * once the error has been handled a null row means the write silently affected
 * nothing — an RLS refusal on UPDATE looks exactly like this, since a policy
 * that excludes the row makes it invisible rather than raising. Treating it as
 * an error is what stops that being reported as a successful no-op.
 */
export function unwrapOne<TData>(
  result: { data: TData | null; error: PostgrestError | null },
  context: string,
): TData {
  const data = unwrap(result, context);

  if (data === null) {
    throw new Error(`${context} affected no rows.`);
  }

  return data;
}
