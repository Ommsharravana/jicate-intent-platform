/**
 * Build Cancel API — Cancel an in-progress or pending build.
 *
 * POST: Sets the build_job status to 'cancelled'.
 *       The Build Worker detects this via Supabase Realtime and kills
 *       the Claude Code process.
 */

import { NextResponse } from 'next/server';
import { getAdminAuth, hasFullAccess } from '@/lib/auth';
import { getLatestBuild, updateBuildJob } from '@/lib/db';

// POST /api/admin/solutions/[id]/build/cancel — Cancel active build
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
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

    // Find the active build for this solution
    const latestBuild = await getLatestBuild(id);

    if (!latestBuild) {
      return NextResponse.json(
        { error: 'No build found for this solution' },
        { status: 404 },
      );
    }

    if (latestBuild.status !== 'pending' && latestBuild.status !== 'building') {
      return NextResponse.json(
        {
          error: `Cannot cancel a build with status '${latestBuild.status}'. Only pending or building jobs can be cancelled.`,
          build: latestBuild,
        },
        { status: 409 },
      );
    }

    // Set status to cancelled — the worker detects this and kills the process
    const updated = await updateBuildJob(latestBuild.id, {
      status: 'cancelled',
      completed_at: new Date().toISOString(),
    });

    if (!updated) {
      return NextResponse.json(
        { error: 'Failed to cancel build' },
        { status: 500 },
      );
    }

    return NextResponse.json({
      success: true,
      build: updated,
      message: latestBuild.status === 'building'
        ? 'Build cancellation requested. The worker will stop the build shortly.'
        : 'Pending build cancelled.',
    });
  } catch (error) {
    console.error('Build cancel error:', error);
    return NextResponse.json(
      { error: 'Failed to cancel build' },
      { status: 500 },
    );
  }
}
