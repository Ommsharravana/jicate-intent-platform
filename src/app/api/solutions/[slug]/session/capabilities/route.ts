import { NextResponse } from 'next/server';
import {
  getSolutionBySlug,
  getSessionBySolutionId,
  getCapabilities,
  confirmAndGenerateQuestions,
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

  const session = await getSessionBySolutionId(solution.id);

  if (!session) {
    return NextResponse.json(
      { error: 'Session not found' },
      { status: 404 }
    );
  }

  const capabilities = await getCapabilities(session.id);

  return NextResponse.json({ capabilities });
}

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

  const { capabilities: confirmedCaps } = body;

  if (!confirmedCaps || !Array.isArray(confirmedCaps)) {
    return NextResponse.json(
      { error: 'Invalid capabilities data' },
      { status: 400 }
    );
  }

  // Validate each capability element has required structure
  const isValidCapability = (cap: unknown): cap is { id: string; name: string; included: boolean } => {
    return (
      typeof cap === 'object' &&
      cap !== null &&
      typeof (cap as Record<string, unknown>).id === 'string' &&
      typeof (cap as Record<string, unknown>).name === 'string' &&
      typeof (cap as Record<string, unknown>).included === 'boolean'
    );
  };

  if (!confirmedCaps.every(isValidCapability)) {
    return NextResponse.json(
      { error: 'Invalid capability format - each must have id, name, and included' },
      { status: 400 }
    );
  }

  // Session must exist - capabilities can only be confirmed after brief submission
  const session = await getSessionBySolutionId(solution.id);

  if (!session) {
    return NextResponse.json(
      { error: 'Session not found - submit brief first' },
      { status: 404 }
    );
  }

  // Validate session state
  if (session.status !== 'brief_submitted') {
    return NextResponse.json(
      { error: 'Cannot confirm capabilities - brief must be submitted first' },
      { status: 400 }
    );
  }

  const { capabilities, firstQuestion, totalQuestions } = await confirmAndGenerateQuestions(
    session.id,
    confirmedCaps
  );

  return NextResponse.json({
    confirmed: true,
    capabilities,
    first_question: firstQuestion,
    total_questions: totalQuestions,
  });
}
