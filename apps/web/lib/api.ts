const API_URL = process.env.NEXT_PUBLIC_API_URL;

/**
 * When true, endpoints that the API does not implement yet are answered by
 * lib/mock-api in the browser. Auth is never mocked. Remove an endpoint from
 * the mock router as soon as the real one ships.
 */
const USE_MOCKS = process.env.NEXT_PUBLIC_API_MOCKS === 'true';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

async function request<T>(
  method: Method,
  endpoint: string,
  data?: unknown,
): Promise<T> {
  if (USE_MOCKS) {
    const { mockRequest, NOT_MOCKED } = await import('./mock-api');
    const mocked = await mockRequest(method, endpoint, data);
    if (mocked !== NOT_MOCKED) return mocked as T;
  }

  const res = await fetch(`${API_URL}${endpoint}`, {
    method,
    headers: data ? { 'Content-Type': 'application/json' } : undefined,
    credentials: 'include',
    body: data ? JSON.stringify(data) : undefined,
    signal: AbortSignal.timeout(15_000),
  });

  if (!res.ok) {
    const error = await res
      .json()
      .catch(() => ({ message: 'The server returned an unexpected error.' }));
    throw new ApiError(
      res.status,
      error.message || 'The server returned an unexpected error.',
    );
  }

  // 204 No Content (e.g. a DELETE) has no body to parse
  if (res.status === 204) return undefined as T;
  return res.json();
}

export function fetcher<T>(endpoint: string): Promise<T> {
  return request<T>('GET', endpoint);
}

export function apiPost<T>(endpoint: string, data?: unknown): Promise<T> {
  return request<T>('POST', endpoint, data);
}

export function apiPatch<T>(endpoint: string, data?: unknown): Promise<T> {
  return request<T>('PATCH', endpoint, data);
}

export function apiPut<T>(endpoint: string, data?: unknown): Promise<T> {
  return request<T>('PUT', endpoint, data);
}

export function apiDelete<T>(endpoint: string): Promise<T> {
  return request<T>('DELETE', endpoint);
}

export { API_URL };
