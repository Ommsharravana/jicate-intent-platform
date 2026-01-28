import { NextResponse } from 'next/server';
import {
  getSolutionBySlug,
  getSessionBySolutionId,
  getCapabilities,
  getQuestions,
} from '@/lib/db';
import { calculateIntentScore } from '@/lib/intent-score';

export async function GET(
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

  const capabilities = await getCapabilities(session.id);
  const questions = await getQuestions(session.id);

  const score = calculateIntentScore(session, capabilities, questions);

  return NextResponse.json({ score });
}
