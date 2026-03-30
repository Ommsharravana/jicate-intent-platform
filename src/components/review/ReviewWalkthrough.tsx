'use client';

/**
 * ReviewWalkthrough — guided feature-by-feature review with product demo tone.
 *
 * Phases:
 *   welcome → reviewing (per feature) → summary → submitted → delivered
 *
 * Usage:
 *   <ReviewWalkthrough
 *     solutionId="uuid"
 *     solutionName="Raagam Exports Portal"
 *     review={clientReview}
 *     items={clientReviewItems}
 *   />
 */

import { useState, useCallback } from 'react';
import { Progress } from '@/components/ui/progress';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { CheckCircle, ChevronLeft, ChevronRight, LayoutGrid } from 'lucide-react';
import { FeatureReviewCard } from './FeatureReviewCard';
import { ReviewSummary } from './ReviewSummary';
import type { ClientReview, ClientReviewItem, ReviewVerdict } from '@/types/database';

interface ReviewWalkthroughProps {
  solutionId: string;
  solutionName: string;
  review: ClientReview;
  items: ClientReviewItem[];
}

type Phase = 'welcome' | 'reviewing' | 'summary' | 'submitted';

export function ReviewWalkthrough({
  solutionId,
  solutionName,
  review,
  items: initialItems,
}: ReviewWalkthroughProps) {
  const [phase, setPhase] = useState<Phase>(() => {
    // Resume where the client left off
    if (review.status === 'completed') return 'submitted';
    const anyRated = initialItems.some(i => i.verdict !== null);
    return anyRated ? 'reviewing' : 'welcome';
  });

  // Mutable local items — updated optimistically as client rates features
  const [items, setItems] = useState<ClientReviewItem[]>(initialItems);
  const [currentIndex, setCurrentIndex] = useState(() => {
    // Resume at first unrated feature
    const firstUnrated = initialItems.findIndex(i => i.verdict === null);
    return firstUnrated >= 0 ? firstUnrated : 0;
  });
  const [isSaving, setIsSaving] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ratedCount = items.filter(i => i.verdict !== null).length;
  const progressPercent = items.length > 0 ? (ratedCount / items.length) * 100 : 0;
  const allRated = ratedCount === items.length;

  const approvedItems = items.filter(i => i.verdict === 'approved');
  const needsChangeItems = items.filter(i => i.verdict === 'needs_changes');

  // Save a single feature rating via API
  const handleVerdict = useCallback(
    async (itemId: string, verdict: ReviewVerdict, comment: string) => {
      setIsSaving(true);
      setError(null);
      try {
        const res = await fetch(`/api/client/solutions/${solutionId}/review`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ itemId, verdict, comment }),
        });

        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error ?? 'Failed to save rating');
        }

        // Optimistic update — reflect saved state locally
        setItems(prev =>
          prev.map(i =>
            i.id === itemId
              ? { ...i, verdict, feedback_type: comment.trim() ? 'fix' : null, comment: comment || null }
              : i
          )
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
      } finally {
        setIsSaving(false);
      }
    },
    [solutionId]
  );

  const handleApproveAll = async () => {
    setIsSaving(true);
    setError(null);
    try {
      // Fire all approvals in parallel
      const unrated = items.filter(i => i.verdict === null);
      await Promise.all(
        unrated.map(item =>
          fetch(`/api/client/solutions/${solutionId}/review`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ itemId: item.id, verdict: 'approved', comment: '' }),
          })
        )
      );
      setItems(prev => prev.map(i => ({ ...i, verdict: 'approved', comment: null })));
    } catch {
      setError('Something went wrong approving all features. Please try rating them individually.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubmitReview = async () => {
    setIsSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/client/solutions/${solutionId}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reviewId: review.id }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? 'Failed to submit review');
      }

      setPhase('submitted');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // -----------------------------------------------------------------------
  // Phase: Welcome
  // -----------------------------------------------------------------------
  if (phase === 'welcome') {
    return (
      <div className="max-w-2xl mx-auto space-y-6">
        <Card className="border-blue-100 bg-gradient-to-b from-blue-50 to-white">
          <CardHeader className="text-center pb-4">
            <div className="w-16 h-16 rounded-full bg-blue-600 flex items-center justify-center mx-auto mb-4">
              <LayoutGrid className="w-8 h-8 text-white" />
            </div>
            <CardTitle className="text-2xl font-bold text-gray-900">
              Here&apos;s what we&apos;ve built for you!
            </CardTitle>
            <p className="text-gray-600 text-base mt-2 leading-relaxed">
              Our team has completed the first build of your application. Let&apos;s walk through everything together — feature by feature.
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="bg-white border border-blue-100 rounded-lg p-4 space-y-3">
              <p className="text-sm font-semibold text-gray-700">
                How this works:
              </p>
              <div className="space-y-2 text-sm text-gray-600">
                <div className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-xs flex items-center justify-center mt-0.5 flex-shrink-0 font-medium">
                    1
                  </span>
                  <span>
                    We&apos;ll show you each feature side-by-side — what you asked for, and what we built.
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-xs flex items-center justify-center mt-0.5 flex-shrink-0 font-medium">
                    2
                  </span>
                  <span>
                    For each feature, tell us if it &ldquo;Looks good&rdquo; or &ldquo;Needs changes&rdquo;.
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-xs flex items-center justify-center mt-0.5 flex-shrink-0 font-medium">
                    3
                  </span>
                  <span>
                    If anything needs adjusting, add a note and our team will follow up.
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-gray-50 rounded-lg p-3 flex items-center justify-between">
              <span className="text-sm text-gray-600">
                <strong>{items.length}</strong> feature{items.length !== 1 ? 's' : ''} to review
              </span>
              <span className="text-xs text-gray-400">Takes about 5–10 minutes</span>
            </div>

            <Button
              onClick={() => setPhase('reviewing')}
              className="w-full py-5 text-base font-semibold bg-blue-600 hover:bg-blue-700"
              size="lg"
            >
              Start walkthrough
              <ChevronRight className="w-5 h-5 ml-1" />
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // -----------------------------------------------------------------------
  // Phase: Submitted (complete)
  // -----------------------------------------------------------------------
  if (phase === 'submitted') {
    const allApprovedFinal =
      review.needs_changes_count === 0 ||
      (items.length > 0 && items.every(i => i.verdict === 'approved'));

    return (
      <div className="max-w-2xl mx-auto space-y-6">
        <Card
          className={`text-center ${
            allApprovedFinal ? 'border-green-200 bg-green-50' : 'border-blue-100 bg-blue-50/50'
          }`}
        >
          <CardHeader className="pb-2">
            <div
              className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-3 ${
                allApprovedFinal ? 'bg-green-100' : 'bg-blue-100'
              }`}
            >
              <CheckCircle
                className={`w-8 h-8 ${allApprovedFinal ? 'text-green-600' : 'text-blue-600'}`}
              />
            </div>
            <CardTitle className="text-2xl font-bold text-gray-900">
              {allApprovedFinal ? 'Your app is live!' : "We're working on your feedback"}
            </CardTitle>
            <p className="text-gray-600 text-base mt-2 leading-relaxed">
              {allApprovedFinal
                ? 'All features were approved. Your application is ready to use.'
                : 'Our team is reviewing your feedback and will reach out shortly with next steps.'}
            </p>
          </CardHeader>

          {review.preview_url && allApprovedFinal && (
            <CardContent>
              <a
                href={review.preview_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-6 py-3 bg-green-600 text-white text-sm font-semibold rounded-lg hover:bg-green-700 transition-colors"
              >
                Open your application
                <ChevronRight className="w-4 h-4" />
              </a>
            </CardContent>
          )}
        </Card>

        {/* Permanent request changes card */}
        <Card className="border-gray-100">
          <CardContent className="py-5">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0">
                <CheckCircle className="w-4 h-4 text-gray-500" />
              </div>
              <div>
                <p className="text-sm font-medium text-gray-800">
                  Need changes in the future?
                </p>
                <p className="text-xs text-gray-500 mt-1 leading-relaxed">
                  You can return to this page at any time to request changes. Our team is here to keep your application running smoothly.
                </p>
                <a
                  href={`mailto:${process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? 'hello@jicate.in'}?subject=Change request for ${solutionName}`}
                  className="inline-block mt-2 text-xs text-blue-600 hover:text-blue-700 underline"
                >
                  Contact our team
                </a>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // -----------------------------------------------------------------------
  // Phase: Summary
  // -----------------------------------------------------------------------
  if (phase === 'summary') {
    return (
      <div className="space-y-6">
        {/* Back button */}
        <button
          onClick={() => { setPhase('reviewing'); setCurrentIndex(items.length - 1); }}
          className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700"
        >
          <ChevronLeft className="w-4 h-4" />
          Back to review
        </button>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg p-3">
            {error}
          </div>
        )}

        <ReviewSummary
          approvedCount={approvedItems.length}
          totalCount={items.length}
          needsChangeItems={needsChangeItems}
          onSubmit={handleSubmitReview}
          isSubmitting={isSubmitting}
        />
      </div>
    );
  }

  // -----------------------------------------------------------------------
  // Phase: Reviewing (main walkthrough)
  // -----------------------------------------------------------------------
  const currentItem = items[currentIndex];
  const isLastFeature = currentIndex === items.length - 1;
  const currentRated = currentItem?.verdict !== null;

  return (
    <div className="space-y-5">
      {/* Progress header */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-sm">
          <span className="font-medium text-gray-700">
            {solutionName} — Review
          </span>
          <span className="text-gray-500 tabular-nums">
            {ratedCount} of {items.length} reviewed
          </span>
        </div>
        <Progress value={progressPercent} className="h-2" />
        <div className="flex justify-between text-xs text-gray-400">
          <span>Feature {currentIndex + 1} of {items.length}</span>
          {allRated && (
            <span className="text-green-600 font-medium">All features reviewed!</span>
          )}
        </div>
      </div>

      {/* Dot navigation */}
      <div className="flex gap-1.5 flex-wrap">
        {items.map((item, idx) => (
          <button
            key={item.id}
            onClick={() => setCurrentIndex(idx)}
            disabled={isSaving}
            className={`w-3 h-3 rounded-full transition-all ${
              idx === currentIndex
                ? 'ring-2 ring-blue-500 ring-offset-1'
                : ''
            } ${
              item.verdict === 'approved'
                ? 'bg-green-500'
                : item.verdict === 'needs_changes'
                ? 'bg-amber-500'
                : 'bg-gray-200'
            }`}
            title={`${item.feature_name}${item.verdict ? ` (${item.verdict === 'approved' ? 'approved' : 'needs changes'})` : ''}`}
          />
        ))}
      </div>

      {/* Current feature card */}
      {currentItem && (
        <FeatureReviewCard
          key={currentItem.id}
          item={currentItem}
          previewUrl={review.preview_url}
          featureIndex={currentIndex}
          totalFeatures={items.length}
          onVerdict={handleVerdict}
          isSaving={isSaving}
        />
      )}

      {/* Error display */}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg p-3">
          {error}
        </div>
      )}

      {/* Navigation controls */}
      <div className="flex items-center justify-between pt-1">
        <Button
          variant="outline"
          onClick={() => { setCurrentIndex(prev => prev - 1); setError(null); }}
          disabled={currentIndex === 0 || isSaving}
          size="sm"
        >
          <ChevronLeft className="w-4 h-4 mr-1" />
          Previous
        </Button>

        <div className="flex gap-2">
          {/* Approve all shortcut */}
          {!allRated && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleApproveAll}
              disabled={isSaving}
              className="text-green-700 border-green-200 hover:bg-green-50"
            >
              Approve all
            </Button>
          )}

          {isLastFeature ? (
            <Button
              onClick={() => { setError(null); setPhase('summary'); }}
              disabled={isSaving || !allRated}
              size="sm"
              className="bg-blue-600 hover:bg-blue-700"
            >
              {allRated ? 'Review summary' : `${items.length - ratedCount} remaining`}
              <ChevronRight className="w-4 h-4 ml-1" />
            </Button>
          ) : (
            <Button
              onClick={() => { setCurrentIndex(prev => prev + 1); setError(null); }}
              disabled={isSaving || !currentRated}
              size="sm"
              className="bg-blue-600 hover:bg-blue-700"
            >
              Next
              <ChevronRight className="w-4 h-4 ml-1" />
            </Button>
          )}
        </div>
      </div>

      {/* Skip to summary if all features rated */}
      {allRated && !isLastFeature && (
        <div className="text-center">
          <button
            onClick={() => setPhase('summary')}
            className="text-sm text-blue-600 hover:text-blue-700 underline"
          >
            All features reviewed — go to summary
          </button>
        </div>
      )}
    </div>
  );
}
