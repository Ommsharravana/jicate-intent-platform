// Start a new AI-powered interview
import { NextResponse } from 'next/server';
import { runInterviewAgent, InterviewMessage, AgentState, SolutionSpecs, specsToClientSummary, specsToClientDocument, specsToMarkdown } from '@/lib/interview-agent';
import { getSolutionBySlug, getSessionBySolutionIdWithToken, updateSession, getSessionByRound } from '@/lib/db';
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

  const { solutionSlug, brief, round = 1, userContext, selectedProblems } = body as {
    solutionSlug: string;
    brief?: string;
    round?: number;
    userContext?: UserContext;
    selectedProblems?: string[];
  };

  if (!solutionSlug) {
    return NextResponse.json(
      { error: 'solutionSlug is required' },
      { status: 400 }
    );
  }

  // Validate round parameter
  if (round !== 1 && round !== 2) {
    return NextResponse.json(
      { error: 'Invalid round. Must be 1 or 2.' },
      { status: 400 }
    );
  }

  // Round 1 requires a brief; round 2 auto-generates one
  if (round === 1 && !brief) {
    return NextResponse.json(
      { error: 'solutionSlug and brief are required' },
      { status: 400 }
    );
  }

  if (round === 1 && (typeof brief !== 'string' || brief.trim().length < 50)) {
    return NextResponse.json(
      { error: 'Brief must be at least 50 characters' },
      { status: 400 }
    );
  }

  // Maximum length validation to prevent DoS and excessive API costs
  const MAX_BRIEF_LENGTH = 50000;
  if (round === 1 && brief && brief.length > MAX_BRIEF_LENGTH) {
    return NextResponse.json(
      { error: `Brief exceeds maximum length of ${MAX_BRIEF_LENGTH} characters` },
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
      // Client document only for round 1 (not validation interviews)
      const clientDocument = round !== 2 ? specsToClientDocument(existingAgentState.specs) : null;
      return NextResponse.json({
        success: true,
        sessionId: session.id,
        sessionToken: session.session_token,
        firstQuestion: null,
        isComplete: true,
        capabilities: [],
        clientSummary,
        specsMarkdown: existingSpecsMarkdown,
        clientDocument,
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

  // Build validation context for round 2
  let validationContext: { originalSpecs: SolutionSpecs; buildReport?: BuildReport; buildAnalysis?: BuildAnalysis; specAmendments?: string | null } | undefined;
  let effectiveBrief = brief ? brief.trim() : '';

  if (round === 2) {
    // Load round 1 session to get original specs
    const round1Session = await getSessionByRound(solution.id, 1);
    if (!round1Session) {
      return NextResponse.json(
        { error: 'Round 1 interview not found. Complete the initial interview first.' },
        { status: 400 }
      );
    }
    const r1AgentState = round1Session.agent_state as unknown as AgentState | null;
    if (!r1AgentState?.specs || r1AgentState.specs.status !== 'complete') {
      return NextResponse.json(
        { error: 'Round 1 interview is not completed. Complete it first.' },
        { status: 400 }
      );
    }

    // Build report is optional — use it if present for richer context
    validationContext = {
      originalSpecs: r1AgentState.specs,
      buildReport: (solution.build_report as BuildReport) || undefined,
      buildAnalysis: (solution.build_analysis as BuildAnalysis) || undefined,
      specAmendments: solution.spec_amendments,
    };

    // Auto-generate brief for round 2
    effectiveBrief = `Validation interview for ${solution.name}. Checking if the build matches the original specifications.`;
  }

  // Update session with brief and user context (only set started_at on first start, not resume)
  // Include selectedProblems in user_context for training/content templates
  // Note: selectedProblems is only added if userContext exists (training/content templates always provide context)
  const extendedUserContext = userContext
    ? { ...userContext, ...(selectedProblems && selectedProblems.length > 0 && { selectedProblems }) }
    : null;

  const sessionUpdate = await updateSession(session.id, {
    brief: effectiveBrief,
    brief_word_count: effectiveBrief.split(/\s+/).length,
    status: 'interviewing',
    ...(!session.started_at && { started_at: new Date().toISOString() }),
    ...(extendedUserContext && { user_context: extendedUserContext as UserContext }),
  });

  if (!sessionUpdate) {
    return NextResponse.json({ error: 'Failed to update session' }, { status: 500 });
  }

  // Start the interview agent and get the first question
  const messages: InterviewMessage[] = [];
  let agentState: AgentState | null = null;

  try {
    // Pass solution name, template, validation context, and user context (including selectedProblems)
    for await (const message of runInterviewAgent(effectiveBrief, solution.name || 'Untitled Solution', undefined, solution.template || 'generic', validationContext, extendedUserContext, solution.institution_config, solution.force_agentic, solution.client_company_context)) {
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
