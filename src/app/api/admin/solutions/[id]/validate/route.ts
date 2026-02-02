// AI Validation API - FST Analysis of Intent Capture + Iterative Question Generation
import { NextResponse } from 'next/server';
import { getSolutionById, saveValidationCost } from '@/lib/db';
import { getServerSession, hasFullAccess } from '@/lib/auth';
import { createServerClient } from '@/lib/supabase';
import Anthropic from '@anthropic-ai/sdk';
import type { ValidationState, ValidationCycle, FollowUpQuestion } from '@/types/database';

const ALL_TERRITORIES = [
  'true_goal',
  'who_when',
  'current_state',
  'happy_path',
  'sad_path',
  'recovery',
  'edge_cases',
  'who_can_do_what',
  'what_they_see',
  'connections',
  'success'
];

const TERRITORY_NAMES: Record<string, string> = {
  true_goal: 'True Goal',
  who_when: 'Who & When',
  current_state: 'Current State',
  happy_path: 'Happy Path',
  sad_path: 'Sad Path (Errors)',
  recovery: 'Recovery',
  edge_cases: 'Edge Cases',
  who_can_do_what: 'Permissions',
  what_they_see: 'UI/Data Display',
  connections: 'External Connections',
  success: 'Success Criteria'
};

interface FeatureSpec {
  name: string;
  territories: Record<string, { questions: Array<{ q: string; a: string }> }>;
  questionCount: number;
}

interface SolutionSpecs {
  solutionName: string;
  features: Record<string, FeatureSpec>;
  totalQuestions: number;
  status: string;
}

// Calculate territory coverage for a solution
export function calculateTerritoryCoverage(specs: SolutionSpecs): {
  overall: number;
  byTerritory: Record<string, { covered: number; total: number; percentage: number }>;
  byFeature: Record<string, { covered: string[]; missing: string[] }>;
  gaps: string[];
} {
  const features = Object.values(specs.features);
  const totalFeatures = features.length || 1;

  // Track coverage across all features
  const territoryCounts: Record<string, number> = {};
  const byFeature: Record<string, { covered: string[]; missing: string[] }> = {};

  for (const territory of ALL_TERRITORIES) {
    territoryCounts[territory] = 0;
  }

  for (const feature of features) {
    const covered: string[] = [];
    const missing: string[] = [];

    for (const territory of ALL_TERRITORIES) {
      const hasQuestions = feature.territories[territory]?.questions?.length > 0;
      if (hasQuestions) {
        covered.push(territory);
        territoryCounts[territory]++;
      } else {
        missing.push(territory);
      }
    }

    byFeature[feature.name] = { covered, missing };
  }

  // Calculate by territory
  const byTerritory: Record<string, { covered: number; total: number; percentage: number }> = {};
  let totalCovered = 0;
  const totalPossible = ALL_TERRITORIES.length * totalFeatures;

  for (const territory of ALL_TERRITORIES) {
    byTerritory[territory] = {
      covered: territoryCounts[territory],
      total: totalFeatures,
      percentage: Math.round((territoryCounts[territory] / totalFeatures) * 100)
    };
    totalCovered += territoryCounts[territory];
  }

  // Identify critical gaps
  const gaps: string[] = [];
  for (const [featureName, coverage] of Object.entries(byFeature)) {
    if (coverage.missing.length > 0) {
      const criticalMissing = coverage.missing.filter(t =>
        ['true_goal', 'happy_path', 'sad_path', 'who_can_do_what', 'success'].includes(t)
      );
      if (criticalMissing.length > 0) {
        gaps.push(`${featureName}: Missing ${criticalMissing.map(t => TERRITORY_NAMES[t]).join(', ')}`);
      }
    }
  }

  return {
    overall: totalPossible > 0 ? Math.round((totalCovered / totalPossible) * 100) : 0,
    byTerritory,
    byFeature,
    gaps
  };
}

