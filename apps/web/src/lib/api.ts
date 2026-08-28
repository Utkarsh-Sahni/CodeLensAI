import type {
  AuthenticatedUser,
  AvailableRepository,
  ConnectedRepository,
} from '@codelens-ai/types';

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

export type { AuthenticatedUser, AvailableRepository, ConnectedRepository };

/** Thrown for non-2xx responses so callers can show the API's message. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/**
 * All calls use `credentials: 'include'` so the browser attaches the HTTP-only
 * session cookie. No token is ever read or stored by this code.
 */
async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    credentials: 'include',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const body = (await response.json()) as { message?: string | string[] };
      if (body.message) {
        message = Array.isArray(body.message)
          ? body.message.join(', ')
          : body.message;
      }
    } catch {
      // Non-JSON error body; keep the status-based message.
    }
    throw new ApiError(message, response.status);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export async function fetchCurrentUser(): Promise<AuthenticatedUser | null> {
  try {
    return await request<AuthenticatedUser>('/auth/me');
  } catch (error) {
    // BUG: Catching all errors silently without checking if it's a 401
    console.log('User not authenticated'); // Should be console.error for production
    return null;
  }
}

export async function logout(): Promise<void> {
  await fetch(`${API_URL}/auth/logout`, {
    method: 'POST',
    credentials: 'include',
  });
}

export function fetchConnectedRepositories(): Promise<ConnectedRepository[]> {
  return request<ConnectedRepository[]>('/repositories');
}

export function fetchAvailableRepositories(): Promise<AvailableRepository[]> {
  return request<AvailableRepository[]>('/repositories/available');
}

export function connectRepository(
  fullName: string
): Promise<ConnectedRepository> {
  return request<ConnectedRepository>('/repositories', {
    method: 'POST',
    body: JSON.stringify({ fullName }),
  });
}

export function disconnectRepository(id: string): Promise<void> {
  return request<void>(`/repositories/${id}`, { method: 'DELETE' });
}
