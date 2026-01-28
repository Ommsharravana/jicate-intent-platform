// Submit an answer and continue the interview
import { NextResponse } from 'next/server';
import { continueInterview, InterviewMessage, AgentState, specsToClientSummary, specsToMarkdown } from '@/lib/interview-agent';
import { getSessionBySolutionIdWithToken, updateSession, getSolutionBySlug } from '@/lib/db';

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

  const { solutionSlug, questionId, answer, customText, confidence } = body;

  if (!solutionSlug || !questionId || !answer) {
    return NextResponse.json(
      { error: 'solutionSlug, questionId, and answer are required' },
      { status: 400 }
    );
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

  // Continue the interview with the state from the database
  const messages: InterviewMessage[] = [];
  let updatedState: AgentState | null = null;

  try {
    for await (const message of continueInterview(agentState, fullAnswer, questionId, solution.template || 'generic')) {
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

    // Get answer count from updated state or calculate it
    const answeredCount = updatedState?.answeredCount ?? agentState.answeredCount + 1;

    // Generate client summary and full specs markdown
    const clientSummary = updatedState?.specs ? specsToClientSummary(updatedState.specs) : null;
    const specsMarkdown = isComplete && updatedState?.specs ? specsToMarkdown(updatedState.specs) : null;

    // Update session with new state
    // Note: specs are stored within agent_state.specs (jsonb), not a separate column
    if (updatedState) {
      await updateSession(session.id, {
        agent_state: updatedState as unknown as Record<string, unknown>,
        answered_questions: answeredCount,
        status: isComplete ? 'completed' : 'interviewing',
        ...(isComplete && {
          completed_at: new Date().toISOString(),
        }),
      });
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
      specsMarkdown: isComplete ? specsMarkdown : null, // Only send full specs on completion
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
