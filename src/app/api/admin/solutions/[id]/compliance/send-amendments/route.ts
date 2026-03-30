// Send amendment questions to client — creates follow-up cycle from compliance gaps
import { NextResponse } from 'next/server';
import { getLatestCompliance, getSolutionById } from '@/lib/db';
import { getAdminAuth, hasFullAccess } from '@/lib/auth';
import { notify } from '@/lib/notifications';
import { createServerClient } from '@/lib/supabase';
import type { ValidationState, FollowUpQuestion, FollowUpQuestionOption } from '@/types/database';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getAdminAuth(request);
    if (!session || !hasFullAccess(session)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const solution = await getSolutionById(id);
    if (!solution) {
      return NextResponse.json({ error: 'Solution not found' }, { status: 404 });
    }

    const compliance = await getLatestCompliance(id);
    if (!compliance) {
      return NextResponse.json({ error: 'No compliance report found. Run validation first.' }, { status: 400 });
    }

    // Get items with amendment questions
    const amendments = compliance.items.filter(i =>
      i.amendment_question && (i.status === 'partial' || i.status === 'missing')
    );

    if (amendments.length === 0) {
      return NextResponse.json({ error: 'No amendment questions to send. All items match or have been marked won\'t fix.' }, { status: 400 });
    }

    // Inject amendment questions into a new validation cycle
    const supabase = createServerClient();
    const { data: sol } = await supabase
      .from('intent_solutions')
      .select('validation_state')
      .eq('id', id)
      .single();

    const validationState: ValidationState = (sol?.validation_state as ValidationState) || {
      currentScore: 0,
      lastEvaluatedAt: new Date().toISOString(),
      cycles: [],
    };

    const cycleNumber = validationState.cycles.length + 1;

    // Convert amendment items to FollowUpQuestion format
    const questions: FollowUpQuestion[] = amendments.map(item => {
      const rawOptions = (item.amendment_options as { options?: Array<{ label: string; description?: string }> })?.options || [];
      const options: FollowUpQuestionOption[] = rawOptions.map(o => ({
        label: o.label,
        description: o.description || '',
      }));

      return {
        id: crypto.randomUUID(),
        featureKey: item.feature_key,
        gap: item.details || `Compliance gap in ${item.feature_name}`,
        question: item.amendment_question!,
        context: item.spec_summary || '',
        territory: item.territory || 'current_state',
        options,
      };
    });

    validationState.cycles.push({
      cycleNumber,
      score: validationState.currentScore,
      gaps: amendments.map(a => a.details || `Gap in ${a.feature_name}`),
      questions,
      createdAt: new Date().toISOString(),
      answersSubmittedAt: null,
    });

    const { error: updateError } = await supabase
      .from('intent_solutions')
      .update({ validation_state: validationState as unknown as Record<string, unknown> })
      .eq('id', id);

    if (updateError) {
      console.error('Failed to update validation_state with amendment cycle:', updateError);
      return NextResponse.json({ error: 'Failed to create amendment cycle' }, { status: 500 });
    }

    // Notify client
    notify('amendments_ready', {
      solutionName: solution.name,
      solutionId: id,
      clientName: solution.client_name,
      clientEmail: solution.client_email,
      clientPhone: (solution as unknown as { client_phone?: string }).client_phone || undefined,
      slug: solution.slug,
    });

    return NextResponse.json({
      sent: amendments.length,
      cycleNumber,
      message: `${amendments.length} amendment questions injected into follow-up cycle ${cycleNumber} and client notified.`,
    });
  } catch (error) {
    console.error('Send-amendments error:', error);
    return NextResponse.json({ error: 'Failed to send amendments' }, { status: 500 });
  }
}
