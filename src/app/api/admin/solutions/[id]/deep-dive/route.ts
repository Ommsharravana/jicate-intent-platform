// Deep Dive API - Generate targeted questions for validation gaps
import { NextResponse } from 'next/server';
import { getSolutionById, saveValidationCost } from '@/lib/db';
import { getServerSession } from '@/lib/auth';
import Anthropic from '@anthropic-ai/sdk';

interface DeepDiveQuestion {
  id: string;
  gap: string;
  question: string;
  context: string;
  territory: string;
}

// POST /api/admin/solutions/[id]/deep-dive - Generate deep dive questions from gaps
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    // Auth check - admin or assigned builder only
    const session = await getServerSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const solution = await getSolutionById(id);
    if (!solution) {
      return NextResponse.json({ error: 'Solution not found' }, { status: 404 });
    }

    // Check if user is admin or assigned builder
    const isAdmin = session.role === 'admin';
    const isAssignedBuilder = solution.builder_user_ids?.includes(session.user.id) ||
                              solution.builder_user_id === session.user.id;

    if (!isAdmin && !isAssignedBuilder) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    const body = await request.json();
    const { gaps, recommendations } = body as {
      gaps: string[];
      recommendations: string[];
    };

    if (!gaps || gaps.length === 0) {
      return NextResponse.json({ error: 'No gaps provided' }, { status: 400 });
    }

    // Get existing specs for context
    const agentState = solution.session?.agent_state as {
      specs?: { solutionName: string; features: Record<string, unknown> }
    } | null;
    const specs = agentState?.specs;

    if (!specs) {
      return NextResponse.json({ error: 'No specs found' }, { status: 400 });
    }

    // Generate targeted questions using Claude
    const anthropic = new Anthropic();

    const prompt = `You are an expert requirements analyst. A solution has been through an initial interview but validation identified gaps that need to be addressed.

## Solution: ${specs.solutionName}

## Critical Gaps Identified:
${gaps.map((g, i) => `${i + 1}. ${g}`).join('\n')}

## Recommendations from Validation:
${recommendations.map((r, i) => `${i + 1}. ${r}`).join('\n')}

## Your Task

Generate 2-3 targeted follow-up questions for EACH critical gap. These questions should:
1. Be specific and actionable
2. Help clarify the exact implementation details needed
3. Use FST (First Principles + Systems Thinking) methodology
4. Focus on WHO, WHAT, WHEN, HOW, and WHAT-IF

Return JSON array:
[
  {
    "id": "gap1_q1",
    "gap": "<which gap this addresses>",
    "question": "<the specific question>",
    "context": "<why this question matters>",
    "territory": "<true_goal|who_when|happy_path|sad_path|recovery|edge_cases|permissions|what_they_see|connections|success>"
  }
]

Generate questions that will fill the gaps and make the specs buildable. Be specific, not generic.`;

    const response = await anthropic.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 3000,
      messages: [{ role: 'user', content: prompt }]
    });

    // Track API cost
    const inputTokens = response.usage.input_tokens;
    const outputTokens = response.usage.output_tokens;
    const totalCost = (inputTokens * 3 / 1_000_000) + (outputTokens * 15 / 1_000_000);

    await saveValidationCost(id, {
      inputTokens,
      outputTokens,
      totalCost,
      validatedAt: new Date().toISOString(),
    });

    // Parse response
    const responseText = response.content[0].type === 'text' ? response.content[0].text : '';

    let questions: DeepDiveQuestion[] = [];
    try {
      const jsonMatch = responseText.match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        questions = JSON.parse(jsonMatch[0]);
      }
    } catch {
      return NextResponse.json({
        error: 'Failed to parse questions',
        rawResponse: responseText
      }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      questions,
      gaps,
      apiCost: { inputTokens, outputTokens, totalCost }
    });

  } catch (error) {
    console.error('Deep dive error:', error);
    return NextResponse.json({ error: 'Failed to generate deep dive questions' }, { status: 500 });
  }
}
