// Spec-to-Code Validator
// Compares structured interview spec against actual code in a GitHub repository.
// Uses Claude Sonnet for intelligent comparison — spec is treated as LITERAL truth.

import Anthropic from '@anthropic-ai/sdk';
import type {
  ComplianceStatus,
  ComplianceSeverity,
} from '@/types/database';
import { FUNCTIONAL_TERRITORIES, TERRITORY_DISPLAY_NAMES } from './territory-utils';
import { retryWithBackoff } from './retry-utils';

const anthropic = new Anthropic();

// Model for all validation calls — Sonnet is cheaper and sufficient for comparison
const VALIDATION_MODEL = 'claude-sonnet-4-5-20250514';

// --- Types ---

export interface FileEntry {
  path: string;
  content: string;
}

export interface ComplianceItemResult {
  feature_key: string;
  feature_name: string;
  territory: string | null;
  spec_summary: string;
  code_summary: string | null;
  status: ComplianceStatus;
  severity: ComplianceSeverity | null;
  details: string | null;
}

export interface ValidationResult {
  items: ComplianceItemResult[];
  score: number;
  total_items: number;
  matched_items: number;
  partial_items: number;
  missing_items: number;
  extra_items: number;
  repo_commit_sha: string | null;
}

// Structured spec shape (output of specsToStructuredJSON)
export interface StructuredSpec {
  features: Record<string, {
    name: string;
    questionCount: number;
    territories: Record<string, {
      questions: Array<{ question: string; answer: string }>;
    }>;
  }>;
  solution: {
    name: string;
    template: string;
    brief: string | null;
  };
  buildSections?: {
    roles?: string[];
    roleAccessMatrix?: Record<string, Record<string, string>>;
  } | null;
  [key: string]: unknown;
}

// --- Retry helper ---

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

// --- GitHub repo reading ---

const SOURCE_EXTENSIONS = new Set([
  '.ts', '.tsx', '.js', '.jsx', '.sql', '.json', '.md', '.css', '.prisma',
]);

const SKIP_DIRS = new Set([
  'node_modules', '.next', 'dist', '.git', '.turbo', 'coverage',
  '__pycache__', '.vercel', '.cache',
]);

const MAX_FILES = 100;
const MAX_FILE_SIZE = 50000; // 50KB per file — skip huge generated files

