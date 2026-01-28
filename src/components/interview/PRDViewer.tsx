'use client';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { PRD } from '@/types/database';

interface PRDViewerProps {
  prd: PRD;
  agencyName: string;
  onSubmit: () => Promise<void>;
  isLoading?: boolean;
}

export function PRDViewer({
  prd,
  agencyName,
  onSubmit,
  isLoading,
}: PRDViewerProps) {
  const handleDownload = () => {
    const blob = new Blob([prd.content], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'project-specification.md';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="w-full max-w-4xl mx-auto space-y-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Your Project Specification</CardTitle>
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

      <Card>
        <CardContent className="pt-6 text-center">
          <p className="text-muted-foreground mb-4">
            Ready to share this with {agencyName}?
          </p>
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
