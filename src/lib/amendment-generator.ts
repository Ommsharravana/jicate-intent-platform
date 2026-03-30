// Amendment Question Generator
// Takes compliance gaps (partial/missing items) and generates follow-up questions
// compatible with the existing follow-up cycle format (FollowUpQuestion[]).

import Anthropic from '@anthropic-ai/sdk';
import crypto from 'crypto';
import type { FollowUpQuestion, FollowUpQuestionOption } from '@/types/database';
import type { ComplianceItemResult } from './code-validator';
import { retryWithBackoff } from './retry-utils';

const anthropic = new Anthropic();

// Model for amendment generation — Sonnet for cost efficiency
const AMENDMENT_MODEL = 'claude-sonnet-4-5-20250514';

// --- Retry helper (shared pattern) ---

async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  maxRetries: number = 3,
  baseDelay: number = 1000,
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error: unknown) {
      lastError = error;
      const isRateLimit =
        error instanceof Error &&
        ('status' in error && (error as { status: number }).status === 429);
      const isOverloaded =
        error instanceof Error &&
        ('status' in error && (error as { status: number }).status === 529);
      if ((isRateLimit || isOverloaded) && attempt < maxRetries) {
        const delay = baseDelay * Math.pow(2, attempt) + Math.random() * 500;
        console.log(`Rate limited, retrying in ${Math.round(delay)}ms (attempt ${attempt + 1}/${maxRetries})`);
        await new Promise(resolve => setTimeout(resolve, delay));
        continue;
      }
      throw error;
    }
  }
  throw lastError;
}

// --- Types ---

interface AmendmentBatch {
  feature_key: string;
  feature_name: string;
  items: ComplianceItemResult[];
}

// --- Core generation ---

/**
 * Generate follow-up questions from compliance gaps.
 * Groups gaps by feature, then generates targeted questions for each group.
 *
 * Returns FollowUpQuestion[] compatible with the existing follow-up cycle format,
 * so they can be injected directly into a validation cycle.
 */
export async function generateAmendmentQuestions(
  complianceItems: ComplianceItemResult[],
): Promise<FollowUpQuestion[]> {
  // Filter to only partial and missing items — match and extra don't need questions
  const gaps = complianceItems.filter(
    item => item.status === 'partial' || item.status === 'missing',
  );

  if (gaps.length === 0) return [];

  // Group by feature for more coherent questions
  const byFeature = new Map<string, AmendmentBatch>();

  for (const item of gaps) {
    const key = item.feature_key;
    if (!byFeature.has(key)) {
      byFeature.set(key, {
        feature_key: key,
        feature_name: item.feature_name,
        items: [],
      });
    }
    byFeature.get(key)!.items.push(item);
  }

  const allQuestions: FollowUpQuestion[] = [];

  // Generate questions for each feature batch
  // Process sequentially to avoid rate limits — each batch is a separate AI call
  for (const batch of byFeature.values()) {
    const batchQuestions = await generateQuestionsForBatch(batch);
    allQuestions.push(...batchQuestions);
  }

  return allQuestions;
}

/**
 * Generate follow-up questions for a single feature's compliance gaps.
 */
