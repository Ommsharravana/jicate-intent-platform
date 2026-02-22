// Admin API - Structured Spec Export (spec-as-API)
// GET: Export specs in JSON, markdown, or structured format for AI consumption
import { NextResponse } from 'next/server';
import { getSolutionById } from '@/lib/db';
import { getServerSession, hasFullAccess } from '@/lib/auth';
import { specsToMarkdown, specsToStructuredJSON, specsToClientSummary, specsToClientDocument } from '@/lib/interview-agent';
import type { SolutionSpecs } from '@/lib/interview-agent';
import type { ValidationState, SpecVersion } from '@/types/database';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { searchParams } = new URL(request.url);
  const format = searchParams.get('format') || 'structured';

  try {
    const session = await getServerSession();
    if (!session || !hasFullAccess(session)) {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
    }

    const solution = await getSolutionById(id);
    if (!solution) {
      return NextResponse.json({ error: 'Solution not found' }, { status: 404 });
    }

    const agentState = solution.session?.agent_state as { specs?: SolutionSpecs } | null;
    const specs = agentState?.specs;

    if (!specs || specs.totalQuestions === 0) {
      return NextResponse.json({
        error: 'No specs available. Interview may not have started.'
      }, { status: 404 });
    }

    if (format === 'markdown') {
      const markdown = specsToMarkdown(specs);
      return new NextResponse(markdown, {
        headers: {
          'Content-Type': 'text/markdown',
          'Content-Disposition': `attachment; filename="specs-${solution.slug}.md"`,
        },
      });
    }

    if (format === 'client') {
      const document = specsToClientDocument(specs);
      return NextResponse.json({
        success: true,
        document,
        totalQuestions: specs.totalQuestions,
        status: specs.status,
      });
    }

    if (format === 'summary') {
      return NextResponse.json({
        success: true,
        summary: specsToClientSummary(specs),
        totalQuestions: specs.totalQuestions,
        status: specs.status,
      });
    }

    // Default: structured JSON for AI consumption
    const validationState = solution.validation_state as ValidationState | null;
    const specVersions = (solution.spec_versions as SpecVersion[] | undefined) || [];

    const structured = specsToStructuredJSON(specs, validationState, specVersions, solution.force_agentic);

    return NextResponse.json({
      success: true,
      ...structured,
    });
  } catch (error) {
    console.error('Spec export error:', error);
    return NextResponse.json(
      { error: 'Failed to export specs' },
      { status: 500 }
    );
  }
}
