import { NextResponse } from 'next/server';
import {
  getProjectBySlug,
  getOrCreateSession,
  updateSession,
  analyzeAndCreateCapabilities,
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

  const body = await request.json();
  const { brief } = body;

  if (!brief || brief.trim().length < 50) {
    return NextResponse.json(
      { error: 'Brief must be at least 50 characters' },
      { status: 400 }
    );
  }

  const session = await getOrCreateSession(project.id);

  // Update session with brief
  await updateSession(session.id, {
    brief,
    brief_word_count: brief.split(/\s+/).length,
    status: 'brief_submitted',
    started_at: new Date().toISOString(),
  });

  // Analyze brief and create capabilities
  const { capabilities, estimatedQuestions } = await analyzeAndCreateCapabilities(
    session.id,
    brief
  );

  return NextResponse.json({
    session_id: session.id,
    capabilities,
    estimated_questions: estimatedQuestions,
  });
}
