'use client';

import { useState, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Progress } from '@/components/ui/progress';
import { Check } from 'lucide-react';

interface FollowUpQuestionOption {
  label: string;
  description: string;
}

interface FollowUpQuestion {
  id: string;
  gap: string;
  question: string;
  context: string;
  territory: string;
  options?: FollowUpQuestionOption[];
  allowMultiSelect?: boolean;
}

interface FollowUpFlowProps {
  solutionId: string;
  solutionName: string;
  onComplete?: () => void;
}

type Step = 'loading' | 'no_questions' | 'answering' | 'complete';

export function FollowUpFlow({
  solutionId,
  solutionName,
  onComplete,
}: FollowUpFlowProps) {
  const [step, setStep] = useState<Step>('loading');
  const [questions, setQuestions] = useState<FollowUpQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [currentScore, setCurrentScore] = useState(0);
  const [cycleNumber, setCycleNumber] = useState(1);

  // Multi-select state
  const [selectedOptions, setSelectedOptions] = useState<string[]>([]);
  const [customText, setCustomText] = useState('');

  // Track previous index to prevent writing old selections to new question on navigation
  const prevIndexRef = useRef(currentIndex);

  // Fetch follow-up questions on mount
  useEffect(() => {
    const fetchFollowUp = async () => {
      try {
        const res = await fetch(`/api/client/solutions/${solutionId}/follow-up`);
        const data = await res.json();

        if (!res.ok) {
          throw new Error(data.error || 'Failed to load follow-up questions');
        }

        setCurrentScore(data.currentScore || 0);
        setCycleNumber(data.cycleNumber || 1);

        if (!data.hasPendingQuestions) {
          setStep('no_questions');
          return;
        }

        const questionsList = data.pendingQuestions || [];

        if (questionsList.length === 0) {
          setStep('no_questions');
          return;
        }

        setQuestions(questionsList);
        // Initialize answers
        const initialAnswers: Record<string, string> = {};
        questionsList.forEach((q: FollowUpQuestion) => {
          initialAnswers[q.id] = '';
        });
        setAnswers(initialAnswers);
        setStep('answering');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load follow-up questions');
        setStep('no_questions');
      } finally {
        setIsLoading(false);
      }
    };

    fetchFollowUp();
  }, [solutionId]);

  // Reset selection when question changes (navigation)
  // Note: intentionally excluding 'answers' from deps to prevent feedback loop
  // This effect should only run on navigation, not when answers update
  useEffect(() => {
    const currentQuestion = questions[currentIndex];
    if (currentQuestion) {
      const existingAnswer = answers[currentQuestion.id];
      if (existingAnswer) {
        // Parse existing answer back to selections (use '<|SEP|>' delimiter to avoid issues with commas in labels)
        const parts = existingAnswer.split('<|SEP|>');
        const customPart = parts.find(p => p.startsWith('Something else: '));
        const optionParts = parts.filter(p => !p.startsWith('Something else: '));

        setSelectedOptions([
          ...optionParts,
          ...(customPart ? ['Something else...'] : [])
        ]);
        setCustomText(customPart ? customPart.replace('Something else: ', '') : '');
      } else {
        setSelectedOptions([]);
        setCustomText('');
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentIndex, questions]);

  // Update answer when selections change
  useEffect(() => {
    const currentQuestion = questions[currentIndex];
    if (!currentQuestion) return;

    // Skip if we just navigated - let reset effect handle the initial state
    // This prevents old selections from being written to the new question
    if (prevIndexRef.current !== currentIndex) {
      prevIndexRef.current = currentIndex;
      return;
    }

    if (selectedOptions.length > 0) {
      const hasSomethingElse = selectedOptions.includes('Something else...');
      const regularSelections = selectedOptions.filter(o => o !== 'Something else...');

      // Sanitize all parts by removing the delimiter to prevent parsing issues
      let answerParts = regularSelections.map(s => s.replace(/<\|SEP\|>/g, ''));
      if (hasSomethingElse && customText.trim()) {
        const sanitizedCustomText = customText.trim().replace(/<\|SEP\|>/g, '');
        answerParts.push(`Something else: ${sanitizedCustomText}`);
      }

      // Update answer (even if empty, to handle "Something else..." without text)
      // Use '<|SEP|>' delimiter to avoid issues with commas in option labels
      setAnswers(prev => ({
        ...prev,
        [currentQuestion.id]: answerParts.length > 0 ? answerParts.join('<|SEP|>') : ''
      }));
    } else {
      // Clear answer when no options selected
      setAnswers(prev => ({
        ...prev,
        [currentQuestion.id]: ''
      }));
    }
  }, [selectedOptions, customText, currentIndex, questions]);

  const handleOptionSelect = (option: FollowUpQuestionOption) => {
    const currentQuestion = questions[currentIndex];
    if (!currentQuestion) return;

    const isMultiSelect = currentQuestion.allowMultiSelect === true; // Default to single-select

    if (isMultiSelect) {
      // Toggle selection
      setSelectedOptions(prev =>
        prev.includes(option.label)
          ? prev.filter(o => o !== option.label)
          : [...prev, option.label]
      );
    } else {
      // Single select - replace
      if (option.label === 'Something else...') {
        setSelectedOptions(['Something else...']);
      } else {
        setSelectedOptions([option.label]);
        setCustomText('');
      }
    }
  };

  const handleSubmitAnswer = () => {
    const currentQuestion = questions[currentIndex];
    if (!currentQuestion) return;

    const answer = answers[currentQuestion.id];

    if (!answer?.trim()) {
      setError('Please select at least one answer before continuing');
      return;
    }

    // Check if "Something else" is selected but no text provided
    if (selectedOptions.includes('Something else...') && !customText.trim()) {
      setError('Please describe your answer for "Something else"');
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
    // Check current question for "Something else" validation first
    const currentQuestion = questions[currentIndex];
    if (currentQuestion && selectedOptions.includes('Something else...') && !customText.trim()) {
      setError('Please describe your answer for "Something else"');
      return;
    }

    // Validate all answers
    const unanswered = questions.filter(q => !answers[q.id]?.trim());
    if (unanswered.length > 0) {
      setError(`Please answer all questions. ${unanswered.length} remaining.`);
      const firstUnansweredIndex = questions.findIndex(q => !answers[q.id]?.trim());
      setCurrentIndex(firstUnansweredIndex);
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      const answersPayload = questions.map(q => ({
        questionId: q.id,
        answer: answers[q.id],
      }));

      const res = await fetch(`/api/client/solutions/${solutionId}/follow-up`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers: answersPayload }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Failed to save answers');
      }

      setStep('complete');
      onComplete?.();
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
          <div className="text-lg text-gray-600 mb-2">Checking for follow-up questions...</div>
          <div className="text-sm text-blue-600 animate-pulse">Please wait</div>
        </CardContent>
      </Card>
    );
  }

  // No questions state
  if (step === 'no_questions') {
    return null;
  }

  // Complete state
  if (step === 'complete') {
    return (
      <Card className="w-full max-w-2xl mx-auto">
        <CardHeader>
          <CardTitle>Follow-up Complete!</CardTitle>
          <CardDescription>
            Thank you for the additional clarifications for {solutionName}.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="bg-green-50 border border-green-200 rounded-lg p-4">
            <div className="text-green-800 font-medium">
              {questions.length} clarification questions answered
            </div>
            <div className="text-green-600 text-sm mt-1">
              Your answers have been added to the specifications.
            </div>
          </div>

          <p className="text-sm text-gray-600 text-center">
            Our team may run another validation cycle. You&apos;ll see more questions here if needed.
          </p>
        </CardContent>
      </Card>
    );
  }

  // Answering state
  const currentQuestion = questions[currentIndex];

  if (!currentQuestion) {
    return null;
  }

  const answeredCount = Object.values(answers).filter(a => a?.trim()).length;
  const progressPercent = questions.length > 0 ? (answeredCount / questions.length) * 100 : 0;
  const isLastQuestion = currentIndex === questions.length - 1;
  const hasAnswer = answers[currentQuestion.id]?.trim();
  const isMultiSelect = currentQuestion.allowMultiSelect === true; // Default to single-select
  const hasSomethingElse = selectedOptions.includes('Something else...');

  // Build options with "Something else..." at the end
  const displayOptions: FollowUpQuestionOption[] = [
    ...(currentQuestion.options || []),
    { label: 'Something else...', description: 'I have a different answer' }
  ];

  return (
    <Card className="w-full max-w-2xl mx-auto border-orange-200 bg-orange-50/30">
      <CardHeader>
        <div className="flex justify-between items-center mb-2">
          <span className="text-sm px-2 py-1 bg-orange-100 text-orange-700 rounded-full">
            Follow-up: Cycle {cycleNumber} (Score: {currentScore}%)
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
          {isMultiSelect && (
            <p className="text-sm text-muted-foreground mt-1">Select all that apply</p>
          )}
          {currentQuestion.context && (
            <p className="text-sm text-gray-500 mt-2 italic">
              Why this matters: {currentQuestion.context}
            </p>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        {/* Multiple Choice Options */}
        {displayOptions.map((option, idx) => {
          const isSelected = selectedOptions.includes(option.label);
          return (
            <button
              key={idx}
              onClick={() => handleOptionSelect(option)}
              disabled={isSaving}
              className={`w-full p-4 rounded-lg border text-left transition-all ${
                isSaving ? 'opacity-50 cursor-not-allowed' : ''
              } ${
                isSelected
                  ? 'border-orange-500 bg-orange-50 ring-2 ring-orange-200'
                  : 'border-gray-200 bg-white hover:border-orange-300'
              }`}
            >
              <div className="flex items-start gap-3">
                {isMultiSelect ? (
                  // Checkbox style for multi-select
                  <div className={`w-5 h-5 rounded border-2 flex items-center justify-center mt-0.5 flex-shrink-0 ${
                    isSelected ? 'border-orange-500 bg-orange-500' : 'border-gray-400'
                  }`}>
                    {isSelected && (
                      <Check className="w-3 h-3 text-white" strokeWidth={3} />
                    )}
                  </div>
                ) : (
                  // Radio style for single-select
                  <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center mt-0.5 flex-shrink-0 ${
                    isSelected ? 'border-orange-500 bg-orange-500' : 'border-gray-400'
                  }`}>
                    {isSelected && <div className="w-2 h-2 rounded-full bg-white" />}
                  </div>
                )}
                <div>
                  <div className="font-medium text-gray-900">{option.label}</div>
                  <div className="text-sm text-gray-500 mt-0.5">{option.description}</div>
                </div>
              </div>
            </button>
          );
        })}

        {/* Custom input for "Something else" */}
        {hasSomethingElse && (
          <div className="space-y-2 pt-2 pl-8">
            <Textarea
              placeholder="Please describe your answer..."
              value={customText}
              onChange={(e) => setCustomText(e.target.value)}
              className="min-h-[80px]"
              disabled={isSaving}
            />
          </div>
        )}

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
                disabled={!hasAnswer || isSaving}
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
                {isSaving ? 'Saving...' : 'Submit All Answers'}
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
