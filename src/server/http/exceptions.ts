import type { FieldErrors } from "./api-response";

/**
 * Failures that an endpoint is allowed to throw.
 *
 * Throwing rather than returning lets a policy check or a repository lookup
 * abort a request from wherever it happens to be, without every layer in
 * between having to forward an error value. `defineRoute` is the only place
 * that catches them, and it turns them into the response envelope.
 *
 * Anything that is *not* an HttpException is a bug: it is logged with an
 * incident id and reported as a bare 500, never echoed to the client.
 */
export class HttpException extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class BadRequestException extends HttpException {
  constructor(message = "The request could not be read.") {
    super(message, 400);
  }
}

export class UnauthorizedException extends HttpException {
  constructor(message = "Unauthenticated.") {
    super(message, 401);
  }
}

export class ForbiddenException extends HttpException {
  constructor(message = "This action is unauthorized.") {
    super(message, 403);
  }
}

export class NotFoundException extends HttpException {
  constructor(message = "The resource could not be found.") {
    super(message, 404);
  }
}

/**
 * The request was well-formed but the resource is not in a state that allows
 * it — rescheduling a cancelled consultation, for instance. Distinct from 422:
 * nothing is wrong with the *input*, so there is no field to point at.
 */
export class ConflictException extends HttpException {
  constructor(message: string) {
    super(message, 409);
  }
}

export class ValidationException extends HttpException {
  constructor(
    readonly fields: FieldErrors,
    message = "The given data was invalid.",
  ) {
    super(message, 422);
  }
}