export async function readRepoFiles(repoUrl: string): Promise<{
  files: FileEntry[];
  commitSha: string | null;
}> {
  // Parse owner/repo from URL (handles trailing slashes, .git suffix, etc.)
  const match = repoUrl.replace(/\.git\s*$/, '').replace(/\/+$/, '')
    .match(/github\.com\/([^/]+)\/([^/]+)/);
  if (!match) {
    throw new Error(`Invalid GitHub repo URL: ${repoUrl}`);
  }
  const [, owner, repoName] = match;

  const token = process.env.GITHUB_TOKEN;
  if (!token) {
    throw new Error('GITHUB_TOKEN environment variable is required for repo access');
  }

  const headers: Record<string, string> = {
    Accept: 'application/vnd.github.v3+json',
    Authorization: `Bearer ${token}`,
    'X-GitHub-Api-Version': '2022-11-28',
  };

  // 1. Get default branch
  const repoResp = await fetch(`https://api.github.com/repos/${owner}/${repoName}`, { headers });
  if (!repoResp.ok) {
    const errText = await repoResp.text();
    throw new Error(`GitHub API error (repo info): ${repoResp.status} — ${errText}`);
  }
  const repoData = await repoResp.json();
  const branch = repoData.default_branch || 'main';

  // 2. Get latest commit SHA for this branch
  let commitSha: string | null = null;
  try {
    const refResp = await fetch(
      `https://api.github.com/repos/${owner}/${repoName}/git/ref/heads/${branch}`,
      { headers },
    );
    if (refResp.ok) {
      const refData = await refResp.json();
      commitSha = refData.object?.sha || null;
    }
  } catch {
    // Non-fatal — commit SHA is optional metadata
  }

  // 3. Get full recursive tree
  const treeResp = await fetch(
    `https://api.github.com/repos/${owner}/${repoName}/git/trees/${branch}?recursive=1`,
    { headers },
  );
  if (!treeResp.ok) {
    const errText = await treeResp.text();
    throw new Error(`GitHub API error (tree): ${treeResp.status} — ${errText}`);
  }
  const treeData = await treeResp.json();

  if (!treeData.tree || !Array.isArray(treeData.tree)) {
    throw new Error('GitHub API returned empty or invalid tree');
  }

  // 4. Filter to source files, skip excluded dirs
  const candidateFiles = (treeData.tree as Array<{ type: string; path: string; size?: number }>)
    .filter(f => {
      if (f.type !== 'blob') return false;
      // Check extension
      const ext = '.' + f.path.split('.').pop()?.toLowerCase();
      if (!SOURCE_EXTENSIONS.has(ext)) return false;
      // Skip excluded directories
      const parts = f.path.split('/');
      if (parts.some(p => SKIP_DIRS.has(p))) return false;
      // Skip very large files
      if (f.size && f.size > MAX_FILE_SIZE) return false;
      return true;
    });

  // Prioritize: .ts/.tsx first (most informative for validation), then others
  candidateFiles.sort((a, b) => {
    const aTs = a.path.endsWith('.ts') || a.path.endsWith('.tsx') ? 0 : 1;
    const bTs = b.path.endsWith('.ts') || b.path.endsWith('.tsx') ? 0 : 1;
    return aTs - bTs;
  });

  // 5. Read file contents (respect MAX_FILES limit)
  const filesToRead = candidateFiles.slice(0, MAX_FILES);
  const files: FileEntry[] = [];

  // Batch reads in parallel (groups of 10 to avoid rate limits)
  const BATCH_SIZE = 10;
  for (let i = 0; i < filesToRead.length; i += BATCH_SIZE) {
    const batch = filesToRead.slice(i, i + BATCH_SIZE);
    const results = await Promise.allSettled(
      batch.map(async (file) => {
        const contentResp = await fetch(
          `https://api.github.com/repos/${owner}/${repoName}/contents/${encodeURIComponent(file.path)}?ref=${branch}`,
          { headers },
        );
        if (!contentResp.ok) return null;
        const contentData = await contentResp.json();
        if (!contentData.content) return null;
        const content = Buffer.from(contentData.content, 'base64').toString('utf-8');
        return { path: file.path, content };
      }),
    );

    for (const result of results) {
      if (result.status === 'fulfilled' && result.value) {
        files.push(result.value);
      }
    }
  }

  return { files, commitSha };
}

// --- Core validation ---

/**
 * For a given feature + territory, select the most relevant code files.
 * Heuristic: match feature name/key words against file paths + content snippets.
 */
function selectRelevantFiles(
  featureKey: string,
  featureName: string,
  territory: string,
  allFiles: FileEntry[],
): FileEntry[] {
  // Build search terms from feature key + name
  const searchTerms = [
    featureKey,
    ...featureKey.split('_'),
    ...featureName.toLowerCase().split(/\s+/),
  ].filter(t => t.length > 2);

  // Score each file by relevance
  const scored = allFiles.map(file => {
    const pathLower = file.path.toLowerCase();
    const contentLower = file.content.toLowerCase().slice(0, 2000); // Only scan first 2KB

    let score = 0;
    for (const term of searchTerms) {
      if (pathLower.includes(term)) score += 3; // Path matches are strong signals
      if (contentLower.includes(term)) score += 1;
    }

    // Boost API routes and page files
    if (pathLower.includes('/api/')) score += 1;
    if (pathLower.includes('/app/') && (pathLower.endsWith('page.tsx') || pathLower.endsWith('page.ts'))) score += 1;

    // Boost files relevant to specific territories
    if (territory === 'who_can_do_what' && (pathLower.includes('auth') || pathLower.includes('middleware') || pathLower.includes('permission'))) score += 2;
    if (territory === 'connections' && (pathLower.includes('service') || pathLower.includes('integration') || pathLower.includes('api'))) score += 2;
    if (territory === 'what_they_see' && (pathLower.includes('component') || pathLower.includes('page'))) score += 2;

    return { file, score };
  });

  // Return top matches (at least 5, up to 15 if relevant)
  const sorted = scored.filter(s => s.score > 0).sort((a, b) => b.score - a.score);
  const topFiles = sorted.slice(0, 15).map(s => s.file);

  // If we found very few matches, also include some general files (layout, config, etc.)
  if (topFiles.length < 3) {
    const generalFiles = allFiles.filter(f =>
      f.path.includes('layout') ||
      f.path.includes('config') ||
      f.path.includes('middleware') ||
      f.path.endsWith('package.json'),
    ).slice(0, 3);
    for (const gf of generalFiles) {
      if (!topFiles.find(tf => tf.path === gf.path)) {
        topFiles.push(gf);
      }
    }
  }

  return topFiles;
}

