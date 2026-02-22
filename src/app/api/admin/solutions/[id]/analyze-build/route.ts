// Analyze Build API - Compare GitHub repo against interview spec
import { NextResponse } from 'next/server';
import { getSolutionById, saveBuildAnalysis, saveValidationCost } from '@/lib/db';
import { getServerSession, hasFullAccess } from '@/lib/auth';
import { readGitHubRepo, parseGitHubUrl } from '@/lib/github-reader';
import Anthropic from '@anthropic-ai/sdk';

interface FeatureSpec {
  name: string;
  territories: Record<string, { questions: Array<{ q: string; a: string }> }>;
  questionCount: number;
}

interface SolutionSpecs {
  solutionName: string;
  template?: string;
  features: Record<string, FeatureSpec>;
  totalQuestions: number;
  status: string;
}

interface AgentState {
  specs?: SolutionSpecs;
  [key: string]: unknown;
}

// POST /api/admin/solutions/[id]/analyze-build
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    // Auth check
    const session = await getServerSession();
    if (!session || !hasFullAccess(session)) {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
    }

    const solution = await getSolutionById(id);
    if (!solution) {
      return NextResponse.json({ error: 'Solution not found' }, { status: 404 });
    }

    if (!solution.repository_url) {
      return NextResponse.json({
        error: 'No repository URL set. Add a GitHub repo URL in the edit modal first.'
      }, { status: 400 });
    }

    // Extract specs
    const agentState = solution.session?.agent_state as AgentState | null;
    const specs = agentState?.specs;

    if (!specs || !specs.features || specs.totalQuestions === 0) {
      return NextResponse.json({
        error: 'No interview data available. Complete the interview first.'
      }, { status: 400 });
    }

    // Read GitHub repo
    let repoContents;
    try {
      repoContents = await readGitHubRepo(solution.repository_url);
    } catch (repoError) {
      const message = repoError instanceof Error ? repoError.message : 'Failed to read repository';
      return NextResponse.json({ error: message }, { status: 400 });
    }

    // Build spec summary for the prompt
    const specSummary: Record<string, { name: string; territories: string[]; keyAnswers: string[] }> = {};
    for (const [key, feature] of Object.entries(specs.features)) {
      if (key.startsWith('follow_up_cycle_')) continue;
      const territories = Object.keys(feature.territories || {});
      const keyAnswers: string[] = [];
      for (const [territory, data] of Object.entries(feature.territories || {})) {
        for (const qa of (data.questions || []).slice(0, 2)) {
          keyAnswers.push(`[${territory}] Q: ${qa.q} → A: ${qa.a}`);
        }
      }
      specSummary[key] = {
        name: feature.name,
        territories,
        keyAnswers: keyAnswers.slice(0, 6),
      };
    }

    // Build file contents for prompt
    const fileContentsText = repoContents.files
      .map(f => `### ${f.path}\n\`\`\`\n${f.content}\n\`\`\``)
      .join('\n\n');

    const prompt = `You are analyzing a software project's GitHub repository to compare what was SPECIFIED in an interview against what was actually BUILT in the code.

## Interview Specification

Solution: "${specs.solutionName}"
Template: ${specs.template || 'generic'}
Total questions answered: ${specs.totalQuestions}
Features specified: ${Object.keys(specSummary).length}

### Features and Key Answers:
${JSON.stringify(specSummary, null, 2)}

## Repository Contents

Repository: ${repoContents.owner}/${repoContents.repo}
Branch: ${repoContents.defaultBranch}
Files read: ${repoContents.files.length} of ${repoContents.fileTree.length} total
${repoContents.truncated ? '⚠️ Some files were not read due to size/rate limits.' : ''}

### File Tree:
${repoContents.fileTree.join('\n')}

### File Contents:
${fileContentsText}

## Instructions

Analyze the gap between what was specified and what was built. Be CONSERVATIVE — if a feature might exist in files you didn't see, say "could not verify" rather than "not built."

Return a JSON object with this exact structure:
{
  "summary": "2-3 sentence overall assessment",
  "specifiedNotBuilt": [
    { "featureKey": "...", "featureName": "...", "severity": "critical|major|minor", "details": "what's missing and why it matters" }
  ],
  "builtNotSpecified": [
    { "filePath": "...", "description": "what this does", "suggestedFeature": "which spec feature it might relate to" }
  ],
  "partialImplementations": [
    { "featureKey": "...", "featureName": "...", "implemented": "what exists", "missing": "what's not done yet", "completionEstimate": 0.0 }
  ],
  "clarifyingQuestions": [
    { "featureKey": "...", "question": "question for the team", "reason": "why this matters" }
  ],
  "techStackMatch": {
    "specImplied": ["technologies implied by the spec"],
    "actualFound": ["technologies found in the code"],
    "mismatches": ["any significant discrepancies"]
  }
}

Important:
- severity: "critical" = core functionality missing, "major" = important but not blocking, "minor" = nice-to-have
- completionEstimate: 0.0 to 1.0 (fraction complete)
- Only include entries where you have evidence — empty arrays are fine
- Return ONLY the JSON object, no markdown wrapping`;

    // Call Claude
    const anthropic = new Anthropic();
    const response = await anthropic.messages.create({
      model: 'claude-sonnet-4-20250514',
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

    let report;
    try {
      // Strip markdown code fences if present
      const jsonStr = responseText.replace(/^```(?:json)?\s*\n?/i, '').replace(/\n?```\s*$/i, '').trim();
      report = JSON.parse(jsonStr);
    } catch {
      console.error('Failed to parse analysis response:', responseText.substring(0, 500));
      return NextResponse.json({
        error: 'AI returned invalid JSON. Try again.',
        raw: responseText.substring(0, 500),
      }, { status: 500 });
    }

    // Validate required fields
    if (!report.summary || typeof report.summary !== 'string') {
      return NextResponse.json({
        error: 'AI response missing summary field.',
      }, { status: 500 });
    }

    const parsed = parseGitHubUrl(solution.repository_url);

    // Estimate Claude Code development cost based on actual file contents
    // Categorize files and estimate tokens needed to generate each
    const fileCategories: Record<string, { files: number; lines: number; tokens: number }> = {};
    let totalCodeLines = 0;

    for (const file of repoContents.files) {
      const lines = file.content.split('\n').length;
      totalCodeLines += lines;
      // Rough token estimate: ~0.75 tokens per character for code
      const outputTokens = Math.ceil(file.content.length * 0.75);

      // Categorize by file extension
      const ext = file.path.split('.').pop()?.toLowerCase() || 'other';
      let category = 'Other';
      if (['ts', 'tsx', 'js', 'jsx'].includes(ext)) category = 'TypeScript/JavaScript';
      else if (['css', 'scss', 'less'].includes(ext)) category = 'Styles';
      else if (['json', 'yaml', 'yml', 'toml'].includes(ext)) category = 'Config';
      else if (['md', 'mdx', 'txt'].includes(ext)) category = 'Documentation';
      else if (['sql'].includes(ext)) category = 'Database';
      else if (['py'].includes(ext)) category = 'Python';

      if (!fileCategories[category]) fileCategories[category] = { files: 0, lines: 0, tokens: 0 };
      fileCategories[category].files++;
      fileCategories[category].lines += lines;
      fileCategories[category].tokens += outputTokens;
    }

    // Claude Code development model:
    // - Output tokens = code generated (estimated from file content)
    // - Input tokens = context loading + planning + debugging (3-5x output for code files)
    // - Iteration multiplier = 2.5x (initial write + revisions + debugging)
    // - Model: Opus 4.6 ($15/M input, $75/M output)
    const CONTEXT_MULTIPLIER = 4;    // Input tokens relative to output
    const ITERATION_MULTIPLIER = 2.5; // Rewrites, debugging, testing
    const OPUS_INPUT_PRICE = 15;     // $ per million input tokens (Opus 4.6)
    const OPUS_OUTPUT_PRICE = 75;    // $ per million output tokens (Opus 4.6)

    const breakdown = Object.entries(fileCategories).map(([category, data]) => {
      const estOutput = Math.round(data.tokens * ITERATION_MULTIPLIER);
      const estInput = Math.round(estOutput * CONTEXT_MULTIPLIER);
      const categoryCost = (estInput * OPUS_INPUT_PRICE / 1_000_000) + (estOutput * OPUS_OUTPUT_PRICE / 1_000_000);
      return { category, files: data.files, lines: data.lines, cost: Math.round(categoryCost * 100) / 100 };
    }).sort((a, b) => b.cost - a.cost);

    const totalEstOutput = Object.values(fileCategories).reduce((sum, d) => sum + Math.round(d.tokens * ITERATION_MULTIPLIER), 0);
    const totalEstInput = Math.round(totalEstOutput * CONTEXT_MULTIPLIER);
    const totalEstCost = (totalEstInput * OPUS_INPUT_PRICE / 1_000_000) + (totalEstOutput * OPUS_OUTPUT_PRICE / 1_000_000);

    const devCostEstimate = {
      totalFiles: repoContents.files.length,
      totalLines: totalCodeLines,
      estimatedOutputTokens: totalEstOutput,
      estimatedInputTokens: totalEstInput,
      estimatedCost: Math.round(totalEstCost * 100) / 100,
      breakdown,
      assumptions: `Based on ${repoContents.files.length} files (${totalCodeLines.toLocaleString()} lines). Assumes Opus 4.6 model ($15/$75 per M tokens), ~2.5x iterations per file (write + debug + test), and 4x context loading ratio. Actual cost varies with complexity and developer workflow.`,
    };

    // Build the full analysis object
    const analysis = {
      analyzedAt: new Date().toISOString(),
      repositoryUrl: solution.repository_url,
      repositoryOwner: parsed?.owner || '',
      repositoryName: parsed?.repo || '',
      defaultBranch: repoContents.defaultBranch,
      filesRead: repoContents.files.length,
      tokensUsed: { input: inputTokens, output: outputTokens, cost },
      devCostEstimate,
      report: {
        summary: report.summary,
        specifiedNotBuilt: Array.isArray(report.specifiedNotBuilt) ? report.specifiedNotBuilt : [],
        builtNotSpecified: Array.isArray(report.builtNotSpecified) ? report.builtNotSpecified : [],
        partialImplementations: Array.isArray(report.partialImplementations) ? report.partialImplementations : [],
        clarifyingQuestions: Array.isArray(report.clarifyingQuestions) ? report.clarifyingQuestions : [],
        techStackMatch: report.techStackMatch || { specImplied: [], actualFound: [], mismatches: [] },
      },
    };

    // Save to database
    await saveBuildAnalysis(id, analysis);

    return NextResponse.json({
      success: true,
      analysis,
    });
  } catch (error) {
    console.error('Build analysis failed:', error);
    return NextResponse.json(
      { error: 'Build analysis failed. Check the server logs.' },
      { status: 500 }
    );
  }
}
