'use client';

import { useState, useEffect, useRef } from 'react';

// Loading timeout in milliseconds (10 seconds for API calls)
const LOADING_TIMEOUT_MS = 10000;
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
  allowMultiSelect?: boolean;
}

interface InitialSession {
  status: string;
  brief?: string | null;
  answeredQuestions: number;
  sessionToken?: string;
}

// User context types - Software template (default)
type TechnicalLevel = 'non_technical' | 'somewhat_technical' | 'developer';
type UserRole = 'business_owner' | 'manager' | 'end_user' | 'developer';
type Audience = 'myself' | 'my_team' | 'my_customers';

interface SoftwareContext {
  type: 'software';
  technical_level: TechnicalLevel;
  role: UserRole;
  audience: Audience;
}

// Training template context
type ParticipantCount = '1_10' | '10_50' | '50_200' | '200_plus';
type TrainingFormat = 'in_person' | 'online_live' | 'self_paced' | 'hybrid';
type AIReadiness = 'never_used' | 'basic' | 'familiar' | 'advanced';

interface TrainingContext {
  type: 'training';
  participant_count: ParticipantCount;
  format: TrainingFormat;
  ai_readiness: AIReadiness;
}

// Content template context
type ContentType = 'educational' | 'marketing' | 'technical' | 'creative';
type ContentQuantity = 'single' | 'campaign' | 'ongoing';
type ContentTimeline = 'asap' | 'within_month' | 'flexible';

interface ContentContext {
  type: 'content';
  content_type: ContentType;
  quantity: ContentQuantity;
  timeline: ContentTimeline;
}

// Union type for all contexts
type UserContext = SoftwareContext | TrainingContext | ContentContext;

// Legacy interface for backward compatibility
interface LegacyUserContext {
  technical_level: TechnicalLevel;
  role: UserRole;
  audience: Audience;
}

interface AgentInterviewFlowProps {
  solutionSlug: string;
  solutionName: string;
  agencyName: string;
  template?: string; // Solution template for calculating question depth
  isAdmin?: boolean; // Admin sees full specs, client sees summary
  round?: number; // 1 = initial interview, 2 = validation
  initialSession?: InitialSession; // For resuming sessions
  onComplete?: (specs: { markdown: string; summary: string }) => void;
}

// Questions per capability by template type (for progress estimation)
const TEMPLATE_QUESTIONS_PER_CAP: Record<string, number> = {
  'service-software': 15,  // 5 questions * ~3 territories
  'service-training': 9,   // 3 questions * ~3 territories
  'service-content': 6,    // 2 questions * ~3 territories
  'generic': 15,
};

