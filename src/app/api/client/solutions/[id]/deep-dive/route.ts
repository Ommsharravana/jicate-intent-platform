// Client Deep Dive API - Client fetches their deep dive questions
import { NextResponse } from 'next/server';
import { getSessionBySolutionIdWithToken } from '@/lib/db';
import { createServerClient } from '@/lib/supabase';
import { cookies } from 'next/headers';

interface DeepDiveQuestion {
  id: string;
  gap: string;
  question: string;
  context: string;
  territory: string;
}

interface DeepDiveData {
  enabled: boolean;
  enabledAt: string;
  enabledBy: string;
  questions: DeepDiveQuestion[];
  completedAt: string | null;
}

// GET /api/client/solutions/[id]/deep-dive - Client fetches their deep dive questions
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

    // Verify client owns a session for this solution by checking token match
    const session = await getSessionBySolutionIdWithToken(id, sessionToken);
    if (!session) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    // Fetch solution to get deep dive questions
    const supabase = createServerClient();
    const { data: solution, error } = await supabase
      .from('intent_solutions')
      .select('deep_dive_questions')
      .eq('id', id)
      .single();

    if (error || !solution) {
      return NextResponse.json({ error: 'Solution not found' }, { status: 404 });
    }

    const deepDive = solution.deep_dive_questions as DeepDiveData | null;

    if (!deepDive || !deepDive.enabled) {
      return NextResponse.json({
        success: true,
        enabled: false,
        message: 'Deep dive not enabled for this solution',
      });
    }

    return NextResponse.json({
      success: true,
      enabled: true,
      questions: deepDive.questions,
      questionCount: deepDive.questions?.length || 0,
      completedAt: deepDive.completedAt,
    });

  } catch (error) {
    console.error('Client deep dive error:', error);
    return NextResponse.json({ error: 'Failed to fetch deep dive' }, { status: 500 });
  }
}