/**
 * Build a compact summary of the codebase structure for Claude context.
 */
function buildCodebaseSummary(files: FileEntry[]): string {
  const tree = files.map(f => f.path).join('\n');
  return `FILE TREE (${files.length} files):\n${tree}`;
}

/**
 * Validate a single feature's territory against the codebase.
 * Returns a ComplianceItemResult for this feature+territory pair.
 */
async function validateFeatureTerritory(
  featureKey: string,
  featureName: string,
  territory: string,
  specQA: Array<{ question: string; answer: string }>,
  relevantFiles: FileEntry[],
  codebaseSummary: string,
): Promise<ComplianceItemResult> {
  // Build the spec summary from Q&A
  const specSummary = specQA
    .map(qa => `Q: ${qa.question}\nA: ${qa.answer}`)
    .join('\n\n');

  // Build relevant code context (truncate very long files)
  const codeContext = relevantFiles
    .map(f => {
      const truncated = f.content.length > 3000
        ? f.content.slice(0, 3000) + '\n... [truncated]'
        : f.content;
      return `--- ${f.path} ---\n${truncated}`;
    })
    .join('\n\n');

  const territoryLabel = TERRITORY_DISPLAY_NAMES[territory] || territory;

  const response = await retryWithBackoff(() =>
    anthropic.messages.create({
      model: VALIDATION_MODEL,
      max_tokens: 1024,
      system: `You are a strict spec-to-code compliance validator. You compare what the CLIENT SPECIFIED in their interview answers against what EXISTS in the codebase. The spec is LITERAL — if the client said "phone OTP login" and the code implements "email+password login", that is a MISSING item, not a match. You never assume partial credit for approximate solutions.

Your job: classify the implementation status of a specific feature territory.

Rules:
- "match" = the code fully implements what the spec describes
- "partial" = the code implements some but not all of what the spec describes
- "missing" = the code does not implement what the spec describes at all
- Severity: "critical" for core functionality gaps, "major" for significant features, "minor" for nice-to-haves

Respond ONLY with valid JSON. No markdown, no explanation outside JSON.`,
      messages: [
        {
          role: 'user',
          content: `FEATURE: "${featureName}" (key: ${featureKey})
TERRITORY: ${territoryLabel} (${territory})

SPEC (what the client asked for):
${specSummary}

CODEBASE STRUCTURE:
${codebaseSummary}

RELEVANT CODE:
${codeContext || '[No matching code files found]'}

Classify this feature territory. Respond with JSON:
{
  "status": "match" | "partial" | "missing",
  "severity": "critical" | "major" | "minor" | null,
  "code_summary": "Brief description of what the code actually does for this (null if missing)",
  "details": "Explanation of any gaps between spec and code"
}`,
        },
      ],
    }),
  );

  // Parse AI response
  const textContent = response.content.find(c => c.type === 'text');
  const rawText = textContent?.text || '{}';

  let parsed: {
    status: string;
    severity: string | null;
    code_summary: string | null;
    details: string | null;
  };

  try {
    // Strip markdown code fences if present
    const cleaned = rawText.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
    parsed = JSON.parse(cleaned);
  } catch {
    // Fallback: couldn't parse AI response — treat as missing
    parsed = {
      status: 'missing',
      severity: 'major',
      code_summary: null,
      details: `Validation AI returned unparseable response: ${rawText.slice(0, 200)}`,
    };
  }

  // Validate status value
  const validStatuses: ComplianceStatus[] = ['match', 'partial', 'missing'];
  const status: ComplianceStatus = validStatuses.includes(parsed.status as ComplianceStatus)
    ? (parsed.status as ComplianceStatus)
    : 'missing';

  const validSeverities: ComplianceSeverity[] = ['critical', 'major', 'minor'];
  const severity: ComplianceSeverity | null =
    status === 'match'
      ? null
      : validSeverities.includes(parsed.severity as ComplianceSeverity)
        ? (parsed.severity as ComplianceSeverity)
        : 'major';

  return {
    feature_key: featureKey,
    feature_name: featureName,
    territory,
    spec_summary: specSummary.slice(0, 2000), // Truncate for DB storage
    code_summary: parsed.code_summary?.slice(0, 1000) || null,
    status,
    severity,
    details: parsed.details?.slice(0, 2000) || null,
  };
}

