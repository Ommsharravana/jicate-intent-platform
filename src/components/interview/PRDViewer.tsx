'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { IntentScore } from './IntentScore';
import type { PRD } from '@/types/database';
import type { IntentScore as IntentScoreType } from '@/lib/intent-score';

interface PRDViewerProps {
  prd: PRD;
  agencyName: string;
  intentScore: IntentScoreType | null;
  onSubmit: () => Promise<void>;
  isLoading?: boolean;
}

export function PRDViewer({
  prd,
  agencyName,
  intentScore,
  onSubmit,
  isLoading,
}: PRDViewerProps) {
  const [showScoreDetails, setShowScoreDetails] = useState(false);

  const handleDownload = () => {
    // Add intent score to downloaded content
    let downloadContent = prd.content;
    if (intentScore) {
      const scoreSection = `
---

## Intent-to-Action Score

**Overall Score:** ${intentScore.overallScore}% (Grade: ${intentScore.grade})
**Status:** ${intentScore.readiness === 'ready' ? 'Ready to Build' : intentScore.readiness === 'needs_work' ? 'Needs More Detail' : 'Not Ready'}

### Score Breakdown

| Level | Score | Description |
|-------|-------|-------------|
| Capture | ${intentScore.captureScore}% | Territory coverage |
| Validation | ${intentScore.validationScore}% | Confirmation steps |
| Buildability | ${intentScore.buildabilityScore}% | Developer readiness |

${intentScore.remainingQuestions.length > 0 ? `
### Remaining Questions for 100%

${intentScore.remainingQuestions.map(q => `- ${q}`).join('\n')}
` : ''}

---
`;
      // Insert score section after the Brief section
      downloadContent = downloadContent.replace(
        '---\n\n## Capabilities',
        scoreSection + '\n## Capabilities'
      );
    }

    const blob = new Blob([downloadContent], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'solution-specification.md';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="w-full max-w-4xl mx-auto space-y-4">
      {/* Intent Score Summary */}
      {intentScore && (
        <div className="space-y-2">
          <IntentScore score={intentScore} showDetails={showScoreDetails} />
          <button
            onClick={() => setShowScoreDetails(!showScoreDetails)}
            className="text-sm text-muted-foreground hover:text-foreground underline w-full text-center"
          >
            {showScoreDetails ? 'Hide score details' : 'Show score breakdown'}
          </button>
        </div>
      )}

      {/* PRD Content */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Your Solution Specification</CardTitle>
          <Button variant="outline" onClick={handleDownload}>
            Download
          </Button>
        </CardHeader>
        <CardContent>
          <div className="prose prose-sm max-w-none dark:prose-invert">
            <pre className="whitespace-pre-wrap text-sm bg-muted p-4 rounded-lg overflow-auto max-h-[500px]">
              {prd.content}
            </pre>
          </div>
        </CardContent>
      </Card>

      {/* Submit Card */}
      <Card>
        <CardContent className="pt-6 text-center">
          {intentScore && intentScore.readiness === 'ready' ? (
            <>
              <div className="mb-4 p-3 bg-green-50 border border-green-200 rounded-lg">
                <p className="text-sm text-green-800 font-medium">
                  Your specification scored {intentScore.overallScore}% — ready for development!
                </p>
              </div>
              <p className="text-muted-foreground mb-4">
                Ready to share this with {agencyName}?
              </p>
            </>
          ) : intentScore && intentScore.readiness === 'needs_work' ? (
            <>
              <div className="mb-4 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
                <p className="text-sm text-yellow-800">
                  Your specification scored {intentScore.overallScore}%. {agencyName} may have follow-up questions.
                </p>
              </div>
              <p className="text-muted-foreground mb-4">
                Submit anyway or improve your answers first?
              </p>
            </>
          ) : (
            <p className="text-muted-foreground mb-4">
              Ready to share this with {agencyName}?
            </p>
          )}

          <Button
            onClick={onSubmit}
            disabled={isLoading}
            className="w-full max-w-md"
            size="lg"
          >
            {isLoading ? 'Submitting...' : `Submit to ${agencyName}`}
          </Button>
          <p className="text-xs text-muted-foreground mt-4">
            {agencyName} will review and contact you within 24 hours.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
