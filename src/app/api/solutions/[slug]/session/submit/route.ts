import { NextResponse } from 'next/server';
import {
  getSolutionBySlug,
  getSessionBySolutionId,
  updateSession,
} from '@/lib/db';
import { notify } from '@/lib/notifications';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const solution = await getSolutionBySlug(slug);

  if (!solution) {
    return NextResponse.json(
      { error: 'Solution not found' },
      { status: 404 }
    );
  }

  const session = await getSessionBySolutionId(solution.id);

  if (!session) {
    return NextResponse.json(
      { error: 'Session not found' },
      { status: 404 }
    );
  }

  // Validate session state - only allow submission if PRD was generated
  if (session.status === 'submitted') {
    return NextResponse.json(
      { error: 'Session already submitted' },
      { status: 400 }
    );
  }

  if (session.status !== 'prd_generated') {
    return NextResponse.json(
      { error: 'Cannot submit session - PRD must be generated first' },
      { status: 400 }
    );
  }

  // Update session status to submitted
  const updatedSession = await updateSession(session.id, {
    status: 'submitted',
    submitted_at: new Date().toISOString(),
  });

  if (!updatedSession) {
    return NextResponse.json(
      { error: 'Failed to update session' },
      { status: 500 }
    );
  }

    // Notify admin that interview was submitted
    notify('interview_submitted', {
      solutionName: solution.name,
      clientName: solution.client_name,
      clientEmail: solution.client_email,
      solutionId: solution.id,
      slug: solution.slug,
    });

  return NextResponse.json({
    success: true,
    session: updatedSession,
  });
}
