import { NextResponse } from 'next/server';
import {
  getProjectBySlug,
  getOrCreateSession,
  generatePRDContent,
  getPRD,
} from '@/lib/mock-data';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const project = getProjectBySlug(slug);

  if (!project) {
    return NextResponse.json(
      { error: 'Project not found' },
      { status: 404 }
    );
  }

  const session = getOrCreateSession(project.id);
  const prd = getPRD(session.id);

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
  const project = getProjectBySlug(slug);

  if (!project) {
    return NextResponse.json(
      { error: 'Project not found' },
      { status: 404 }
    );
  }

  const session = getOrCreateSession(project.id);

  try {
    const prd = generatePRDContent(session.id);
    return NextResponse.json({ prd });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to generate PRD' },
      { status: 500 }
    );
  }
}
