import type {
  ApiEnvelope,
  ApiErrorObject,
} from "@/server/http/api-response";

/**
 * A failed API call, in one object.
 *
 * `fieldErrors` is keyed the way the form's fields are named, which is what
 * lets a 422 be pushed straight back onto the form that caused it instead of
 * surfacing as a toast that does not say which field was wrong.
 */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly fieldErrors: Record<string, string[]> = {},
    readonly incident?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** `/data/firstName` → `firstName`, `/data/stops/0/address` → `stops.0.address` */
function fieldFrom(error: ApiErrorObject): string | null {
  const pointer = error.source?.pointer;

  if (!pointer?.startsWith("/data/")) {
    return null;
  }

  return pointer.slice("/data/".length).replace(/\//g, ".");
}

function toApiError(
  status: number,
  envelope: ApiEnvelope | null,
): ApiError {
  const errors = envelope?.errors ?? [];
  const fieldErrors: Record<string, string[]> = {};

  for (const error of errors) {
    const field = fieldFrom(error);

    if (field) {
      (fieldErrors[field] ??= []).push(error.detail);
    }
  }

  const message =
    errors[0]?.detail ??
    (status >= 500
      ? "An unexpected error occurred. Please try again."
      : "Something went wrong.");

  return new ApiError(
    message,
    status,
    fieldErrors,
    envelope?.meta?.incident as string | undefined,
  );
}

export type QueryParams = Record<
  string,
  string | number | boolean | undefined | null
>;

function withQuery(path: string, params?: QueryParams): string {
  if (!params) {
    return path;
  }

  const search = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    // An absent filter must not become the string "undefined" in the query.
    if (value !== undefined && value !== null && value !== "") {
      search.set(key, String(value));
    }
  }

  const query = search.toString();
  return query ? `${path}?${query}` : path;
}

/**
 * The single place the response envelope is unwrapped.
 *
 * Every caller gets `data` and `meta` already separated and every failure
 * arrives as an `ApiError`, so no component has to know the envelope's shape
 * or branch on status codes.
 */
async function send<TData>(
  method: string,
  path: string,
  body?: unknown,
): Promise<{ data: TData; meta: Record<string, unknown> }> {
  const response = await fetch(path, {
    method,
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    // The session lives in a cookie; without this a cross-origin deployment
    // would send the request unauthenticated.
    credentials: "same-origin",
  });

  let envelope: ApiEnvelope<TData> | null = null;

  try {
    envelope = (await response.json()) as ApiEnvelope<TData>;
  } catch {
    // A response with no JSON body at all — a proxy error page, say. Handled
    // below as a failure with whatever status arrived.
  }

  if (!response.ok || !envelope) {
    throw toApiError(response.status, envelope);
  }

  return { data: envelope.data as TData, meta: envelope.meta ?? {} };
}

export const api = {
  get: <TData>(path: string, params?: QueryParams) =>
    send<TData>("GET", withQuery(path, params)),
  post: <TData>(path: string, body?: unknown) =>
    send<TData>("POST", path, body),
  patch: <TData>(path: string, body?: unknown) =>
    send<TData>("PATCH", path, body),
  put: <TData>(path: string, body?: unknown) => send<TData>("PUT", path, body),
};
