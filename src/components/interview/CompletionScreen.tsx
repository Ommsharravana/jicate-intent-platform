'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { IntentScore } from './IntentScore';
import type { IntentScore as IntentScoreType } from '@/lib/intent-score';

interface CompletionScreenProps {
  stats: {
    capabilities: number;
    questions: number;
  };
  intentScore: IntentScoreType | null;
  onGeneratePRD: () => Promise<void>;
  isLoading?: boolean;
}

export function CompletionScreen({
  stats,
  intentScore,
  onGeneratePRD,
  isLoading,
}: CompletionScreenProps) {
  const [showDetails, setShowDetails] = useState(false);

  return (
    <div className="w-full max-w-xl mx-auto space-y-6">
      {/* Celebration Header */}
      <Card className="text-center">
        <CardHeader>
          <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center mx-auto mb-4">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-8 h-8 text-green-600"
            >
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </div>
          <CardTitle className="text-2xl">Interview Complete!</CardTitle>
          <CardDescription className="text-base">
            You answered {stats.questions} questions across {stats.capabilities} capabilities.
          </CardDescription>
        </CardHeader>
      </Card>

      {/* Intent Score */}
      {intentScore && (
        <div className="space-y-2">
          <IntentScore score={intentScore} showDetails={showDetails} />
          <button
            onClick={() => setShowDetails(!showDetails)}
            className="text-sm text-muted-foreground hover:text-foreground underline w-full text-center"
          >
            {showDetails ? 'Hide details' : 'Show detailed breakdown'}
          </button>
        </div>
      )}

      {/* Action Buttons */}
      <Card>
        <CardContent className="pt-6 space-y-4">
          {intentScore && intentScore.readiness === 'not_ready' ? (
            <div className="text-center space-y-4">
              <p className="text-sm text-amber-700 bg-amber-50 p-3 rounded-lg">
                Your specification has some gaps. You can still generate it, but consider adding more detail for better results.
              </p>
              <Button
                onClick={onGeneratePRD}
                disabled={isLoading}
                variant="outline"
                className="w-full"
                size="lg"
              >
                {isLoading ? 'Generating...' : 'Generate Anyway'}
              </Button>
            </div>
          ) : (
            <Button
              onClick={onGeneratePRD}
              disabled={isLoading}
              className="w-full"
              size="lg"
            >
              {isLoading ? 'Generating specification...' : 'View Your Specification'}
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
