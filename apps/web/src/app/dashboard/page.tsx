'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import {
  ApiError,
  type AuthenticatedUser,
  type AvailableRepository,
  type ConnectedRepository,
  connectRepository,
  disconnectRepository,
  fetchAvailableRepositories,
  fetchConnectedRepositories,
  fetchCurrentUser,
  logout,
} from '../../lib/api';
import { RecentReviews } from './reviews';
import { ReviewDetail } from './review-detail';

export default function Dashboard() {
  const router = useRouter();
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [connected, setConnected] = useState<ConnectedRepository[]>([]);
  const [available, setAvailable] = useState<AvailableRepository[] | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isPickerOpen, setPickerOpen] = useState(false);
  const [busyRepo, setBusyRepo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'repos' | 'reviews'>('repos');
  const [selectedReview, setSelectedReview] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const me = await fetchCurrentUser();
      if (cancelled) return;
      if (!me) {
        router.replace('/login');
        return;
      }
      setUser(me);
      try {
        setConnected(await fetchConnectedRepositories());
      } catch (e) {
        setError((e as Error).message);
      }
      if (!cancelled) setIsLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [router]);

  const openPicker = useCallback(async () => {
    setPickerOpen(true);
    setError(null);
    if (available) return;
    try {
      setAvailable(await fetchAvailableRepositories());
    } catch (e) {
      setError((e as Error).message);
      setPickerOpen(false);
    }
  }, [available]);

  const handleConnect = async (repo: AvailableRepository) => {
    setBusyRepo(repo.fullName);
    setError(null);
    try {
      const created = await connectRepository(repo.fullName);
      setConnected((prev) => [created, ...prev]);
      setAvailable(
        (prev) =>
          prev?.map((r) =>
            r.githubRepoId === repo.githubRepoId ? { ...r, connected: true } : r
          ) ?? null
      );
      setPickerOpen(false);
    } catch (e) {
      const message =
        e instanceof ApiError && e.status === 400
          ? `${(e as Error).message} — is the tunnel running and PUBLIC_URL set?`
          : (e as Error).message;
      setError(message);
    } finally {
      setBusyRepo(null);
    }
  };

  const handleDisconnect = async (repo: ConnectedRepository) => {
    setBusyRepo(repo.fullName);
    setError(null);
    try {
      await disconnectRepository(repo.id);
      setConnected((prev) => prev.filter((r) => r.id !== repo.id));
      setAvailable(
        (prev) =>
          prev?.map((r) =>
            r.githubRepoId === repo.githubRepoId
              ? { ...r, connected: false }
              : r
          ) ?? null
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusyRepo(null);
    }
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
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
          <span className="text-xl font-bold text-white">CodeLens AI</span>
          <div className="flex items-center gap-3">
            {user?.avatarUrl && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={user.avatarUrl} alt="" className="h-8 w-8 rounded-full" />
            )}
            <span className="text-sm text-slate-300">
              {user?.name ?? user?.githubLogin}
            </span>
            <button
              onClick={async () => {
                await logout();
                router.replace('/login');
              }}
              className="rounded border border-slate-700 px-3 py-1.5 text-sm text-slate-300 transition hover:bg-slate-800"
            >
              Log out
            </button>
          </div>
        </div>
      </nav>

      <main className="mx-auto max-w-5xl px-4 py-10">
        {selectedReview ? (
          <ReviewDetail reviewId={selectedReview} onBack={() => setSelectedReview(null)} />
        ) : (
          <>
            <div className="mb-6 flex gap-4 border-b border-slate-800">
              <button
                onClick={() => setActiveTab('repos')}
                className={`pb-3 font-medium transition ${
                  activeTab === 'repos'
                    ? 'border-b-2 border-blue-500 text-white'
                    : 'text-slate-400 hover:text-slate-300'
                }`}
              >
                Repositories
              </button>
              <button
                onClick={() => setActiveTab('reviews')}
                className={`pb-3 font-medium transition ${
                  activeTab === 'reviews'
                    ? 'border-b-2 border-blue-500 text-white'
                    : 'text-slate-400 hover:text-slate-300'
                }`}
              >
                Reviews
              </button>
            </div>

            {activeTab === 'repos' && (
              <>
                <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-white">Repositories</h1>
            <p className="mt-1 text-slate-400">
              Connected repositories are reviewed automatically on every pull
              request.
            </p>
          </div>
          <button
            onClick={openPicker}
            className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white transition hover:bg-blue-500"
          >
            Connect repository
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-6 rounded-lg border border-red-900/60 bg-red-950/50 px-4 py-3 text-sm text-red-200"
          >
            {error}
          </div>
        )}

        {connected.length === 0 ? (
          <div className="mt-8 rounded-xl border border-dashed border-slate-800 py-16 text-center">
            <p className="text-slate-400">No repositories connected yet.</p>
            <button
              onClick={openPicker}
              className="mt-4 text-blue-400 underline-offset-4 hover:underline"
            >
              Connect your first repository
            </button>
          </div>
        ) : (
          <ul className="mt-8 divide-y divide-slate-800 overflow-hidden rounded-xl border border-slate-800">
            {connected.map((repo) => (
              <li
                key={repo.id}
                className="flex items-center justify-between bg-slate-900/40 px-5 py-4"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <a
                      href={repo.htmlUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="truncate font-medium text-white hover:text-blue-400"
                    >
                      {repo.fullName}
                    </a>
                    {repo.private && (
                      <span className="rounded border border-slate-700 px-1.5 py-0.5 text-xs text-slate-400">
                        private
                      </span>
                    )}
                  </div>
                  {repo.description && (
                    <p className="mt-0.5 truncate text-sm text-slate-500">
                      {repo.description}
                    </p>
                  )}
                </div>
                <button
                  onClick={() => handleDisconnect(repo)}
                  disabled={busyRepo === repo.fullName}
                  className="ml-4 shrink-0 rounded border border-slate-700 px-3 py-1.5 text-sm text-slate-300 transition hover:border-red-800 hover:text-red-300 disabled:opacity-50"
                >
                  {busyRepo === repo.fullName ? 'Removing…' : 'Disconnect'}
                </button>
              </li>
            ))}
          </ul>
        )}
              </>
            )}

            {activeTab === 'reviews' && (
              <RecentReviews onSelectReview={setSelectedReview} />
            )}
          </>
        )}
      </main>

      {isPickerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 p-4 pt-20"
          onClick={() => setPickerOpen(false)}
        >
          <div
            className="max-h-[70vh] w-full max-w-2xl overflow-hidden rounded-xl border border-slate-800 bg-slate-900 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
              <h2 className="font-semibold text-white">Connect a repository</h2>
              <button
                onClick={() => setPickerOpen(false)}
                className="text-slate-400 hover:text-white"
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            {!available ? (
              <p className="px-5 py-10 text-center text-slate-400">
                Loading your repositories…
              </p>
            ) : (
              <ul className="max-h-[55vh] divide-y divide-slate-800 overflow-y-auto">
                {available.map((repo) => (
                  <li
                    key={repo.githubRepoId}
                    className="flex items-center justify-between px-5 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm text-white">
                        {repo.fullName}
                      </p>
                      {!repo.canConnect && (
                        <p className="text-xs text-amber-500/80">
                          Needs admin access to install a webhook
                        </p>
                      )}
                    </div>
                    <button
                      onClick={() => handleConnect(repo)}
                      disabled={
                        repo.connected ||
                        !repo.canConnect ||
                        busyRepo === repo.fullName
                      }
                      className="ml-4 shrink-0 rounded bg-blue-600 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
                    >
                      {repo.connected
                        ? 'Connected'
                        : busyRepo === repo.fullName
                          ? 'Connecting…'
                          : 'Connect'}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
