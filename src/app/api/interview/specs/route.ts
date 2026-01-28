// Get specs for a solution interview
import { NextResponse } from 'next/server';
import { AgentState, specsToMarkdown, specsToClientSummary } from '@/lib/interview-agent';
import { getSessionBySolutionIdWithToken, getSolutionBySlug } from '@/lib/db';

// Extract Bearer token from Authorization header
function extractBearerToken(request: Request): string | null {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) return null;
  return authHeader.slice(7);
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const solutionSlug = searchParams.get('solutionSlug');
  const format = searchParams.get('format') || 'json'; // json, markdown, summary

  if (!solutionSlug) {
    return NextResponse.json(
      { error: 'solutionSlug is required' },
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

  // Get solution and session with token validation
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
  if (!agentState?.specs) {
    return NextResponse.json(
      { error: 'No specs found. Interview may not have started.' },
      { status: 404 }
    );
  }

  const specs = agentState.specs;

  // Return based on format
  if (format === 'markdown') {
    const markdown = specsToMarkdown(specs);
    return new NextResponse(markdown, {
      headers: {
        'Content-Type': 'text/markdown',
        'Content-Disposition': `attachment; filename="specs-${solutionSlug}.md"`,
      },
    });
  }

  if (format === 'summary') {
    const summary = specsToClientSummary(specs);
    return NextResponse.json({
      success: true,
      summary,
      totalQuestions: specs.totalQuestions,
      status: specs.status,
    });
  }

  // Default: JSON format with both
  return NextResponse.json({
    success: true,
    specs,
    markdown: specsToMarkdown(specs),
    clientSummary: specsToClientSummary(specs),
    totalQuestions: specs.totalQuestions,
    status: specs.status,
    featuresCount: Object.keys(specs.features).length,
  });
}
