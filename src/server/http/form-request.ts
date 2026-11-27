import type { ZodType, ZodError } from "zod";

import { BadRequestException, ValidationException } from "./exceptions";

/**
 * A form request: the schema a payload must satisfy, named for the endpoint it
 * belongs to.
 *
 * The equivalent of a Laravel FormRequest, minus the authorisation half — here
 * authorisation is a policy decision (`src/server/policies/`) taken against a
 * loaded record, so the two stay separate instead of one class doing both.
 *
 * Requests are declared as values rather than classes because the schema is
 * the whole of the behaviour; `validateBody` is the only thing that runs them.
 */
export type FormRequest<TSchema extends ZodType> = {
  /** Shown in logs and nowhere else. */
  readonly name: string;
  readonly schema: TSchema;
};

export function formRequest<TSchema extends ZodType>(
  name: string,
  schema: TSchema,
): FormRequest<TSchema> {
  return { name, schema };
}

/**
 * Flatten a Zod error into `{ field: [messages] }`, keyed the way the client's
 * form fields are named.
 *
 * Errors with no path (a cross-field `refine` on the object itself) are
 * collected under `_` so they still reach the caller instead of vanishing.
 */
function toFieldErrors(error: ZodError): Record<string, string[]> {
  const fields: Record<string, string[]> = {};

  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.join(".") : "_";
    (fields[key] ??= []).push(issue.message);
  }

  return fields;
}

function parse<TSchema extends ZodType>(
  request: FormRequest<TSchema>,
  input: unknown,
): TSchema["_output"] {
  const result = request.schema.safeParse(input);

  if (!result.success) {
    throw new ValidationException(toFieldErrors(result.error));
  }

  return result.data;
}

/** Validate a JSON request body. */
export async function validateBody<TSchema extends ZodType>(
  httpRequest: Request,
  request: FormRequest<TSchema>,
): Promise<TSchema["_output"]> {
  let body: unknown;

  try {
    body = await httpRequest.json();
  } catch {
    // Malformed JSON is the client's mistake, but it is not a field error —
    // there are no fields to report against.
    throw new BadRequestException("The request body must be valid JSON.");
  }

  return parse(request, body);
}

/**
 * Validate a query string.
 *
 * Repeated keys collapse to the last value, which is what every list endpoint
 * here wants; a schema needing arrays would read `searchParams.getAll` itself.
 */
export function validateQuery<TSchema extends ZodType>(
  url: URL,
  request: FormRequest<TSchema>,
): TSchema["_output"] {
  return parse(request, Object.fromEntries(url.searchParams.entries()));
}
