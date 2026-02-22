// Pricing Calculator API — Calculate customer price from AI dev cost + multipliers
import { NextResponse } from 'next/server';
import { getSolutionById, updateSolutionField } from '@/lib/db';
import { getServerSession, hasFullAccess } from '@/lib/auth';
import { calculatePricing } from '@/lib/pricing';
import type { SolutionTemplate, PartnerStatus } from '@/types/database';

interface AgentState {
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
  [key: string]: unknown;
}

// POST /api/admin/solutions/[id]/pricing
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const session = await getServerSession();
    if (!session || !hasFullAccess(session)) {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
    }

    const solution = await getSolutionById(id);
    if (!solution) {
      return NextResponse.json({ error: 'Solution not found' }, { status: 404 });
    }

    // Extract full specs from agent_state
    const agentState = solution.session?.agent_state as AgentState | null;
    const specs = agentState?.specs || null;

    // Get template (default to generic)
    const template = (solution.template || 'generic') as SolutionTemplate;

    // Get partner status from session
    const partnerStatus = (solution.session?.partner_status || 'standard') as PartnerStatus;

    // Get dev cost estimate from build analysis (if available)
    const devCostEstimate = solution.build_analysis?.devCostEstimate || null;

    // Calculate pricing
    const estimate = calculatePricing(template, specs, partnerStatus, devCostEstimate);

    // Save to database
    await updateSolutionField(id, 'pricing_estimate', estimate);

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
