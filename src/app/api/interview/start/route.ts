// Start a new AI-powered interview
import { NextResponse } from 'next/server';
import { runInterviewAgent, InterviewMessage, AgentState, specsToClientSummary, specsToMarkdown } from '@/lib/interview-agent';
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

  // RESUME CHECK: If session already has agent_state with a pending question,
  // return it directly instead of creating a fresh interview (which would overwrite progress)
  const existingAgentState = session.agent_state as unknown as AgentState | null;
  if (existingAgentState && existingAgentState.messages && existingAgentState.messages.length > 0) {
    // Case 1: Interview complete — return completion data
    if (existingAgentState.specs?.status === 'complete' && !existingAgentState.pendingToolUseId) {
      const clientSummary = specsToClientSummary(existingAgentState.specs);
      const existingSpecsMarkdown = specsToMarkdown(existingAgentState.specs);
      return NextResponse.json({
        success: true,
        sessionId: session.id,
        sessionToken: session.session_token,
        firstQuestion: null,
        isComplete: true,
        capabilities: [],
        clientSummary,
        specsMarkdown: existingSpecsMarkdown,
        totalQuestions: existingAgentState.specs?.totalQuestions || 0,
        messages: [],
      });
    }

    // Case 2: Has pending question — resume by returning it
    if (existingAgentState.pendingToolUseId) {
      const lastMessage = existingAgentState.messages[existingAgentState.messages.length - 1];
      if (lastMessage?.role === 'assistant' && Array.isArray(lastMessage.content)) {
        const toolUseBlock = (lastMessage.content as Array<Record<string, unknown>>).find(
          (b) => b.type === 'tool_use' && b.name === 'ask_user_question'
        );
        if (toolUseBlock) {
          const input = toolUseBlock.input as {
            question: string;
            capability: string;
            territory: string;
            capability_number?: number;
            total_capabilities?: number;
            options: Array<{ label: string; description: string }>;
            allow_multi_select?: boolean;
          };
          const clientSummary = existingAgentState.specs
            ? specsToClientSummary(existingAgentState.specs)
            : null;
          return NextResponse.json({
            success: true,
            sessionId: session.id,
            sessionToken: session.session_token,
            firstQuestion: {
              id: toolUseBlock.id,
              question: input.question,
              options: [
                ...input.options,
                { label: 'Something else...', description: 'I have a different answer' },
              ],
              territory: input.territory,
              capability: input.capability,
              capabilityNumber: input.capability_number,
              totalCapabilities: input.total_capabilities,
              allowMultiSelect: input.allow_multi_select || false,
            },
            capabilities: [],
            clientSummary,
            totalQuestions: existingAgentState.specs?.totalQuestions || 0,
            messages: [],
          });
        }
      }
    }
    // If we get here, state exists but is in an unexpected shape — fall through to fresh start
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
