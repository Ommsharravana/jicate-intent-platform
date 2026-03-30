// Cross-Project Learning Engine
// Extracts patterns from compliance reports, injects into future interviews

import Anthropic from '@anthropic-ai/sdk';
import { createLearning, getLearnings } from './db';
import type { ComplianceItem, InterviewLearning } from '@/types/database';

const anthropic = new Anthropic();

interface LearningCandidate {
  category: 'interview_gap' | 'inference_gap' | 'pattern';
  pattern: string;
  template: string | null;
  territory: string | null;
  suggested_question: string;
  suggested_options: { label: string; description: string }[];
}

/**
 * Extract learning patterns from a set of compliance items.
 * Groups similar gaps and generates reusable interview questions.
 */
export async function extractLearnings(
  complianceItems: ComplianceItem[],
  solutionId: string,
  reportId: string,
  template?: string
): Promise<InterviewLearning[]> {
  // Filter for gaps only
  const gaps = complianceItems.filter(i => i.status === 'partial' || i.status === 'missing');
  if (gaps.length === 0) return [];

  // Group by feature for context
  const gapSummary = gaps.map(g => ({
    feature: g.feature_name,
    territory: g.territory,
    status: g.status,
    specSaid: g.spec_summary,
    codeHad: g.code_summary || 'nothing',
    details: g.details,
  }));

  const response = await anthropic.messages.create({
    model: 'claude-sonnet-4-5-20250514',
    max_tokens: 2000,
    messages: [{
      role: 'user',
      content: `You are analyzing compliance gaps from a software project to extract reusable learning patterns.

These gaps were found when comparing a spec (from a client interview) against the built code:

${JSON.stringify(gapSummary, null, 2)}

For each distinct GAP PATTERN (not each individual gap), generate a learning that could prevent this gap in FUTURE interviews.

Rules:
- Category: "interview_gap" if the interview didn't ask about this, "inference_gap" if the interview asked but the answer was ambiguous
- The suggested_question should be in plain, non-technical language a business person would understand
- Provide 3-5 multiple choice options for each question
- Territory should be the interview territory where this question belongs (true_goal, who_when, happy_path, sad_path, recovery, edge_cases, who_can_do_what, what_they_see, connections, success, current_state)

Return a JSON array of objects:
[{
  "category": "interview_gap" | "inference_gap",
  "pattern": "Short description of the gap pattern (e.g., 'No refund policy specified')",
  "territory": "happy_path",
  "suggested_question": "What should happen when a customer wants a refund?",
  "suggested_options": [
    {"label": "Full refund within 30 days", "description": "Customer gets full money back if requested within 30 days"},
    {"label": "Partial refund only", "description": "Only partial refund allowed based on usage"},
    {"label": "No refunds", "description": "All sales are final, no refund policy"},
    {"label": "Exchange only", "description": "Customer can exchange for different product but no cash refund"}
  ]
}]

Return ONLY the JSON array, no other text.`,
    }],
  });

  const text = response.content[0].type === 'text' ? response.content[0].text : '';

  try {
    const jsonMatch = text.match(/\[[\s\S]*\]/);
    if (!jsonMatch) return [];

    const candidates: LearningCandidate[] = JSON.parse(jsonMatch[0]);
    if (!Array.isArray(candidates)) return [];

    // Check for existing similar patterns to avoid duplicates
    const existingLearnings = await getLearnings();

    const results: InterviewLearning[] = [];
    for (const candidate of candidates) {
      // Skip if a very similar pattern already exists
      const isDuplicate = existingLearnings.some(existing =>
        existing.pattern.toLowerCase().includes(candidate.pattern.toLowerCase().slice(0, 20)) ||
        candidate.pattern.toLowerCase().includes(existing.pattern.toLowerCase().slice(0, 20))
      );

      if (isDuplicate) continue;

      const learning = await createLearning({
        source_solution_id: solutionId,
        source_report_id: reportId,
        category: candidate.category,
        pattern: candidate.pattern,
        template: template || undefined,
        territory: candidate.territory || undefined,
        suggested_question: candidate.suggested_question,
        suggested_options: { options: candidate.suggested_options } as Record<string, unknown>,
      });

      if (learning) results.push(learning);
    }

    return results;
  } catch {
    console.error('Failed to parse learning candidates from AI response');
    return [];
  }
}

/**
 * Get active learnings formatted for injection into interview system prompt.
 * Returns markdown that can be appended to the system prompt.
 */
export function formatLearningsForPrompt(learnings: InterviewLearning[]): string {
  if (learnings.length === 0) return '';

  const sections = learnings
    .filter(l => l.suggested_question)
    .map(l => {
      const options = (l.suggested_options as { options?: { label: string }[] })?.options;
      const optionsList = options ? options.map(o => `  - ${o.label}`).join('\n') : '';
      return `- Territory "${l.territory || 'any'}": Ask "${l.suggested_question}"${optionsList ? `\n  Options:\n${optionsList}` : ''}`;
    })
    .join('\n');

  return `\n\n## Learnings from Previous Projects

The following questions address gaps found in previous projects. Include these in your interview when relevant:

${sections}

These are not mandatory for every project, but ask them when the project seems relevant (matching template, industry, or feature set).`;
}
