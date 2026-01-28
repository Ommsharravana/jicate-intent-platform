import { NextResponse } from 'next/server';
import {
  getProjectBySlug,
  getOrCreateSession,
  answerQuestion,
  getCapabilities,
  getQuestions,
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
  const { question_id, answer, answer_type, custom_text } = body;

  if (!question_id || !answer || !answer_type) {
    return NextResponse.json(
      { error: 'Missing required fields' },
      { status: 400 }
    );
  }

  const session = await getOrCreateSession(project.id);

  try {
    const { nextQuestion, progress, complete } = await answerQuestion(
      session.id,
      question_id,
      answer,
      answer_type,
      custom_text
    );

    const capabilities = await getCapabilities(session.id);
    const allQuestions = await getQuestions(session.id);
    const currentCap = nextQuestion
      ? capabilities.find(c => c.id === nextQuestion.capability_id)
      : null;

    // Calculate question_number and total_in_capability for the next question
    let questionNumber = 1;
    let totalInCapability = 0;
    if (nextQuestion && currentCap) {
      const capQuestions = allQuestions.filter(q => q.capability_id === currentCap.id);
      totalInCapability = capQuestions.length;
      const nextQuestionIndex = capQuestions.findIndex(q => q.id === nextQuestion.id);
      questionNumber = nextQuestionIndex + 1;
    }

    return NextResponse.json({
      saved: true,
      next_question: nextQuestion,
      progress: {
        overall_percent: progress,
        capability: currentCap?.name || '',
        question_number: questionNumber,
        total_in_capability: totalInCapability,
        capability_complete: !nextQuestion || nextQuestion.capability_id !== currentCap?.id,
      },
      interview_complete: complete,
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to save answer' },
      { status: 500 }
    );
  }
}
