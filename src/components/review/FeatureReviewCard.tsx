'use client';

/**
 * FeatureReviewCard — side-by-side spec summary + live preview per feature.
 *
 * Usage:
 *   <FeatureReviewCard
 *     item={reviewItem}
 *     previewUrl="https://preview.example.com/feature"
 *     featureIndex={0}
 *     totalFeatures={8}
 *     onVerdict={(id, verdict, comment) => { ... }}
 *     isSaving={false}
 *   />
 */

import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { CheckCircle, AlertCircle, ExternalLink, RefreshCw } from 'lucide-react';
import type { ClientReviewItem, ReviewVerdict } from '@/types/database';

interface FeatureReviewCardProps {
  item: ClientReviewItem;
  previewUrl: string | null;
  featureIndex: number;
  totalFeatures: number;
  onVerdict: (itemId: string, verdict: ReviewVerdict, comment: string) => Promise<void>;
  isSaving: boolean;
}

type IframeState = 'loading' | 'loaded' | 'error';

export function FeatureReviewCard({
  item,
  previewUrl,
  featureIndex,
  totalFeatures,
  onVerdict,
  isSaving,
}: FeatureReviewCardProps) {
  const [verdict, setVerdict] = useState<ReviewVerdict | null>(item.verdict);
  const [comment, setComment] = useState(item.comment ?? '');
  const [showComment, setShowComment] = useState(item.verdict === 'needs_changes');
  const [iframeState, setIframeState] = useState<IframeState>('loading');
  const [isSavingLocal, setIsSavingLocal] = useState(false);

  const handleVerdict = async (v: ReviewVerdict) => {
    const isNeedsChanges = v === 'needs_changes';
    setVerdict(v);
    setShowComment(isNeedsChanges);

    // For "Looks good", save immediately without requiring a comment
    if (!isNeedsChanges) {
      setIsSavingLocal(true);
      try {
        await onVerdict(item.id, v, '');
      } finally {
        setIsSavingLocal(false);
      }
    }
  };

  const handleSaveComment = async () => {
    if (!verdict) return;
    if (verdict === 'needs_changes' && !comment.trim()) return;

    setIsSavingLocal(true);
    try {
      await onVerdict(item.id, verdict, comment.trim());
    } finally {
      setIsSavingLocal(false);
    }
  };

  const isBusy = isSaving || isSavingLocal;
  const isRated = item.verdict !== null;
  const savedVerdict = item.verdict;

  return (
    <Card
      className={`w-full transition-all duration-200 ${
        savedVerdict === 'approved'
          ? 'border-green-200 bg-green-50/20'
          : savedVerdict === 'needs_changes'
          ? 'border-amber-200 bg-amber-50/20'
          : 'border-gray-200'
      }`}
    >
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {savedVerdict === 'approved' && (
              <CheckCircle className="w-5 h-5 text-green-600 flex-shrink-0" />
            )}
            {savedVerdict === 'needs_changes' && (
              <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0" />
            )}
            {!savedVerdict && (
              <div className="w-5 h-5 rounded-full border-2 border-gray-300 flex-shrink-0" />
            )}
            <CardTitle className="text-base font-semibold text-gray-900">
              {item.feature_name}
            </CardTitle>
          </div>
          <span className="text-xs text-gray-400 tabular-nums">
            {featureIndex + 1} / {totalFeatures}
          </span>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Side-by-side panels */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Left: What you asked for */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
              What you asked for
            </p>
            <div className="bg-white border border-gray-100 rounded-lg p-4 min-h-[140px]">
              <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-line">
                {item.spec_summary}
              </p>
            </div>
          </div>

          {/* Right: What we built — live preview iframe */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                What we built
              </p>
              {previewUrl && (
                <a
                  href={previewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-blue-600 hover:text-blue-700"
                >
                  Open full preview
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>

            <div className="relative border border-gray-200 rounded-lg overflow-hidden min-h-[140px] bg-gray-50">
              {previewUrl ? (
                <>
                  {iframeState === 'loading' && (
                    <div className="absolute inset-0 flex items-center justify-center bg-gray-50">
                      <div className="text-center space-y-2">
                        <RefreshCw className="w-6 h-6 text-gray-400 animate-spin mx-auto" />
                        <p className="text-xs text-gray-500">Loading preview...</p>
                      </div>
                    </div>
                  )}
                  {iframeState === 'error' && (
                    <div className="absolute inset-0 flex items-center justify-center bg-gray-50 p-4">
                      <div className="text-center space-y-2">
                        <AlertCircle className="w-8 h-8 text-amber-400 mx-auto" />
                        <p className="text-sm text-gray-600 font-medium">
                          Live demo is loading
                        </p>
                        <p className="text-xs text-gray-400">
                          Please try again shortly or open the full preview
                        </p>
                        {previewUrl && (
                          <a
                            href={previewUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-blue-600 hover:text-blue-700 underline"
                          >
                            Open in new tab
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  )}
                  <iframe
                    src={previewUrl}
                    className={`w-full h-[280px] transition-opacity duration-300 ${
                      iframeState === 'loaded' ? 'opacity-100' : 'opacity-0'
                    }`}
                    onLoad={() => setIframeState('loaded')}
                    onError={() => setIframeState('error')}
                    sandbox="allow-scripts allow-same-origin allow-forms"
                    title={`Preview of ${item.feature_name}`}
                  />
                </>
              ) : (
                <div className="flex items-center justify-center h-[140px] p-4">
                  <div className="text-center space-y-1">
                    <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center mx-auto">
                      <RefreshCw className="w-4 h-4 text-blue-500" />
                    </div>
                    <p className="text-sm text-gray-500">Preview coming soon</p>
                    <p className="text-xs text-gray-400">
                      Our team is preparing the live demo
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Rating buttons */}
        <div className="pt-1">
          <p className="text-sm text-gray-600 mb-3 font-medium">
            Does this match what you had in mind?
          </p>
          <div className="flex gap-3">
            <button
              onClick={() => handleVerdict('approved')}
              disabled={isBusy}
              className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg border-2 text-sm font-medium transition-all ${
                isBusy ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
              } ${
                verdict === 'approved'
                  ? 'border-green-500 bg-green-50 text-green-800'
                  : 'border-gray-200 bg-white text-gray-700 hover:border-green-300 hover:bg-green-50/50'
              }`}
            >
              <CheckCircle
                className={`w-4 h-4 ${
                  verdict === 'approved' ? 'text-green-600' : 'text-gray-400'
                }`}
              />
              Looks good
            </button>

            <button
              onClick={() => handleVerdict('needs_changes')}
              disabled={isBusy}
              className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg border-2 text-sm font-medium transition-all ${
                isBusy ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
              } ${
                verdict === 'needs_changes'
                  ? 'border-amber-500 bg-amber-50 text-amber-800'
                  : 'border-gray-200 bg-white text-gray-700 hover:border-amber-300 hover:bg-amber-50/50'
              }`}
            >
              <AlertCircle
                className={`w-4 h-4 ${
                  verdict === 'needs_changes' ? 'text-amber-600' : 'text-gray-400'
                }`}
              />
              Needs changes
            </button>
          </div>
        </div>

        {/* Comment box — shown when "Needs changes" is selected */}
        {showComment && verdict === 'needs_changes' && (
          <div className="space-y-2 pt-1">
            <label className="text-sm font-medium text-gray-700">
              What would you like us to change?
              <span className="text-amber-600 ml-1">*</span>
            </label>
            <Textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Describe what needs to be different. The more specific, the better — e.g. 'The approval button should be green, not blue' or 'Add a search filter to this list'."
              className="min-h-[100px] text-sm resize-none"
              disabled={isBusy}
            />
            <div className="flex items-center justify-between">
              <p className="text-xs text-gray-400">
                {comment.trim().length === 0
                  ? 'Please describe the change needed'
                  : `${comment.trim().length} characters`}
              </p>
              <Button
                size="sm"
                onClick={handleSaveComment}
                disabled={isBusy || !comment.trim()}
                className="bg-amber-600 hover:bg-amber-700 text-white"
              >
                {isSavingLocal ? 'Saving...' : 'Save feedback'}
              </Button>
            </div>
          </div>
        )}

        {/* Saved confirmation */}
        {isRated && !isSavingLocal && (
          <div
            className={`flex items-center gap-2 text-xs py-2 px-3 rounded-lg ${
              savedVerdict === 'approved'
                ? 'bg-green-50 text-green-700'
                : 'bg-amber-50 text-amber-700'
            }`}
          >
            {savedVerdict === 'approved' ? (
              <>
                <CheckCircle className="w-3.5 h-3.5" />
                Marked as approved
              </>
            ) : (
              <>
                <AlertCircle className="w-3.5 h-3.5" />
                Feedback recorded — our team will follow up
              </>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
