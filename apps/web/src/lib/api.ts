export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string | null;
  avatarUrl: string | null;
  githubLogin: string | null;
}

/**
 * All API calls use `credentials: 'include'` so the browser attaches the
 * HTTP-only session cookie. No token is ever read or stored by this code.
 */
export async function fetchCurrentUser(): Promise<AuthenticatedUser | null> {
  try {
    const response = await fetch(`${API_URL}/auth/me`, {
      credentials: 'include',
      cache: 'no-store',
    });
    if (!response.ok) return null;
    return (await response.json()) as AuthenticatedUser;
  } catch {
    return null;
  }
}

export async function logout(): Promise<void> {
  await fetch(`${API_URL}/auth/logout`, {
    method: 'POST',
    credentials: 'include',
  });
}
