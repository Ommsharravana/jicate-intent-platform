import { NextResponse } from 'next/server';
import { getProjectBySlug, getOrCreateSession } from '@/lib/mock-data';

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

  return NextResponse.json({
    project,
    session,
  });
}