// GET /api/admin/solutions/[id]/validate - Get validation analysis
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    // Auth check - admin only (this endpoint costs money)
    const session = await getServerSession();
    if (!session || !hasFullAccess(session)) {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
    }

    const solution = await getSolutionById(id);
    if (!solution) {
      return NextResponse.json({ error: 'Solution not found' }, { status: 404 });
    }

    // Get specs from session agent_state
    const agentState = solution.session?.agent_state as { specs?: SolutionSpecs } | null;
    const specs = agentState?.specs;

    if (!specs || specs.totalQuestions === 0) {
      return NextResponse.json({
        success: true,
        coverage: {
          overall: 0,
          byTerritory: {},
          byFeature: {},
          gaps: ['Interview not started']
        },
        validation: null,
        message: 'No interview data to validate'
      });
    }

    const coverage = calculateTerritoryCoverage(specs);

    return NextResponse.json({
      success: true,
      coverage,
      specs: {
        totalQuestions: specs.totalQuestions,
        featuresCount: Object.keys(specs.features).length,
        status: specs.status
      }
    });
  } catch (error) {
    console.error('Validation error:', error);
    return NextResponse.json({ error: 'Failed to calculate coverage' }, { status: 500 });
  }
}

// POST /api/admin/solutions/[id]/validate - Run full AI validation
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    // Auth check - admin only (this endpoint costs money)
    const session = await getServerSession();
    if (!session || !hasFullAccess(session)) {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
    }

    const solution = await getSolutionById(id);
    if (!solution) {
      return NextResponse.json({ error: 'Solution not found' }, { status: 404 });
    }

    // Get specs from session agent_state
    const agentState = solution.session?.agent_state as { specs?: SolutionSpecs } | null;
    const specs = agentState?.specs;

    if (!specs || specs.totalQuestions === 0) {
      return NextResponse.json({
        error: 'No interview data to validate. Start the interview first.'
      }, { status: 400 });
    }

    const coverage = calculateTerritoryCoverage(specs);

    // Build specs summary for AI analysis
    let specsSummary = `# Solution: ${specs.solutionName}\n`;
    specsSummary += `Total Questions: ${specs.totalQuestions}\n`;
    specsSummary += `Features: ${Object.keys(specs.features).length}\n\n`;

    for (const [, feature] of Object.entries(specs.features)) {
      specsSummary += `## Feature: ${feature.name}\n`;
      for (const [territory, data] of Object.entries(feature.territories)) {
        if (data.questions?.length > 0) {
          specsSummary += `### ${TERRITORY_NAMES[territory] || territory}\n`;
          for (const qa of data.questions) {
            specsSummary += `- Q: ${qa.q}\n  A: ${qa.a}\n`;
          }
        }
      }
      specsSummary += '\n';
    }

    // Run FST analysis with Claude
    const anthropic = new Anthropic();

    const validationPrompt = `You are an expert requirements analyst using First Principles + Systems Thinking (FST) methodology.

Analyze these solution requirements and determine if we have achieved 100% "User Intent to Computer Action" coverage.

## FST Framework

### What is "User Intent to Computer Action"?
For every feature, we need complete clarity on:
1. **What** the user wants to accomplish (true goal)
2. **Who** can do it and **when** (permissions, timing)
3. **How** they do it step-by-step (happy path)
4. **What happens** when things go wrong (error handling)
5. **What they see** (UI/data display)
6. **How we know** it worked (success criteria)

### The 11 Territories (JKKN Methodology)
Each feature should cover ALL 11 territories:
1. True Goal - WHY does this feature exist?
2. Who & When - WHO uses it, WHEN?
3. Current State - What exists TODAY?
4. Happy Path - Step-by-step success flow
5. Sad Path - Error scenarios
6. Recovery - How to fix/undo errors
7. Edge Cases - Unusual situations
8. Permissions - Who can do what?
9. UI/Data - What do users see?
10. Connections - External systems
11. Success Criteria - How do we measure success?

## Current Coverage
Overall: ${coverage.overall}%
Gaps identified: ${coverage.gaps.length > 0 ? coverage.gaps.join('; ') : 'None'}

## Solution Specs
${specsSummary}

## Your Analysis Task

Provide a comprehensive validation report:

1. **Intent Capture Score** (0-100%): How completely have we captured user intent?

2. **Territory Analysis**: For each territory, rate coverage (Complete/Partial/Missing)

3. **Critical Gaps**: What MUST be clarified before building?

4. **Ambiguity Risks**: What could be misinterpreted by developers?

5. **Recommendation**: Can we confidently build from these specs?

Format your response as JSON:
{
  "intentCaptureScore": <number 0-100>,
  "verdict": "READY" | "NEEDS_WORK" | "INSUFFICIENT",
  "verdictReason": "<one sentence explanation>",
  "territoryAnalysis": {
    "<territory>": {
      "status": "complete" | "partial" | "missing",
      "notes": "<brief explanation>"
    }
  },
  "criticalGaps": ["<gap 1>", "<gap 2>"],
  "ambiguityRisks": ["<risk 1>", "<risk 2>"],
  "recommendations": ["<action 1>", "<action 2>"],
  "strengthAreas": ["<strength 1>", "<strength 2>"]
}`;

    const response = await anthropic.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 4000,
      messages: [
        { role: 'user', content: validationPrompt }
      ]
    });

    // Track and save validation cost (Sonnet pricing: $3/M input, $15/M output)
    const inputTokens = response.usage.input_tokens;
    const outputTokens = response.usage.output_tokens;
    const totalCost = (inputTokens * 3 / 1_000_000) + (outputTokens * 15 / 1_000_000);

    await saveValidationCost(id, {
      inputTokens,
      outputTokens,
      totalCost,
      validatedAt: new Date().toISOString(),
    });

    // Parse the response
    const responseText = response.content[0]?.type === 'text' ? response.content[0].text : '';

    // Extract JSON from response
    let validation;
    try {
      const jsonMatch = responseText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        validation = JSON.parse(jsonMatch[0]);
      } else {
        throw new Error('No JSON found in response');
      }
    } catch {
      // If JSON parsing fails, create a structured response from the text
      validation = {
        intentCaptureScore: coverage.overall,
        verdict: coverage.overall >= 80 ? 'READY' : coverage.overall >= 50 ? 'NEEDS_WORK' : 'INSUFFICIENT',
        verdictReason: 'Analysis completed but response parsing failed',
        rawAnalysis: responseText
      };
    }

    // Get the intent capture score (validate it's a proper number)
    let intentScore = validation.intentCaptureScore;
    if (typeof intentScore !== 'number' || isNaN(intentScore) || intentScore < 0 || intentScore > 100) {
      intentScore = coverage.overall;
    }

    // If score < 100%, generate follow-up questions for gaps
    let followUpQuestions: FollowUpQuestion[] = [];
    const gaps = validation.criticalGaps || coverage.gaps;
    const recommendations = validation.recommendations || [];

    if (intentScore < 100 && gaps.length > 0) {
      // Generate targeted questions for gaps - WITH MULTIPLE CHOICE OPTIONS
      const questionPrompt = `## CRITICAL FORMAT REQUIREMENT - READ THIS FIRST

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
${gaps.map((g: string, i: number) => `${i + 1}. ${g}`).join('\n')}

## Recommendations:
${recommendations.map((r: string, i: number) => `${i + 1}. ${r}`).join('\n')}

## Your Task
Generate 2-3 targeted follow-up questions for EACH critical gap.

MANDATORY REQUIREMENTS:
1. Every question MUST have an "options" array with 3-4 choices
2. Options must be concrete and specific (not vague like "Option A")
3. Set "allowMultiSelect": true when multiple options can apply, false when only one makes sense
4. Questions should be in simple language for non-technical business users

Return ONLY a JSON array. Every object MUST have: id, gap, question, context, territory, options, allowMultiSelect.

REMEMBER: No options = invalid response. Include options for EVERY question.`;

      const questionResponse = await anthropic.messages.create({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 3000,
        messages: [{ role: 'user', content: questionPrompt }]
      });

      // Track additional API cost for question generation
      const qInputTokens = questionResponse.usage.input_tokens;
      const qOutputTokens = questionResponse.usage.output_tokens;
      const qTotalCost = (qInputTokens * 3 / 1_000_000) + (qOutputTokens * 15 / 1_000_000);

      await saveValidationCost(id, {
        inputTokens: qInputTokens,
        outputTokens: qOutputTokens,
        totalCost: qTotalCost,
        validatedAt: new Date().toISOString(),
      });

      // Parse questions
      const qResponseText = questionResponse.content[0]?.type === 'text' ? questionResponse.content[0].text : '';
      try {
        const jsonMatch = qResponseText.match(/\[[\s\S]*\]/);
        if (jsonMatch) {
          const parsedQuestions = JSON.parse(jsonMatch[0]);

          // Validate parsed data is an array
          if (!Array.isArray(parsedQuestions)) {
            console.error('Parsed questions is not an array');
          } else {
            // Validate and ensure each question has proper structure
            followUpQuestions = parsedQuestions
              .filter((q): q is FollowUpQuestion =>
                q && typeof q === 'object' && typeof q.question === 'string'
              )
              .map((q: FollowUpQuestion, idx: number) => {
                // Ensure options array exists with valid option objects
                const hasValidOptions = q.options &&
                  Array.isArray(q.options) &&
                  q.options.length >= 2 &&
                  q.options.every(opt => opt && typeof opt.label === 'string');

                if (!hasValidOptions) {
                  // Generate fallback options
                  q.options = [
                    { label: 'Yes', description: 'This applies to our use case' },
                    { label: 'No', description: 'This does not apply' },
                    { label: 'Partially', description: 'This applies in some cases' }
                  ];
                  console.warn(`Question ${idx + 1} missing/invalid options, using fallback`);
                } else if (q.options) {
                  // Ensure each option has a description
                  q.options = q.options.map(opt => ({
                    label: opt.label,
                    description: opt.description || opt.label
                  }));
                }

                // Ensure allowMultiSelect has a value (default to false for safety)
                if (q.allowMultiSelect === undefined) {
                  q.allowMultiSelect = false;
                }

                // Ensure required string fields have defaults
                q.id = q.id || `q_${idx + 1}`;
                q.gap = q.gap || 'General clarification';
                q.context = q.context || '';
                q.territory = q.territory || 'clarifications';

                return q;
              });
          }
        }
      } catch (parseError) {
        console.error('Failed to parse follow-up questions:', parseError);
      }
    }

    // Build validation state
    const existingState = solution.validation_state as ValidationState | null;
    const cycleNumber = (existingState?.cycles?.length || 0) + 1;

    const newCycle: ValidationCycle = {
      cycleNumber,
      score: intentScore,
      gaps: gaps,
      questions: followUpQuestions,
      createdAt: new Date().toISOString(),
      answersSubmittedAt: null,
    };

    const validationState: ValidationState = {
      currentScore: intentScore,
      lastEvaluatedAt: new Date().toISOString(),
      cycles: [...(existingState?.cycles || []), newCycle],
    };

    // Save validation state to solution
    const supabase = createServerClient();
    const { error: updateError } = await supabase
      .from('intent_solutions')
      .update({ validation_state: validationState })
      .eq('id', id);

    if (updateError) {
      console.error('Failed to save validation state:', updateError);
      return NextResponse.json({
        error: 'Validation analysis completed but failed to save results. Please try again.',
        details: updateError.message
      }, { status: 500 });
    }

    // Check if there are pending questions from the current cycle
    const pendingQuestions = followUpQuestions.filter(q => !q.answer);

    return NextResponse.json({
      success: true,
      coverage,
      validation,
      validationState: {
        currentScore: intentScore,
        cycleNumber,
        pendingQuestions: pendingQuestions.length,
        totalCycles: validationState.cycles.length,
      },
      specs: {
        totalQuestions: specs.totalQuestions,
        featuresCount: Object.keys(specs.features).length,
        status: specs.status
      }
    });
  } catch (error) {
    console.error('AI Validation error:', error);
    return NextResponse.json({ error: 'Failed to run AI validation' }, { status: 500 });
  }
}
