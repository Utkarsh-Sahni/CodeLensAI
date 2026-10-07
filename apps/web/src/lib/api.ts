import type {
  AuthenticatedUser,
  AvailableRepository,
  ConnectedRepository,
} from '@codelens-ai/types';

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8080';

export type { AuthenticatedUser, AvailableRepository, ConnectedRepository };

/** Thrown for non-2xx responses so callers can show the API's message. */
export class ApiError extends Error {
  constructor(
    message: string,
    // eslint-disable-next-line no-unused-vars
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
async function request<T>(path: string, init: Record<string, unknown> = {}): Promise<T> {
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

export async function fetchReviews(limit = 10, offset = 0) {
  return request<{
    reviews: Array<{
      id: string;
      status: string;
      summary: string;
      createdAt: string;
      completedAt: string | null;
      prNumber: number;
      prTitle: string;
      repository: {
        id: string;
        fullName: string;
        htmlUrl: string;
      };
      findingsSummary: {
        total: number;
        bySeverity: Record<string, number>;
      };
    }>;
    pagination: {
      total: number;
      limit: number;
      offset: number;
      hasMore: boolean;
    };
  }>(`/reviews?limit=${limit}&offset=${offset}`);
}

export async function fetchReviewDetails(reviewId: string) {
  return request<{
    id: string;
    status: string;
    summary: string;
    error: string | null;
    createdAt: string;
    startedAt: string | null;
    completedAt: string | null;
    model: string;
    tokens: { input: number; output: number };
    pullRequest: {
      id: string;
      number: number;
      title: string;
      state: string;
      htmlUrl: string;
      repository: {
        id: string;
        fullName: string;
        htmlUrl: string;
      };
    };
    findings: Array<{
      id: string;
      severity: string;
      category: string;
      title: string;
      message: string;
      filePath: string;
      startLine: number | null;
      endLine: number | null;
      suggestion: string | null;
    }>;
  }>(`/reviews/${reviewId}`);
}

export async function fetchFindings(reviewId: string) {
  return request<{
    total: number;
    findings: Array<{
      id: string;
      severity: string;
      category: string;
      title: string;
      message: string;
      filePath: string;
      startLine: number | null;
      endLine: number | null;
      suggestion: string | null;
    }>;
    bySeverity: Record<string, number>;
    byCategory: Record<string, number>;
  }>(`/reviews/${reviewId}/findings`);
}

export async function retryReview(reviewId: string) {
  return request<{ success: boolean; message: string }>(`/reviews/${reviewId}/retry`, {
    method: 'POST',
  });
}

export async function postReviewComment(reviewId: string) {
  return request<{ success: boolean; message: string }>(`/reviews/${reviewId}/post-comment`, {
    method: 'POST',
  });
}
