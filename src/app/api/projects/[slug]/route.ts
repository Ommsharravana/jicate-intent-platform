import { NextResponse } from 'next/server';
import { getProjectBySlug, getOrCreateSession } from '@/lib/db';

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

  return NextResponse.json({
    project,
    session,
  });
}
