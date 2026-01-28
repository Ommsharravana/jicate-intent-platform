'use client';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

interface CompletionScreenProps {
  stats: {
    capabilities: number;
    questions: number;
  };
  onGeneratePRD: () => Promise<void>;
  isLoading?: boolean;
}

export function CompletionScreen({
  stats,
  onGeneratePRD,
  isLoading,
}: CompletionScreenProps) {
  return (
    <Card className="w-full max-w-xl mx-auto text-center">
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
          We now have a complete picture of what you need.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Button
          onClick={onGeneratePRD}
          disabled={isLoading}
          className="w-full"
          size="lg"
        >
          {isLoading ? 'Generating specification...' : 'View Your Specification'}
        </Button>
      </CardContent>
    </Card>
  );
}
