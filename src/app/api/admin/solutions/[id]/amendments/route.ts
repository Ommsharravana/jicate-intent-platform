// Admin API - Spec Amendments
// GET: Retrieve current amendments
// POST: Save spec amendments (changes since original interview)
import { NextResponse } from 'next/server';
import { getSolutionById, saveSpecAmendments } from '@/lib/db';
import { getAdminAuth, hasFullAccess, canAccessSolution } from '@/lib/auth';

// GET /api/admin/solutions/[id]/amendments - Get amendments
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const session = await getAdminAuth(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!(await canAccessSolution(session, id))) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    const solution = await getSolutionById(id);

    if (!solution) {
      return NextResponse.json(
        { error: 'Solution not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      amendments: solution.spec_amendments || null,
    });
  } catch (error) {
    console.error('Failed to fetch amendments:', error);
    return NextResponse.json(
      { error: 'Failed to fetch amendments' },
      { status: 500 }
    );
  }
}

// POST /api/admin/solutions/[id]/amendments - Save amendments
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const session = await getAdminAuth(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!hasFullAccess(session)) {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
    }

    // Verify solution exists first
    const solution = await getSolutionById(id);
    if (!solution) {
      return NextResponse.json({ error: 'Solution not found' }, { status: 404 });
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }
    const { amendments } = body;

    if (typeof amendments !== 'string') {
      return NextResponse.json(
        { error: 'amendments must be a string' },
        { status: 400 }
      );
    }

    if (amendments.length > 100_000) {
      return NextResponse.json(
        { error: 'amendments must be 100,000 characters or less' },
        { status: 400 }
      );
    }

    const success = await saveSpecAmendments(id, amendments);

    if (!success) {
      return NextResponse.json(
        { error: 'Failed to save amendments' },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
    });
  } catch (error) {
    console.error('Failed to save amendments:', error);
    return NextResponse.json(
      { error: 'Failed to save amendments' },
      { status: 500 }
    );
  }
}
