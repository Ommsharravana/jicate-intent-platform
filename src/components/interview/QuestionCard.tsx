'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Textarea } from '@/components/ui/textarea';
import type { Question, QuestionOption } from '@/types/database';

interface QuestionCardProps {
  question: Question;
  progress: {
    capability: string;
    question_number: number;
    total_in_capability: number;
    overall_percent: number;
  };
  onAnswer: (answer: string, type: 'selected' | 'custom', customText?: string) => Promise<void>;
  onBack?: () => void;
  isLoading?: boolean;
}

export function QuestionCard({
  question,
  progress,
  onAnswer,
  onBack,
  isLoading,
}: QuestionCardProps) {
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [customText, setCustomText] = useState('');

  // Reset state when question changes
  useEffect(() => {
    setSelectedOption(null);
    setShowCustomInput(false);
    setCustomText('');
  }, [question.id]);

  const handleOptionSelect = (option: QuestionOption) => {
    if (option.label === 'Something else...' || option.label.toLowerCase().includes('other')) {
      setShowCustomInput(true);
      setSelectedOption(option.label);
    } else {
      setShowCustomInput(false);
      setSelectedOption(option.label);
      setCustomText('');
    }
  };

  const handleContinue = async () => {
    if (!selectedOption) return;

    if (showCustomInput && customText.trim()) {
      await onAnswer(selectedOption, 'custom', customText);
    } else if (selectedOption && !showCustomInput) {
      await onAnswer(selectedOption, 'selected');
    }
  };

  const canContinue = selectedOption && (!showCustomInput || customText.trim().length > 0);

  return (
    <div className="w-full max-w-2xl mx-auto space-y-4">
      {/* Progress Bar */}
      <div className="space-y-2">
        <Progress value={progress.overall_percent} className="h-2" />
        <div className="flex justify-between text-sm text-muted-foreground">
          <span>Capability: {progress.capability}</span>
          <span>Question {progress.question_number} of {progress.total_in_capability}</span>
        </div>
      </div>

      {/* Question Card */}
      <Card>
        <CardContent className="pt-6 space-y-6">
          {/* Question Text */}
          <h2 className="text-xl font-medium leading-relaxed">
            {question.question_text}
          </h2>

          {/* Options */}
          <div className="space-y-3">
            {question.options.map((option, index) => (
              <button
                key={index}
                onClick={() => handleOptionSelect(option)}
                disabled={isLoading}
                className={`w-full p-4 text-left rounded-lg border-2 transition-all ${
                  selectedOption === option.label
                    ? 'border-primary bg-primary/5'
                    : 'border-border hover:border-primary/50 hover:bg-muted/50'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`w-5 h-5 rounded-full border-2 flex items-center justify-center mt-0.5 flex-shrink-0 ${
                      selectedOption === option.label
                        ? 'border-primary bg-primary'
                        : 'border-muted-foreground'
                    }`}
                  >
                    {selectedOption === option.label && (
                      <div className="w-2 h-2 rounded-full bg-white" />
                    )}
                  </div>
                  <div>
                    <div className="font-medium">{option.label}</div>
                    {option.description && (
                      <div className="text-sm text-muted-foreground mt-1">
                        {option.description}
                      </div>
                    )}
                  </div>
                </div>
              </button>
            ))}
          </div>

          {/* Custom Input */}
          {showCustomInput && (
            <div className="space-y-2">
              <Textarea
                value={customText}
                onChange={(e) => setCustomText(e.target.value)}
                placeholder="Type your answer here..."
                className="min-h-[100px]"
                disabled={isLoading}
              />
            </div>
          )}

          {/* Actions */}
          <div className="flex justify-between pt-4">
            <Button
              variant="ghost"
              onClick={onBack}
              disabled={isLoading || !onBack}
            >
              ← Back
            </Button>
            <Button
              onClick={handleContinue}
              disabled={!canContinue || isLoading}
            >
              {isLoading ? 'Saving...' : 'Continue →'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Save & Exit */}
      <div className="text-center">
        <button className="text-sm text-muted-foreground hover:text-foreground">
          Save & Exit
        </button>
        <p className="text-xs text-muted-foreground mt-1">
          Your progress is automatically saved
        </p>
      </div>
    </div>
  );
}
