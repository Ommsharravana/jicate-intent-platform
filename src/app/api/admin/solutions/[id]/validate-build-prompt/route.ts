// Pre-Build Validation API — Claude evaluates build prompt for gaps before building
import { NextResponse } from 'next/server';
import { getSolutionById, saveValidationCost } from '@/lib/db';
import { getServerSession, hasFullAccess } from '@/lib/auth';
import Anthropic from '@anthropic-ai/sdk';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_BUILD_PROMPT_LENGTH = 100_000;

// POST /api/admin/solutions/[id]/validate-build-prompt
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json({ error: 'Invalid solution ID' }, { status: 400 });
    }

    // Auth check
    const session = await getServerSession();
    if (!session || !hasFullAccess(session)) {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
    }

    const solution = await getSolutionById(id);
    if (!solution) {
      return NextResponse.json({ error: 'Solution not found' }, { status: 404 });
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }
    const { buildPrompt } = body;

    if (!buildPrompt || typeof buildPrompt !== 'string') {
      return NextResponse.json({ error: 'buildPrompt is required' }, { status: 400 });
    }

    if (buildPrompt.length > MAX_BUILD_PROMPT_LENGTH) {
      return NextResponse.json({ error: `Build prompt too long. Maximum ${MAX_BUILD_PROMPT_LENGTH.toLocaleString()} characters allowed.` }, { status: 400 });
    }

    const prompt = `You are Claude Code, about to build software from the build prompt below.
BEFORE you start building, analyze the prompt and identify every decision you would need to make yourself — every assumption, ambiguity, missing decision, or contradiction.

Be specific. For each gap, name the exact decision and why it matters for building.

## BUILD PROMPT TO ANALYZE:

${buildPrompt}

## YOUR TASK

Return a JSON array of gap objects. Each gap:
{
  "id": "gap_1",
  "category": "ambiguity" | "missing_decision" | "assumption" | "contradiction",
  "title": "Short 5-10 word description",
  "detail": "Full explanation of why this matters for building — what could go wrong if guessed incorrectly",
  "suggestedDefault": "The reasonable default you would use if nobody answered this",
  "severity": "critical" | "important" | "minor"
}

Category definitions:
- "ambiguity": Multiple valid interpretations, could go either way
- "missing_decision": Not addressed at all in the prompt — requires a decision
- "assumption": You can make a reasonable inference but it's not confirmed
- "contradiction": Conflicting information in the prompt

Severity definitions:
- "critical": Blocks building core features, wrong guess = major rework
- "important": Affects quality/UX, wrong guess = noticeable issues
- "minor": Polish/preference, wrong guess = minor inconvenience

Focus on ARCHITECTURAL and BUSINESS LOGIC gaps — not cosmetic ones.
Limit to the top 15 most impactful gaps, sorted by severity (critical first).
Return ONLY the JSON array, no markdown wrapping.`;

    // Call Claude
    const anthropic = new Anthropic();
    const response = await anthropic.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 4000,
      messages: [{ role: 'user', content: prompt }],
    });

    // Track cost
    const inputTokens = response.usage.input_tokens;
    const outputTokens = response.usage.output_tokens;
    const cost = (inputTokens * 3 / 1_000_000) + (outputTokens * 15 / 1_000_000);

    await saveValidationCost(id, {
      inputTokens,
      outputTokens,
      totalCost: cost,
      validatedAt: new Date().toISOString(),
    });

    // Parse response
    const responseText = response.content
      .filter(block => block.type === 'text')
      .map(block => block.type === 'text' ? block.text : '')
      .join('');

    let gaps;
    try {
      // Robust JSON extraction: strip markdown fences and find JSON boundaries
      let jsonStr = responseText.replace(/^```(?:json)?\s*\n?/i, '').replace(/\n?```\s*$/i, '').trim();
      // If still not valid JSON, try to find the first [ and last ]
      if (!jsonStr.startsWith('[') && !jsonStr.startsWith('{')) {
        const start = jsonStr.indexOf('[');
        const end = jsonStr.lastIndexOf(']');
        if (start !== -1 && end !== -1) {
          jsonStr = jsonStr.substring(start, end + 1);
        }
      }
      gaps = JSON.parse(jsonStr);
    } catch {
      console.error('Failed to parse validation response:', responseText.substring(0, 500));
      return NextResponse.json({
        error: 'AI returned invalid JSON. Try again.',
      }, { status: 500 });
    }

    if (!Array.isArray(gaps)) {
      return NextResponse.json({
        error: 'AI response was not an array.',
      }, { status: 500 });
    }

    // Filter out malformed gap objects — require at minimum id, title, severity
    const validGaps = gaps.filter(g =>
      g && typeof g === 'object' &&
      typeof g.id === 'string' &&
      typeof g.title === 'string'
    ).map(g => ({
      ...g,
      severity: g.severity || 'minor',
      category: g.category || 'assumption',
      suggestedDefault: g.suggestedDefault || 'Use your best judgment',
    }));

    return NextResponse.json({
      success: true,
      gaps: validGaps,
      cost: { inputTokens, outputTokens, totalCost: cost },
    });

  } catch (error) {
    console.error('Validate build prompt error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