type Step = 'loading' | 'context' | 'brief' | 'interviewing' | 'complete';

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
  solutionSlug,
  solutionName,
  agencyName,
  template = 'generic',
  isAdmin = false,
  round = 1,
  initialSession,
  onComplete,
}: AgentInterviewFlowProps) {
  // Determine initial step based on session state
  const getInitialStep = (): Step => {
    if (!initialSession) return round === 2 ? 'loading' : 'context'; // Start with context for round 1
    if (initialSession.status === 'completed' || initialSession.status === 'prd_generated') return 'complete';
    if (initialSession.status === 'interviewing' && initialSession.answeredQuestions > 0) return 'loading';
    if (initialSession.brief) return 'loading'; // Has brief, need to resume
    return round === 2 ? 'loading' : 'context';
  };

  const [step, setStep] = useState<Step>(getInitialStep);
  const [loadingTimedOut, setLoadingTimedOut] = useState(false);
  const loadingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const [brief, setBrief] = useState(initialSession?.brief || '');
  // Initialize context based on template
  const getInitialContext = (): UserContext => {
    if (template === 'service-training') {
      return {
        type: 'training',
        participant_count: '10_50',
        format: 'hybrid',
        ai_readiness: 'basic',
      };
    }
    if (template === 'service-content') {
      return {
        type: 'content',
        content_type: 'educational',
        quantity: 'campaign',
        timeline: 'within_month',
      };
    }
    // Default: Software/generic
    return {
      type: 'software',
      technical_level: 'non_technical',
      role: 'business_owner',
      audience: 'my_customers',
    };
  };

  const [userContext, setUserContext] = useState<UserContext>(getInitialContext);
  const [currentQuestion, setCurrentQuestion] = useState<Question | null>(null);
  const [selectedOptions, setSelectedOptions] = useState<string[]>([]);
  const [confidence, setConfidence] = useState<'must_have' | 'nice_to_have' | 'not_sure'>('must_have');
  const [detailsText, setDetailsText] = useState('');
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
    setThinkingStatus(round === 2 ? 'Starting validation interview...' : 'Resuming your interview session...');

    try {
      // Call the start endpoint with the existing brief - it will return the next question
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (sessionToken) {
        headers['Authorization'] = `Bearer ${sessionToken}`;
      }

      const resumeBrief = round === 2
        ? `Validation interview for ${solutionName}. Checking if the build matches specifications.`
        : (initialSession?.brief || brief);

      const response = await fetch('/api/interview/start', {
        method: 'POST',
        headers,
        body: JSON.stringify({ solutionSlug, brief: resumeBrief, round }),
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

  // Timeout for loading state - show "Start Over" button after timeout
  useEffect(() => {
    if (step === 'loading') {
      loadingTimeoutRef.current = setTimeout(() => {
        setLoadingTimedOut(true);
      }, LOADING_TIMEOUT_MS);
    } else {
      setLoadingTimedOut(false);
      if (loadingTimeoutRef.current) {
        clearTimeout(loadingTimeoutRef.current);
      }
    }

    return () => {
      if (loadingTimeoutRef.current) {
        clearTimeout(loadingTimeoutRef.current);
      }
    };
  }, [step]);

  // Start the interview with the brief
  const handleSubmitBrief = async () => {
    if (brief.trim().length < 50) {
      setError('Please provide at least 50 characters describing your solution');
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
        body: JSON.stringify({ solutionSlug, brief, round, userContext }),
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
    if (selectedOptions.length === 0 || !currentQuestion) return;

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
          solutionSlug,
          questionId: currentQuestion.id,
          answer: selectedOptions.join(', '),
          customText: detailsText.trim() || undefined,
          confidence,
          round,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to submit answer');
      }

      setAnsweredCount(prev => data.answeredCount ?? prev + 1);
      setSelectedOptions([]);
      setConfidence('must_have');
      setDetailsText('');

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
          {loadingTimedOut ? (
            <div className="space-y-4">
              <div className="text-lg text-gray-600">Taking longer than expected...</div>
              <p className="text-sm text-gray-500">
                This might be due to a slow connection.
              </p>
              <div className="flex justify-center gap-3">
                <Button onClick={() => resumeSession()} variant="outline">
                  Retry
                </Button>
                <Button onClick={() => setStep('context')}>
                  Start Fresh
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900 mx-auto mb-4"></div>
              <div className="text-lg text-gray-600 mb-2">Resuming your interview...</div>
              <div className="text-sm text-blue-600 animate-pulse">{thinkingStatus || 'Loading...'}</div>
            </>
          )}
          {error && (
            <div className="mt-4">
              <div className="text-sm text-red-600 mb-2">{error}</div>
              <Button onClick={() => setStep('context')}>Start Over</Button>
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  // Render the context capture step - template-specific
  if (step === 'context') {
    // Training template context screen
    if (template === 'service-training' && userContext.type === 'training') {
      return (
        <Card className="w-full max-w-2xl mx-auto">
          <CardHeader>
            <CardTitle>Tell us about your training program</CardTitle>
            <CardDescription>
              Help us understand your training needs so we can ask the right questions.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Participant Count */}
            <div>
              <label className="block text-sm font-medium mb-2">How many participants do you expect?</label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { value: '1_10', label: '1-10', desc: 'Small group or individual' },
                  { value: '10_50', label: '10-50', desc: 'Team or department' },
                  { value: '50_200', label: '50-200', desc: 'Large group or multiple teams' },
                  { value: '200_plus', label: '200+', desc: 'Organization-wide or public' },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => setUserContext({ ...userContext, participant_count: opt.value as ParticipantCount })}
                    className={`p-3 text-left border rounded-lg transition-colors ${
                      userContext.participant_count === opt.value
                        ? 'border-blue-500 bg-blue-50'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <div className="font-medium">{opt.label}</div>
                    <div className="text-sm text-gray-500">{opt.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Training Format */}
            <div>
              <label className="block text-sm font-medium mb-2">What format works best?</label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { value: 'in_person', label: 'In-person', desc: 'Face-to-face sessions' },
                  { value: 'online_live', label: 'Live Online', desc: 'Real-time virtual sessions' },
                  { value: 'self_paced', label: 'Self-paced', desc: 'Learn at your own speed' },
                  { value: 'hybrid', label: 'Hybrid', desc: 'Mix of formats' },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => setUserContext({ ...userContext, format: opt.value as TrainingFormat })}
                    className={`p-3 text-left border rounded-lg transition-colors ${
                      userContext.format === opt.value
                        ? 'border-blue-500 bg-blue-50'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <div className="font-medium">{opt.label}</div>
                    <div className="text-sm text-gray-500">{opt.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* AI Readiness */}
            <div>
              <label className="block text-sm font-medium mb-2">Your team&apos;s AI/technology readiness?</label>
              <div className="grid grid-cols-1 gap-2">
                {[
                  { value: 'never_used', label: 'New to AI', desc: 'Haven\'t used AI tools before' },
                  { value: 'basic', label: 'Basic', desc: 'Used ChatGPT or similar a few times' },
                  { value: 'familiar', label: 'Familiar', desc: 'Regularly use AI tools in work' },
                  { value: 'advanced', label: 'Advanced', desc: 'Building or integrating AI systems' },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => setUserContext({ ...userContext, ai_readiness: opt.value as AIReadiness })}
                    className={`p-3 text-left border rounded-lg transition-colors ${
                      userContext.ai_readiness === opt.value
                        ? 'border-blue-500 bg-blue-50'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <div className="font-medium">{opt.label}</div>
                    <div className="text-sm text-gray-500">{opt.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-4">
              <Button onClick={() => setStep('brief')} className="w-full">
                Continue to Brief
              </Button>
            </div>
          </CardContent>
        </Card>
      );
    }

    // Content template context screen
    if (template === 'service-content' && userContext.type === 'content') {
      return (
        <Card className="w-full max-w-2xl mx-auto">
          <CardHeader>
            <CardTitle>Tell us about your content needs</CardTitle>
            <CardDescription>
              Help us understand what kind of content you&apos;re looking for.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Content Type */}
            <div>
              <label className="block text-sm font-medium mb-2">What type of content do you need?</label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { value: 'educational', label: 'Educational', desc: 'Courses, tutorials, guides' },
                  { value: 'marketing', label: 'Marketing', desc: 'Ads, social media, campaigns' },
                  { value: 'technical', label: 'Technical', desc: 'Documentation, specs, manuals' },
                  { value: 'creative', label: 'Creative', desc: 'Videos, graphics, branding' },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => setUserContext({ ...userContext, content_type: opt.value as ContentType })}
                    className={`p-3 text-left border rounded-lg transition-colors ${
                      userContext.content_type === opt.value
                        ? 'border-blue-500 bg-blue-50'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <div className="font-medium">{opt.label}</div>
                    <div className="text-sm text-gray-500">{opt.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Content Quantity */}
            <div>
              <label className="block text-sm font-medium mb-2">How much content do you need?</label>
              <div className="grid grid-cols-1 gap-2">
                {[
                  { value: 'single', label: 'Single piece', desc: 'One specific deliverable' },
                  { value: 'campaign', label: 'Campaign / Series', desc: 'Multiple related pieces' },
                  { value: 'ongoing', label: 'Ongoing', desc: 'Regular content production' },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => setUserContext({ ...userContext, quantity: opt.value as ContentQuantity })}
                    className={`p-3 text-left border rounded-lg transition-colors ${
                      userContext.quantity === opt.value
                        ? 'border-blue-500 bg-blue-50'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <div className="font-medium">{opt.label}</div>
                    <div className="text-sm text-gray-500">{opt.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Timeline */}
            <div>
              <label className="block text-sm font-medium mb-2">What&apos;s your timeline?</label>
              <div className="grid grid-cols-1 gap-2">
                {[
                  { value: 'asap', label: 'ASAP', desc: 'Need it as soon as possible' },
                  { value: 'within_month', label: 'Within a month', desc: 'Have some flexibility' },
                  { value: 'flexible', label: 'Flexible', desc: 'No rush, quality over speed' },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => setUserContext({ ...userContext, timeline: opt.value as ContentTimeline })}
                    className={`p-3 text-left border rounded-lg transition-colors ${
                      userContext.timeline === opt.value
                        ? 'border-blue-500 bg-blue-50'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <div className="font-medium">{opt.label}</div>
                    <div className="text-sm text-gray-500">{opt.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-4">
              <Button onClick={() => setStep('brief')} className="w-full">
                Continue to Brief
              </Button>
            </div>
          </CardContent>
        </Card>
      );
    }

    // Default: Software/generic context screen
    const softwareContext = userContext as SoftwareContext;
    return (
      <Card className="w-full max-w-2xl mx-auto">
        <CardHeader>
          <CardTitle>Quick context before we begin</CardTitle>
          <CardDescription>
            Help us ask you better questions by telling us a bit about yourself.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Technical Level */}
          <div>
            <label className="block text-sm font-medium mb-2">How technical are you?</label>
            <div className="grid grid-cols-1 gap-2">
              {[
                { value: 'non_technical', label: 'Non-technical', desc: 'I don\'t code, but I know what I want' },
                { value: 'somewhat_technical', label: 'Somewhat technical', desc: 'I understand tech concepts but don\'t code daily' },
                { value: 'developer', label: 'Developer', desc: 'I can read and write code' },
              ].map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => setUserContext({ ...softwareContext, technical_level: opt.value as TechnicalLevel })}
                  className={`p-3 text-left border rounded-lg transition-colors ${
                    softwareContext.technical_level === opt.value
                      ? 'border-blue-500 bg-blue-50'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <div className="font-medium">{opt.label}</div>
                  <div className="text-sm text-gray-500">{opt.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Role */}
          <div>
            <label className="block text-sm font-medium mb-2">What&apos;s your role?</label>
            <div className="grid grid-cols-2 gap-2">
              {[
                { value: 'business_owner', label: 'Business Owner / Founder' },
                { value: 'manager', label: 'Manager / Team Lead' },
                { value: 'end_user', label: 'End User' },
                { value: 'developer', label: 'Developer / Technical' },
              ].map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => setUserContext({ ...softwareContext, role: opt.value as UserRole })}
                  className={`p-3 text-left border rounded-lg transition-colors ${
                    softwareContext.role === opt.value
                      ? 'border-blue-500 bg-blue-50'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <div className="font-medium text-sm">{opt.label}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Audience */}
          <div>
            <label className="block text-sm font-medium mb-2">Who is this solution for?</label>
            <div className="grid grid-cols-1 gap-2">
              {[
                { value: 'myself', label: 'Just me', desc: 'Personal tool or solo use' },
                { value: 'my_team', label: 'My team / organization', desc: 'Internal use within my company' },
                { value: 'my_customers', label: 'My customers', desc: 'External users will access this' },
              ].map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => setUserContext({ ...softwareContext, audience: opt.value as Audience })}
                  className={`p-3 text-left border rounded-lg transition-colors ${
                    softwareContext.audience === opt.value
                      ? 'border-blue-500 bg-blue-50'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <div className="font-medium">{opt.label}</div>
                  <div className="text-sm text-gray-500">{opt.desc}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="pt-4">
            <Button onClick={() => setStep('brief')} className="w-full">
              Continue to Brief
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Render the brief input step - template-specific content
  if (step === 'brief') {
    // Get template-specific brief screen content
    const getBriefContent = () => {
      if (template === 'service-training') {
        return {
          title: 'Tell us about your training program',
          description: 'Describe the AI training you need. We\'ll ask 20-30 focused questions to understand your training requirements.',
          placeholder: 'Example: We want to train our HR team on using AI for recruitment screening. They need to learn prompt engineering basics, understand AI limitations, and practice with real scenarios. The training should cover ethical AI use and compliance requirements...',
          buttonText: 'Start Training Interview',
        };
      }
      if (template === 'service-content') {
        return {
          title: 'Tell us about your content needs',
          description: 'Describe the content you need created. We\'ll ask 10-15 quick questions to understand your requirements.',
          placeholder: 'Example: We need a series of social media posts promoting our new product launch. The content should be engaging, on-brand, and include calls to action. We\'re targeting young professionals aged 25-35...',
          buttonText: 'Start Content Brief',
        };
      }
      // Default: software/generic
      return {
        title: 'Tell us about your solution',
        description: 'Describe what you want to build. We\'ll conduct a deep discovery interview with 60-100+ questions to capture your complete requirements.',
        placeholder: 'Example: I want to build a food token donation platform where donors can purchase digital tokens that beneficiaries can redeem for meals at partner restaurants. We need user registration, payment processing, token management, and reporting for donors to see their impact...',
        buttonText: 'Start Deep Interview',
      };
    };

    const briefContent = getBriefContent();

    return (
      <Card className="w-full max-w-2xl mx-auto">
        <CardHeader>
          <CardTitle>{briefContent.title}</CardTitle>
          <CardDescription>
            {briefContent.description}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Textarea
            placeholder={briefContent.placeholder}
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
              {isLoading ? 'Starting Interview...' : briefContent.buttonText}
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
    const isMultiSelect = currentQuestion.allowMultiSelect || false;
    const hasSomethingElse = selectedOptions.includes('Something else...');
    const canSubmit = selectedOptions.length > 0 && (!hasSomethingElse || detailsText.trim().length > 0);
    const territoryName = TERRITORY_NAMES[currentQuestion.territory] || currentQuestion.territory;
    const hasCapabilityInfo = currentQuestion.capabilityNumber && currentQuestion.totalCapabilities;

    // Estimate progress based on capabilities and questions per capability (varies by template)
    // Use Math.max to prevent division by zero if totalCapabilities is 0
    const questionsPerCap = TEMPLATE_QUESTIONS_PER_CAP[template] || 15;
    const estimatedTotal = Math.max((currentQuestion.totalCapabilities || 5), 1) * questionsPerCap;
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
          {isMultiSelect && (
            <p className="text-sm text-muted-foreground mt-1">Select all that apply</p>
          )}
        </CardHeader>
        <CardContent className="space-y-3">
          {currentQuestion.options.map((option, idx) => {
            const isSelected = selectedOptions.includes(option.label);
            return (
              <button
                key={idx}
                onClick={() => {
                  if (isMultiSelect) {
                    setSelectedOptions(prev =>
                      prev.includes(option.label)
                        ? prev.filter(o => o !== option.label)
                        : [...prev, option.label]
                    );
                  } else {
                    setSelectedOptions([option.label]);
                  }
                }}
                disabled={isLoading}
                className={`w-full p-4 rounded-lg border text-left transition-all ${
                  isSelected
                    ? 'border-primary bg-primary/5 ring-2 ring-primary'
                    : 'border-gray-200 hover:border-primary/50'
                }`}
              >
                <div className="flex items-start gap-3">
                  {isMultiSelect ? (
                    <div className={`w-5 h-5 rounded border-2 flex items-center justify-center mt-0.5 flex-shrink-0 ${
                      isSelected ? 'border-primary bg-primary' : 'border-gray-400'
                    }`}>
                      {isSelected && (
                        <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                        </svg>
                      )}
                    </div>
                  ) : (
                    <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center mt-0.5 flex-shrink-0 ${
                      isSelected ? 'border-primary bg-primary' : 'border-gray-400'
                    }`}>
                      {isSelected && <div className="w-2 h-2 rounded-full bg-white" />}
                    </div>
                  )}
                  <div>
                    <div className="font-medium">{option.label}</div>
                    {option.description && (
                      <div className="text-sm text-muted-foreground mt-1">{option.description}</div>
                    )}
                  </div>
                </div>
              </button>
            );
          })}

          {/* Confidence Level */}
          {selectedOptions.length > 0 && (
            <div className="pt-2">
              <label className="text-sm font-medium text-gray-600 mb-2 block">How important is this?</label>
              <div className="flex gap-2">
                {([
                  { value: 'must_have' as const, label: 'Must Have', active: 'bg-red-100 text-red-700 border-red-300 ring-red-400' },
                  { value: 'nice_to_have' as const, label: 'Nice to Have', active: 'bg-yellow-100 text-yellow-700 border-yellow-300 ring-yellow-400' },
                  { value: 'not_sure' as const, label: 'Not Sure', active: 'bg-gray-100 text-gray-600 border-gray-300 ring-gray-400' },
                ]).map(opt => (
                  <button
                    key={opt.value}
                    onClick={() => setConfidence(opt.value)}
                    className={`px-3 py-1.5 rounded-full text-sm border transition-all ${
                      confidence === opt.value
                        ? `${opt.active} ring-2 ring-offset-1 font-medium`
                        : 'bg-white text-gray-400 border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Details - always visible */}
          <div className="pt-1">
            <Textarea
              placeholder={hasSomethingElse ? 'Please describe your answer...' : 'Add more context (optional)'}
              value={detailsText}
              onChange={(e) => setDetailsText(e.target.value)}
              className="min-h-[60px]"
              disabled={isLoading}
            />
          </div>

          <div className="flex justify-end pt-4">
            <Button
              onClick={handleSubmitAnswer}
              disabled={isLoading || !canSubmit}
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
          <CardTitle>{round === 2 ? 'Validation Complete!' : 'Deep Interview Complete!'}</CardTitle>
          <CardDescription>
            {round === 2
              ? 'Your validation feedback has been captured.'
              : 'Your comprehensive requirements have been captured.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="bg-green-50 border border-green-200 rounded-lg p-4">
            <div className="text-green-800 font-medium">
              {answeredCount} questions answered
            </div>
            <div className="text-green-600 text-sm mt-1">
              {round === 2
                ? 'Validation report generated'
                : isAdmin ? 'Full specs.md generated' : 'Your requirements have been captured'}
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
                a.download = `specs-${solutionSlug}.md`;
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
