import { NextResponse } from 'next/server';
import {
  getProjectBySlug,
  getSessionByProjectId,
  generatePRDContent,
  getPRD,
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
  const project = await getProjectBySlug(slug);

  if (!project) {
    return NextResponse.json(
      { error: 'Project not found' },
      { status: 404 }
    );
  }

  // Session must exist - PRD can only be generated after interview completion
  const session = await getSessionByProjectId(project.id);

  if (!session) {
    return NextResponse.json(
      { error: 'Session not found - complete interview first' },
      { status: 404 }
    );
  }

  try {
    const prd = await generatePRDContent(session.id);
    return NextResponse.json({ prd });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to generate PRD' },
      { status: 500 }
    );
  }
}
