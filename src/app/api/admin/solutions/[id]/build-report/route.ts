// Admin API - Build Report for a Solution
import { NextResponse } from 'next/server';
import { getSolutionById, saveBuildReport } from '@/lib/db';
import type { BuildReport } from '@/types/database';

// GET /api/admin/solutions/[id]/build-report - Get build report
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const solution = await getSolutionById(id);

    if (!solution) {
      return NextResponse.json(
        { error: 'Solution not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      buildReport: solution.build_report || null,
    });
  } catch (error) {
    console.error('Failed to fetch build report:', error);
    return NextResponse.json(
      { error: 'Failed to fetch build report' },
      { status: 500 }
    );
  }
}

// POST /api/admin/solutions/[id]/build-report - Save build report
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    // Verify solution exists first
    const solution = await getSolutionById(id);
    if (!solution) {
      return NextResponse.json({ error: 'Solution not found' }, { status: 404 });
    }

    const body = await request.json();
    const { deployment_url, feature_list, claude_code_output, notes } = body;

    // Validate: at least feature_list or claude_code_output must be non-empty
    if (!feature_list && !claude_code_output) {
      return NextResponse.json(
        { error: 'At least feature_list or claude_code_output must be provided' },
        { status: 400 }
      );
    }

    const report: BuildReport = {
      deployment_url: deployment_url || null,
      feature_list: feature_list || '',
      claude_code_output: claude_code_output || '',
      notes: notes || null,
      submitted_at: new Date().toISOString(),
    };

    const success = await saveBuildReport(id, report);

    if (!success) {
      return NextResponse.json(
        { error: 'Failed to save build report' },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
    });
  } catch (error) {
    console.error('Failed to save build report:', error);
    return NextResponse.json(
      { error: 'Failed to save build report' },
      { status: 500 }
    );
  }
}
