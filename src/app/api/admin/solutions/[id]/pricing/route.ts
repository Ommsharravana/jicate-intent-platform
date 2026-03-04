// Pricing Calculator API — Calculate customer price from total AI costs
import { NextResponse } from 'next/server';
import { getSolutionById, updateSolutionField } from '@/lib/db';
import { getAdminAuth, hasFullAccess } from '@/lib/auth';
import { calculatePricing } from '@/lib/pricing';
import type { SolutionTemplate, PartnerStatus } from '@/types/database';
import { calculateApiCost } from '@/lib/ai-costs';

// Local interface matching calculatePricing's SpecsData expectation
interface PricingAgentState {
  specs?: {
    totalQuestions?: number;
    features?: Record<string, {
      name: string;
      territories?: Record<string, unknown>;
      questionCount?: number;
    }>;
    buildSections?: {
      roles?: string[];
      newTablesRequired?: string[];
    };
  };
  totalInputTokens?: number;
  totalOutputTokens?: number;
  [key: string]: unknown;
}

// POST /api/admin/solutions/[id]/pricing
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

    const solution = await getSolutionById(id);
    if (!solution) {
      return NextResponse.json({ error: 'Solution not found' }, { status: 404 });
    }

    // Extract full specs from agent_state
    const agentState = solution.session?.agent_state as PricingAgentState | null;
    const specs = agentState?.specs || null;

    // Get template (default to generic)
    const template = (solution.template || 'generic') as SolutionTemplate;

    // Get partner status from session
    const partnerStatus = (solution.session?.partner_status || 'standard') as PartnerStatus;

    // Get dev cost estimate from build analysis (if available)
    const devCostEstimate = solution.build_analysis?.devCostEstimate || null;

    // Gather all actual API costs
    // Interview cost: from agent_state token tracking (interview agent uses Sonnet)
    const interviewInputTokens = agentState?.totalInputTokens || 0;
    const interviewOutputTokens = agentState?.totalOutputTokens || 0;
    const interviewCost = calculateApiCost('claude-sonnet-4-6', interviewInputTokens, interviewOutputTokens);

    // Validation cost: from solution.validation_cost (already accumulated)
    const validationCostData = solution.validation_cost as { totalCost: number } | null;
    const validationCost = validationCostData?.totalCost || 0;

    // Build analysis cost: from build_analysis.tokensUsed
    const buildAnalysisCost = solution.build_analysis?.tokensUsed?.cost || 0;

    // Calculate pricing with all costs
    const estimate = calculatePricing(template, specs, partnerStatus, devCostEstimate, {
      interviewCost,
      validationCost,
      buildAnalysisCost,
    });

    // Save to database
    const saved = await updateSolutionField(id, 'pricing_estimate', estimate);
    if (!saved) {
      return NextResponse.json({ error: 'Failed to save pricing estimate' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      estimate,
    });
  } catch (error) {
    console.error('Pricing calculation failed:', error);
    return NextResponse.json(
      { error: 'Pricing calculation failed.' },
      { status: 500 }
    );
  }
}
