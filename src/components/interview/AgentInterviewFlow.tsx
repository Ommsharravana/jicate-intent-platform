'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Progress } from '@/components/ui/progress';

interface QuestionOption {
  label: string;
  description: string;
}

interface Question {
  id: string;
  question: string;
  options: QuestionOption[];
  territory: string;
  capability?: string;
  capabilityNumber?: number;
  totalCapabilities?: number;
}

interface InitialSession {
  status: string;
  brief?: string | null;
  answeredQuestions: number;
  sessionToken?: string;
}

interface AgentInterviewFlowProps {
  projectSlug: string;
  projectName: string;
  agencyName: string;
  isAdmin?: boolean; // Admin sees full specs, client sees summary
  initialSession?: InitialSession; // For resuming sessions
  onComplete?: (specs: { markdown: string; summary: string }) => void;
}

type Step = 'loading' | 'brief' | 'interviewing' | 'complete';

// Territory display names (11 territories from JKKN methodology)
const TERRITORY_NAMES: Record<string, string> = {
  true_goal: '1. True Goal',
  who_when: '2. Who & When',
  current_state: '3. Current State',
  happy_path: '4. Happy Path',
  sad_path: '5. Sad Path',
  recovery: '6. Recovery',
  edge_cases: '7. Edge Cases',
  who_can_do_what: '8. Permissions',
  what_they_see: '9. UI/Data',
  connections: '10. Connections',
  success: '11. Success Criteria',
  general: 'General',
};

