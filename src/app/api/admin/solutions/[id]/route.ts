// Admin API - Single Solution CRUD
import { NextResponse } from 'next/server';
import { getSolutionById, updateSolution, deleteSolution, resetSolutionSession } from '@/lib/db';
import { specsToMarkdown, specsToClientSummary, AgentState } from '@/lib/interview-agent';
import { deleteClientUser, updateClientEmail } from '@/lib/client-auth';
import { getAdminAuth, hasFullAccess, canAccessSolution } from '@/lib/auth';

// GET /api/admin/solutions/[id] - Get solution details
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const session = await getAdminAuth(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!(await canAccessSolution(session, id))) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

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
    const session = await getAdminAuth(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!hasFullAccess(session)) {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }
    const { name, client_name, client_email, client_phone, client_website, client_company_context, status, template, institution_config, force_agentic, repository_url } = body;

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

    // institution_config is optional for edu-erp — client provides details in brief

    const updates: Record<string, string | boolean | null | object | undefined> = {};
    if (name !== undefined) updates.name = name;
    if (client_name !== undefined) updates.client_name = client_name;
    if (client_email !== undefined) updates.client_email = client_email;
    if (client_phone !== undefined) updates.client_phone = client_phone;
    if (status !== undefined) updates.status = status;
    if (template !== undefined) {
      updates.template = template;
      // Auto-clear institution_config when switching FROM edu-erp to non-edu-erp template
      if (!template.startsWith('edu-erp-') && institution_config === undefined) {
        updates.institution_config = null;
      }
    }
    if (institution_config !== undefined) updates.institution_config = institution_config;
    if (force_agentic !== undefined) updates.force_agentic = force_agentic;
    if (client_website !== undefined) {
      // Validate URL format if provided
      if (client_website && !/^https?:\/\/.+/.test(client_website)) {
        return NextResponse.json(
          { error: 'Invalid website URL. Must start with http:// or https://' },
          { status: 400 }
        );
      }
      updates.client_website = client_website || null;
    }
    if (client_company_context !== undefined) updates.client_company_context = client_company_context || null;
    if (repository_url !== undefined) {
      // Allow null/empty to clear, otherwise validate GitHub URL format
      if (repository_url && !/^https?:\/\/github\.com\/[\w.-]+\/[\w.-]+(\/.*)?$/.test(repository_url)) {
        return NextResponse.json(
          { error: 'Invalid GitHub URL. Must be like https://github.com/owner/repo' },
          { status: 400 }
        );
      }
      updates.repository_url = repository_url || null;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: 'No valid fields to update' },
        { status: 400 }
      );
    }

    // If email is changing, sync to Supabase Auth so client can login with new email
    if (client_email !== undefined) {
      const existingSolution = await getSolutionById(id);
      if (existingSolution?.client_user_id && client_email !== existingSolution.client_email) {
        const emailUpdated = await updateClientEmail(existingSolution.client_user_id, client_email);
        if (!emailUpdated) {
          return NextResponse.json(
            { error: 'Failed to update client login email. The email may already be in use.' },
            { status: 400 }
          );
        }
      }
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
    const session = await getAdminAuth(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!hasFullAccess(session)) {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
    }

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
      try {
        await deleteClientUser(solution.client_user_id);
      } catch (cleanupError) {
        console.error('Failed to delete orphaned client user:', solution.client_user_id, cleanupError);
      }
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
    const session = await getAdminAuth(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!hasFullAccess(session)) {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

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
