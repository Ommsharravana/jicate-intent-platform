// Spec-to-Code Validation API — compares structured spec against actual codebase
import { NextResponse } from 'next/server';
import { getSolutionById, createComplianceReport, addComplianceItems, updateComplianceItem } from '@/lib/db';
import { getAdminAuth, hasFullAccess } from '@/lib/auth';
import { validateSpecAgainstCode } from '@/lib/code-validator';
import { generateAmendmentQuestions } from '@/lib/amendment-generator';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getAdminAuth(request);
    if (!session || !hasFullAccess(session)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const solution = await getSolutionById(id);
    if (!solution) {
      return NextResponse.json({ error: 'Solution not found' }, { status: 404 });
    }

    // Get repo URL from solution or request body
    const body = await request.json().catch(() => ({}));
    const repoUrl = body.repoUrl || solution.repository_url;
    if (!repoUrl) {
      return NextResponse.json({ error: 'No repository URL set. Enter one in the solution settings or pass repoUrl in the request body.' }, { status: 400 });
    }

    // Get structured spec from session
    const agentState = solution.session?.agent_state as { specs?: Record<string, unknown> } | null;
    const specs = agentState?.specs;
    if (!specs || !specs.features || typeof specs.features !== 'object') {
      return NextResponse.json({ error: 'No completed spec found. Complete the interview first.' }, { status: 400 });
    }

    // Validate spec structure before passing to validator
    if (Object.keys(specs.features).length === 0) {
      return NextResponse.json({ error: 'Spec has no features. Complete the interview first.' }, { status: 400 });
    }

    // Verify at least one feature has territories
    const hasValidFeature = Object.values(specs.features as Record<string, unknown>).some(
      (f: unknown) => f && typeof f === 'object' && 'territories' in (f as Record<string, unknown>)
    );
    if (!hasValidFeature) {
      return NextResponse.json({ error: 'Spec features are malformed. Try repairing the spec first.' }, { status: 400 });
    }

    // Run validation
    const result = await validateSpecAgainstCode(specs as Parameters<typeof validateSpecAgainstCode>[0], repoUrl);

    // Store compliance report
    const report = await createComplianceReport({
      solution_id: id,
      repo_url: repoUrl,
      repo_commit_sha: result.repo_commit_sha || undefined,
      score: result.score,
      total_items: result.total_items,
      matched_items: result.matched_items,
      partial_items: result.partial_items,
      missing_items: result.missing_items,
      extra_items: result.extra_items,
    });

    if (!report) {
      return NextResponse.json({ error: 'Failed to save compliance report' }, { status: 500 });
    }

    // Store individual items
    const itemsToStore = result.items.map(item => ({
      report_id: report.id,
      feature_key: item.feature_key,
      feature_name: item.feature_name,
      territory: item.territory || undefined,
      spec_summary: item.spec_summary,
      code_summary: item.code_summary || undefined,
      status: item.status,
      severity: item.severity || undefined,
      details: item.details || undefined,
    }));

    const storedItems = await addComplianceItems(itemsToStore);

    // Generate amendment questions for gaps
    const gapItems = result.items.filter(i => i.status === 'partial' || i.status === 'missing');
    let amendmentCount = 0;
    if (gapItems.length > 0) {
      const amendmentQuestions = await generateAmendmentQuestions(gapItems);
      amendmentCount = amendmentQuestions.length;
      // Store amendment questions on matching compliance items
      for (const q of amendmentQuestions) {
        const matchingItem = storedItems.find(i =>
          i.feature_key === q.featureKey && (!q.territory || i.territory === q.territory)
        );
        if (matchingItem) {
          await updateComplianceItem(matchingItem.id, {
            amendment_question: q.question,
            amendment_options: { options: q.options } as Record<string, unknown>,
          });
        }
      }
    }

    return NextResponse.json({
      report: {
        id: report.id,
        score: result.score,
        total: result.total_items,
        matched: result.matched_items,
        partial: result.partial_items,
        missing: result.missing_items,
        extra: result.extra_items,
      },
      items: storedItems,
      amendmentQuestions: amendmentCount,
    });
  } catch (error) {
    console.error('Validate-code error:', error);
    return NextResponse.json({ error: 'Validation failed' }, { status: 500 });
  }
}
