'use client';

import { useState, useEffect } from 'react';
import { useInterviewStore, submitBrief, confirmCapabilities, submitAnswer, generatePRD, submitToAgency } from '@/lib/stores/interview-store';
import { WelcomeScreen } from './WelcomeScreen';
import { BriefInput } from './BriefInput';
import { CapabilityReview } from './CapabilityReview';
import { QuestionCard } from './QuestionCard';
import { CompletionScreen } from './CompletionScreen';
import { PRDViewer } from './PRDViewer';
import type { Session, Solution, Capability, Question, PRD } from '@/types/database';
import type { IntentScore } from '@/lib/intent-score';

interface AgencyBranding {
  name: string;
  logo: string | null;
  primaryColor: string;
}

interface InterviewFlowProps {
  solution: Solution;
  initialSession: Session | null;
  agencyBranding: AgencyBranding;
}

type Step = 'welcome' | 'brief' | 'capabilities' | 'interviewing' | 'complete' | 'prd';

// Fetch intent score from API
async function fetchIntentScore(slug: string): Promise<IntentScore | null> {
  try {
    const response = await fetch(`/api/solutions/${slug}/session/score`);
    if (!response.ok) return null;
    const data = await response.json();
    return data.score;
  } catch (error) {
    console.error('Failed to fetch intent score:', error);
    return null;
  }
}

// Fetch next question and progress for resume
async function fetchNextQuestion(slug: string) {
  try {
    const response = await fetch(`/api/solutions/${slug}/session/questions/next`);
    if (!response.ok) return null;
    return response.json();
  } catch (error) {
    console.error('Failed to fetch next question:', error);
    return null;
  }
}

// Fetch capabilities for resume
async function fetchCapabilities(slug: string) {
  try {
    const response = await fetch(`/api/solutions/${slug}/session/capabilities`);
    if (!response.ok) return null;
    const data = await response.json();
    return data.capabilities;
  } catch (error) {
    console.error('Failed to fetch capabilities:', error);
    return null;
  }
}

// Fetch PRD for resume
async function fetchPRD(slug: string) {
  try {
    const response = await fetch(`/api/solutions/${slug}/session/prd`);
    if (!response.ok) return null;
    const data = await response.json();
    return data.prd;
  } catch (error) {
    console.error('Failed to fetch PRD:', error);
    return null;
  }
}

