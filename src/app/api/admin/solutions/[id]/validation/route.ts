// Admin API - Validation Interview Management
// GET: Check validation status
// POST: Start a validation interview (round 2)
import { NextResponse } from 'next/server';
import { getSolutionById, getSessionByRound, createValidationSession } from '@/lib/db';
import { getAdminAuth, hasFullAccess, canAccessSolution } from '@/lib/auth';
import type { AgentState } from '@/lib/interview-agent';

// GET /api/admin/solutions/[id]/validation - Check validation status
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
      return NextResponse.json({ error: 'Solution not found' }, { status: 404 });
    }

    // Check if validation report already exists
    if (solution.validation_report) {
      return NextResponse.json({
        status: 'complete',
        report: solution.validation_report,
      });
    }

    // Check if round 2 session exists (validation in progress)
    const round2Session = await getSessionByRound(id, 2);
    if (round2Session) {
      return NextResponse.json({
        status: 'in_progress',
        sessionId: round2Session.id,
      });
    }

    // No validation started
    return NextResponse.json({
      status: 'none',
    });
  } catch (error) {
    console.error('Validation status error:', error);
    return NextResponse.json(
      { error: 'Failed to check validation status' },
      { status: 500 }
    );
  }
}

// POST /api/admin/solutions/[id]/validation - Start validation interview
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

    const solution = await getSolutionById(id);
    if (!solution) {
      return NextResponse.json({ error: 'Solution not found' }, { status: 404 });
    }

    // Validate prerequisites: round 1 must be completed and build_report must exist
    const round1Session = await getSessionByRound(id, 1);
    if (!round1Session) {
      return NextResponse.json(
        { error: 'No interview session found. Complete the initial interview first.' },
        { status: 400 }
      );
    }

    const r1AgentState = round1Session.agent_state as unknown as AgentState | null;
    if (!r1AgentState || r1AgentState.specs?.status !== 'complete') {
      return NextResponse.json(
        { error: 'Initial interview is not completed yet. Complete it first.' },
        { status: 400 }
      );
    }

    // build_report is no longer required — validation can run at any point after interview completes
    // This enables continuous intent refinement during the build phase

    // Check if round 2 session already exists
    const existingRound2 = await getSessionByRound(id, 2);
    if (existingRound2) {
      return NextResponse.json({
        success: true,
        interviewUrl: `/s/${solution.slug}?round=2`,
        sessionId: existingRound2.id,
        message: 'Validation interview already started.',
      });
    }

    // Create round 2 session
    const newSession = await createValidationSession(id, 'admin');

    return NextResponse.json({
      success: true,
      interviewUrl: `/s/${solution.slug}?round=2`,
      sessionId: newSession.id,
    });
  } catch (error) {
    console.error('Start validation error:', error);
    return NextResponse.json(
      { error: 'Failed to start validation interview' },
      { status: 500 }
    );
  }
}
