import { NextResponse } from 'next/server';
import {
  getProjectBySlug,
  getOrCreateSession,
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

  const session = await getOrCreateSession(project.id);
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

  const session = await getOrCreateSession(project.id);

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
