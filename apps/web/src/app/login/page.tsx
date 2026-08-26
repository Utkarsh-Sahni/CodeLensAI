'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { API_URL } from '../../lib/api';

const ERROR_MESSAGES: Record<string, string> = {
  access_denied: 'You cancelled the GitHub authorization.',
  invalid_state: 'Your login session expired. Please try again.',
  auth_failed: 'We could not complete sign-in. Please try again.',
};

function LoginCard() {
  const searchParams = useSearchParams();
  const error = searchParams.get('error');
  const message = error ? (ERROR_MESSAGES[error] ?? ERROR_MESSAGES.auth_failed) : null;

  return (
    <div className="w-full max-w-md">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 shadow-2xl">
        <h1 className="text-center text-3xl font-bold text-white">CodeLens AI</h1>
        <p className="mt-3 text-center text-slate-400">
          AI-powered code reviews for every pull request.
        </p>

        {message && (
          <div
            role="alert"
            className="mt-6 rounded-lg border border-red-900/60 bg-red-950/50 px-4 py-3 text-sm text-red-200"
          >
            {message}
          </div>
        )}

        {/*
          A plain link, not fetch(). The OAuth flow is a top-level browser
          navigation so GitHub can set its own cookies and redirect back.
        */}
        <a
          href={`${API_URL}/auth/github`}
          className="mt-8 flex w-full items-center justify-center gap-3 rounded-lg bg-white px-4 py-3 font-semibold text-slate-900 transition hover:bg-slate-200"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            className="h-5 w-5"
            fill="currentColor"
          >
            <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.42 7.42 0 0 1 2-.27c.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A7.995 7.995 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
          </svg>
          Continue with GitHub
        </a>
      </div>
    </div>
  );
}

export default function Login() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-950 to-slate-900 px-4">
      <Suspense fallback={<div className="text-slate-400">Loading…</div>}>
        <LoginCard />
      </Suspense>
    </main>
  );
}
