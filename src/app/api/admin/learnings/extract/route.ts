// Extract learnings from a compliance report
import { NextResponse } from 'next/server';
import { getLatestCompliance, getSolutionById } from '@/lib/db';
import { getAdminAuth } from '@/lib/auth';
import { extractLearnings } from '@/lib/learning-engine';

export async function POST(
  request: Request,
) {
  try {
    const session = await getAdminAuth(request);
    if (!session || session.role !== 'superadmin') {
      return NextResponse.json({ error: 'Super Admin access required' }, { status: 403 });
    }

    const body = await request.json();
    const { solutionId } = body;
    if (!solutionId) {
      return NextResponse.json({ error: 'solutionId required' }, { status: 400 });
    }

    const solution = await getSolutionById(solutionId);
    if (!solution) {
      return NextResponse.json({ error: 'Solution not found' }, { status: 404 });
    }

    const compliance = await getLatestCompliance(solutionId);
    if (!compliance) {
      return NextResponse.json({ error: 'No compliance report found. Run validation first.' }, { status: 400 });
    }

    const learnings = await extractLearnings(
      compliance.items,
      solutionId,
      compliance.report.id,
      solution.template || undefined
    );

    return NextResponse.json({
      extracted: learnings.length,
      learnings,
      message: `${learnings.length} learning pattern(s) extracted from compliance report.`,
    });
  } catch (error) {
    console.error('Extract learnings error:', error);
    return NextResponse.json({ error: 'Failed to extract learnings' }, { status: 500 });
  }
}
