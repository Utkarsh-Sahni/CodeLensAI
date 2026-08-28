'use client';

import { useEffect, useState } from 'react';
import { fetchReviewDetails, retryReview, postReviewComment } from '../../lib/api';

interface Finding {
  id: string;
  severity: string;
  category: string;
  title: string;
  message: string;
  filePath: string;
  startLine: number | null;
  endLine: number | null;
  suggestion: string | null;
}

interface ReviewData {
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
  findings: Finding[];
}

const SEVERITY_COLORS: Record<string, string> = {
  CRITICAL: 'bg-red-900/50 text-red-200',
  HIGH: 'bg-orange-900/50 text-orange-200',
  MEDIUM: 'bg-yellow-900/50 text-yellow-200',
  LOW: 'bg-blue-900/50 text-blue-200',
  INFO: 'bg-slate-800 text-slate-200',
};

export function ReviewDetail({ reviewId, onBack }: { reviewId: string; onBack: () => void }) {
  const [review, setReview] = useState<ReviewData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedSeverity, setSelectedSeverity] = useState<string | null>(null);
  const [isRetrying, setIsRetrying] = useState(false);
  const [isPosting, setIsPosting] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const data = await fetchReviewDetails(reviewId);
        setReview(data);
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setIsLoading(false);
      }
    })();
  }, [reviewId]);

  if (isLoading) {
    return <div className="text-slate-400">Loading review...</div>;
  }

  if (error || !review) {
    return (
      <div>
        <button onClick={onBack} className="mb-4 text-blue-400 hover:underline">
          ← Back
        </button>
        <div className="text-red-400">{error || 'Review not found'}</div>
      </div>
    );
  }

  const filteredFindings = selectedSeverity
    ? review.findings.filter((f) => f.severity === selectedSeverity)
    : review.findings;

  const severities = Array.from(new Set(review.findings.map((f) => f.severity)));

  const handleRetry = async () => {
    setIsRetrying(true);
    try {
      const result = await retryReview(reviewId);
      setSuccessMessage(result.message);
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setIsRetrying(false);
    }
  };

  const handlePostComment = async () => {
    setIsPosting(true);
    try {
      const result = await postReviewComment(reviewId);
      setSuccessMessage(result.message);
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setIsPosting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <button onClick={onBack} className="text-blue-400 hover:underline">
          ← Back to reviews
        </button>
        <div className="flex gap-2">
          {review?.status === 'FAILED' && (
            <button
              onClick={handleRetry}
              disabled={isRetrying}
              className="rounded bg-yellow-600 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-yellow-500 disabled:opacity-50"
            >
              {isRetrying ? 'Retrying…' : 'Retry Review'}
            </button>
          )}
          {review?.status === 'COMPLETED' && (
            <button
              onClick={handlePostComment}
              disabled={isPosting}
              className="rounded bg-green-600 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-green-500 disabled:opacity-50"
            >
              {isPosting ? 'Posting…' : 'Post to GitHub'}
            </button>
          )}
        </div>
      </div>

      <div className="rounded-lg border border-slate-800 bg-slate-900/40 p-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-bold text-white">{review.pullRequest.title}</h2>
            <p className="mt-1 text-slate-400">
              {review.pullRequest.repository.fullName} #{review.pullRequest.number}
            </p>
          </div>
          <span
            className={`rounded px-3 py-1 font-medium ${
              review.status === 'COMPLETED'
                ? 'bg-green-900/50 text-green-200'
                : review.status === 'FAILED'
                  ? 'bg-red-900/50 text-red-200'
                  : 'bg-yellow-900/50 text-yellow-200'
            }`}
          >
            {review.status}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-4 text-sm">
          <div>
            <p className="text-slate-500">Created</p>
            <p className="text-white">{new Date(review.createdAt).toLocaleString()}</p>
          </div>
          {review.completedAt && (
            <div>
              <p className="text-slate-500">Completed</p>
              <p className="text-white">{new Date(review.completedAt).toLocaleString()}</p>
            </div>
          )}
          <div>
            <p className="text-slate-500">Model</p>
            <p className="text-white">{review.model}</p>
          </div>
          <div>
            <p className="text-slate-500">Tokens</p>
            <p className="text-white">
              {review.tokens.input}in / {review.tokens.output}out
            </p>
          </div>
        </div>

        {review.summary && (
          <div className="mt-4 rounded bg-slate-800/50 p-3">
            <p className="text-sm text-slate-300">{review.summary}</p>
          </div>
        )}

        {successMessage && (
          <div className="mt-4 rounded bg-green-900/20 p-3 text-sm text-green-300">
            ✓ {successMessage}
          </div>
        )}

        {error && (
          <div className="mt-4 rounded bg-red-900/20 p-3 text-sm text-red-300">
            Error: {error}
          </div>
        )}

        {review.error && (
          <div className="mt-4 rounded bg-red-900/20 p-3 text-sm text-red-300">
            Review Error: {review.error}
          </div>
        )}
      </div>

      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-bold text-white">Findings ({review.findings.length})</h3>
          {severities.length > 1 && (
            <div className="flex gap-2">
              <button
                onClick={() => setSelectedSeverity(null)}
                className={`rounded px-3 py-1 text-sm transition ${
                  selectedSeverity === null
                    ? 'bg-blue-600 text-white'
                    : 'border border-slate-700 text-slate-300 hover:border-slate-600'
                }`}
              >
                All
              </button>
              {severities.map((sev) => (
                <button
                  key={sev}
                  onClick={() => setSelectedSeverity(sev)}
                  className={`rounded px-3 py-1 text-sm transition ${
                    selectedSeverity === sev
                      ? `${SEVERITY_COLORS[sev]} border border-current`
                      : 'border border-slate-700 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  {sev}
                </button>
              ))}
            </div>
          )}
        </div>

        {filteredFindings.length === 0 ? (
          <p className="text-slate-400">No findings</p>
        ) : (
          <div className="space-y-3">
            {filteredFindings.map((finding) => (
              <div
                key={finding.id}
                className="rounded-lg border border-slate-800 bg-slate-900/40 p-4"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className={`rounded px-2 py-1 text-xs font-medium ${SEVERITY_COLORS[finding.severity]}`}>
                        {finding.severity}
                      </span>
                      <span className="text-xs text-slate-400">{finding.category}</span>
                    </div>
                    <h4 className="mt-2 font-medium text-white">{finding.title}</h4>
                    <p className="mt-1 text-sm text-slate-300">{finding.message}</p>
                    <p className="mt-2 text-xs text-slate-500">
                      {finding.filePath}
                      {finding.startLine && `:${finding.startLine}`}
                    </p>
                    {finding.suggestion && (
                      <div className="mt-2 rounded bg-green-900/20 p-2">
                        <p className="text-xs text-green-300">
                          <span className="font-semibold">Suggestion:</span> {finding.suggestion}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
