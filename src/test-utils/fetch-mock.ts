import type { Mock, VitestUtils } from 'vitest';

export interface MockParams {
  status?: number;
  statusText?: string;
  headers?: HeadersInit;
}

type MockMatcher = string | RegExp | ((req: Request) => boolean);

interface QueuedResponse {
  matcher?: MockMatcher;
  body?: string | Response;
  init?: MockParams;
  error?: unknown;
}

export interface FetchMock extends Mock<typeof fetch> {
  mockOnce: (body: string | Response, init?: MockParams) => FetchMock;
  mockOnceIf: (
    matcher: MockMatcher,
    body: string | Response,
    init?: MockParams,
  ) => FetchMock;
  mockRejectOnce: (error: unknown) => FetchMock;
  resetMocks: () => void;
  enableMocks: () => void;
  disableMocks: () => void;
}

declare global {
  var fetchMock: FetchMock;
}

function matches(matcher: MockMatcher, url: string, init?: RequestInit): boolean {
  if (typeof matcher === 'string') {
    return url === matcher;
  }
  if (matcher instanceof RegExp) {
    return matcher.test(url);
  }
  return matcher(new Request(url, init));
}

export default function createFetchMock(vi: VitestUtils): FetchMock {
  const originalFetch = globalThis.fetch;
  const queue: QueuedResponse[] = [];

  const fn = vi.fn(
    async (
      input: string | URL | Request,
      init?: RequestInit,
    ): Promise<Response> => {
      const url =
        typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;

      const next = queue.shift();
      if (!next) {
        return new Response('', { status: 200 });
      }

      if (next.matcher && !matches(next.matcher, url, init)) {
        return new Response('', { status: 404 });
      }

      if ('error' in next) {
        throw next.error;
      }

      if (next.body instanceof Response) {
        return next.body;
      }

      const status = next.init?.status ?? 200;
      const body = status === 204 ? null : (next.body ?? '');
      return new Response(body, {
        status,
        statusText: next.init?.statusText,
        headers: next.init?.headers,
      });
    },
  ) as unknown as FetchMock;

  fn.mockOnce = (body: string | Response, init?: MockParams) => {
    queue.push({ body, init });
    return fn;
  };

  fn.mockOnceIf = (
    matcher: MockMatcher,
    body: string | Response,
    init?: MockParams,
  ) => {
    queue.push({ matcher, body, init });
    return fn;
  };

  fn.mockRejectOnce = (error: unknown) => {
    queue.push({ error });
    return fn;
  };

  fn.resetMocks = () => {
    queue.length = 0;
    fn.mockClear();
  };

  fn.enableMocks = () => {
    globalThis.fetch = fn as unknown as typeof fetch;
    globalThis.fetchMock = fn;
  };

  fn.disableMocks = () => {
    queue.length = 0;
    globalThis.fetch = originalFetch;
  };

  return fn;
}
