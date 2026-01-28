import { NextResponse } from 'next/server';
import { getSolutionBySlug, getOrCreateSession } from '@/lib/db';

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

  const session = await getOrCreateSession(solution.id);

  return NextResponse.json({
    solution,
    session,
  });
}
