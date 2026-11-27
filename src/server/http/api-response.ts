import { NextResponse } from "next/server";

/**
 * One response shape for every endpoint.
 *
 * Successful responses carry `data` plus a human-readable `meta.message`;
 * failures carry an `errors` array modelled on JSON:API, so a field error and
 * a whole-request error are read the same way by the client and a validation
 * error can point at the field that caused it.
 *
 *     { "data": { ... }, "meta": { "message": "Consultation booked" } }
 *
 *     { "errors": [{ "detail": "First name is required.",
 *                    "status": "422",
 *                    "title":  "Unprocessable Entity",
 *                    "source": { "pointer": "/data/firstName" } }],
 *       "meta": {} }
 *
 * Having a single envelope is what lets `src/lib/api/client.ts` turn any
 * failure into one typed error object instead of each caller unpicking
 * status codes for itself.
 */
export type ApiErrorObject = {
  detail: string;
  status: string;
  title: string;
  source?: { pointer: string };
};

export type ApiEnvelope<TData = unknown> = {
  data?: TData;
  errors?: ApiErrorObject[];
  meta: Record<string, unknown>;
};

/** `{ firstName: ["First name is required."] }` */
export type FieldErrors = Record<string, string[]>;

const TITLES: Record<number, string> = {
  400: "Bad Request",
  401: "Unauthorized",
  403: "Forbidden",
  404: "Not Found",
  409: "Conflict",
  422: "Unprocessable Entity",
  429: "Too Many Requests",
  500: "Internal Server Error",
};

const titleFor = (status: number) => TITLES[status] ?? "Error";

export class ApiResponse<TData = unknown> {
  private metadata: Record<string, unknown> = {};

  private constructor(
    private readonly status: number,
    private readonly ok: boolean,
    private readonly message: string,
    private readonly payload: TData | undefined,
    private readonly errors: ApiErrorObject[],
  ) {}

  // -------------------------------------------------------------------------
  // Success
  // -------------------------------------------------------------------------

  static success<TData>(
    message = "Success",
    data?: TData,
    status = 200,
  ): ApiResponse<TData> {
    return new ApiResponse(status, true, message, data, []);
  }

  static created<TData>(message: string, data?: TData): ApiResponse<TData> {
    return ApiResponse.success(message, data, 201);
  }

  // -------------------------------------------------------------------------
  // Failure
  // -------------------------------------------------------------------------

  static error(
    message: string,
    status = 400,
    errors: ApiErrorObject[] = [],
  ): ApiResponse<never> {
    return new ApiResponse<never>(status, false, message, undefined, errors);
  }

  static unauthorized(message = "Unauthenticated.") {
    return ApiResponse.error(message, 401);
  }

  static forbidden(message = "This action is unauthorized.") {
    return ApiResponse.error(message, 403);
  }

  static notFound(message = "The resource could not be found.") {
    return ApiResponse.error(message, 404);
  }

  static conflict(message: string) {
    return ApiResponse.error(message, 409);
  }

  /**
   * A field-level validation failure.
   *
   * Nested paths become pointer segments (`stops.0.address` →
   * `/data/stops/0/address`) so the client can map an error back onto the exact
   * form control that produced it.
   */
  static invalid(
    fields: FieldErrors,
    message = "The given data was invalid.",
  ): ApiResponse<never> {
    const errors: ApiErrorObject[] = Object.entries(fields).flatMap(
      ([field, messages]) =>
        messages.map((detail) => ({
          detail,
          status: "422",
          title: titleFor(422),
          source: { pointer: `/data/${field.replace(/\./g, "/")}` },
        })),
    );

    return ApiResponse.error(message, 422, errors);
  }

  // -------------------------------------------------------------------------

  meta(meta: Record<string, unknown>): this {
    this.metadata = { ...this.metadata, ...meta };
    return this;
  }

  /**
   * Tag an unexpected failure with the id that was also written to the server
   * log, so a user-reported error can be found without guessing.
   */
  incident(id: string): this {
    return this.meta({ incident: id });
  }

  toJSON(): ApiEnvelope<TData> {
    const envelope: ApiEnvelope<TData> = { meta: { ...this.metadata } };

    if (this.ok) {
      envelope.data = this.payload;
      envelope.meta.message = this.message;
    } else {
      // Always at least one error object, so a client never has to handle an
      // unsuccessful response that says nothing about why.
      envelope.errors =
        this.errors.length > 0
          ? this.errors
          : [
              {
                detail: this.message,
                status: String(this.status),
                title: titleFor(this.status),
              },
            ];
    }

    return envelope;
  }

  toResponse(): NextResponse<ApiEnvelope<TData>> {
    return NextResponse.json(this.toJSON(), { status: this.status });
  }
}
