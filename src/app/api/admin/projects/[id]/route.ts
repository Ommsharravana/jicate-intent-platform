// Admin API - Single Project CRUD
import { NextResponse } from 'next/server';
import { getProjectById, updateProject, deleteProject, resetProjectSession } from '@/lib/db';
import { specsToMarkdown, specsToClientSummary, AgentState } from '@/lib/interview-agent';
import { deleteClientUser } from '@/lib/client-auth';

// GET /api/admin/projects/[id] - Get project details
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const project = await getProjectById(id);

    if (!project) {
      return NextResponse.json(
        { error: 'Project not found' },
        { status: 404 }
      );
    }

    // Extract full specs if available
    let specsMarkdown = null;
    let clientSummary = null;

    if (project.session?.agent_state) {
      const agentState = project.session.agent_state as unknown as AgentState;
      if (agentState.specs) {
        specsMarkdown = specsToMarkdown(agentState.specs);
        clientSummary = specsToClientSummary(agentState.specs);
      }
    }

    return NextResponse.json({
      success: true,
      project,
      specsMarkdown,
      clientSummary,
    });
  } catch (error) {
    console.error('Failed to fetch project:', error);
    return NextResponse.json(
      { error: 'Failed to fetch project' },
      { status: 500 }
    );
  }
}

// PATCH /api/admin/projects/[id] - Update project
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const body = await request.json();
    const { name, client_name, client_email, status } = body;

    const updates: Record<string, string | undefined> = {};
    if (name !== undefined) updates.name = name;
    if (client_name !== undefined) updates.client_name = client_name;
    if (client_email !== undefined) updates.client_email = client_email;
    if (status !== undefined) updates.status = status;

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: 'No valid fields to update' },
        { status: 400 }
      );
    }

    const project = await updateProject(id, updates);

    if (!project) {
      return NextResponse.json(
        { error: 'Failed to update project' },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      project,
    });
  } catch (error) {
    console.error('Failed to update project:', error);
    return NextResponse.json(
      { error: 'Failed to update project' },
      { status: 500 }
    );
  }
}

// DELETE /api/admin/projects/[id] - Delete project
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    // Get project first to find the client_user_id for auth cleanup
    const project = await getProjectById(id);
    if (!project) {
      return NextResponse.json(
        { error: 'Project not found' },
        { status: 404 }
      );
    }

    const success = await deleteProject(id);

    if (!success) {
      return NextResponse.json(
        { error: 'Failed to delete project' },
        { status: 400 }
      );
    }

    // Clean up the Supabase auth user to avoid orphaned accounts
    if (project.client_user_id) {
      await deleteClientUser(project.client_user_id);
    }

    return NextResponse.json({
      success: true,
      message: 'Project deleted',
    });
  } catch (error) {
    console.error('Failed to delete project:', error);
    return NextResponse.json(
      { error: 'Failed to delete project' },
      { status: 500 }
    );
  }
}

// POST /api/admin/projects/[id] - Reset project session
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const body = await request.json();

    if (body.action === 'reset') {
      const success = await resetProjectSession(id);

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