// --- Role implementation check ---

export async function checkRoleImplementation(
  spec: StructuredSpec,
  files: FileEntry[],
): Promise<ComplianceItemResult[]> {
  // Extract roles from spec
  const roles = spec.buildSections?.roles || [];
  if (roles.length === 0) {
    // Try to extract roles from Q&A about who_can_do_what territory
    const allQA: string[] = [];
    for (const feature of Object.values(spec.features)) {
      const permTerritory = feature.territories['who_can_do_what'];
      if (permTerritory?.questions) {
        for (const qa of permTerritory.questions) {
          allQA.push(`Q: ${qa.question}\nA: ${qa.answer}`);
        }
      }
    }
    if (allQA.length === 0) return []; // No role info in spec
  }

  // Find auth-related code files
  const authFiles = files.filter(f => {
    const p = f.path.toLowerCase();
    return p.includes('auth') || p.includes('middleware') || p.includes('permission')
      || p.includes('role') || p.includes('guard') || p.includes('policy')
      || p.includes('session') || p.includes('login') || p.includes('signup');
  });

  if (authFiles.length === 0 && roles.length > 0) {
    // No auth code found at all
    return [{
      feature_key: '_roles',
      feature_name: 'Role-Based Access Control',
      territory: 'who_can_do_what',
      spec_summary: `Spec defines ${roles.length} roles: ${roles.join(', ')}`,
      code_summary: null,
      status: 'missing',
      severity: 'critical',
      details: 'No authentication or role management code found in the codebase.',
    }];
  }

  // Ask Claude to verify role implementation
  const roleAccessMatrix = spec.buildSections?.roleAccessMatrix
    ? JSON.stringify(spec.buildSections.roleAccessMatrix, null, 2)
    : 'Not specified';

  const authCodeContext = authFiles.slice(0, 10).map(f => {
    const truncated = f.content.length > 3000
      ? f.content.slice(0, 3000) + '\n... [truncated]'
      : f.content;
    return `--- ${f.path} ---\n${truncated}`;
  }).join('\n\n');

  const response = await retryWithBackoff(() =>
    anthropic.messages.create({
      model: VALIDATION_MODEL,
      max_tokens: 2048,
      system: `You are a strict spec-to-code compliance validator focusing on role-based access control.
Compare the roles the client specified against what the code actually implements.
The spec is LITERAL — if the client said "admin, teacher, student" roles, the code must have auth for all three.

Respond ONLY with valid JSON array. No markdown, no explanation outside JSON.`,
      messages: [
        {
          role: 'user',
          content: `ROLES FROM SPEC: ${JSON.stringify(roles)}

ROLE ACCESS MATRIX FROM SPEC:
${roleAccessMatrix}

AUTH/ROLE CODE:
${authCodeContext || '[No auth code found]'}

For EACH role in the spec, classify whether the code implements it. Respond with a JSON array:
[
  {
    "role": "role_name",
    "status": "match" | "partial" | "missing",
    "severity": "critical" | "major" | "minor",
    "code_summary": "What the code implements for this role",
    "details": "What's missing or different"
  }
]`,
        },
      ],
    }),
  );

  const textContent = response.content.find(c => c.type === 'text');
  const rawText = textContent?.text || '[]';

  let parsed: Array<{
    role: string;
    status: string;
    severity: string;
    code_summary: string | null;
    details: string | null;
  }>;

  try {
    const cleaned = rawText.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
    parsed = JSON.parse(cleaned);
    if (!Array.isArray(parsed)) parsed = [];
  } catch {
    parsed = [];
  }

  return parsed.map(item => ({
    feature_key: '_roles',
    feature_name: `Role: ${item.role}`,
    territory: 'who_can_do_what',
    spec_summary: `Role "${item.role}" defined in spec with access permissions`,
    code_summary: item.code_summary?.slice(0, 1000) || null,
    status: (['match', 'partial', 'missing'].includes(item.status) ? item.status : 'missing') as ComplianceStatus,
    severity: (['critical', 'major', 'minor'].includes(item.severity) ? item.severity : 'major') as ComplianceSeverity,
    details: item.details?.slice(0, 2000) || null,
  }));
}

