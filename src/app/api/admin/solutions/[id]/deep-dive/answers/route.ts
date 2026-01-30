// Deep Dive Answers API - Client submits answers
import { NextResponse } from 'next/server';
import { getSessionBySolutionIdWithToken } from '@/lib/db';
import { createServerClient } from '@/lib/supabase';
import { cookies } from 'next/headers';

interface DeepDiveAnswer {
  questionId: string;
  gap: string;
  question: string;
  answer: string;
  territory: string;
}

interface DeepDiveData {
  enabled: boolean;
  enabledAt: string;
  enabledBy: string;
  questions: Array<{
    id: string;
    gap: string;
    question: string;
    context: string;
    territory: string;
  }>;
  completedAt: string | null;
}

// POST /api/admin/solutions/[id]/deep-dive/answers - Client saves deep dive answers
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

    // Verify client owns a session for this solution by checking token match
    // This also ensures we get the correct session (their round 1 session)
    const session = await getSessionBySolutionIdWithToken(id, sessionToken);
    if (!session) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    // Fetch solution to get deep dive questions
    const supabase = createServerClient();
    const { data: solution, error: solutionError } = await supabase
      .from('intent_solutions')
      .select('deep_dive_questions')
      .eq('id', id)
      .single();

    if (solutionError || !solution) {
      return NextResponse.json({ error: 'Solution not found' }, { status: 404 });
    }

    // Check deep dive is enabled
    const deepDive = solution.deep_dive_questions as DeepDiveData | null;
    if (!deepDive?.enabled) {
      return NextResponse.json({ error: 'Deep dive not enabled' }, { status: 400 });
    }

    if (deepDive.completedAt) {
      return NextResponse.json({ error: 'Deep dive already completed' }, { status: 400 });
    }

    const body = await request.json();
    const { answers } = body as { answers: DeepDiveAnswer[] };

    if (!answers || answers.length === 0) {
      return NextResponse.json({ error: 'No answers provided' }, { status: 400 });
    }

    // Use the verified session's agent_state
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
      totalInputTokens?: number;
      totalOutputTokens?: number;
    } | null;

    if (!agentState?.specs) {
      return NextResponse.json({ error: 'No specs found' }, { status: 400 });
    }

    // Append deep dive answers to specs
    const deepDiveFeatureKey = 'deep_dive_clarifications';

    if (!agentState.specs.features[deepDiveFeatureKey]) {
      agentState.specs.features[deepDiveFeatureKey] = {
        name: 'Deep Dive Clarifications',
        territories: {},
        questionCount: 0
      };
    }

    // Add answers to appropriate territories
    for (const answer of answers) {
      const territory = answer.territory || 'clarifications';

      if (!agentState.specs.features[deepDiveFeatureKey].territories[territory]) {
        agentState.specs.features[deepDiveFeatureKey].territories[territory] = {
          questions: []
        };
      }

      agentState.specs.features[deepDiveFeatureKey].territories[territory].questions.push({
        q: `[Gap: ${answer.gap}] ${answer.question}`,
        a: answer.answer
      });

      agentState.specs.features[deepDiveFeatureKey].questionCount++;
      agentState.specs.totalQuestions++;
    }

    // Mark deep dive as completed
    const updatedDeepDive: DeepDiveData = {
      ...deepDive,
      completedAt: new Date().toISOString(),
    };

    // Save updated agent_state and mark deep dive complete
    const { error: sessionError } = await supabase
      .from('intent_sessions')
      .update({ agent_state: agentState })
      .eq('id', session.id);

    if (sessionError) {
      console.error('Failed to save deep dive answers:', sessionError);
      return NextResponse.json({ error: 'Failed to save answers' }, { status: 500 });
    }

    const { error: updateSolutionError } = await supabase
      .from('intent_solutions')
      .update({ deep_dive_questions: updatedDeepDive })
      .eq('id', id);

    if (updateSolutionError) {
      // Critical: Answers saved but deep dive not marked complete
      // Log error but still return success since answers ARE saved
      // The UI will show complete state, and if user returns, the fetch will
      // show completedAt is null but we've already appended answers to specs
      console.error('Failed to mark deep dive complete:', updateSolutionError);

      // Try to mark it complete one more time
      const { error: retryError } = await supabase
        .from('intent_solutions')
        .update({ deep_dive_questions: updatedDeepDive })
        .eq('id', id);

      if (retryError) {
        console.error('Retry also failed:', retryError);
        // Return partial success - answers saved but status not updated
        return NextResponse.json({
          success: true,
          partial: true,
          message: `${answers.length} answers saved but status update failed. Please contact support if you see this message again.`,
          updatedQuestionCount: agentState.specs.totalQuestions
        });
      }
    }

    return NextResponse.json({
      success: true,
      message: `${answers.length} deep dive answers saved to specs`,
      updatedQuestionCount: agentState.specs.totalQuestions
    });

  } catch (error) {
    console.error('Deep dive answers error:', error);
    return NextResponse.json({ error: 'Failed to save answers' }, { status: 500 });
  }
}
