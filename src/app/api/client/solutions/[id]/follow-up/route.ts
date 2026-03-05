// Client Follow-up API - Client fetches pending follow-up questions
import { NextResponse } from 'next/server';
import { createServerClient as createSupabaseServerClient } from '@supabase/ssr';
import { createServerClient } from '@/lib/supabase';
import { cookies } from 'next/headers';
import { type ValidationState, type ValidationCycle, type FollowUpQuestion, getEffectiveRole } from '@/types/database';
import { normalizeTerritory } from '@/lib/territory-utils';
import { notify } from '@/lib/notifications';

// GET /api/client/solutions/[id]/follow-up - Get pending follow-up questions
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    // Use Supabase auth to verify client
    const cookieStore = await cookies();
    const supabaseAuth = createSupabaseServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll(cookiesToSet) {
            try {
              cookiesToSet.forEach(({ name, value, options }) => {
                cookieStore.set(name, value, options);
              });
            } catch {
              // Ignore - can't set cookies in API routes
            }
          },
        },
      }
    );

    const { data: { user } } = await supabaseAuth.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    // Verify user has access to this solution (check user metadata for solution slug)
    const supabase = createServerClient();
    const { data: solution, error: solutionError } = await supabase
      .from('intent_solutions')
      .select('id, slug, validation_state')
      .eq('id', id)
      .single();

    if (solutionError || !solution) {
      return NextResponse.json({ error: 'Solution not found' }, { status: 404 });
    }

    const userSolutionSlug = user.user_metadata?.solution_slug;
    const userRole = getEffectiveRole(user.email, user.user_metadata?.role);

    // Allow admins or users with matching solution slug
    if (!['superadmin', 'jicate_admin', 'admin'].includes(userRole) && userSolutionSlug !== solution.slug) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    const validationState = solution.validation_state as ValidationState | null;

    if (!validationState || !validationState.cycles || validationState.cycles.length === 0) {
      return NextResponse.json({
        success: true,
        hasPendingQuestions: false,
        currentScore: 0,
        message: 'No validation has been run yet',
      });
    }

    // Get the latest cycle
    const latestCycle = validationState.cycles[validationState.cycles.length - 1];
    const questions = latestCycle.questions || [];

    // Check for unanswered questions
    const pendingQuestions = questions.filter(q => !q.answer);

    return NextResponse.json({
      success: true,
      currentScore: validationState.currentScore,
      cycleNumber: latestCycle.cycleNumber,
      hasPendingQuestions: pendingQuestions.length > 0,
      pendingQuestions: pendingQuestions,
      totalQuestions: questions.length,
      answeredCount: questions.length - pendingQuestions.length,
      isComplete: !!latestCycle.answersSubmittedAt,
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
    // Use Supabase auth to verify client
    const cookieStore = await cookies();
    const supabaseAuth = createSupabaseServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll(cookiesToSet) {
            try {
              cookiesToSet.forEach(({ name, value, options }) => {
                cookieStore.set(name, value, options);
              });
            } catch {
              // Ignore - can't set cookies in API routes
            }
          },
        },
      }
    );

    const { data: { user } } = await supabaseAuth.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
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
      .select('id, slug, name, client_name, client_email, client_phone, validation_state')
      .eq('id', id)
      .single();

    if (solutionError || !solution) {
      return NextResponse.json({ error: 'Solution not found' }, { status: 404 });
    }

    // Verify user has access to this solution
    const userSolutionSlug = user.user_metadata?.solution_slug;
    const userRole = getEffectiveRole(user.email, user.user_metadata?.role);

    if (!['superadmin', 'jicate_admin', 'admin'].includes(userRole) && userSolutionSlug !== solution.slug) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    const validationState = solution.validation_state as ValidationState | null;

    if (!validationState || !validationState.cycles || validationState.cycles.length === 0) {
      return NextResponse.json({ error: 'No validation cycle found' }, { status: 400 });
    }

    // Get the latest cycle
    const latestCycleIndex = validationState.cycles.length - 1;
    const latestCycle = validationState.cycles[latestCycleIndex];

    if (latestCycle.answersSubmittedAt) {
      return NextResponse.json({ error: 'Answers already submitted for this cycle' }, { status: 400 });
    }

    // Update questions with answers
    const cycleQuestions = latestCycle.questions || [];
    const updatedQuestions: FollowUpQuestion[] = cycleQuestions.map(q => {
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

    // Fetch the session to update agent_state specs
    // First try to find session by user_id (for Supabase auth users)
    let session = null;
    const { data: sessionByUser } = await supabase
      .from('intent_sessions')
      .select('id, agent_state')
      .eq('solution_id', id)
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    if (sessionByUser) {
      session = sessionByUser;
    } else {
      // Fallback: find the most recent session for this solution (legacy sessions without user_id)
      const { data: sessionByClient } = await supabase
        .from('intent_sessions')
        .select('id, agent_state')
        .eq('solution_id', id)
        .order('created_at', { ascending: false })
        .limit(1)
        .single();

      if (sessionByClient) {
        session = sessionByClient;
      }
    }

    // Also append answers to the session's agent_state specs
    const agentState = session?.agent_state as {
      answeredCount?: number;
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
      // Route follow-up answers to ORIGINAL features when featureKey is available
      // Legacy fallback: store in follow_up_cycle_N when no featureKey
      let legacyFallbackKey: string | null = null;

      for (const answer of answers) {
        const question = updatedQuestions.find(q => q.id === answer.questionId);
        if (!question) continue;

        const territory = normalizeTerritory(question.territory || 'current_state');
        const targetFeatureKey = question.featureKey;

        if (targetFeatureKey && agentState.specs.features[targetFeatureKey]) {
          // Route to original feature — this fills the actual gap
          const feature = agentState.specs.features[targetFeatureKey];
          if (!feature.territories[territory]) {
            feature.territories[territory] = { questions: [] };
          }
          feature.territories[territory].questions.push({
            q: question.question,
            a: answer.answer,
          });
          feature.questionCount++;
        } else {
          // Legacy fallback: no featureKey or feature not found — use follow_up_cycle_N
          if (!legacyFallbackKey) {
            legacyFallbackKey = `follow_up_cycle_${updatedCycle.cycleNumber}`;
            if (!agentState.specs.features[legacyFallbackKey]) {
              agentState.specs.features[legacyFallbackKey] = {
                name: `Follow-up Clarifications (Cycle ${updatedCycle.cycleNumber})`,
                territories: {},
                questionCount: 0,
              };
            }
          }
          const fallbackFeature = agentState.specs.features[legacyFallbackKey];
          if (!fallbackFeature.territories[territory]) {
            fallbackFeature.territories[territory] = { questions: [] };
          }
          fallbackFeature.territories[territory].questions.push({
            q: `[Gap: ${question.gap}] ${question.question}`,
            a: answer.answer,
          });
          fallbackFeature.questionCount++;
        }

        agentState.specs.totalQuestions++;
        // Keep answeredCount in sync with totalQuestions
        if (agentState.answeredCount !== undefined) {
          agentState.answeredCount++;
        }
      }

      // Save updated agent_state AND answered_questions column
      if (session?.id) {
        const newAnsweredCount = agentState.answeredCount ?? agentState.specs.totalQuestions;
        const { error: sessionError } = await supabase
          .from('intent_sessions')
          .update({
            agent_state: agentState,
            answered_questions: newAnsweredCount,
          })
          .eq('id', session.id);

        if (sessionError) {
          console.error('Failed to update specs with follow-up answers:', sessionError);
          // Non-critical, continue
        }
      }
    }

    // Notify admin that follow-up answers were received
    notify('followup_answered', {
      solutionId: id,
      solutionName: (solution as Record<string, unknown>).name as string || '',
      clientName: (solution as Record<string, unknown>).client_name as string | undefined,
      clientEmail: (solution as Record<string, unknown>).client_email as string | undefined,
      clientPhone: (solution as Record<string, unknown>).client_phone as string | undefined,
      answerCount: answers.length,
      cycleNumber: updatedCycle.cycleNumber,
      currentScore: validationState.currentScore,
    });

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
