// Deep Dive API - Enable deep dive interview for client
import { NextResponse } from 'next/server';
import { getSolutionById, saveValidationCost } from '@/lib/db';
import { getAdminAuth, hasFullAccess, canAccessSolution } from '@/lib/auth';
import { createServerClient } from '@/lib/supabase';
import Anthropic from '@anthropic-ai/sdk';
import { calculateApiCost } from '@/lib/ai-costs';

interface DeepDiveQuestionOption {
  label: string;
  description: string;
}

interface DeepDiveQuestion {
  id: string;
  gap: string;
  question: string;
  context: string;
  territory: string;
  options?: DeepDiveQuestionOption[];
  allowMultiSelect?: boolean;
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
    const session = await getAdminAuth(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const solution = await getSolutionById(id);
    if (!solution) {
      return NextResponse.json({ error: 'Solution not found' }, { status: 404 });
    }

    // Check access (uses canAccessSolution which handles both admin roles and builder assignments)
    if (!await canAccessSolution(session, id)) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    const deepDive = solution.deep_dive_questions as DeepDiveData | null;

    return NextResponse.json({
      success: true,
      deepDive: deepDive || null,
      isEnabled: deepDive?.enabled ?? false,
      isCompleted: !!deepDive?.completedAt,
      questionCount: deepDive?.questions?.length ?? 0,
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
    const session = await getAdminAuth(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const solution = await getSolutionById(id);
    if (!solution) {
      return NextResponse.json({ error: 'Solution not found' }, { status: 404 });
    }

    // Check access (uses canAccessSolution which handles both admin roles and builder assignments)
    if (!await canAccessSolution(session, id)) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }
    const { gaps: rawGaps, recommendations: rawRecommendations } = body as {
      gaps: string[];
      recommendations: string[];
    };

    // Validate types and filter empty entries, cap array sizes to prevent unbounded AI costs
    const gapsArray = Array.isArray(rawGaps) ? rawGaps : [];
    const recsArray = Array.isArray(rawRecommendations) ? rawRecommendations : [];
    const gaps = gapsArray
      .filter((g: unknown) => typeof g === 'string' && g.trim().length > 0)
      .slice(0, 20)
      .map((g: string) => g.slice(0, 500));
    const recommendations = recsArray
      .filter((r: unknown) => typeof r === 'string' && r.trim().length > 0)
      .slice(0, 20)
      .map((r: string) => r.slice(0, 500));

    if (gaps.length === 0) {
      return NextResponse.json({ error: 'No gaps provided' }, { status: 400 });
    }

    // Guard: warn if deep dive questions already exist (prevent accidental overwrite)
    const existingDeepDive = solution.deep_dive_questions as DeepDiveData | null;
    if (existingDeepDive?.questions?.length && !body.force) {
      return NextResponse.json({
        error: 'Deep dive questions already exist. Send force: true to regenerate.',
        existingCount: existingDeepDive.questions.length,
      }, { status: 409 });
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

    const prompt = `## CRITICAL FORMAT REQUIREMENT - READ THIS FIRST

You MUST generate questions with MULTIPLE CHOICE OPTIONS. This is NOT optional.
Every question MUST include an "options" array. Questions WITHOUT options will be REJECTED.

## Example of CORRECT format (follow this exactly):
{
  "id": "gap1_q1",
  "gap": "Missing error handling",
  "question": "When a payment fails, what should happen next?",
  "context": "This determines the user experience during failures.",
  "territory": "sad_path",
  "options": [
    { "label": "Show error and retry", "description": "Display the error message and let them try again immediately" },
    { "label": "Save and notify later", "description": "Save their progress and email them when fixed" },
    { "label": "Redirect to support", "description": "Send them to a support page or chat" }
  ],
  "allowMultiSelect": false
}

---

## Solution: ${specs.solutionName}

## Critical Gaps Identified:
${gaps.map((g, i) => `${i + 1}. ${g}`).join('\n')}

## Recommendations from Validation:
${recommendations.map((r, i) => `${i + 1}. ${r}`).join('\n')}

## Your Task
Generate 2-3 targeted follow-up questions for EACH critical gap.

MANDATORY REQUIREMENTS:
1. Every question MUST have an "options" array with 3-4 choices
2. Options must be concrete and specific (not vague like "Option A")
3. Set "allowMultiSelect": true when multiple options can apply, false when only one makes sense
4. Questions should be in simple language for non-technical business users

Return ONLY a JSON array. Every object MUST have: id, gap, question, context, territory, options, allowMultiSelect.

REMEMBER: No options = invalid response. Include options for EVERY question.`;

    // EC-8: Scale max_tokens with gap count to prevent truncation.
    // Base 1500 tokens + ~800 per gap (question + options + context), capped at 8000.
    const maxTokens = Math.min(Math.max(1500, gaps.length * 800), 8000);

    const response = await anthropic.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: maxTokens,
      messages: [{ role: 'user', content: prompt }]
    });

    // Track API cost
    const inputTokens = response.usage.input_tokens;
    const outputTokens = response.usage.output_tokens;
    const totalCost = calculateApiCost('claude-sonnet-4-6', inputTokens, outputTokens);

    await saveValidationCost(id, {
      inputTokens,
      outputTokens,
      totalCost,
      validatedAt: new Date().toISOString(),
    });

    // Parse response
    const responseText = response.content[0]?.type === 'text' ? response.content[0].text : '';

    let questions: DeepDiveQuestion[] = [];
    try {
      // Strip markdown code fences then parse (consistent with synthesize route)
      const cleaned = responseText.replace(/^```(?:json)?\s*\n?/i, '').replace(/\n?```\s*$/i, '').trim();
      const jsonMatch = cleaned.match(/\[[\s\S]*?\]/);
      if (jsonMatch) {
        const parsedQuestions = JSON.parse(jsonMatch[0]);

        // Validate parsed data is an array
        if (!Array.isArray(parsedQuestions)) {
          return NextResponse.json({
            error: 'AI response was not a valid question array. Try again.'
          }, { status: 500 });
        }

        const fallbackOptions: DeepDiveQuestionOption[] = [
          { label: 'Yes', description: 'This applies to our use case' },
          { label: 'No', description: 'This does not apply' },
          { label: 'Partially', description: 'This applies in some cases' },
        ];

        // Validate and ensure each question has proper structure (return new objects, don't mutate)
        questions = parsedQuestions
          .filter((q: unknown): q is Partial<DeepDiveQuestion> & { question: string } =>
            q !== null && typeof q === 'object' && typeof (q as Record<string, unknown>).question === 'string'
          )
          .map((q: Partial<DeepDiveQuestion> & { question: string }, idx: number): DeepDiveQuestion => {
            const hasValidOptions = q.options &&
              Array.isArray(q.options) &&
              q.options.length >= 2 &&
              q.options.every(opt => opt && typeof opt.label === 'string');

            if (!hasValidOptions) {
              console.warn(`Deep dive question ${idx + 1} missing/invalid options, using fallback`);
            }

            return {
              id: q.id || `dd_q_${idx + 1}`,
              gap: q.gap || 'General clarification',
              question: q.question,
              context: q.context || '',
              territory: q.territory || 'current_state',
              options: hasValidOptions
                ? q.options!.map(opt => ({ label: opt.label, description: opt.description || opt.label }))
                : fallbackOptions,
              allowMultiSelect: q.allowMultiSelect ?? false,
            };
          });
      }
    } catch {
      return NextResponse.json({
        error: 'Failed to parse AI questions. Try again.'
      }, { status: 500 });
    }

    // Validate questions were generated and cap at reasonable limit
    if (questions.length === 0) {
      return NextResponse.json({
        error: 'No questions were generated. Please try again.'
      }, { status: 500 });
    }
    questions = questions.slice(0, 30);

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
    const session = await getAdminAuth(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!hasFullAccess(session)) {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
    }

    // Verify solution exists before updating
    const solution = await getSolutionById(id);
    if (!solution) {
      return NextResponse.json({ error: 'Solution not found' }, { status: 404 });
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