// --- Integration check ---

/**
 * Detect integrations from spec text (mirrors the pattern from admin/page.tsx detectIntegrations).
 * Simplified version that returns service names and categories.
 */
function detectIntegrationsFromSpec(spec: StructuredSpec): Array<{ service: string; category: string }> {
  // Gather all text from spec
  let allText = (spec.solution.brief || '') + ' ';
  for (const feature of Object.values(spec.features)) {
    for (const territory of Object.values(feature.territories)) {
      if (territory.questions) {
        for (const qa of territory.questions) {
          allText += (qa.question || '') + ' ' + (qa.answer || '') + ' ';
        }
      }
    }
  }

  const textLower = allText.toLowerCase();
  const detected: Array<{ service: string; category: string }> = [];
  const seen = new Set<string>();

  // Integration patterns — same services as admin/page.tsx INTEGRATION_PATTERNS
  const patterns: Array<{ pattern: RegExp; service: string; category: string }> = [
    { pattern: /razorpay/i, service: 'Razorpay', category: 'Payments' },
    { pattern: /stripe/i, service: 'Stripe', category: 'Payments' },
    { pattern: /\bupi\b/i, service: 'UPI Payments', category: 'Payments' },
    { pattern: /msg91/i, service: 'MSG91', category: 'SMS/OTP' },
    { pattern: /twilio/i, service: 'Twilio', category: 'SMS/OTP' },
    { pattern: /whatsapp/i, service: 'WhatsApp Business API', category: 'Messaging' },
    { pattern: /aadhaar|uidai/i, service: 'Aadhaar/UIDAI', category: 'Identity' },
    { pattern: /face.?match|facial.?recognition/i, service: 'Face Match', category: 'Biometrics' },
    { pattern: /geofenc/i, service: 'Geofencing', category: 'Location' },
    { pattern: /google.?maps/i, service: 'Google Maps', category: 'Location' },
    { pattern: /sendgrid/i, service: 'SendGrid', category: 'Email' },
    { pattern: /resend/i, service: 'Resend', category: 'Email' },
    { pattern: /cloudinary/i, service: 'Cloudinary', category: 'Media' },
    { pattern: /\bs3\b|aws.?s3/i, service: 'AWS S3', category: 'Storage' },
    { pattern: /firebase/i, service: 'Firebase', category: 'Backend' },
    { pattern: /google.?auth|google.?login|google.?oauth/i, service: 'Google OAuth', category: 'Auth' },
    // Generic capability patterns (not specific services)
    { pattern: /\botp\b|phone.?verif|sms.?verif/i, service: 'SMS/OTP Provider', category: 'SMS/OTP' },
    { pattern: /\bpayment\b|checkout|billing/i, service: 'Payment Gateway', category: 'Payments' },
    { pattern: /push.?notif/i, service: 'Push Notifications', category: 'Notifications' },
  ];

  for (const pat of patterns) {
    if (pat.pattern.test(textLower) && !seen.has(pat.service)) {
      seen.add(pat.service);
      detected.push({ service: pat.service, category: pat.category });
    }
  }

  return detected;
}

