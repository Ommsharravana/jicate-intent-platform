// Client Follow-up API - Client fetches pending follow-up questions
import { NextResponse } from 'next/server';
import { getSessionBySolutionIdWithToken } from '@/lib/db';
import { createServerClient } from '@/lib/supabase';
import { cookies } from 'next/headers';
import type { ValidationState, ValidationCycle, FollowUpQuestion } from '@/types/database';

// GET /api/client/solutions/[id]/follow-up - Get pending follow-up questions
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    // Get client session from cookie
    const cookieStore = await cookies();
    const sessionToken = cookieStore.get('interview_session')?.value;

    if (!sessionToken) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    // Verify client owns a session for this solution
    const session = await getSessionBySolutionIdWithToken(id, sessionToken);
    if (!session) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    // Fetch solution to get validation_state
    const supabase = createServerClient();
    const { data: solution, error } = await supabase
      .from('intent_solutions')
      .select('validation_state')
      .eq('id', id)
      .single();

    if (error || !solution) {
      return NextResponse.json({ error: 'Solution not found' }, { status: 404 });
    }

    const validationState = solution.validation_state as ValidationState | null;

    if (!validationState || validationState.cycles.length === 0) {
      return NextResponse.json({
        success: true,
        hasPendingQuestions: false,
        currentScore: 0,
        message: 'No validation has been run yet',
      });
    }

    // Get the latest cycle
    const latestCycle = validationState.cycles[validationState.cycles.length - 1];

    // Check for unanswered questions
    const pendingQuestions = latestCycle.questions.filter(q => !q.answer);

    return NextResponse.json({
      success: true,
      currentScore: validationState.currentScore,
      cycleNumber: latestCycle.cycleNumber,
      hasPendingQuestions: pendingQuestions.length > 0,
      pendingQuestions: pendingQuestions,
      totalQuestions: latestCycle.questions.length,
      answeredCount: latestCycle.questions.length - pendingQuestions.length,
      isComplete: latestCycle.answersSubmittedAt !== null,
    });

  } catch (error) {
    console.error('Client follow-up error:', error);
    return NextResponse.json({ error: 'Failed to fetch follow-up questions' }, { status: 500 });
  }
}

// POST /api/client/solutions/[id]/follow-up - Submit follow-up answers
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    // Get client session from cookie
    const cookieStore = await cookies();
    const sessionToken = cookieStore.get('interview_session')?.value;

    if (!sessionToken) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    // Verify client owns a session for this solution
    const session = await getSessionBySolutionIdWithToken(id, sessionToken);
    if (!session) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    const body = await request.json();
    const { answers } = body as { answers: Array<{ questionId: string; answer: string }> };

    if (!answers || answers.length === 0) {
      return NextResponse.json({ error: 'No answers provided' }, { status: 400 });
    }

    // Fetch solution to get validation_state
    const supabase = createServerClient();
    const { data: solution, error: solutionError } = await supabase
      .from('intent_solutions')
      .select('validation_state')
      .eq('id', id)
      .single();

    if (solutionError || !solution) {
      return NextResponse.json({ error: 'Solution not found' }, { status: 404 });
    }

    const validationState = solution.validation_state as ValidationState | null;

    if (!validationState || validationState.cycles.length === 0) {
      return NextResponse.json({ error: 'No validation cycle found' }, { status: 400 });
    }

    // Get the latest cycle
    const latestCycleIndex = validationState.cycles.length - 1;
    const latestCycle = validationState.cycles[latestCycleIndex];

    if (latestCycle.answersSubmittedAt) {
      return NextResponse.json({ error: 'Answers already submitted for this cycle' }, { status: 400 });
    }

    // Update questions with answers
    const updatedQuestions: FollowUpQuestion[] = latestCycle.questions.map(q => {
      const answerObj = answers.find(a => a.questionId === q.id);
      if (answerObj) {
        return {
          ...q,
          answer: answerObj.answer,
          answeredAt: new Date().toISOString(),
        };
      }
      return q;
    });

    // Check if all questions are answered
    const allAnswered = updatedQuestions.every(q => q.answer);

    // Update the cycle
    const updatedCycle: ValidationCycle = {
      ...latestCycle,
      questions: updatedQuestions,
      answersSubmittedAt: allAnswered ? new Date().toISOString() : null,
    };

    // Update validation state
    const updatedValidationState: ValidationState = {
      ...validationState,
      cycles: [
        ...validationState.cycles.slice(0, latestCycleIndex),
        updatedCycle,
      ],
    };

    // Save to database
    const { error: updateError } = await supabase
      .from('intent_solutions')
      .update({ validation_state: updatedValidationState })
      .eq('id', id);

    if (updateError) {
      console.error('Failed to save follow-up answers:', updateError);
      return NextResponse.json({ error: 'Failed to save answers' }, { status: 500 });
    }

    // Also append answers to the session's agent_state specs
    const agentState = session.agent_state as {
      specs?: {
        solutionName: string;
        features: Record<string, {
          name: string;
          territories: Record<string, { questions: Array<{ q: string; a: string }> }>;
          questionCount: number;
        }>;
        totalQuestions: number;
        status: string;
      };
    } | null;

    if (agentState?.specs) {
      // Add follow-up answers to specs under a special feature
      const followUpFeatureKey = `follow_up_cycle_${updatedCycle.cycleNumber}`;

      if (!agentState.specs.features[followUpFeatureKey]) {
        agentState.specs.features[followUpFeatureKey] = {
          name: `Follow-up Clarifications (Cycle ${updatedCycle.cycleNumber})`,
          territories: {},
          questionCount: 0,
        };
      }

      // Add answers to appropriate territories
      for (const answer of answers) {
        const question = updatedQuestions.find(q => q.id === answer.questionId);
        if (question) {
          const territory = question.territory || 'clarifications';

          if (!agentState.specs.features[followUpFeatureKey].territories[territory]) {
            agentState.specs.features[followUpFeatureKey].territories[territory] = {
              questions: [],
            };
          }

          agentState.specs.features[followUpFeatureKey].territories[territory].questions.push({
            q: `[Gap: ${question.gap}] ${question.question}`,
            a: answer.answer,
          });

          agentState.specs.features[followUpFeatureKey].questionCount++;
          agentState.specs.totalQuestions++;
        }
      }

      // Save updated agent_state
      const { error: sessionError } = await supabase
        .from('intent_sessions')
        .update({ agent_state: agentState })
        .eq('id', session.id);

      if (sessionError) {
        console.error('Failed to update specs with follow-up answers:', sessionError);
        // Non-critical, continue
      }
    }

    return NextResponse.json({
      success: true,
      message: `${answers.length} answers saved`,
      allAnswered,
      currentScore: validationState.currentScore,
      cycleNumber: updatedCycle.cycleNumber,
    });

  } catch (error) {
    console.error('Submit follow-up answers error:', error);
    return NextResponse.json({ error: 'Failed to save answers' }, { status: 500 });
  }
}
