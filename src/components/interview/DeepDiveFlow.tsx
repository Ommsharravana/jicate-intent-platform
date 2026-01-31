'use client';

import { useState, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Progress } from '@/components/ui/progress';
import { Check } from 'lucide-react';

interface DeepDiveQuestionOption {
  label: string;
  description: string;
}

interface DeepDiveQuestion {
  id: string;
  gap: string;
  question: string;
  context: string;
  territory: string;
  options?: DeepDiveQuestionOption[];
  allowMultiSelect?: boolean;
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
  const [completedQuestionCount, setCompletedQuestionCount] = useState(0);

  // Multi-select state
  const [selectedOptions, setSelectedOptions] = useState<string[]>([]);
  const [customText, setCustomText] = useState('');

  // Track previous index to prevent writing old selections to new question on navigation
  const prevIndexRef = useRef(currentIndex);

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
          setCompletedQuestionCount(data.questionCount || 0);
          setStep('complete');
          return;
        }

        const questionsList = data.questions || [];

        if (questionsList.length === 0) {
          setError('No deep dive questions available');
          setStep('not_available');
          return;
        }

        setQuestions(questionsList);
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

  const handleOptionSelect = (option: DeepDiveQuestionOption) => {
    const currentQuestion = questions[currentIndex];
    if (!currentQuestion) return;

    const isMultiSelect = currentQuestion.allowMultiSelect === true; // Default to single-select

    if (isMultiSelect) {
      setSelectedOptions(prev =>
        prev.includes(option.label)
          ? prev.filter(o => o !== option.label)
          : [...prev, option.label]
      );
    } else {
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
  const hasAnswer = answers[currentQuestion.id]?.trim();
  const isMultiSelect = currentQuestion.allowMultiSelect === true; // Default to single-select
  const hasSomethingElse = selectedOptions.includes('Something else...');

  // Build options with "Something else..." at the end
  const displayOptions: DeepDiveQuestionOption[] = [
    ...(currentQuestion.options || []),
    { label: 'Something else...', description: 'I have a different answer' }
  ];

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
                  <div className={`w-5 h-5 rounded border-2 flex items-center justify-center mt-0.5 flex-shrink-0 ${
                    isSelected ? 'border-orange-500 bg-orange-500' : 'border-gray-400'
                  }`}>
                    {isSelected && (
                      <Check className="w-3 h-3 text-white" strokeWidth={3} />
                    )}
                  </div>
                ) : (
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