export async function checkIntegrations(
  spec: StructuredSpec,
  files: FileEntry[],
): Promise<ComplianceItemResult[]> {
  const specIntegrations = detectIntegrationsFromSpec(spec);
  if (specIntegrations.length === 0) return [];

  // Search codebase for evidence of each integration
  const results: ComplianceItemResult[] = [];

  for (const integration of specIntegrations) {
    const serviceLower = integration.service.toLowerCase();
    const serviceTerms = serviceLower.split(/[\s/]+/).filter(t => t.length > 2);

    // Find files that reference this integration
    const matchingFiles = files.filter(f => {
      const content = f.content.toLowerCase();
      const path = f.path.toLowerCase();
      return serviceTerms.some(term => content.includes(term) || path.includes(term));
    });

    if (matchingFiles.length === 0) {
      results.push({
        feature_key: '_integrations',
        feature_name: `Integration: ${integration.service}`,
        territory: 'connections',
        spec_summary: `Spec requires ${integration.service} (${integration.category})`,
        code_summary: null,
        status: 'missing',
        severity: integration.category === 'Payments' ? 'critical' : 'major',
        details: `No code referencing ${integration.service} found in the codebase.`,
      });
    } else {
      // Found some references — let Claude decide if it's properly implemented
      const codeSnippets = matchingFiles.slice(0, 5).map(f => {
        const truncated = f.content.length > 2000
          ? f.content.slice(0, 2000) + '\n... [truncated]'
          : f.content;
        return `--- ${f.path} ---\n${truncated}`;
      }).join('\n\n');

      const response = await retryWithBackoff(() =>
        anthropic.messages.create({
          model: VALIDATION_MODEL,
          max_tokens: 512,
          system: `You validate whether a third-party integration is properly implemented in code. Respond ONLY with valid JSON.`,
          messages: [
            {
              role: 'user',
              content: `INTEGRATION: ${integration.service} (${integration.category})

CODE THAT REFERENCES IT:
${codeSnippets}

Is this integration properly implemented (service file, error handling, env vars)?
Respond with JSON:
{
  "status": "match" | "partial" | "missing",
  "severity": "critical" | "major" | "minor",
  "code_summary": "What's implemented",
  "details": "What's missing or incomplete"
}`,
            },
          ],
        }),
      );

      const textContent = response.content.find(c => c.type === 'text');
      const rawText = textContent?.text || '{}';

      let parsed: { status: string; severity: string; code_summary: string | null; details: string | null };
      try {
        const cleaned = rawText.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
        parsed = JSON.parse(cleaned);
      } catch {
        parsed = { status: 'partial', severity: 'major', code_summary: `Found in ${matchingFiles.length} files`, details: 'Could not validate completeness' };
      }

      results.push({
        feature_key: '_integrations',
        feature_name: `Integration: ${integration.service}`,
        territory: 'connections',
        spec_summary: `Spec requires ${integration.service} (${integration.category})`,
        code_summary: parsed.code_summary?.slice(0, 1000) || null,
        status: (['match', 'partial', 'missing'].includes(parsed.status) ? parsed.status : 'partial') as ComplianceStatus,
        severity: (['critical', 'major', 'minor'].includes(parsed.severity) ? parsed.severity : 'major') as ComplianceSeverity,
        details: parsed.details?.slice(0, 2000) || null,
      });
    }
  }

  return results;
}

// --- Extra features detection ---

/**
 * Check for code features that exist in the repo but NOT in the spec.
 * These are "extra" items — not necessarily bad, but worth flagging.
 */
