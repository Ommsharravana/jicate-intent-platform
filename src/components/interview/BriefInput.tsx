'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';

interface BriefInputProps {
  onSubmit: (brief: string) => Promise<void>;
  isLoading?: boolean;
}

export function BriefInput({ onSubmit, isLoading }: BriefInputProps) {
  const [brief, setBrief] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async () => {
    if (brief.trim().length < 50) {
      setError('Please provide more detail about your idea (at least 50 characters)');
      return;
    }
    setError(null);
    await onSubmit(brief);
  };

  return (
    <Card className="w-full max-w-2xl mx-auto">
      <CardHeader>
        <CardTitle>Tell us about your idea</CardTitle>
        <CardDescription>
          Describe what you want to build. Include:
        </CardDescription>
        <ul className="text-sm text-muted-foreground list-disc list-inside mt-2">
          <li>The problem you&apos;re solving</li>
          <li>Who will use it</li>
          <li>What they should be able to do</li>
        </ul>
      </CardHeader>
      <CardContent className="space-y-4">
        <Textarea
          value={brief}
          onChange={(e) => setBrief(e.target.value)}
          placeholder="Example: I want to build a food donation platform where donors can buy meal tokens and give them to hungry people. The tokens can be redeemed at any partner restaurant for a free meal..."
          className="min-h-[200px] resize-none"
          disabled={isLoading}
        />
        {error && (
          <p className="text-sm text-red-500">{error}</p>
        )}
        <p className="text-xs text-muted-foreground">
          Tip: The more detail, the better. Paste existing documents if you have them.
        </p>
        <Button
          onClick={handleSubmit}
          disabled={isLoading || brief.trim().length < 50}
          className="w-full"
          size="lg"
        >
          {isLoading ? 'Analyzing your idea...' : 'Analyze My Idea'}
        </Button>
      </CardContent>
    </Card>
  );
}
