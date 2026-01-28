import { NextResponse } from 'next/server';
import {
  getProjectBySlug,
  getOrCreateSession,
  updateSession,
} from '@/lib/db';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const project = await getProjectBySlug(slug);

  if (!project) {
    return NextResponse.json(
      { error: 'Project not found' },
      { status: 404 }
    );
  }

  const session = await getOrCreateSession(project.id);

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

  // TODO: In production, send notification to agency here
  // e.g., send email, Slack notification, etc.

  return NextResponse.json({
    success: true,
    session: updatedSession,
  });
}
