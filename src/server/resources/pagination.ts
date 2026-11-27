import type { Paginated } from "@/server/repositories/query";

export type PaginationMeta = {
  page: number;
  perPage: number;
  total: number;
  lastPage: number;
};

/**
 * Pagination belongs in `meta`, not in `data`.
 *
 * `data` is the collection the caller asked for; how it was sliced is
 * information *about* the response. Keeping them apart means a list endpoint
 * and a single-record endpoint return the same `data` shape.
 */
export function paginationMeta<TRow>(
  result: Paginated<TRow>,
): { pagination: PaginationMeta } {
  return { pagination: result.meta };
}
