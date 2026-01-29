// Assign a builder to a solution (admin only)
import { NextResponse } from 'next/server';
import { assignBuilder, getSolutionById } from '@/lib/db';
import { getServerSession } from '@/lib/auth';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (session.role !== 'admin') {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
    }

    const { id } = await params;
    const body = await request.json();
    const { builder_user_id } = body as { builder_user_id: string | null };

    // Validate solution exists
    const solution = await getSolutionById(id);
    if (!solution) {
      return NextResponse.json({ error: 'Solution not found' }, { status: 404 });
    }

    // Assign builder (can be null to unassign)
    const success = await assignBuilder(id, builder_user_id);
    if (!success) {
      return NextResponse.json(
        { error: 'Failed to assign builder' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: builder_user_id ? 'Builder assigned' : 'Builder unassigned',
    });
  } catch (error) {
    console.error('Failed to assign builder:', error);
    return NextResponse.json(
      { error: 'Failed to assign builder' },
      { status: 500 }
    );
  }
}
