import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { vi } from "vitest";

import type { ApiEnvelope } from "@/server/http/api-response";

/**
 * Render a component with the providers it expects.
 *
 * A fresh `QueryClient` per test, with retries off — a retry would turn an
 * asserted failure into a three-second wait before the same failure.
 */
export function renderWithProviders(ui: ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });

  return {
    user: userEvent.setup(),
    queryClient,
    ...render(ui, {
      wrapper: ({ children }) => (
        <QueryClientProvider client={queryClient}>
          {children}
        </QueryClientProvider>
      ),
    }),
  };
}

export type StubbedRequest = {
  method: string;
  url: string;
  body: unknown;
};

/**
 * Stub `fetch` with a queue of envelope-shaped responses.
 *
 * Responses are returned in order and the last one repeats, so a test only
 * has to describe the calls it cares about. Every request is recorded, which
 * is how the tests assert *what was sent* — the ISO conversion of a
 * datetime-local value, for instance, which is invisible from the rendered
 * output.
 */
export function stubFetch(
  responses: { status?: number; envelope: ApiEnvelope }[],
) {
  const requests: StubbedRequest[] = [];
  let call = 0;

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const { status = 200, envelope } =
      responses[Math.min(call, responses.length - 1)] ?? {};
    call += 1;

    requests.push({
      method: init?.method ?? "GET",
      url: String(input),
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    });

    return new Response(JSON.stringify(envelope), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  });

  vi.stubGlobal("fetch", fetchMock);

  return { requests, fetchMock };
}

/** A success envelope, as the API would send it. */
export function ok<TData>(data: TData, meta: Record<string, unknown> = {}) {
  return { envelope: { data, meta: { message: "Success", ...meta } } };
}

/** A 422 with one field error, pointer and all. */
export function invalid(field: string, detail: string) {
  return {
    status: 422,
    envelope: {
      meta: {},
      errors: [
        {
          detail,
          status: "422",
          title: "Unprocessable Entity",
          source: { pointer: `/data/${field}` },
        },
      ],
    },
  };
}
