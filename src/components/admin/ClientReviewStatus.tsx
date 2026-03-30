'use client';

/**
 * ClientReviewStatus — Admin view of the client's review progress.
 *
 * Usage:
 *   <ClientReviewStatus solution={selectedSolution} onClose={() => ...} />
 */

import { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import type { ClientReview, ClientReviewItem, ReviewVerdict } from '@/types/database';

interface Solution {
  id: string;
  name: string;
  client_name?: string | null;
  client_email?: string | null;
}

interface ClientReviewStatusProps {
  solution: Solution;
  onClose: () => void;
}

const VERDICT_CONFIG: Record<ReviewVerdict, { label: string; color: string; bg: string }> = {
  approved: { label: 'Approved', color: 'text-green-700', bg: 'bg-green-50 border-green-200' },
  needs_changes: { label: 'Needs changes', color: 'text-red-700', bg: 'bg-red-50 border-red-200' },
};

function VerdictBadge({ verdict }: { verdict: ReviewVerdict | null }) {
  if (!verdict) {
    return (
      <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-400 border border-gray-200">
        Not reviewed
      </span>
    );
  }
  const cfg = VERDICT_CONFIG[verdict];
  return (
    <span className={`text-xs px-2 py-0.5 rounded-full font-medium border ${cfg.bg} ${cfg.color}`}>
      {cfg.label}
    </span>
  );
}

export default function ClientReviewStatus({
  solution,
  onClose,
}: ClientReviewStatusProps) {
  const [review, setReview] = useState<ClientReview | null>(null);
  const [items, setItems] = useState<ClientReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchReview = useCallback(async () => {
    try {
      // Use the client review API — check if a GET endpoint exists, otherwise fall back
      const res = await fetch(`/api/admin/solutions/${solution.id}/review`, {
        credentials: 'include',
      });
      if (res.status === 404 || res.status === 405) {
        // No GET route exists yet — handle gracefully
        setError('Review status API not available yet.');
        return;
      }
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || 'Failed to load review status');
        return;
      }
      const data = await res.json();
      setReview(data.review || null);
      setItems(data.items || []);
    } catch {
      setError('Network error loading review status.');
    } finally {
      setLoading(false);
    }
  }, [solution.id]);

  useEffect(() => {
    fetchReview();
  }, [fetchReview]);

  const approvedItems = items.filter(i => i.verdict === 'approved');
  const needsChangesItems = items.filter(i => i.verdict === 'needs_changes');
  const pendingItems = items.filter(i => !i.verdict);
  const totalReviewed = items.filter(i => i.verdict).length;
  const progressPct = items.length > 0 ? Math.round((totalReviewed / items.length) * 100) : 0;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex justify-between items-start">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Client Review Status</h2>
          <p className="text-sm text-gray-500 mt-0.5">{solution.name}</p>
          {solution.client_name && (
            <p className="text-xs text-gray-400">
              {solution.client_name}
              {solution.client_email ? ` · ${solution.client_email}` : ''}
            </p>
          )}
        </div>
        <button
          onClick={onClose}
          className="text-gray-400 hover:text-gray-600 text-2xl leading-none"
        >
          &times;
        </button>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-md px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-gray-400">Loading review status...</p>
      ) : !review ? (
        <div className="text-center py-12 text-gray-400">
          <p className="text-lg mb-2">No client review created yet</p>
          <p className="text-sm">
            After a successful build, use the Build &amp; Validate panel to send the preview to the client.
          </p>
        </div>
      ) : (
        <>
          {/* Status + progress */}
          <Card>
            <CardContent className="pt-5">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-medium ${
                    review.status === 'completed'
                      ? 'bg-green-100 text-green-700'
                      : review.status === 'in_progress'
                        ? 'bg-blue-100 text-blue-700'
                        : 'bg-gray-100 text-gray-600'
                  }`}>
                    {review.status === 'completed'
                      ? 'Review complete'
                      : review.status === 'in_progress'
                        ? 'In progress'
                        : 'Pending'}
                  </span>
                  {review.status === 'in_progress' && (
                    <span className="ml-2 text-sm text-gray-500">
                      {totalReviewed} of {items.length} features reviewed
                    </span>
                  )}
                </div>
                <div className="text-right">
                  <p className="text-2xl font-bold text-gray-800">{progressPct}%</p>
                  <p className="text-xs text-gray-400">Progress</p>
                </div>
              </div>

              {/* Progress bar */}
              <div className="w-full bg-gray-100 rounded-full h-2 mb-4">
                <div
                  className="h-2 rounded-full bg-blue-500 transition-all duration-500"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              {/* Summary counts */}
              <div className="flex flex-wrap gap-4 text-sm">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-green-500 inline-block" />
                  <span className="text-gray-700 font-medium">{approvedItems.length}</span>
                  <span className="text-gray-500">approved</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block" />
                  <span className="text-gray-700 font-medium">{needsChangesItems.length}</span>
                  <span className="text-gray-500">need changes</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-gray-300 inline-block" />
                  <span className="text-gray-700 font-medium">{pendingItems.length}</span>
                  <span className="text-gray-500">pending</span>
                </div>
              </div>

              {/* Preview URL */}
              {review.preview_url && (
                <div className="mt-3 pt-3 border-t border-gray-100">
                  <p className="text-xs text-gray-500 mb-1">Preview URL</p>
                  <a
                    href={review.preview_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-blue-600 hover:underline font-mono break-all"
                  >
                    {review.preview_url}
                  </a>
                </div>
              )}

              {/* Timestamps */}
              <div className="mt-2 text-xs text-gray-400">
                Created {new Date(review.created_at).toLocaleDateString()}
                {review.completed_at && (
                  <> · Completed {new Date(review.completed_at).toLocaleDateString()}</>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Feature list */}
          {items.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-gray-700 mb-2">Feature Feedback</h3>
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {items.map(item => (
                  <div
                    key={item.id}
                    className={`border rounded-md px-4 py-3 ${
                      item.verdict === 'approved'
                        ? 'bg-green-50 border-green-200'
                        : item.verdict === 'needs_changes'
                          ? 'bg-red-50 border-red-200'
                          : 'bg-white border-gray-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-800">{item.feature_name}</p>
                        {item.comment && (
                          <p className="text-xs text-gray-600 mt-1 italic">
                            &ldquo;{item.comment}&rdquo;
                          </p>
                        )}
                        {item.feedback_type && item.verdict === 'needs_changes' && (
                          <p className="text-xs text-gray-400 mt-0.5">
                            Type: {item.feedback_type === 'fix' ? 'Fix required' : 'New requirement'}
                          </p>
                        )}
                      </div>
                      <div className="shrink-0">
                        <VerdictBadge verdict={item.verdict} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Needs changes section — highlight for admin action */}
          {needsChangesItems.length > 0 && review.status === 'completed' && (
            <div className="bg-orange-50 border border-orange-200 rounded-md px-4 py-3">
              <p className="text-sm font-medium text-orange-800 mb-1">
                {needsChangesItems.length} feature{needsChangesItems.length !== 1 ? 's' : ''} need attention
              </p>
              <p className="text-xs text-orange-700">
                The client has flagged these for changes. Review the comments above and plan a rebuild or amendment cycle.
              </p>
            </div>
          )}

          {review.status === 'completed' && needsChangesItems.length === 0 && (
            <div className="bg-green-50 border border-green-200 rounded-md px-4 py-3 text-center">
              <p className="text-2xl mb-1">&#127881;</p>
              <p className="text-green-800 font-semibold">All features approved!</p>
              <p className="text-green-700 text-sm">The client is happy with the delivered application.</p>
            </div>
          )}
        </>
      )}

      <Button variant="outline" onClick={onClose}>Close</Button>
    </div>
  );
}
