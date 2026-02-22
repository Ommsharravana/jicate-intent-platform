// Submit an answer and continue the interview
import { NextResponse } from 'next/server';
import { continueInterview, InterviewMessage, AgentState, SolutionSpecs, specsToClientSummary, specsToClientDocument, specsToMarkdown, validationSpecsToReport } from '@/lib/interview-agent';
import { getSessionBySolutionIdWithToken, updateSession, getSolutionBySlug, getSessionByRound, saveValidationReport } from '@/lib/db';
import type { BuildReport, BuildAnalysis, UserContext } from '@/types/database';

// Extract Bearer token from Authorization header
function extractBearerToken(request: Request): string | null {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) return null;
  return authHeader.slice(7);
}

export async function POST(request: Request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const { solutionSlug, questionId, answer, customText, confidence, imageUrl: rawImageUrl } = body;

  if (!solutionSlug || !questionId || !answer) {
    return NextResponse.json(
      { error: 'solutionSlug, questionId, and answer are required' },
      { status: 400 }
    );
  }

  // Validate imageUrl: must match our exact Supabase storage URL pattern, or undefined
  // Pattern: {supabase_url}/storage/v1/object/public/interview-images/{slug}/{uuid}/{timestamp}.{ext}
  const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
  let imageUrl: string | undefined;
  if (typeof rawImageUrl === 'string' && SUPABASE_URL) {
    const SUPABASE_IMAGE_PATTERN = new RegExp(
      `^${SUPABASE_URL.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/storage/v1/object/public/interview-images/[a-z0-9_-]+/[a-f0-9-]+/\\d+\\.[a-z0-9]+$`
    );
    imageUrl = SUPABASE_IMAGE_PATTERN.test(rawImageUrl) ? rawImageUrl : undefined;
  }

  // Validate session token
  const sessionToken = extractBearerToken(request);
  if (!sessionToken) {
    return NextResponse.json(
      { error: 'Authorization header with Bearer token is required' },
      { status: 401 }
    );
  }

  // Get session with token validation
  const solution = await getSolutionBySlug(solutionSlug);
  if (!solution) {
    return NextResponse.json({ error: 'Solution not found' }, { status: 404 });
  }

  const session = await getSessionBySolutionIdWithToken(solution.id, sessionToken);
  if (!session) {
    return NextResponse.json({ error: 'Invalid session or token' }, { status: 401 });
  }

  // Get agent state from database
  const agentState = session.agent_state as unknown as AgentState | null;
  if (!agentState || !agentState.messages || agentState.messages.length === 0) {
    return NextResponse.json(
      { error: 'No active interview session. Please start a new interview.' },
      { status: 400 }
    );
  }

  // Format the answer for the agent with confidence level
  const confidenceLabels: Record<string, string> = {
    must_have: 'MUST HAVE',
    nice_to_have: 'NICE TO HAVE',
    not_sure: 'NOT SURE',
  };
  const confidencePrefix = confidence && confidenceLabels[confidence] ? `[${confidenceLabels[confidence]}] ` : '';
  const fullAnswer = `${confidencePrefix}${answer}${customText ? ` - ${customText}` : ''}`;

  // Build validation context if this is a round 2 session
  const isRound2 = (session.interview_round ?? 1) === 2;
  let validationContext: { originalSpecs: SolutionSpecs; buildReport?: BuildReport; buildAnalysis?: BuildAnalysis; specAmendments?: string | null } | undefined;

  if (isRound2) {
    // Load round 1 session for original specs
    const round1Session = await getSessionByRound(solution.id, 1);
    if (round1Session) {
      const r1AgentState = round1Session.agent_state as unknown as AgentState | null;
      if (r1AgentState?.specs) {
        validationContext = {
          originalSpecs: r1AgentState.specs,
          buildReport: solution.build_report ? (solution.build_report as BuildReport) : undefined,
          buildAnalysis: solution.build_analysis ? (solution.build_analysis as BuildAnalysis) : undefined,
          specAmendments: solution.spec_amendments,
        };
      }
    }
  }

  // Get user context from session
  const userContext = session.user_context as UserContext | null;

  // Continue the interview with the state from the database
  const messages: InterviewMessage[] = [];
  let updatedState: AgentState | null = null;

  try {
    for await (const message of continueInterview(agentState, fullAnswer, questionId, solution.template || 'generic', validationContext, userContext, imageUrl, solution.institution_config)) {
      messages.push(message);

      // Capture updated state
      if (message.content?.state) {
        updatedState = message.content.state;
      }

      // Stop after we get the next question or completion
      if (message.type === 'question' || message.type === 'complete') {
        break;
      }
    }

    // Find what we got
    const nextQuestion = messages.find(m => m.type === 'question');
    const specUpdate = messages.find(m => m.type === 'spec_update');
    const isComplete = messages.some(m => m.type === 'complete');

    // Get answer count from updated state (preferred) or from agentState (which was mutated in-place by continueInterview)
    const answeredCount = updatedState?.answeredCount ?? agentState.answeredCount;

    // Generate client summary, client document, and full specs markdown
    const clientSummary = updatedState?.specs ? specsToClientSummary(updatedState.specs) : null;
    // Client document only for round 1 (not validation interviews which have different Q&A)
    const clientDocument = isComplete && !isRound2 && updatedState?.specs ? specsToClientDocument(updatedState.specs) : null;
    let specsMarkdown = isComplete && updatedState?.specs ? specsToMarkdown(updatedState.specs) : null;

    // For round 2 completion: generate and save validation report
    let validationReportMarkdown: string | null = null;
    if (isComplete && isRound2 && updatedState?.specs && validationContext) {
      validationReportMarkdown = validationSpecsToReport(
        validationContext.originalSpecs,
        updatedState.specs,
        validationContext.buildReport,
        validationContext.buildAnalysis
      );
      // Save validation report to solution
      await saveValidationReport(solution.id, validationReportMarkdown);
      // Use validation report as the specsMarkdown for the response
      specsMarkdown = validationReportMarkdown;
    }

    // Update session with new state
    // Note: specs are stored within agent_state.specs (jsonb), not a separate column
    if (updatedState) {
      const sessionUpdate = await updateSession(session.id, {
        agent_state: updatedState as unknown as Record<string, unknown>,
        answered_questions: answeredCount,
        status: isComplete ? 'completed' : 'interviewing',
        ...(isComplete && {
          completed_at: new Date().toISOString(),
        }),
      });
      if (!sessionUpdate) {
        console.error('Failed to persist session state after answer');
      }
    } else {
      // updatedState is null (error in continueInterview) - still persist the mutated agentState
      const sessionUpdate = await updateSession(session.id, {
        agent_state: agentState as unknown as Record<string, unknown>,
        answered_questions: answeredCount,
      });
      if (!sessionUpdate) {
        console.error('Failed to persist fallback session state after answer');
      }
    }

    // Return question without the state (it's stored in DB)
    const questionContent = nextQuestion?.content;
    if (questionContent) {
      delete questionContent.state;
    }

    return NextResponse.json({
      success: true,
      nextQuestion: questionContent || null,
      isComplete,
      answeredCount,
      totalQuestions: updatedState?.specs?.totalQuestions || 0,
      clientSummary,
      specsMarkdown: isComplete ? specsMarkdown : null,
      clientDocument: isComplete ? clientDocument : null,
      specUpdate: specUpdate?.content ? {
        feature: specUpdate.content.feature,
        territory: specUpdate.content.territory,
      } : null,
      messages: messages.map(m => ({
        type: m.type,
        preview: typeof m.content === 'string' ? m.content.slice(0, 100) : JSON.stringify(m.content).slice(0, 100),
      })),
    });
  } catch (error) {
    console.error('Interview continuation error:', error);
    return NextResponse.json(
      { error: 'Failed to continue interview' },
      { status: 500 }
    );
  }
}
