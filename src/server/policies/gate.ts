import { ForbiddenException } from "@/server/http/exceptions";

/**
 * Assert a policy decision.
 *
 *     authorize(consultationPolicy.cancel(actor, consultation));
 *
 * The policy answers yes or no; this turns a no into a 403. Keeping the two
 * apart is what lets the same predicate decide the HTTP response *and* the
 * `can` flags a resource publishes to the UI, with no chance of the button
 * appearing when the endpoint would refuse.
 */
export function authorize(
  allowed: boolean,
  message = "This action is unauthorized.",
): void {
  if (!allowed) {
    throw new ForbiddenException(message);
  }
}
