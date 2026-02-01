import { NextResponse } from 'next/server';
import {
  getSolutionBySlug,
  getOrCreateSession,
  updateSession,
  analyzeAndCreateCapabilities,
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

  const { brief } = body;

  if (!brief || typeof brief !== 'string') {
    return NextResponse.json(
      { error: 'Brief is required' },
      { status: 400 }
    );
  }

  const trimmedBrief = brief.trim();
  if (trimmedBrief.length < 50) {
    return NextResponse.json(
      { error: 'Brief must be at least 50 characters' },
      { status: 400 }
    );
  }

  if (trimmedBrief.length > 10000) {
    return NextResponse.json(
      { error: 'Brief must be less than 10,000 characters' },
      { status: 400 }
    );
  }

  const session = await getOrCreateSession(solution.id);

  // Validate session state - only allow brief submission for new or restarted sessions
  const allowedStates = ['not_started', 'brief_submitted'];
  if (!allowedStates.includes(session.status)) {
    return NextResponse.json(
      { error: 'Cannot submit brief - interview already in progress' },
      { status: 400 }
    );
  }

  // Update session with brief
  await updateSession(session.id, {
    brief: trimmedBrief,
    brief_word_count: trimmedBrief.split(/\s+/).length,
    status: 'brief_submitted',
    started_at: session.started_at || new Date().toISOString(),
  });

  // Analyze brief and create capabilities (pass template for service-specific question depth)
  const { capabilities, estimatedQuestions } = await analyzeAndCreateCapabilities(
    session.id,
    trimmedBrief,
    solution.template
  );

  return NextResponse.json({
    session_id: session.id,
    capabilities,
    estimated_questions: estimatedQuestions,
  });
}