export function InterviewFlow({
  solution,
  initialSession,
  agencyBranding,
}: InterviewFlowProps) {
  const {
    session,
    currentQuestion,
    capabilities,
    progress,
    isLoading,
    setSolutionSlug,
    initSession,
    setCapabilities,
    setCurrentQuestion,
    setProgress,
    setLoading,
    updateSessionStatus,
  } = useInterviewStore();

  const [step, setStep] = useState<Step>('welcome');
  const [prd, setPrd] = useState<PRD | null>(null);
  const [intentScore, setIntentScore] = useState<IntentScore | null>(null);

  // Initialize on mount
  useEffect(() => {
    setSolutionSlug(solution.slug);
    if (initialSession) {
      initSession(initialSession);
      // Determine initial step based on session status
      switch (initialSession.status) {
        case 'brief_submitted':
          setStep('capabilities');
          // Fetch capabilities when resuming at this step
          fetchCapabilities(solution.slug).then((caps) => {
            if (caps) setCapabilities(caps);
          });
          break;
        case 'capabilities_confirmed':
        case 'interviewing':
          setStep('interviewing');
          // Fetch next question when resuming interview
          fetchNextQuestion(solution.slug).then((data) => {
            if (data) {
              if (data.interview_complete) {
                // All questions answered, go to completion
                updateSessionStatus('completed');
                fetchIntentScore(solution.slug).then(setIntentScore);
                setStep('complete');
              } else if (data.next_question) {
                setCurrentQuestion(data.next_question);
                setCapabilities(data.capabilities);
                setProgress(data.progress);
              }
            }
          });
          break;
        case 'completed':
          setStep('complete');
          // Fetch intent score and capabilities for completed sessions
          fetchIntentScore(solution.slug).then(setIntentScore);
          fetchCapabilities(solution.slug).then((caps) => {
            if (caps) setCapabilities(caps);
          });
          break;
        case 'prd_generated':
        case 'submitted':
          setStep('prd');
          // Fetch PRD and intent score for PRD view
          fetchPRD(solution.slug).then((prdData) => {
            if (prdData) setPrd(prdData);
          });
          fetchIntentScore(solution.slug).then(setIntentScore);
          break;
        default:
          setStep('welcome');
      }
    }
  }, [solution.slug, initialSession]);

  const handleStart = () => {
    setStep('brief');
  };

  const handleBriefSubmit = async (brief: string) => {
    setLoading(true);
    try {
      const result = await submitBrief(solution.slug, brief);
      setCapabilities(result.capabilities);
      updateSessionStatus('brief_submitted');
      setStep('capabilities');
    } catch (error) {
      console.error('Failed to submit brief:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCapabilitiesConfirm = async (
    caps: Array<{ id: string; name: string; included: boolean }>
  ) => {
    setLoading(true);
    try {
      const result = await confirmCapabilities(solution.slug, caps);
      setCapabilities(result.capabilities);
      setCurrentQuestion(result.first_question);
      setProgress({
        overall_percent: 0,
        capability: result.capabilities[0]?.name || '',
        total_in_capability: result.capabilities[0]?.question_count || 0,
        question_number: 1,
      });
      updateSessionStatus('interviewing');
      setStep('interviewing');
    } catch (error) {
      console.error('Failed to confirm capabilities:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleAnswer = async (
    answer: string,
    type: 'selected' | 'custom',
    customText?: string
  ) => {
    if (!currentQuestion) return;

    setLoading(true);
    try {
      const result = await submitAnswer(
        solution.slug,
        currentQuestion.id,
        answer,
        type,
        customText
      );

      if (result.interview_complete) {
        updateSessionStatus('completed');
        // Fetch intent score when interview completes
        const score = await fetchIntentScore(solution.slug);
        setIntentScore(score);
        setStep('complete');
      } else {
        setCurrentQuestion(result.next_question);
        setProgress({
          overall_percent: result.progress.overall_percent,
          capability: result.progress.capability,
          question_number: result.progress.question_number,
          total_in_capability: result.progress.total_in_capability,
        });
      }
    } catch (error) {
      console.error('Failed to submit answer:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleGeneratePRD = async () => {
    setLoading(true);
    try {
      const result = await generatePRD(solution.slug);
      setPrd(result.prd);
      updateSessionStatus('prd_generated');
      setStep('prd');
    } catch (error) {
      console.error('Failed to generate PRD:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitToAgency = async () => {
    setLoading(true);
    try {
      await submitToAgency(solution.slug);
      updateSessionStatus('submitted');
      alert('Submitted! The agency will contact you within 24 hours.');
    } catch (error) {
      console.error('Failed to submit:', error);
      alert('Failed to submit. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const renderStep = () => {
    switch (step) {
      case 'welcome':
        return (
          <WelcomeScreen
            agencyName={agencyBranding.name}
            agencyLogo={agencyBranding.logo}
            solutionName={solution.name}
            onStart={handleStart}
          />
        );

      case 'brief':
        return (
          <BriefInput
            onSubmit={handleBriefSubmit}
            isLoading={isLoading}
          />
        );

      case 'capabilities':
        return (
          <CapabilityReview
            capabilities={capabilities}
            onConfirm={handleCapabilitiesConfirm}
            isLoading={isLoading}
          />
        );

      case 'interviewing':
        return currentQuestion ? (
          <QuestionCard
            question={currentQuestion}
            progress={progress}
            onAnswer={handleAnswer}
            isLoading={isLoading}
          />
        ) : (
          <div className="text-center">Loading question...</div>
        );

      case 'complete':
        return (
          <CompletionScreen
            stats={{
              capabilities: capabilities.length,
              questions: session?.answered_questions || 0,
            }}
            intentScore={intentScore}
            onGeneratePRD={handleGeneratePRD}
            isLoading={isLoading}
          />
        );

      case 'prd':
        return prd ? (
          <PRDViewer
            prd={prd}
            agencyName={agencyBranding.name}
            intentScore={intentScore}
            onSubmit={handleSubmitToAgency}
            isLoading={isLoading}
          />
        ) : (
          <div className="text-center">Loading specification...</div>
        );

      default:
        return null;
    }
  };

  return (
    <div
      className="min-h-screen flex flex-col bg-gray-50"
      style={{ '--primary-color': agencyBranding.primaryColor } as React.CSSProperties}
    >
      <header className="p-4 flex justify-between items-center border-b bg-white">
        <div className="flex items-center gap-3">
          {agencyBranding.logo ? (
            <img
              src={agencyBranding.logo}
              alt={agencyBranding.name}
              className="h-8 object-contain"
            />
          ) : (
            <span className="font-semibold">{agencyBranding.name}</span>
          )}
        </div>
        <span className="text-sm text-muted-foreground">
          Powered by IntentCapture
        </span>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 py-8">
        {renderStep()}
      </main>
    </div>
  );
}
