'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Progress } from '@/components/ui/progress';

interface DeepDiveQuestion {
  id: string;
  gap: string;
  question: string;
  context: string;
  territory: string;
}

interface DeepDiveFlowProps {
  solutionSlug: string;
  solutionId: string;
  solutionName: string;
}

type Step = 'loading' | 'not_available' | 'answering' | 'complete';

export function DeepDiveFlow({
  solutionSlug,
  solutionId,
  solutionName,
}: DeepDiveFlowProps) {
  const [step, setStep] = useState<Step>('loading');
  const [questions, setQuestions] = useState<DeepDiveQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [completedQuestionCount, setCompletedQuestionCount] = useState(0); // Track count from API for completed state

  // Fetch deep dive questions on mount
  useEffect(() => {
    const fetchDeepDive = async () => {
      try {
        const res = await fetch(`/api/client/solutions/${solutionId}/deep-dive`);
        const data = await res.json();

        if (!res.ok) {
          throw new Error(data.error || 'Failed to load deep dive');
        }

        if (!data.enabled) {
          setStep('not_available');
          return;
        }

        if (data.completedAt) {
          // Store question count from API for display in complete state
          setCompletedQuestionCount(data.questionCount || 0);
          setStep('complete');
          return;
        }

        const questionsList = data.questions || [];

        // Handle empty questions array
        if (questionsList.length === 0) {
          setError('No deep dive questions available');
          setStep('not_available');
          return;
        }

        setQuestions(questionsList);
        // Initialize answers
        const initialAnswers: Record<string, string> = {};
        questionsList.forEach((q: DeepDiveQuestion) => {
          initialAnswers[q.id] = '';
        });
        setAnswers(initialAnswers);
        setStep('answering');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load deep dive');
        setStep('not_available');
      } finally {
        setIsLoading(false);
      }
    };

    fetchDeepDive();
  }, [solutionId]);

  const handleSubmitAnswer = () => {
    const currentQuestion = questions[currentIndex];
    const answer = answers[currentQuestion.id];

    if (!answer?.trim()) {
      setError('Please provide an answer before continuing');
      return;
    }

    setError(null);

    if (currentIndex < questions.length - 1) {
      setCurrentIndex(prev => prev + 1);
    }
  };

  const handlePrevious = () => {
    if (currentIndex > 0) {
      setCurrentIndex(prev => prev - 1);
      setError(null);
    }
  };

  const handleFinish = async () => {
    // Validate all answers
    const unanswered = questions.filter(q => !answers[q.id]?.trim());
    if (unanswered.length > 0) {
      setError(`Please answer all questions. ${unanswered.length} remaining.`);
      // Go to first unanswered
      const firstUnansweredIndex = questions.findIndex(q => !answers[q.id]?.trim());
      setCurrentIndex(firstUnansweredIndex);
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      const answersPayload = questions.map(q => ({
        questionId: q.id,
        gap: q.gap,
        question: q.question,
        answer: answers[q.id],
        territory: q.territory,
      }));

      const res = await fetch(`/api/admin/solutions/${solutionId}/deep-dive/answers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers: answersPayload }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Failed to save answers');
      }

      setStep('complete');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save answers');
    } finally {
      setIsSaving(false);
    }
  };

  // Loading state
  if (step === 'loading' || isLoading) {
    return (
      <Card className="w-full max-w-2xl mx-auto">
        <CardContent className="py-12 text-center">
          <div className="text-lg text-gray-600 mb-2">Loading deep dive questions...</div>
          <div className="text-sm text-blue-600 animate-pulse">Please wait</div>
        </CardContent>
      </Card>
    );
  }

  // Not available state
  if (step === 'not_available') {
    return (
      <Card className="w-full max-w-2xl mx-auto">
        <CardContent className="py-12 text-center">
          <div className="text-lg text-gray-600 mb-4">Deep Dive Not Available</div>
          <p className="text-sm text-gray-500 mb-4">
            {error || 'Deep dive questions have not been enabled for this solution yet.'}
          </p>
          <a
            href={`/s/${solutionSlug}`}
            className="text-blue-600 hover:underline"
          >
            Return to interview
          </a>
        </CardContent>
      </Card>
    );
  }

  // Complete state
  if (step === 'complete') {
    return (
      <Card className="w-full max-w-2xl mx-auto">
        <CardHeader>
          <CardTitle>Deep Dive Complete!</CardTitle>
          <CardDescription>
            Thank you for providing additional clarifications for {solutionName}.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="bg-green-50 border border-green-200 rounded-lg p-4">
            <div className="text-green-800 font-medium">
              {questions.length > 0 ? questions.length : completedQuestionCount} clarification questions answered
            </div>
            <div className="text-green-600 text-sm mt-1">
              Your answers have been added to the specifications.
            </div>
          </div>

          <p className="text-sm text-gray-600 text-center">
            Our team will review your updated requirements.
          </p>

          <div className="pt-4">
            <a
              href={`/s/${solutionSlug}`}
              className="block w-full text-center py-2 px-4 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200"
            >
              Return to main interview
            </a>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Answering state
  const currentQuestion = questions[currentIndex];

  // Defensive check - should not happen after our empty array check above
  if (!currentQuestion) {
    return (
      <Card className="w-full max-w-2xl mx-auto">
        <CardContent className="py-12 text-center">
          <div className="text-lg text-gray-600 mb-4">Error Loading Questions</div>
          <a href={`/s/${solutionSlug}`} className="text-blue-600 hover:underline">
            Return to interview
          </a>
        </CardContent>
      </Card>
    );
  }

  const answeredCount = Object.values(answers).filter(a => a?.trim()).length;
  const progressPercent = questions.length > 0 ? (answeredCount / questions.length) * 100 : 0;
  const isLastQuestion = currentIndex === questions.length - 1;
  const canProceed = answers[currentQuestion.id]?.trim();

  return (
    <Card className="w-full max-w-2xl mx-auto">
      <CardHeader>
        <div className="flex justify-between items-center mb-2">
          <span className="text-sm px-2 py-1 bg-orange-100 text-orange-700 rounded-full">
            Deep Dive: Clarifications
          </span>
          <span className="text-sm text-muted-foreground">
            Question {currentIndex + 1} of {questions.length}
          </span>
        </div>

        <Progress value={progressPercent} className="h-2" />
        <p className="text-xs text-muted-foreground mt-1">
          {answeredCount} of {questions.length} answered
        </p>

        <div className="mt-4">
          <div className="text-xs text-gray-500 mb-1 uppercase tracking-wide">
            Gap: {currentQuestion.gap}
          </div>
          <CardTitle className="text-lg">{currentQuestion.question}</CardTitle>
          {currentQuestion.context && (
            <p className="text-sm text-gray-500 mt-2 italic">
              Why this matters: {currentQuestion.context}
            </p>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <Textarea
          placeholder="Describe your answer in detail..."
          value={answers[currentQuestion.id] || ''}
          onChange={(e) => setAnswers(prev => ({
            ...prev,
            [currentQuestion.id]: e.target.value
          }))}
          className="min-h-[120px]"
          disabled={isSaving}
        />

        {error && (
          <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded p-2">
            {error}
          </div>
        )}

        <div className="flex justify-between pt-4">
          <Button
            variant="outline"
            onClick={handlePrevious}
            disabled={currentIndex === 0 || isSaving}
          >
            Previous
          </Button>

          <div className="flex gap-2">
            {!isLastQuestion && (
              <Button
                onClick={handleSubmitAnswer}
                disabled={!canProceed || isSaving}
              >
                Next
              </Button>
            )}

            {isLastQuestion && (
              <Button
                onClick={handleFinish}
                disabled={isSaving}
                className="bg-green-600 hover:bg-green-700"
              >
                {isSaving ? 'Saving...' : 'Finish Deep Dive'}
              </Button>
            )}
          </div>
        </div>

        {/* Quick navigation dots */}
        <div className="flex justify-center gap-1 pt-2">
          {questions.map((q, idx) => (
            <button
              key={q.id}
              onClick={() => !isSaving && setCurrentIndex(idx)}
              disabled={isSaving}
              className={`w-2 h-2 rounded-full transition-colors ${
                isSaving ? 'opacity-50 cursor-not-allowed' : ''
              } ${
                idx === currentIndex
                  ? 'bg-orange-500'
                  : answers[q.id]?.trim()
                  ? 'bg-green-500'
                  : 'bg-gray-300'
              }`}
              title={`Question ${idx + 1}${answers[q.id]?.trim() ? ' (answered)' : ''}`}
            />
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
