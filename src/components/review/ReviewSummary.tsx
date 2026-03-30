'use client';

/**
 * ReviewSummary — final screen shown after all features are rated.
 *
 * Usage:
 *   <ReviewSummary
 *     approvedCount={6}
 *     totalCount={8}
 *     needsChangeItems={[{ id, feature_name, comment }]}
 *     onSubmit={handleSubmit}
 *     isSubmitting={false}
 *   />
 */

import { CheckCircle, AlertCircle, PartyPopper, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { ClientReviewItem } from '@/types/database';

interface ReviewSummaryProps {
  approvedCount: number;
  totalCount: number;
  needsChangeItems: ClientReviewItem[];
  onSubmit: () => Promise<void>;
  isSubmitting: boolean;
}

export function ReviewSummary({
  approvedCount,
  totalCount,
  needsChangeItems,
  onSubmit,
  isSubmitting,
}: ReviewSummaryProps) {
  const needsChangesCount = needsChangeItems.length;
  const allApproved = needsChangesCount === 0;
  const approvalPercent = totalCount > 0 ? Math.round((approvedCount / totalCount) * 100) : 0;

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Header */}
      <Card
        className={`text-center ${
          allApproved ? 'border-green-200 bg-green-50' : 'border-blue-100 bg-blue-50/50'
        }`}
      >
        <CardHeader className="pb-2">
          <div
            className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-3 ${
              allApproved ? 'bg-green-100' : 'bg-blue-100'
            }`}
          >
            {allApproved ? (
              <PartyPopper className="w-8 h-8 text-green-600" />
            ) : (
              <AlertCircle className="w-8 h-8 text-blue-600" />
            )}
          </div>
          <CardTitle className="text-2xl font-bold text-gray-900">
            {allApproved ? 'Everything looks great!' : 'Review complete'}
          </CardTitle>
          <p className="text-gray-600 text-base mt-1">
            {allApproved
              ? 'You approved all features. We will move forward to the final steps.'
              : `You approved ${approvedCount} of ${totalCount} features. We will follow up on the ${needsChangesCount === 1 ? 'one' : needsChangesCount} that need${needsChangesCount === 1 ? 's' : ''} changes.`}
          </p>
        </CardHeader>
      </Card>

      {/* Score breakdown */}
      <Card>
        <CardContent className="pt-5 pb-5 space-y-4">
          <p className="text-sm font-semibold text-gray-700 mb-3">Your review at a glance</p>

          {/* Approved */}
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-green-100 flex items-center justify-center flex-shrink-0">
              <CheckCircle className="w-4 h-4 text-green-600" />
            </div>
            <div className="flex-1">
              <div className="flex justify-between items-center mb-1">
                <span className="text-sm text-gray-700">Approved</span>
                <span className="text-sm font-semibold text-green-700">
                  {approvedCount} feature{approvedCount !== 1 ? 's' : ''}
                </span>
              </div>
              <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-green-500 transition-all duration-500"
                  style={{ width: `${approvalPercent}%` }}
                />
              </div>
            </div>
          </div>

          {/* Needs changes */}
          {needsChangesCount > 0 && (
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-amber-100 flex items-center justify-center flex-shrink-0">
                <AlertCircle className="w-4 h-4 text-amber-600" />
              </div>
              <div className="flex-1">
                <div className="flex justify-between items-center mb-1">
                  <span className="text-sm text-gray-700">Need changes</span>
                  <span className="text-sm font-semibold text-amber-700">
                    {needsChangesCount} feature{needsChangesCount !== 1 ? 's' : ''}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-amber-500 transition-all duration-500"
                    style={{ width: `${100 - approvalPercent}%` }}
                  />
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Items that need changes */}
      {needsChangesCount > 0 && (
        <Card className="border-amber-100">
          <CardContent className="pt-5 pb-5">
            <p className="text-sm font-semibold text-gray-700 mb-3">
              Features our team will follow up on:
            </p>
            <div className="space-y-3">
              {needsChangeItems.map((item) => (
                <div
                  key={item.id}
                  className="flex items-start gap-3 p-3 bg-amber-50 rounded-lg border border-amber-100"
                >
                  <AlertCircle className="w-4 h-4 text-amber-600 mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-gray-800">{item.feature_name}</p>
                    {item.comment && (
                      <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">
                        &ldquo;{item.comment}&rdquo;
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
            <p className="text-xs text-gray-500 mt-4">
              Our team will review your feedback and reach out with a few follow-up questions to make sure we get it exactly right.
            </p>
          </CardContent>
        </Card>
      )}

      {/* Submit CTA */}
      <div className="space-y-3">
        <Button
          onClick={onSubmit}
          disabled={isSubmitting}
          className={`w-full py-6 text-base font-semibold ${
            allApproved
              ? 'bg-green-600 hover:bg-green-700'
              : 'bg-blue-600 hover:bg-blue-700'
          }`}
          size="lg"
        >
          {isSubmitting ? (
            <span className="flex items-center gap-2">
              <span className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent" />
              Submitting your review...
            </span>
          ) : (
            <span className="flex items-center gap-2">
              {allApproved ? 'Submit and approve all' : 'Submit review'}
              <ArrowRight className="w-5 h-5" />
            </span>
          )}
        </Button>

        <p className="text-xs text-center text-gray-400">
          {allApproved
            ? 'Once submitted, our team will prepare the final delivery.'
            : 'Once submitted, our team will follow up on the items that need changes.'}
        </p>
      </div>
    </div>
  );
}
