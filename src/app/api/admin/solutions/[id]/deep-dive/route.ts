// Deep Dive API - Enable deep dive interview for client
import { NextResponse } from 'next/server';
import { getSolutionById, saveValidationCost } from '@/lib/db';
import { getServerSession } from '@/lib/auth';
import { createServerClient } from '@/lib/supabase';
import Anthropic from '@anthropic-ai/sdk';

interface DeepDiveQuestion {
  id: string;
  gap: string;
  question: string;
  context: string;
  territory: string;
}

interface DeepDiveData {
  enabled: boolean;
  enabledAt: string;
  enabledBy: string;
  questions: DeepDiveQuestion[];
  completedAt: string | null;
}

// GET /api/admin/solutions/[id]/deep-dive - Get deep dive status
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const session = await getServerSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const solution = await getSolutionById(id);
    if (!solution) {
      return NextResponse.json({ error: 'Solution not found' }, { status: 404 });
    }

    // Check access
    const isAdmin = session.role === 'admin';
    const isAssignedBuilder = solution.builder_user_ids?.includes(session.user.id) ||
                              solution.builder_user_id === session.user.id;

    if (!isAdmin && !isAssignedBuilder) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    const deepDive = solution.deep_dive_questions as DeepDiveData | null;

    return NextResponse.json({
      success: true,
      deepDive: deepDive || null,
      isEnabled: deepDive?.enabled || false,
      isCompleted: !!deepDive?.completedAt,
      questionCount: deepDive?.questions?.length || 0,
    });

  } catch (error) {
    console.error('Get deep dive error:', error);
    return NextResponse.json({ error: 'Failed to get deep dive status' }, { status: 500 });
  }
}

// POST /api/admin/solutions/[id]/deep-dive - Enable deep dive for client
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

Generate 2-3 targeted follow-up questions for EACH critical gap.

IMPORTANT: Each question MUST have 3-4 MULTIPLE CHOICE OPTIONS - the same format as the initial interview.
- Options should be concrete, specific choices (not vague)
- The user will select from these options (like a survey)
- Always include "Something else..." as the last option (we add this automatically, don't include it)

These questions should:
1. Be specific and actionable - the CLIENT (not a developer) will answer these
2. Help clarify the exact business requirements and workflows
3. Use simple language a business user can understand
4. Focus on WHO, WHAT, WHEN, HOW, and WHAT-IF from their perspective

Return JSON array:
[
  {
    "id": "gap1_q1",
    "gap": "<which gap this addresses - short summary>",
    "question": "<the specific question in plain language>",
    "context": "<why this question matters - helps client understand importance>",
    "territory": "<true_goal|who_when|happy_path|sad_path|recovery|edge_cases|permissions|what_they_see|connections|success>",
    "options": [
      { "label": "Option 1", "description": "Explanation of what this option means" },
      { "label": "Option 2", "description": "Explanation of what this option means" },
      { "label": "Option 3", "description": "Explanation of what this option means" }
    ],
    "allowMultiSelect": true or false
  }
]

IMPORTANT about allowMultiSelect:
- Set to TRUE when multiple options can apply (e.g., "Which features do you need?", "Who should have access?")
- Set to FALSE when only one option makes sense (e.g., "What is the primary goal?", "How often?")
- Default to TRUE when in doubt - it's better to allow multiple selections

Generate questions that a non-technical client can answer. Be specific, not generic.
CRITICAL: Every question MUST have the "options" array with 3-4 concrete choices.`;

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

    // Validate questions were generated
    if (!questions || questions.length === 0) {
      return NextResponse.json({
        error: 'No questions were generated. Please try again.',
        rawResponse: responseText
      }, { status: 500 });
    }

    // Store deep dive data on solution
    const deepDiveData: DeepDiveData = {
      enabled: true,
      enabledAt: new Date().toISOString(),
      enabledBy: session.user.id,
      questions,
      completedAt: null,
    };

    const supabase = createServerClient();
    const { error } = await supabase
      .from('intent_solutions')
      .update({ deep_dive_questions: deepDiveData })
      .eq('id', id);

    if (error) {
      console.error('Failed to save deep dive:', error);
      return NextResponse.json({ error: 'Failed to enable deep dive' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      message: `Deep dive enabled with ${questions.length} questions. Client can now access it.`,
      questionCount: questions.length,
      apiCost: { inputTokens, outputTokens, totalCost }
    });

  } catch (error) {
    console.error('Deep dive error:', error);
    return NextResponse.json({ error: 'Failed to enable deep dive' }, { status: 500 });
  }
}

// DELETE /api/admin/solutions/[id]/deep-dive - Disable deep dive
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const session = await getServerSession();
    if (!session || session.role !== 'admin') {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
    }

    const supabase = createServerClient();
    const { error } = await supabase
      .from('intent_solutions')
      .update({ deep_dive_questions: null })
      .eq('id', id);

    if (error) {
      console.error('Failed to disable deep dive:', error);
      return NextResponse.json({ error: 'Failed to disable deep dive' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      message: 'Deep dive disabled',
    });

  } catch (error) {
    console.error('Disable deep dive error:', error);
    return NextResponse.json({ error: 'Failed to disable deep dive' }, { status: 500 });
  }
}
