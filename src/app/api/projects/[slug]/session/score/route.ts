import { NextResponse } from 'next/server';
import {
  getProjectBySlug,
  getOrCreateSession,
  getCapabilities,
  getQuestions,
} from '@/lib/db';
import { calculateIntentScore } from '@/lib/intent-score';

export async function GET(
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
  const capabilities = await getCapabilities(session.id);
  const questions = await getQuestions(session.id);

  const score = calculateIntentScore(session, capabilities, questions);

  return NextResponse.json({ score });
}
