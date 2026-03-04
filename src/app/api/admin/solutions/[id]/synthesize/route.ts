// Synthesize Build Sections API - AI-powered Role Access Matrix and New Tables inference
import { NextResponse } from 'next/server';
import { getSolutionById, saveValidationCost } from '@/lib/db';
import { getAdminAuth, hasFullAccess } from '@/lib/auth';
import { createServerClient } from '@/lib/supabase';
import Anthropic from '@anthropic-ai/sdk';
import type { AgentState, BuildSections } from '@/lib/interview-agent';
import { calculateApiCost } from '@/lib/ai-costs';

// POST /api/admin/solutions/[id]/synthesize - Synthesize build sections from interview data
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    // Auth check - admin only (this endpoint costs money)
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

    const agentState = solution.session?.agent_state as unknown as AgentState | null;
    const specs = agentState?.specs;

    if (!specs || !specs.features || !specs.totalQuestions) {
      return NextResponse.json({
        error: 'No interview data to synthesize. Complete the interview first.'
      }, { status: 400 });
    }

    // Filter real features
    const realFeatures = Object.entries(specs.features)
      .filter(([key]) => !key.startsWith('follow_up_cycle_'));

    if (realFeatures.length === 0) {
      return NextResponse.json({
        error: 'No features found in specs.'
      }, { status: 400 });
    }

    // Build permission summary from who_can_do_what territory
    let featurePermissionSummary = '';
    for (const [featureKey, feature] of realFeatures) {
      featurePermissionSummary += `### Feature: ${feature.name} (key: ${featureKey})\n`;
      const permQAs = feature.territories?.who_can_do_what?.questions || [];
      if (permQAs.length > 0) {
        for (const qa of permQAs) {
          featurePermissionSummary += `- Q: ${qa.q}\n  A: ${qa.a}\n`;
        }
      } else {
        featurePermissionSummary += `_No permission answers captured for this feature._\n`;
      }
      featurePermissionSummary += '\n';
    }

    // Build feature descriptions from true_goal and happy_path territories
    let featureDescriptionSummary = '';
    for (const [featureKey, feature] of realFeatures) {
      featureDescriptionSummary += `### ${feature.name} (key: ${featureKey})\n`;
      const goalQAs = feature.territories?.true_goal?.questions || [];
      const pathQAs = feature.territories?.happy_path?.questions || [];
      const stateQAs = feature.territories?.current_state?.questions || [];
      const uiQAs = feature.territories?.what_they_see?.questions || [];
      for (const qa of [...goalQAs, ...pathQAs, ...stateQAs, ...uiQAs]) {
        featureDescriptionSummary += `- ${qa.a}\n`;
      }
      featureDescriptionSummary += '\n';
    }

    // EC-13: Record synthesis start time for optimistic locking
    const synthesisStartedAt = new Date().toISOString();

    // Build template-aware role context
    const isMyJKKN = specs.template?.startsWith('myjkkn-');
    const roleContext = isMyJKKN
      ? `## JKKN Role Hierarchy (highest to lowest authority)
1. MD (Managing Director) - master access across all institutions
2. Principal - head of each institution
3. HOD (Head of Department) - department-level authority
4. Senior Learner (Faculty) - teaching staff
5. Staff - non-teaching administrative/support staff
6. Learner (Student) - enrolled learner

Additional roles if mentioned in answers: Administrator, Parent, Guest, Builder, Client`
      : `## Role Hierarchy
Infer the roles from the interview answers. Common roles include:
- Admin - full system access
- Manager - department/team management
- User - standard authenticated user
- Guest - limited/public access

Use whatever roles the interview answers mention. If no roles are explicitly mentioned, default to: Admin, Manager, User, Guest.`;

    const roleExample = isMyJKKN
      ? `"roles": ["MD", "Principal", "HOD", "Senior Learner", "Staff", "Learner"]`
      : `"roles": ["Admin", "Manager", "User", "Guest"]`;

    // Build the synthesis prompt
    const synthesizePrompt = `You are a database architect and RBAC specialist analyzing software requirements.

## Solution: ${specs.solutionName}

## Task
Analyze the interview answers below and produce TWO outputs:
1. A Role Access Matrix showing what each role can do for each feature
2. A list of new database tables this module will need

${roleContext}

## Access Levels
Use these standard access levels:
- **CRUD** - Create, Read, Update, Delete (full access)
- **CRU** - Create, Read, Update (no delete)
- **CR** - Create and Read
- **Read** - View only
- **None** - No access
- **Approve** - Can approve/reject (in addition to read)
- **Own** - Can only access their own records

## Features and Their Permission Answers

${featurePermissionSummary}

## Feature Descriptions (for table inference)

${featureDescriptionSummary}

## Instructions

1. For the Role Access Matrix: Infer each role's access level from the interview answers. If a role is not mentioned for a feature, use reasonable defaults based on the role hierarchy (highest authority gets CRUD, lowest gets Read or None). Only include roles that are relevant to this solution.

2. For New Tables: Based on the feature descriptions and answers, infer what new database tables will be needed. Consider: main entity tables, junction/mapping tables, status/history tracking tables, and configuration tables.

## Required Output Format (JSON only, no markdown fences, no explanation)

{
  ${roleExample},
  "roleAccessMatrix": {
    "feature_key": {
      "MD": "CRUD",
      "Principal": "CRUD",
      "HOD": "CRU",
      "Senior Learner": "Read",
      "Staff": "Read",
      "Learner": "Own"
    }
  },
  "newTablesRequired": [
    {
      "tableName": "snake_case_name",
      "purpose": "What this table stores",
      "keyColumns": ["id", "column1", "column2"],
      "relatedFeature": "feature_key"
    }
  ]
}

Return ONLY the JSON object.`;

    // Call Claude API
    const anthropic = new Anthropic();
    const response = await anthropic.messages.create({
      model: 'claude-sonnet-4-6',
      // EC-5: Scale max_tokens with feature count to prevent truncation on large solutions.
      // Base 2000 + ~500 per feature (role matrix row + tables), capped at 8000.
      max_tokens: Math.min(Math.max(2000, realFeatures.length * 500), 8000),
      messages: [
        { role: 'user', content: synthesizePrompt }
      ]
    });

    // Track cost
    const inputTokens = response.usage.input_tokens;
    const outputTokens = response.usage.output_tokens;
    const totalCost = calculateApiCost('claude-sonnet-4-6', inputTokens, outputTokens);

    await saveValidationCost(id, {
      inputTokens,
      outputTokens,
      totalCost,
      validatedAt: new Date().toISOString(),
    });

    // Parse JSON response
    const responseText = response.content[0]?.type === 'text' ? response.content[0].text : '';

    let synthesized;
    try {
      // Strip markdown code fences if present, then parse
      const cleaned = responseText.replace(/^```(?:json)?\s*\n?/i, '').replace(/\n?```\s*$/i, '').trim();
      synthesized = JSON.parse(cleaned);
    } catch {
      return NextResponse.json({
        error: 'AI synthesis completed but response parsing failed. Try again.',
      }, { status: 500 });
    }

    // Validate required fields
    if (
      !synthesized.roles ||
      !Array.isArray(synthesized.roles) ||
      !synthesized.roleAccessMatrix ||
      typeof synthesized.roleAccessMatrix !== 'object' ||
      Array.isArray(synthesized.roleAccessMatrix)
    ) {
      return NextResponse.json({
        error: 'AI response missing required fields (roles, roleAccessMatrix).',
      }, { status: 500 });
    }

    // Validate and sanitize newTablesRequired entries
    const validatedTables = (Array.isArray(synthesized.newTablesRequired) ? synthesized.newTablesRequired : [])
      .filter((t: Record<string, unknown>) => t && typeof t.tableName === 'string' && typeof t.purpose === 'string')
      .map((t: Record<string, unknown>) => ({
        tableName: String(t.tableName),
        purpose: String(t.purpose),
        keyColumns: Array.isArray(t.keyColumns) ? t.keyColumns.map(String) : [],
        relatedFeature: typeof t.relatedFeature === 'string' ? t.relatedFeature : '',
      }));

    // Build the BuildSections object
    const buildSections: BuildSections = {
      synthesizedAt: new Date().toISOString(),
      roles: synthesized.roles,
      roleAccessMatrix: synthesized.roleAccessMatrix,
      newTablesRequired: validatedTables,
    };

    // Save to agent_state.specs.buildSections
    // Use targeted JSONB merge to avoid overwriting concurrent changes to agent_state
    if (!solution.session?.id) {
      return NextResponse.json({
        error: 'No interview session found for this solution.',
      }, { status: 400 });
    }

    const supabase = createServerClient();

    // Re-read the latest agent_state to minimize race window (the Claude API call took 5-30s)
    const { data: freshSession } = await supabase
      .from('intent_sessions')
      .select('agent_state')
      .eq('id', solution.session.id)
      .single();

    const freshAgentState = freshSession?.agent_state as unknown as AgentState | null;
    const freshSpecs = freshAgentState?.specs || specs;

    // EC-13: Optimistic locking — detect if another synthesis completed while we were waiting
    const existingSynthesizedAt = (freshSpecs.buildSections as BuildSections | undefined)?.synthesizedAt;
    if (existingSynthesizedAt && existingSynthesizedAt > synthesisStartedAt) {
      return NextResponse.json({
        error: 'Another synthesis is already in progress or just completed. Refresh and try again.',
      }, { status: 409 });
    }

    const updatedSpecs = {
      ...freshSpecs,
      buildSections,
    };
    const updatedAgentState = {
      ...(freshAgentState || agentState),
      specs: updatedSpecs,
    };

    const { error: updateError } = await supabase
      .from('intent_sessions')
      .update({ agent_state: updatedAgentState })
      .eq('id', solution.session.id);

    if (updateError) {
      console.error('Failed to save synthesized build sections:', updateError);
      return NextResponse.json({
        error: 'Synthesis completed but failed to save. Try again.',
      }, { status: 500 });
    }

    // Logic-2 fix: Verification re-read to detect TOCTOU race condition.
    // The re-read + check + write above are NOT atomic — two concurrent requests
    // can both pass the optimistic lock check and the second silently overwrites the first.
    // This verification re-read detects if our write was overwritten by a concurrent request.
    const { data: verifySession } = await supabase
      .from('intent_sessions')
      .select('agent_state')
      .eq('id', solution.session.id)
      .single();

    const verifyState = verifySession?.agent_state as unknown as AgentState | null;
    const verifySynthesizedAt = (verifyState?.specs?.buildSections as BuildSections | undefined)?.synthesizedAt;
    if (verifySynthesizedAt !== buildSections.synthesizedAt) {
      return NextResponse.json({
        error: 'Synthesis was overwritten by a concurrent request. Please refresh and try again.',
      }, { status: 409 });
    }

    const featureCount = Object.keys(synthesized.roleAccessMatrix).length;
    const tableCount = validatedTables.length;

    return NextResponse.json({
      success: true,
      buildSections,
      cost: { inputTokens, outputTokens, totalCost },
      message: `Synthesized Role Access Matrix for ${featureCount} features across ${synthesized.roles.length} roles, inferred ${tableCount} new tables.`,
    });
  } catch (error) {
    console.error('Synthesize error:', error);
    return NextResponse.json({ error: 'Failed to synthesize build sections' }, { status: 500 });
  }
}
