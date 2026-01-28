'use client';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

interface WelcomeScreenProps {
  agencyName: string;
  agencyLogo?: string | null;
  solutionName: string;
  onStart: () => void;
}

export function WelcomeScreen({
  agencyName,
  agencyLogo,
  solutionName,
  onStart,
}: WelcomeScreenProps) {
  return (
    <Card className="w-full max-w-xl mx-auto">
      <CardHeader className="text-center">
        {agencyLogo && (
          <img
            src={agencyLogo}
            alt={agencyName}
            className="h-12 mx-auto mb-4 object-contain"
          />
        )}
        <CardTitle className="text-2xl">Welcome to your Solution Interview</CardTitle>
        <CardDescription className="text-base mt-2">
          {solutionName}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="text-center text-muted-foreground">
          <p className="mb-4">
            This AI-powered interview will help us understand exactly what you need.
            Answer at your own pace - you can leave and come back anytime.
          </p>
          <p className="text-sm">
            Estimated time: 45-60 minutes (can be spread over days)
          </p>
        </div>
        <Button
          onClick={onStart}
          className="w-full"
          size="lg"
        >
          Start Interview
        </Button>
        <p className="text-xs text-center text-muted-foreground">
          Powered by IntentCapture
        </p>
      </CardContent>
    </Card>
  );
}
