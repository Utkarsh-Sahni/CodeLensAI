'use client';

import { useEffect, useState } from 'react';
import { fetchReviews } from '../../lib/api';

interface Review {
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
}

// eslint-disable-next-line no-unused-vars
export function RecentReviews({ onSelectReview }: { onSelectReview: (id: string) => void }) {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const data = await fetchReviews(10, 0);
        setReviews(data.reviews);
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setIsLoading(false);
      }
    })();
  }, []);

  if (isLoading) {
    return <div className="text-slate-400">Loading reviews...</div>;
  }

  if (error) {
    return <div className="text-red-400">Error: {error}</div>;
  }

  if (reviews.length === 0) {
    return <div className="text-slate-400">No reviews yet. Open a PR to trigger a review.</div>;
  }

  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-bold text-white">Recent Reviews</h2>
      <div className="space-y-2">
        {reviews.map((review) => (
          <button
            key={review.id}
            onClick={() => onSelectReview(review.id)}
            className="w-full text-left rounded-lg border border-slate-800 bg-slate-900/40 p-4 transition hover:border-slate-700 hover:bg-slate-900/60"
          >
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <a
                    href={review.repository.htmlUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-white hover:text-blue-400"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {review.repository.fullName}
                  </a>
                  <span className="text-slate-400">#{review.prNumber}</span>
                  <span
                    className={`rounded px-2 py-1 text-xs font-medium ${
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
                <p className="mt-2 text-sm text-slate-300">{review.prTitle}</p>
                {review.summary && (
                  <p className="mt-1 text-sm text-slate-400">{review.summary}</p>
                )}
                <div className="mt-2 flex items-center gap-4 text-xs text-slate-500">
                  <span>{review.findingsSummary.total} findings</span>
                  <span>{new Date(review.createdAt).toLocaleDateString()}</span>
                </div>
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