export function AgentInterviewFlow({
  projectSlug,
  projectName,
  agencyName,
  isAdmin = false,
  initialSession,
  onComplete,
}: AgentInterviewFlowProps) {
  // Determine initial step based on session state
  const getInitialStep = (): Step => {
    if (!initialSession) return 'brief';
    if (initialSession.status === 'completed' || initialSession.status === 'prd_generated') return 'complete';
    if (initialSession.status === 'interviewing' && initialSession.answeredQuestions > 0) return 'loading';
    if (initialSession.brief) return 'loading'; // Has brief, need to resume
    return 'brief';
  };

  const [step, setStep] = useState<Step>(getInitialStep);
  const [brief, setBrief] = useState(initialSession?.brief || '');
  const [currentQuestion, setCurrentQuestion] = useState<Question | null>(null);
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
  const [customText, setCustomText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answeredCount, setAnsweredCount] = useState(initialSession?.answeredQuestions || 0);
  const [thinkingStatus, setThinkingStatus] = useState<string | null>(null);
  const [clientSummary, setClientSummary] = useState<string | null>(null);
  const [specsMarkdown, setSpecsMarkdown] = useState<string | null>(null);
  const [sessionToken, setSessionToken] = useState<string | null>(initialSession?.sessionToken || null);

  const resumeSession = async () => {
    setIsLoading(true);
    setError(null);
    setThinkingStatus('Resuming your interview session...');

    try {
      // Call the start endpoint with the existing brief - it will return the next question
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (sessionToken) {
        headers['Authorization'] = `Bearer ${sessionToken}`;
      }

      const response = await fetch('/api/interview/start', {
        method: 'POST',
        headers,
        body: JSON.stringify({ projectSlug, brief: initialSession?.brief || brief }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to resume interview');
      }

      if (data.firstQuestion) {
        setCurrentQuestion(data.firstQuestion);
        if (data.clientSummary) {
          setClientSummary(data.clientSummary);
        }
        if (data.sessionToken) {
          setSessionToken(data.sessionToken);
        }
        setStep('interviewing');
      } else if (data.isComplete) {
        // Interview was already completed
        if (data.specsMarkdown) {
          setSpecsMarkdown(data.specsMarkdown);
        }
        if (data.clientSummary) {
          setClientSummary(data.clientSummary);
        }
        setStep('complete');
      } else {
        // No question available, might need to restart
        setStep('brief');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resume interview');
      setStep('brief'); // Fallback to brief if resume fails
    } finally {
      setIsLoading(false);
      setThinkingStatus(null);
    }
  };

  // Resume session if needed on mount
  useEffect(() => {
    if (step === 'loading' && initialSession) {
      resumeSession();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Only run on mount

  // Start the interview with the brief
  const handleSubmitBrief = async () => {
    if (brief.trim().length < 50) {
      setError('Please provide at least 50 characters describing your project');
      return;
    }

    setIsLoading(true);
    setError(null);
    setThinkingStatus('Analyzing your brief and identifying capabilities...');

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (sessionToken) {
        headers['Authorization'] = `Bearer ${sessionToken}`;
      }

      const response = await fetch('/api/interview/start', {
        method: 'POST',
        headers,
        body: JSON.stringify({ projectSlug, brief }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to start interview');
      }

      if (data.firstQuestion) {
        setCurrentQuestion(data.firstQuestion);
        if (data.clientSummary) {
          setClientSummary(data.clientSummary);
        }
        // Store session token for subsequent requests
        if (data.sessionToken) {
          setSessionToken(data.sessionToken);
        }
        setStep('interviewing');
      } else {
        setError('No questions generated. Please try a more detailed brief.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setIsLoading(false);
      setThinkingStatus(null);
    }
  };

  // Submit an answer and get the next question
  const handleSubmitAnswer = async () => {
    if (!selectedAnswer || !currentQuestion) return;

    setIsLoading(true);
    setError(null);
    setThinkingStatus('Processing your answer...');

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (sessionToken) {
        headers['Authorization'] = `Bearer ${sessionToken}`;
      }

      const response = await fetch('/api/interview/answer', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          projectSlug,
          questionId: currentQuestion.id,
          answer: selectedAnswer,
          customText: customText || undefined,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to submit answer');
      }

      setAnsweredCount(prev => data.answeredCount ?? prev + 1);
      setSelectedAnswer(null);
      setCustomText('');

      // Update client summary after each answer
      if (data.clientSummary) {
        setClientSummary(data.clientSummary);
      }

      if (data.isComplete) {
        // Interview complete - store specs
        if (data.specsMarkdown) {
          setSpecsMarkdown(data.specsMarkdown);
        }
        setStep('complete');
        onComplete?.({
          markdown: data.specsMarkdown || '',
          summary: data.clientSummary || '',
        });
      } else if (data.nextQuestion) {
        setCurrentQuestion(data.nextQuestion);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setIsLoading(false);
      setThinkingStatus(null);
    }
  };

  // Render loading state (resuming session)
  if (step === 'loading') {
    return (
      <Card className="w-full max-w-2xl mx-auto">
        <CardContent className="py-12 text-center">
          <div className="text-lg text-gray-600 mb-2">Resuming your interview...</div>
          <div className="text-sm text-blue-600 animate-pulse">{thinkingStatus || 'Loading...'}</div>
          {error && (
            <div className="mt-4">
              <div className="text-sm text-red-600 mb-2">{error}</div>
              <Button onClick={() => setStep('brief')}>Start Over</Button>
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  // Render the brief input step
  if (step === 'brief') {
    return (
      <Card className="w-full max-w-2xl mx-auto">
        <CardHeader>
          <CardTitle>Tell us about your project</CardTitle>
          <CardDescription>
            Describe what you want to build. Our AI interviewer will conduct a deep discovery
            with 60-100+ questions to capture your complete requirements.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Textarea
            placeholder="Example: I want to build a food token donation platform where donors can purchase digital tokens that beneficiaries can redeem for meals at partner restaurants. We need user registration, payment processing, token management, and reporting for donors to see their impact..."
            value={brief}
            onChange={(e) => setBrief(e.target.value)}
            className="min-h-[200px]"
            disabled={isLoading}
          />
          <div className="flex justify-between items-center">
            <span className="text-sm text-muted-foreground">
              {brief.trim().split(/\s+/).filter(Boolean).length} words
              {brief.trim().length < 50 && ' (minimum 50 characters)'}
            </span>
            <Button onClick={handleSubmitBrief} disabled={isLoading || brief.trim().length < 50}>
              {isLoading ? 'Starting Interview...' : 'Start Deep Interview'}
            </Button>
          </div>
          {thinkingStatus && (
            <div className="text-sm text-blue-600 animate-pulse">{thinkingStatus}</div>
          )}
          {error && <div className="text-sm text-red-600">{error}</div>}
        </CardContent>
      </Card>
    );
  }

  // Render the interview step
  if (step === 'interviewing' && currentQuestion) {
    const showCustomInput = selectedAnswer === 'Something else...';
    const territoryName = TERRITORY_NAMES[currentQuestion.territory] || currentQuestion.territory;
    const hasCapabilityInfo = currentQuestion.capabilityNumber && currentQuestion.totalCapabilities;

    // Estimate progress based on capabilities and territories (5 per capability, ~3 questions each)
    // Use Math.max to prevent division by zero if totalCapabilities is 0
    const estimatedTotal = Math.max((currentQuestion.totalCapabilities || 5), 1) * 15;
    const progressPercent = Math.min((answeredCount / estimatedTotal) * 100, 95);

    return (
      <Card className="w-full max-w-2xl mx-auto">
        <CardHeader>
          {/* Capability tracker */}
          {currentQuestion.capability && (
            <div className="mb-3">
              <div className="flex justify-between items-center text-sm">
                <span className="font-medium text-primary">
                  {currentQuestion.capability}
                </span>
                {hasCapabilityInfo && (
                  <span className="text-muted-foreground">
                    Capability {currentQuestion.capabilityNumber} of {currentQuestion.totalCapabilities}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Territory and question count */}
          <div className="flex justify-between items-center mb-2">
            <span className="text-sm px-2 py-1 bg-gray-100 rounded-full text-muted-foreground">
              {territoryName}
            </span>
            <span className="text-sm text-muted-foreground">
              {answeredCount} questions answered
            </span>
          </div>

          {/* Progress bar */}
          <Progress value={progressPercent} className="h-2" />
          <p className="text-xs text-muted-foreground mt-1">
            Deep interview progress (~{estimatedTotal} questions expected)
          </p>

          <CardTitle className="mt-4">{currentQuestion.question}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {currentQuestion.options.map((option, idx) => (
            <button
              key={idx}
              onClick={() => setSelectedAnswer(option.label)}
              disabled={isLoading}
              className={`w-full p-4 rounded-lg border text-left transition-all ${
                selectedAnswer === option.label
                  ? 'border-primary bg-primary/5 ring-2 ring-primary'
                  : 'border-gray-200 hover:border-primary/50'
              }`}
            >
              <div className="font-medium">{option.label}</div>
              {option.description && (
                <div className="text-sm text-muted-foreground mt-1">{option.description}</div>
              )}
            </button>
          ))}

          {showCustomInput && (
            <Textarea
              placeholder="Please explain in your own words..."
              value={customText}
              onChange={(e) => setCustomText(e.target.value)}
              className="mt-3"
              disabled={isLoading}
            />
          )}

          <div className="flex justify-end pt-4">
            <Button
              onClick={handleSubmitAnswer}
              disabled={isLoading || !selectedAnswer || (showCustomInput && !customText.trim())}
            >
              {isLoading ? 'Thinking...' : 'Continue'}
            </Button>
          </div>

          {thinkingStatus && (
            <div className="text-sm text-blue-600 animate-pulse">{thinkingStatus}</div>
          )}
          {error && <div className="text-sm text-red-600">{error}</div>}
        </CardContent>
      </Card>
    );
  }

  // Render completion step
  if (step === 'complete') {
    // Admin sees full specs, client sees summary
    const displayContent = isAdmin ? specsMarkdown : clientSummary;

    return (
      <Card className="w-full max-w-2xl mx-auto">
        <CardHeader>
          <CardTitle>Deep Interview Complete!</CardTitle>
          <CardDescription>
            Your comprehensive requirements have been captured.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="bg-green-50 border border-green-200 rounded-lg p-4">
            <div className="text-green-800 font-medium">
              {answeredCount} questions answered
            </div>
            <div className="text-green-600 text-sm mt-1">
              {isAdmin ? 'Full specs.md generated' : 'Your requirements have been captured'}
            </div>
          </div>

          {displayContent && (
            <div className="border rounded-lg p-4 bg-gray-50 max-h-[500px] overflow-y-auto">
              <pre className="whitespace-pre-wrap text-sm font-mono">{displayContent}</pre>
            </div>
          )}

          {isAdmin && specsMarkdown && (
            <Button
              className="w-full"
              onClick={() => {
                const blob = new Blob([specsMarkdown], { type: 'text/markdown' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `specs-${projectSlug}.md`;
                a.click();
                URL.revokeObjectURL(url);
              }}
            >
              Download specs.md
            </Button>
          )}

          {!isAdmin && (
            <div className="text-sm text-muted-foreground text-center">
              Our team will review your requirements and get back to you soon.
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  // Fallback for unexpected state (step is interviewing but no question)
  return (
    <Card className="w-full max-w-2xl mx-auto">
      <CardContent className="py-8 text-center">
        <div className="text-red-600 mb-4">Something went wrong loading the interview.</div>
        <Button onClick={() => setStep('brief')}>Start Over</Button>
      </CardContent>
    </Card>
  );
}
