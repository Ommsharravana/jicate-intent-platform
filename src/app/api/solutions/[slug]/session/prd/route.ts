import { NextResponse } from 'next/server';
import {
  getSolutionBySlug,
  getSessionBySolutionId,
  generatePRDContent,
  getPRD,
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

  const prd = await getPRD(session.id);

  if (!prd) {
    return NextResponse.json(
      { error: 'PRD not found' },
      { status: 404 }
    );
  }

  return NextResponse.json({ prd });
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

  // Session must exist - PRD can only be generated after interview completion
  const session = await getSessionBySolutionId(solution.id);

  if (!session) {
    return NextResponse.json(
      { error: 'Session not found - complete interview first' },
      { status: 404 }
    );
  }

  // Validate session state - only allow PRD generation for completed interviews
  const allowedStates = ['completed', 'prd_generated'];
  if (!allowedStates.includes(session.status)) {
    return NextResponse.json(
      { error: 'Cannot generate PRD - interview must be completed first' },
      { status: 400 }
    );
  }

  try {
    const prd = await generatePRDContent(session.id);
    return NextResponse.json({ prd });
  } catch (error) {
    console.error('PRD generation error:', error);
    return NextResponse.json(
      { error: 'Failed to generate PRD' },
      { status: 500 }
    );
  }
}
