// Deep Dive Answers API - Save answers and append to specs
import { NextResponse } from 'next/server';
import { getSolutionById } from '@/lib/db';
import { getServerSession } from '@/lib/auth';
import { createServerClient } from '@/lib/supabase';

interface DeepDiveAnswer {
  questionId: string;
  gap: string;
  question: string;
  answer: string;
  territory: string;
}

// POST /api/admin/solutions/[id]/deep-dive/answers - Save deep dive answers
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    // Auth check
    const session = await getServerSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const solution = await getSolutionById(id);
    if (!solution) {
      return NextResponse.json({ error: 'Solution not found' }, { status: 404 });
    }

    // Check if user is admin or assigned builder
    const isAdmin = session.role === 'admin';
    const isAssignedBuilder = solution.builder_user_ids?.includes(session.user.id) ||
                              solution.builder_user_id === session.user.id;

    if (!isAdmin && !isAssignedBuilder) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    const body = await request.json();
    const { answers } = body as { answers: DeepDiveAnswer[] };

    if (!answers || answers.length === 0) {
      return NextResponse.json({ error: 'No answers provided' }, { status: 400 });
    }

    // Get existing session with agent_state
    if (!solution.session?.id) {
      return NextResponse.json({ error: 'No interview session found' }, { status: 400 });
    }

    const agentState = solution.session.agent_state as {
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
    // Create a "Deep Dive Clarifications" feature if it doesn't exist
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

    // Save updated agent_state
    const supabase = createServerClient();
    const { error } = await supabase
      .from('intent_sessions')
      .update({ agent_state: agentState })
      .eq('id', solution.session.id);

    if (error) {
      console.error('Failed to save deep dive answers:', error);
      return NextResponse.json({ error: 'Failed to save answers' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      message: `${answers.length} deep dive answers appended to specs`,
      updatedQuestionCount: agentState.specs.totalQuestions
    });

  } catch (error) {
    console.error('Deep dive answers error:', error);
    return NextResponse.json({ error: 'Failed to save answers' }, { status: 500 });
  }
}
