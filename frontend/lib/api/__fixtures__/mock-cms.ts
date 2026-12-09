import { vi } from 'vitest';

// A stand-in for Drupal in unit tests: routes by path prefix, records every call.

export interface CmsCall {
  url: URL;
  headers: Headers;
}

type Reply = { status?: number; body?: unknown; headers?: Record<string, string> } | Error;
type Route = (url: URL) => Reply | undefined;

export function mockCms(...routes: Route[]) {
  const calls: CmsCall[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input.toString());
    calls.push({ url, headers: new Headers(init?.headers) });
    for (const route of routes) {
      const reply = route(url);
      if (reply instanceof Error) throw reply;
      if (reply) {
        const isJson = typeof reply.body !== 'string';
        return new Response(isJson ? JSON.stringify(reply.body ?? null) : (reply.body as string), {
          status: reply.status ?? 200,
          headers: {
            'Content-Type': isJson ? 'application/vnd.api+json' : 'application/pdf',
            ...reply.headers,
          },
        });
      }
    }
    return new Response(JSON.stringify({ errors: [{ status: '404', title: 'Not Found' }] }), {
      status: 404,
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  return { calls, fetchMock };
}

/** Matches requests whose path starts with `prefix`. */
export const on =
  (prefix: string, reply: Reply | ((url: URL) => Reply)): Route =>
  (url) =>
    url.pathname.startsWith(prefix)
      ? typeof reply === 'function'
        ? reply(url)
        : reply
      : undefined;
