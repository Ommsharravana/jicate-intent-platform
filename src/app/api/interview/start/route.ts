// Start a new AI-powered interview
import { NextResponse } from 'next/server';
import { runInterviewAgent, InterviewMessage, AgentState, specsToClientSummary } from '@/lib/interview-agent';
import { getSolutionBySlug, getSessionBySolutionIdWithToken, updateSession } from '@/lib/db';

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

  const { solutionSlug, brief } = body;

  if (!solutionSlug || !brief) {
    return NextResponse.json(
      { error: 'solutionSlug and brief are required' },
      { status: 400 }
    );
  }

  if (typeof brief !== 'string' || brief.trim().length < 50) {
    return NextResponse.json(
      { error: 'Brief must be at least 50 characters' },
      { status: 400 }
    );
  }

  if (brief.trim().length > 10000) {
    return NextResponse.json(
      { error: 'Brief must be less than 10,000 characters' },
      { status: 400 }
    );
  }

  // Validate session token (session is created server-side in page.tsx)
  const sessionToken = extractBearerToken(request);
  if (!sessionToken) {
    return NextResponse.json(
      { error: 'Authorization header with Bearer token is required' },
      { status: 401 }
    );
  }

  // Get solution and validate session token
  const solution = await getSolutionBySlug(solutionSlug);
  if (!solution) {
    return NextResponse.json({ error: 'Solution not found' }, { status: 404 });
  }

  const session = await getSessionBySolutionIdWithToken(solution.id, sessionToken);
  if (!session) {
    return NextResponse.json({ error: 'Invalid session or token' }, { status: 401 });
  }

  // Update session with brief (only set started_at on first start, not resume)
  await updateSession(session.id, {
    brief: brief.trim(),
    brief_word_count: brief.trim().split(/\s+/).length,
    status: 'interviewing',
    ...(!session.started_at && { started_at: new Date().toISOString() }),
  });

  // Start the interview agent and get the first question
  const messages: InterviewMessage[] = [];
  let agentState: AgentState | null = null;

  try {
    // Pass solution name and template for specs tracking and custom prompts
    for await (const message of runInterviewAgent(brief.trim(), solution.name || 'Untitled Solution', undefined, solution.template || 'generic')) {
      messages.push(message);

      // Capture the agent state from any message that includes it
      if (message.content?.state) {
        agentState = message.content.state;
      }

      // Stop after we get the first question
      if (message.type === 'question') {
        break;
      }
    }

    // Store agent state in database for persistence across serverless calls
    if (agentState) {
      await updateSession(session.id, {
        agent_state: agentState as unknown as Record<string, unknown>,
      });
    }

    // Find the first question
    const firstQuestion = messages.find(m => m.type === 'question');
    const capabilities = messages
      .filter(m => m.type === 'capability')
      .map(m => m.content);

    // Return question without the state (it's stored in DB)
    const questionContent = firstQuestion?.content;
    if (questionContent) {
      delete questionContent.state;
    }

    // Generate client summary from specs
    const clientSummary = agentState?.specs ? specsToClientSummary(agentState.specs) : null;

    return NextResponse.json({
      success: true,
      sessionId: session.id,
      sessionToken: session.session_token,
      firstQuestion: questionContent || null,
      capabilities,
      clientSummary,
      totalQuestions: agentState?.specs?.totalQuestions || 0,
      messages: messages.map(m => ({
        type: m.type,
        preview: typeof m.content === 'string' ? m.content.slice(0, 100) : JSON.stringify(m.content).slice(0, 100),
      })),
    });
  } catch (error) {
    console.error('Interview agent error:', error);
    return NextResponse.json(
      { error: 'Failed to start interview' },
      { status: 500 }
    );
  }
}