async function generateQuestionsForBatch(
  batch: AmendmentBatch,
): Promise<FollowUpQuestion[]> {
  // Build the gap context for Claude
  const gapDescriptions = batch.items.map((item, idx) => {
    const statusLabel = item.status === 'missing' ? 'NOT BUILT' : 'PARTIALLY BUILT';
    const territory = item.territory || 'general';
    return `Gap ${idx + 1} [${statusLabel}] (territory: ${territory}, severity: ${item.severity || 'major'})
  Spec says: ${item.spec_summary?.slice(0, 500) || 'N/A'}
  Code has: ${item.code_summary || 'Nothing'}
  Details: ${item.details || 'N/A'}`;
  }).join('\n\n');

  const response = await retryWithBackoff(() =>
    anthropic.messages.create({
      model: AMENDMENT_MODEL,
      max_tokens: 2048,
      system: `You generate targeted follow-up questions to close gaps between a client's specification and the built code. These questions will be shown to the client to clarify their intent.

RULES:
- Each question MUST be multiple choice with 3-5 options
- Options should cover: "Build it exactly as specified", "Simplify it", "Skip this feature", and scenario-specific alternatives
- Questions should be in plain, friendly language — the client is non-technical
- NEVER mention "code", "implementation", "codebase", "validator", "compliance" — the client doesn't know about the technical side
- Frame questions as "We want to make sure we get this right" or "We need your input on..."
- One question per significant gap (may combine minor related gaps)
- Each option needs both a short label AND a description explaining what it means
- Include the territory and featureKey so answers route back to the right place

Respond ONLY with valid JSON array. No markdown wrapping.`,
      messages: [
        {
          role: 'user',
          content: `FEATURE: "${batch.feature_name}" (key: ${batch.feature_key})

GAPS TO ADDRESS:
${gapDescriptions}

Generate follow-up questions for the client. Respond with a JSON array:
[
  {
    "featureKey": "${batch.feature_key}",
    "territory": "the territory this gap belongs to",
    "gap": "Short description of what's missing",
    "question": "The question to ask the client (friendly, non-technical)",
    "context": "Brief context for why we're asking",
    "options": [
      { "label": "Short label (2-5 words)", "description": "What this choice means" }
    ],
    "allowMultiSelect": false
  }
]`,
        },
      ],
    }),
  );

  const textContent = response.content.find(c => c.type === 'text');
  const rawText = textContent?.text || '[]';

  let parsed: Array<{
    featureKey: string;
    territory: string;
    gap: string;
    question: string;
    context: string;
    options: Array<{ label: string; description: string }>;
    allowMultiSelect?: boolean;
  }>;

  try {
    const cleaned = rawText.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
    parsed = JSON.parse(cleaned);
    if (!Array.isArray(parsed)) parsed = [];
  } catch {
    console.error('Failed to parse amendment questions for feature:', batch.feature_key, rawText.slice(0, 200));
    parsed = [];
  }

  // Convert to FollowUpQuestion format
  return parsed.map(item => {
    // Validate and sanitize options
    const options: FollowUpQuestionOption[] = (item.options || [])
      .filter(o => o.label && o.description)
      .map(o => ({
        label: o.label.slice(0, 100),
        description: o.description.slice(0, 300),
      }));

    // Ensure at least 2 options
    if (options.length < 2) {
      options.push(
        { label: 'Build as specified', description: 'Implement this feature exactly as we discussed' },
        { label: 'Skip for now', description: 'We can revisit this feature later' },
      );
    }

    return {
      id: crypto.randomUUID(),
      featureKey: item.featureKey || batch.feature_key,
      gap: item.gap?.slice(0, 500) || `Gap in ${batch.feature_name}`,
      question: item.question?.slice(0, 1000) || `We need your input on ${batch.feature_name}`,
      context: item.context?.slice(0, 500) || '',
      territory: item.territory || batch.items[0]?.territory || 'happy_path',
      options,
      allowMultiSelect: item.allowMultiSelect ?? false,
    };
  });
}

/**
 * Generate amendment questions directly from ComplianceItem database records.
 * This is a convenience wrapper for when items come from the DB rather than fresh validation.
 */
export async function generateAmendmentQuestionsFromDB(
  items: Array<{
    feature_key: string;
    feature_name: string;
    territory: string | null;
    spec_summary: string;
    code_summary: string | null;
    status: string;
    severity: string | null;
    details: string | null;
  }>,
): Promise<FollowUpQuestion[]> {
  // Map DB items to ComplianceItemResult format
  const mapped: ComplianceItemResult[] = items.map(item => ({
    feature_key: item.feature_key,
    feature_name: item.feature_name,
    territory: item.territory,
    spec_summary: item.spec_summary,
    code_summary: item.code_summary,
    status: item.status as ComplianceItemResult['status'],
    severity: item.severity as ComplianceItemResult['severity'],
    details: item.details,
  }));

  return generateAmendmentQuestions(mapped);
}
