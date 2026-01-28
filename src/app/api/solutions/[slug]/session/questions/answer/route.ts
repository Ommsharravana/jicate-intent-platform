import { NextResponse } from 'next/server';
import {
  getSolutionBySlug,
  getSessionBySolutionId,
  answerQuestion,
  getCapabilities,
  getQuestions,
} from '@/lib/db';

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

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON body' },
      { status: 400 }
    );
  }

  const { question_id, answer, answer_type, custom_text } = body;

  if (!question_id || !answer || !answer_type) {
    return NextResponse.json(
      { error: 'Missing required fields' },
      { status: 400 }
    );
  }

  // Validate answer_type
  const validAnswerTypes = ['selected', 'custom', 'multi_select'];
  if (!validAnswerTypes.includes(answer_type)) {
    return NextResponse.json(
      { error: 'Invalid answer_type' },
      { status: 400 }
    );
  }

  // Session must exist - cannot answer questions without an active interview
  const session = await getSessionBySolutionId(solution.id);

  if (!session) {
    return NextResponse.json(
      { error: 'Session not found - start interview first' },
      { status: 404 }
    );
  }

  // Validate session state
  if (session.status !== 'interviewing') {
    return NextResponse.json(
      { error: 'Cannot answer questions - interview not in progress' },
      { status: 400 }
    );
  }

  // Verify question belongs to this session
  const questions = await getQuestions(session.id);
  const questionExists = questions.some(q => q.id === question_id);
  if (!questionExists) {
    return NextResponse.json(
      { error: 'Question not found in this session' },
      { status: 404 }
    );
  }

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
