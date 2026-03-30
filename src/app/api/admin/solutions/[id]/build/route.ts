/**
 * Build API — Dispatch builds and view build history.
 *
 * POST: Create a build_job with status='pending' and a snapshot of the build spec.
 *       The Build Worker picks up pending jobs via Supabase Realtime.
 *
 * GET:  Return build history for a solution (list of build_jobs).
 */

import { NextResponse } from 'next/server';
import { getAdminAuth, hasFullAccess } from '@/lib/auth';
import {
  getSolutionById,
  createBuildJob,
  getBuildJobs,
  getLatestBuild,
  getActiveWorkers,
} from '@/lib/db';
import { specsToStructuredJSON, type AgentState, type SolutionSpecs } from '@/lib/interview-agent';

// POST /api/admin/solutions/[id]/build — Dispatch a build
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

    const solution = await getSolutionById(id);
    if (!solution) {
      return NextResponse.json({ error: 'Solution not found' }, { status: 404 });
    }

    // Check that there's no active build for this solution
    const latestBuild = await getLatestBuild(id);
    if (latestBuild && (latestBuild.status === 'pending' || latestBuild.status === 'building')) {
      return NextResponse.json(
        { error: 'A build is already in progress for this solution.', build: latestBuild },
        { status: 409 },
      );
    }

    // Parse optional body — admin can provide build_spec directly or we generate it
    let body: { build_spec?: string; repo_name?: string } = {};
    try {
      body = await request.json();
    } catch {
      // Empty body is fine — we'll generate the build spec
    }

    let buildSpec = body.build_spec || '';

    // If no build_spec provided, generate it from the solution's structured spec
    if (!buildSpec) {
      const agentState = solution.session?.agent_state as unknown as AgentState | null;
      const specs = agentState?.specs as SolutionSpecs | undefined;

      if (!specs || !specs.features || specs.totalQuestions === 0) {
        return NextResponse.json(
          { error: 'No interview data available. Complete the interview first.' },
          { status: 400 },
        );
      }

      // Generate the structured JSON spec as the build spec snapshot
      const structured = specsToStructuredJSON(specs);
      buildSpec = JSON.stringify(structured, null, 2);
    }

    // Determine repo info
    const repoUrl = solution.repository_url || null;
    const repoName = body.repo_name
      || (repoUrl ? repoUrl.split('/').pop()?.replace('.git', '') : null)
      || solution.slug
      || `intent-build-${id.slice(0, 8)}`;

    // Create the build job
    const job = await createBuildJob({
      solution_id: id,
      build_spec: buildSpec,
      repo_url: repoUrl || undefined,
      repo_owner: 'Ommsharravana',
      repo_name: repoName,
    });

    if (!job) {
      return NextResponse.json(
        { error: 'Failed to create build job' },
        { status: 500 },
      );
    }

    // Check if any workers are online
    const workers = await getActiveWorkers();
    const workerOnline = workers.length > 0;

    return NextResponse.json({
      success: true,
      job,
      workerOnline,
      message: workerOnline
        ? 'Build job created. A worker will pick it up shortly.'
        : 'Build job created but no worker is currently online. Start the Build Worker to process this job.',
    });
  } catch (error) {
    console.error('Build dispatch error:', error);
    return NextResponse.json(
      { error: 'Failed to dispatch build' },
      { status: 500 },
    );
  }
}

// GET /api/admin/solutions/[id]/build — Get build history
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  try {
    const session = await getAdminAuth(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Check solution access
    const { canAccessSolution } = await import('@/lib/auth');
    if (!(await canAccessSolution(session, id))) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    const builds = await getBuildJobs(id);
    const workers = await getActiveWorkers();

    return NextResponse.json({
      success: true,
      builds,
      workerOnline: workers.length > 0,
      workerCount: workers.length,
    });
  } catch (error) {
    console.error('Build history error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch build history' },
      { status: 500 },
    );
  }
}
