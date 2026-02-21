// Repair Specs API - Programmatically fix spec data quality issues
// Migrates follow_up_cycle_* Q&As to real features, normalizes territory names, recalculates counts
import { NextResponse } from 'next/server';
import { getSolutionById } from '@/lib/db';
import { getServerSession, hasFullAccess } from '@/lib/auth';
import { createServerClient } from '@/lib/supabase';
import { STANDARD_TERRITORIES, STANDARD_TERRITORY_SET, TERRITORY_NORM_MAP } from '@/lib/territory-utils';

const ALL_TERRITORIES = STANDARD_TERRITORIES;

interface QA {
  q: string;
  a: string;
  featureKey?: string;
  [key: string]: unknown;
}

interface FeatureSpec {
  name: string;
  territories: Record<string, { questions: QA[] }>;
  questionCount: number;
}

interface SolutionSpecs {
  solutionName: string;
  features: Record<string, FeatureSpec>;
  totalQuestions: number;
  status: string;
}

interface AgentState {
  specs?: SolutionSpecs;
  answeredCount?: number;
  [key: string]: unknown;
}

/**
 * Find the best matching real feature for a question using content-based matching.
 * 1. If the QA has a featureKey that matches a real feature, use it.
 * 2. Keyword match: check if words from a feature name appear in the question text.
 * 3. Fallback: route to the feature with the fewest questions (load balance).
 */
