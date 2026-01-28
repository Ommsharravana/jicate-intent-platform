'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { Capability } from '@/types/database';

interface CapabilityReviewProps {
  capabilities: Capability[];
  onConfirm: (capabilities: Array<{ id: string; name: string; included: boolean }>) => Promise<void>;
  isLoading?: boolean;
}

export function CapabilityReview({
  capabilities,
  onConfirm,
  isLoading,
}: CapabilityReviewProps) {
  const [selected, setSelected] = useState<Record<string, boolean>>(
    capabilities.reduce((acc, cap) => ({ ...acc, [cap.id]: true }), {})
  );

  const toggleCapability = (id: string) => {
    setSelected((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleConfirm = async () => {
    const confirmed = capabilities.map((cap) => ({
      id: cap.id,
      name: cap.name,
      included: selected[cap.id] ?? true,
    }));
    await onConfirm(confirmed);
  };

  const selectedCount = Object.values(selected).filter(Boolean).length;
  const estimatedQuestions = selectedCount * 15;

  return (
    <Card className="w-full max-w-2xl mx-auto">
      <CardHeader>
        <CardTitle>I identified these capabilities</CardTitle>
        <CardDescription>
          Based on your description, here&apos;s what you need.
          Uncheck any that aren&apos;t needed.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          {capabilities.map((cap) => (
            <button
              key={cap.id}
              onClick={() => toggleCapability(cap.id)}
              className={`w-full p-4 text-left rounded-lg border-2 transition-colors ${
                selected[cap.id]
                  ? 'border-primary bg-primary/5'
                  : 'border-muted bg-muted/30 opacity-60'
              }`}
              disabled={isLoading}
            >
              <div className="flex items-start gap-3">
                <div
                  className={`w-5 h-5 rounded border-2 flex items-center justify-center mt-0.5 ${
                    selected[cap.id]
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-muted-foreground'
                  }`}
                >
                  {selected[cap.id] && (
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="w-3 h-3"
                    >
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  )}
                </div>
                <div>
                  <div className="font-medium">{cap.name}</div>
                  {cap.description && (
                    <div className="text-sm text-muted-foreground mt-1">
                      {cap.description}
                    </div>
                  )}
                  {cap.user_type && (
                    <div className="text-xs text-muted-foreground mt-1">
                      User: {cap.user_type}
                    </div>
                  )}
                </div>
              </div>
            </button>
          ))}
        </div>

        <div className="text-sm text-muted-foreground text-center py-2">
          {selectedCount} capabilities selected • ~{estimatedQuestions} questions
        </div>

        <Button
          onClick={handleConfirm}
          disabled={isLoading || selectedCount === 0}
          className="w-full"
          size="lg"
        >
          {isLoading ? 'Preparing questions...' : 'This is Complete'}
        </Button>
      </CardContent>
    </Card>
  );
}
