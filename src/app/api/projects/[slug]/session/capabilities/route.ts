import { NextResponse } from 'next/server';
import {
  getProjectBySlug,
  getSessionByProjectId,
  getCapabilities,
  confirmAndGenerateQuestions,
} from '@/lib/db';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const project = await getProjectBySlug(slug);

  if (!project) {
    return NextResponse.json(
      { error: 'Project not found' },
      { status: 404 }
    );
  }

  const session = await getSessionByProjectId(project.id);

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
  const project = await getProjectBySlug(slug);

  if (!project) {
    return NextResponse.json(
      { error: 'Project not found' },
      { status: 404 }
    );
  }

  const body = await request.json();
  const { capabilities: confirmedCaps } = body;

  if (!confirmedCaps || !Array.isArray(confirmedCaps)) {
    return NextResponse.json(
      { error: 'Invalid capabilities data' },
      { status: 400 }
    );
  }

  // Session must exist - capabilities can only be confirmed after brief submission
  const session = await getSessionByProjectId(project.id);

  if (!session) {
    return NextResponse.json(
      { error: 'Session not found - submit brief first' },
      { status: 404 }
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