function findBestFeature(
  qa: QA,
  realFeatures: Record<string, FeatureSpec>
): string {
  const realKeys = Object.keys(realFeatures);
  if (realKeys.length === 0) return '';

  // 1. Direct featureKey metadata match
  if (qa.featureKey && realFeatures[qa.featureKey]) {
    return qa.featureKey;
  }

  // 2. Keyword matching: check if any word in the feature name appears in the question
  const questionLower = qa.q.toLowerCase();
  let bestMatch = '';
  let bestScore = 0;

  for (const [key, feature] of Object.entries(realFeatures)) {
    const featureWords = feature.name
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .split(/\s+/)
      .filter(w => w.length > 2); // Skip short words like "a", "of", "to"

    let score = 0;
    for (const word of featureWords) {
      if (questionLower.includes(word)) {
        score++;
      }
    }

    // Also check against the feature key (underscored form)
    const keyWords = key.split('_').filter(w => w.length > 2);
    for (const word of keyWords) {
      if (questionLower.includes(word)) {
        score++;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestMatch = key;
    }
  }

  if (bestMatch) {
    return bestMatch;
  }

  // 3. Fallback: route to feature with fewest questions
  let minCount = Infinity;
  let minKey = realKeys[0];
  for (const [key, feature] of Object.entries(realFeatures)) {
    const count = Object.values(feature.territories)
      .reduce((sum, t) => sum + (t.questions?.length || 0), 0);
    if (count < minCount) {
      minCount = count;
      minKey = key;
    }
  }

  return minKey;
}

// POST /api/admin/solutions/[id]/repair - Repair spec data quality
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    // Auth check - admin only
    const session = await getServerSession();
    if (!session || !hasFullAccess(session)) {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
    }

    const solution = await getSolutionById(id);
    if (!solution) {
      return NextResponse.json({ error: 'Solution not found' }, { status: 404 });
    }

    // Get agent_state from session
    const agentState = solution.session?.agent_state as AgentState | null;
    const specs = agentState?.specs;

    if (!specs || !specs.features) {
      return NextResponse.json({
        success: true,
        message: 'No specs data',
        migratedQuestions: 0,
        normalizedTerritories: 0,
      });
    }

    // Separate real features from fake follow_up_cycle_* features
    const realFeatures: Record<string, FeatureSpec> = {};
    const fakeFeatures: Record<string, FeatureSpec> = {};

    for (const [key, feature] of Object.entries(specs.features)) {
      if (key.startsWith('follow_up_cycle_')) {
        fakeFeatures[key] = feature;
      } else {
        realFeatures[key] = feature;
      }
    }

    // Track changes for the report
    const details: string[] = [];
    let migratedQuestions = 0;
    let normalizedTerritories = 0;

    // Calculate coverage before repair
    const coverageBefore = calculateSimpleCoverage(realFeatures);

    // ======================================================
    // STEP 1: Migrate Q&As from fake features to real features
    // ======================================================
    for (const [fakeKey, fakeFeature] of Object.entries(fakeFeatures)) {
      for (const [territory, territoryData] of Object.entries(fakeFeature.territories)) {
        if (!territoryData.questions || territoryData.questions.length === 0) continue;

        for (const qa of territoryData.questions) {
          const targetKey = findBestFeature(qa, realFeatures);
          if (!targetKey) continue;

          // Normalize the territory name if needed
          let normalizedTerritory = territory;
          if (!STANDARD_TERRITORY_SET.has(territory)) {
            normalizedTerritory = TERRITORY_NORM_MAP[territory] || 'current_state';
          }

          // Ensure target feature has this territory
          if (!realFeatures[targetKey].territories[normalizedTerritory]) {
            realFeatures[targetKey].territories[normalizedTerritory] = { questions: [] };
          }

          // Add the Q&A to the real feature
          realFeatures[targetKey].territories[normalizedTerritory].questions.push(qa);
          migratedQuestions++;

          details.push(
            `Migrated Q from ${fakeKey}/${territory} → ${targetKey}/${normalizedTerritory}: "${qa.q.substring(0, 60)}..."`
          );
        }
      }
    }

    // ======================================================
    // STEP 2: Normalize non-standard territory names in real features
    // ======================================================
    for (const [featureKey, feature] of Object.entries(realFeatures)) {
      const territoriesToRemove: string[] = [];

      for (const [territory, territoryData] of Object.entries(feature.territories)) {
        if (STANDARD_TERRITORY_SET.has(territory)) continue;

        const normalizedName = TERRITORY_NORM_MAP[territory];
        if (!normalizedName) {
          // Unknown territory — map to current_state as fallback
          details.push(`Unknown territory "${territory}" in ${featureKey}, mapping to current_state`);
          const fallback = 'current_state';
          if (!feature.territories[fallback]) {
            feature.territories[fallback] = { questions: [] };
          }
          feature.territories[fallback].questions.push(...(territoryData.questions || []));
          normalizedTerritories++;
          territoriesToRemove.push(territory);
          continue;
        }

        // Merge into the normalized territory
        if (!feature.territories[normalizedName]) {
          feature.territories[normalizedName] = { questions: [] };
        }
        feature.territories[normalizedName].questions.push(...(territoryData.questions || []));

        details.push(`Normalized territory "${territory}" → "${normalizedName}" in ${featureKey}`);
        normalizedTerritories++;
        territoriesToRemove.push(territory);
      }

      // Remove the old non-standard territory keys
      for (const key of territoriesToRemove) {
        delete feature.territories[key];
      }
    }

    // Check if there was nothing to do
    if (migratedQuestions === 0 && normalizedTerritories === 0) {
      return NextResponse.json({
        success: true,
        message: 'Data is already clean',
        migratedQuestions: 0,
        normalizedTerritories: 0,
      });
    }

    // ======================================================
    // STEP 3: Remove empty follow_up_cycle_* features, rebuild specs
    // ======================================================
    const repairedFeatures: Record<string, FeatureSpec> = {};
    for (const [key, feature] of Object.entries(realFeatures)) {
      // Recalculate questionCount for each real feature
      let featureQCount = 0;
      for (const territoryData of Object.values(feature.territories)) {
        featureQCount += territoryData.questions?.length || 0;
      }
      repairedFeatures[key] = {
        ...feature,
        questionCount: featureQCount,
      };
    }

    // ======================================================
    // STEP 4: Recalculate totalQuestions and answeredCount
    // ======================================================
    let totalQuestions = 0;
    for (const feature of Object.values(repairedFeatures)) {
      totalQuestions += feature.questionCount;
    }

    // answeredCount = totalQuestions since all existing Q&As have answers
    const answeredCount = totalQuestions;

    // Build updated specs
    const repairedSpecs: SolutionSpecs = {
      ...specs,
      features: repairedFeatures,
      totalQuestions,
    };

    // Build updated agent_state
    const repairedAgentState: AgentState = {
      ...agentState,
      specs: repairedSpecs,
      answeredCount,
    };

    // Calculate coverage after repair
    const coverageAfter = calculateSimpleCoverage(repairedFeatures);

    // ======================================================
    // STEP 5: Save to database using service client
    // ======================================================
    const supabase = createServerClient();

    // Update session agent_state
    const { error: sessionError } = await supabase
      .from('intent_sessions')
      .update({ agent_state: repairedAgentState })
      .eq('id', solution.session!.id);

    if (sessionError) {
      console.error('Failed to update session agent_state:', sessionError);
      return NextResponse.json({
        error: 'Repair analysis completed but failed to save. Please try again.',
        details: sessionError.message,
      }, { status: 500 });
    }

    // Update answered_questions on the session
    const { error: countError } = await supabase
      .from('intent_sessions')
      .update({ answered_questions: answeredCount })
      .eq('id', solution.session!.id);

    if (countError) {
      console.error('Failed to update answered_questions:', countError);
    }

    return NextResponse.json({
      success: true,
      migratedQuestions,
      normalizedTerritories,
      coverageBefore,
      coverageAfter,
      details,
      message: `Repaired: ${migratedQuestions} questions migrated, ${normalizedTerritories} territories normalized.`,
    });
  } catch (error) {
    console.error('Repair error:', error);
    return NextResponse.json({ error: 'Failed to repair specs' }, { status: 500 });
  }
}

/**
 * Simple coverage calculation: what % of (features * 11 territories) have at least 1 question
 */
function calculateSimpleCoverage(features: Record<string, FeatureSpec>): number {
  const featureEntries = Object.values(features);
  if (featureEntries.length === 0) return 0;

  const totalSlots = featureEntries.length * ALL_TERRITORIES.length;
  let coveredSlots = 0;

  for (const feature of featureEntries) {
    for (const territory of ALL_TERRITORIES) {
      if (feature.territories[territory]?.questions?.length > 0) {
        coveredSlots++;
      }
    }
  }

  return totalSlots > 0 ? Math.round((coveredSlots / totalSlots) * 100) : 0;
}
