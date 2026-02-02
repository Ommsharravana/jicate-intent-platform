// Manage builder assignments for a solution (admin only)
// Supports many-to-many: multiple builders per solution
import { NextResponse } from 'next/server';
import { addBuilderToSolution, removeBuilderFromSolution, getSolutionById } from '@/lib/db';
import { getServerSession, hasFullAccess } from '@/lib/auth';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!hasFullAccess(session)) {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
    }

    const { id } = await params;
    const body = await request.json();
    const { builder_user_id, action = 'add' } = body as {
      builder_user_id: string | null;
      action?: 'add' | 'remove';
    };

    // Validate solution exists
    const solution = await getSolutionById(id);
    if (!solution) {
      return NextResponse.json({ error: 'Solution not found' }, { status: 404 });
    }

    // Handle null builder_user_id as remove action (backward compatibility)
    if (builder_user_id === null) {
      return NextResponse.json({
        success: true,
        message: 'No action taken (builder_user_id is null)',
      });
    }

    // Add or remove builder
    let success: boolean;
    if (action === 'remove') {
      success = await removeBuilderFromSolution(id, builder_user_id);
    } else {
      success = await addBuilderToSolution(id, builder_user_id);
    }

    if (!success) {
      return NextResponse.json(
        { error: `Failed to ${action} builder` },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: action === 'remove' ? 'Builder removed' : 'Builder added',
    });
  } catch (error) {
    console.error('Failed to manage builder assignment:', error);
    return NextResponse.json(
      { error: 'Failed to manage builder assignment' },
      { status: 500 }
    );
  }
}