async function checkExtraFeatures(
  spec: StructuredSpec,
  files: FileEntry[],
): Promise<ComplianceItemResult[]> {
  // Get list of spec feature names for comparison
  const specFeatureNames = Object.values(spec.features).map(f => f.name.toLowerCase());
  const specText = JSON.stringify(spec).toLowerCase();

  // Look for page routes and API routes that don't map to spec features
  const routeFiles = files.filter(f =>
    (f.path.includes('/app/') && (f.path.endsWith('page.tsx') || f.path.endsWith('page.ts'))) ||
    (f.path.includes('/api/') && f.path.endsWith('route.ts')),
  );

  if (routeFiles.length === 0) return [];

  const routeList = routeFiles.map(f => f.path).join('\n');
  const specFeatureList = specFeatureNames.map((n, i) => (i + 1) + '. ' + n).join('\n');

  const response = await retryWithBackoff(() =>
    anthropic.messages.create({
      model: VALIDATION_MODEL,
      max_tokens: 1024,
      system: 'You identify code features that exist in a codebase but are NOT specified in the requirements. Respond ONLY with valid JSON array. If all routes map to spec features, return an empty array [].',
      messages: [
        {
          role: 'user',
          content: 'SPEC FEATURES:\n' + specFeatureList + '\n\nROUTES IN CODEBASE:\n' + routeList + '\n\nWhich routes represent features NOT in the spec? Only flag genuine feature additions, not infrastructure routes (health, auth, etc).\nRespond with JSON array:\n[\n  {\n    "path": "the file path",\n    "description": "What this feature appears to do",\n    "suggested_feature": "What spec feature it might relate to, or \'New feature\'"\n  }\n]',
        },
      ],
    }),
  );

  const textContent = response.content.find(c => c.type === 'text');
  const rawText = textContent?.text || '[]';

  let parsed: Array<{ path: string; description: string; suggested_feature: string }>;
  try {
    const cleaned = rawText.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
    parsed = JSON.parse(cleaned);
    if (!Array.isArray(parsed)) parsed = [];
  } catch {
    parsed = [];
  }

  return parsed.map(item => ({
    feature_key: '_extra',
    feature_name: `Extra: ${item.suggested_feature || item.path}`,
    territory: null,
    spec_summary: `Not specified in client interview`,
    code_summary: item.description?.slice(0, 1000) || null,
    status: 'extra' as ComplianceStatus,
    severity: null,
    details: `Found at ${item.path}. ${item.description || ''}`.slice(0, 2000),
  }));
}

// --- Main validation orchestrator ---

export async function validateSpecAgainstCode(
  structuredSpec: StructuredSpec,
  repoUrl: string,
): Promise<ValidationResult> {
  // 1. Read the repo
  const { files, commitSha } = await readRepoFiles(repoUrl);

  if (files.length === 0) {
    throw new Error('No source files found in repository. Is the repo empty or private?');
  }

  const codebaseSummary = buildCodebaseSummary(files);
  const allItems: ComplianceItemResult[] = [];

  // 2. For each feature, validate each territory that has Q&A
  const features = structuredSpec.features;
  const featureEntries = Object.entries(features)
    .filter(([key]) => !key.startsWith('follow_up_cycle_')); // Skip synthetic features

  for (const [featureKey, feature] of featureEntries) {
    const territories = feature.territories;

    for (const [territory, data] of Object.entries(territories)) {
      if (!data.questions || data.questions.length === 0) continue;

      // Only validate functional territories (skip tech_decisions at feature level)
      if (!FUNCTIONAL_TERRITORIES.includes(territory as typeof FUNCTIONAL_TERRITORIES[number])) continue;

      // Select relevant code files for this feature+territory
      const relevantFiles = selectRelevantFiles(featureKey, feature.name, territory, files);

      // Validate this feature+territory
      const item = await validateFeatureTerritory(
        featureKey,
        feature.name,
        territory,
        data.questions,
        relevantFiles,
        codebaseSummary,
      );

      allItems.push(item);
    }
  }

  // 3. Check role implementation
  const roleItems = await checkRoleImplementation(structuredSpec, files);
  allItems.push(...roleItems);

  // 4. Check integrations
  const integrationItems = await checkIntegrations(structuredSpec, files);
  allItems.push(...integrationItems);

  // 5. Check for extra features
  const extraItems = await checkExtraFeatures(structuredSpec, files);
  allItems.push(...extraItems);

  // 6. Calculate score
  const matched = allItems.filter(i => i.status === 'match').length;
  const partial = allItems.filter(i => i.status === 'partial').length;
  const missing = allItems.filter(i => i.status === 'missing').length;
  const extra = allItems.filter(i => i.status === 'extra').length;
  const scorable = matched + partial + missing; // Extras don't count against score
  const score = scorable > 0
    ? Math.round(((matched + partial * 0.5) / scorable) * 10000) / 100
    : 0;

  return {
    items: allItems,
    score,
    total_items: allItems.length,
    matched_items: matched,
    partial_items: partial,
    missing_items: missing,
    extra_items: extra,
    repo_commit_sha: commitSha,
  };
}
