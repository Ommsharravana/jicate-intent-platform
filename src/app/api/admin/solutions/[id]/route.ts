// Admin API - Single Solution CRUD
import { NextResponse } from 'next/server';
import { getSolutionById, updateSolution, deleteSolution, resetSolutionSession } from '@/lib/db';
import { specsToMarkdown, specsToClientSummary, AgentState } from '@/lib/interview-agent';
import { deleteClientUser } from '@/lib/client-auth';

// GET /api/admin/solutions/[id] - Get solution details
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const solution = await getSolutionById(id);

    if (!solution) {
      return NextResponse.json(
        { error: 'Solution not found' },
        { status: 404 }
      );
    }

    // Extract full specs if available
    let specsMarkdown = null;
    let clientSummary = null;

    if (solution.session?.agent_state) {
      const agentState = solution.session.agent_state as unknown as AgentState;
      if (agentState.specs) {
        specsMarkdown = specsToMarkdown(agentState.specs);
        clientSummary = specsToClientSummary(agentState.specs);
      }
    }

    return NextResponse.json({
      success: true,
      solution,
      specsMarkdown,
      clientSummary,
    });
  } catch (error) {
    console.error('Failed to fetch solution:', error);
    return NextResponse.json(
      { error: 'Failed to fetch solution' },
      { status: 500 }
    );
  }
}

// PATCH /api/admin/solutions/[id] - Update solution
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const body = await request.json();
    const { name, client_name, client_email, status, template, institution_config } = body;

    // Validate template if provided
    const validTemplates = [
      'generic',
      // MyJKKN Platform
      'myjkkn-module', 'myjkkn-module-ai-assisted', 'myjkkn-module-agentic',
      'myjkkn-standalone', 'myjkkn-standalone-ai-assisted', 'myjkkn-standalone-agentic',
      'myjkkn-child-app', 'myjkkn-child-app-ai-assisted', 'myjkkn-child-app-agentic',
      // Edu-ERP (Any Educational Institution)
      'edu-erp-module', 'edu-erp-module-ai-assisted', 'edu-erp-module-agentic',
      'edu-erp-standalone', 'edu-erp-standalone-ai-assisted', 'edu-erp-standalone-agentic',
      'edu-erp-child-app', 'edu-erp-child-app-ai-assisted', 'edu-erp-child-app-agentic',
      // JICATE Services
      'service-software', 'service-training', 'service-content',
    ];
    if (template && !validTemplates.includes(template)) {
      return NextResponse.json(
        { error: `Invalid template. Must be one of: ${validTemplates.join(', ')}` },
        { status: 400 }
      );
    }

    // Validate institution_config when switching to edu-erp-* templates
    if (template && template.startsWith('edu-erp-')) {
      // Check if institution_config is provided in this request OR already exists
      const currentSolution = await getSolutionById(id);
      const willHaveConfig = institution_config !== undefined ? institution_config : currentSolution?.institution_config;

      if (!willHaveConfig) {
        return NextResponse.json(
          { error: 'institution_config is required for edu-erp-* templates. Please provide institution details.' },
          { status: 400 }
        );
      }
      // Validate required fields within institution_config
      if (!willHaveConfig.institutionName?.trim()) {
        return NextResponse.json(
          { error: 'Institution name is required for ERP templates' },
          { status: 400 }
        );
      }
      if (!willHaveConfig.location?.trim()) {
        return NextResponse.json(
          { error: 'Institution location is required for ERP templates' },
          { status: 400 }
        );
      }
    }

    const updates: Record<string, string | null | object | undefined> = {};
    if (name !== undefined) updates.name = name;
    if (client_name !== undefined) updates.client_name = client_name;
    if (client_email !== undefined) updates.client_email = client_email;
    if (status !== undefined) updates.status = status;
    if (template !== undefined) {
      updates.template = template;
      // Auto-clear institution_config when switching FROM edu-erp to non-edu-erp template
      if (!template.startsWith('edu-erp-') && institution_config === undefined) {
        updates.institution_config = null;
      }
    }
    if (institution_config !== undefined) updates.institution_config = institution_config;

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: 'No valid fields to update' },
        { status: 400 }
      );
    }

    const solution = await updateSolution(id, updates);

    if (!solution) {
      return NextResponse.json(
        { error: 'Failed to update solution' },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      solution,
    });
  } catch (error) {
    console.error('Failed to update solution:', error);
    return NextResponse.json(
      { error: 'Failed to update solution' },
      { status: 500 }
    );
  }
}

// DELETE /api/admin/solutions/[id] - Delete solution
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    // Get solution first to find the client_user_id for auth cleanup
    const solution = await getSolutionById(id);
    if (!solution) {
      return NextResponse.json(
        { error: 'Solution not found' },
        { status: 404 }
      );
    }

    const success = await deleteSolution(id);

    if (!success) {
      return NextResponse.json(
        { error: 'Failed to delete solution' },
        { status: 400 }
      );
    }

    // Clean up the Supabase auth user to avoid orphaned accounts
    if (solution.client_user_id) {
      await deleteClientUser(solution.client_user_id);
    }

    return NextResponse.json({
      success: true,
      message: 'Solution deleted',
    });
  } catch (error) {
    console.error('Failed to delete solution:', error);
    return NextResponse.json(
      { error: 'Failed to delete solution' },
      { status: 500 }
    );
  }
}

// POST /api/admin/solutions/[id] - Reset solution session
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const body = await request.json();

    if (body.action === 'reset') {
      const success = await resetSolutionSession(id);

      if (!success) {
        return NextResponse.json(
          { error: 'Failed to reset session' },
          { status: 400 }
        );
      }

      return NextResponse.json({
        success: true,
        message: 'Session reset - ready for new interview',
      });
    }

    return NextResponse.json(
      { error: 'Invalid action' },
      { status: 400 }
    );
  } catch (error) {
    console.error('Failed to process action:', error);
    return NextResponse.json(
      { error: 'Failed to process action' },
      { status: 500 }
    );
  }
}
