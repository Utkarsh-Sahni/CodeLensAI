'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AuthenticatedUser, fetchCurrentUser, logout } from '../../lib/api';

export default function Dashboard() {
  const router = useRouter();
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    fetchCurrentUser().then((result) => {
      if (cancelled) return;
      if (!result) {
        router.replace('/login');
        return;
      }
      setUser(result);
      setIsLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [router]);

  const handleLogout = async () => {
    await logout();
    router.replace('/login');
  };

  if (isLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950">
        <p className="text-slate-400">Loading…</p>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950">
      <nav className="border-b border-slate-800 bg-slate-900">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4">
          <span className="text-xl font-bold text-white">CodeLens AI</span>
          <div className="flex items-center gap-4">
            {user?.avatarUrl && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={user.avatarUrl}
                alt=""
                className="h-8 w-8 rounded-full"
              />
            )}
            <span className="text-sm text-slate-300">
              {user?.name ?? user?.githubLogin}
            </span>
            <button
              onClick={handleLogout}
              className="rounded border border-slate-700 px-3 py-1.5 text-sm text-slate-300 transition hover:bg-slate-800"
            >
              Log out
            </button>
          </div>
        </div>
      </nav>

      <main className="mx-auto max-w-7xl px-4 py-10">
        <h1 className="text-3xl font-bold text-white">Dashboard</h1>
        <p className="mt-2 text-slate-400">
          Connect a repository to start reviewing pull requests.
        </p>
      </main>
    </div>
  );
}
