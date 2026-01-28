import { NextResponse } from 'next/server';
import {
  getSolutionBySlug,
  getSessionBySolutionId,
  getQuestions,
  getCapabilities,
} from '@/lib/db';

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

  // GET request should not create sessions - only retrieve existing
  const session = await getSessionBySolutionId(solution.id);

  if (!session) {
    return NextResponse.json(
      { error: 'Session not found' },
      { status: 404 }
    );
  }
  const questions = await getQuestions(session.id);
  const capabilities = await getCapabilities(session.id);

  // Find next unanswered question
  const nextQuestion = questions.find(q => !q.answered_at) || null;

  // Calculate progress
  const answered = questions.filter(q => q.answered_at).length;
  const total = questions.length;
  const overallPercent = total > 0 ? Math.round((answered / total) * 100) : 0;

  // Get current capability info
  let currentCapability = '';
  let questionInCapability = 1;
  let totalInCapability = 0;

  if (nextQuestion) {
    const cap = capabilities.find(c => c.id === nextQuestion.capability_id);
    if (cap) {
      currentCapability = cap.name;
      totalInCapability = cap.question_count;
      questionInCapability = (cap.answered_count || 0) + 1;
    }
  }

  return NextResponse.json({
    next_question: nextQuestion,
    capabilities,
    progress: {
      overall_percent: overallPercent,
      capability: currentCapability,
      question_number: questionInCapability,
      total_in_capability: totalInCapability,
    },
    interview_complete: !nextQuestion && questions.length > 0,
  });
}
