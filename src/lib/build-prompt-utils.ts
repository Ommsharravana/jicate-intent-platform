// Build prompt utilities — domain detection, prompt fragments
// Extracted from admin/page.tsx to keep build-prompt-related intelligence modular

export type ProjectDomain =
  | 'healthcare'
  | 'marketplace'
  | 'social'
  | 'logistics'
  | 'education'
  | 'fintech'
  | 'general';

interface DomainDetection {
  domain: ProjectDomain;
  confidence: 'high' | 'medium';
  matchedKeywords: string[];
}

const DOMAIN_KEYWORDS: Record<Exclude<ProjectDomain, 'general'>, string[]> = {
  healthcare: [
    'patient', 'doctor', 'hospital', 'clinic', 'medical', 'health',
    'appointment', 'prescription', 'diagnosis', 'emr', 'ehr',
    'hipaa', 'disha', 'phi', 'telemedicine', 'pharmacy', 'lab report',
    'vitals', 'blood test', 'insurance claim', 'discharge summary',
    'dental', 'nursing', 'physiotherapy', 'radiology', 'opd', 'ipd',
  ],
  marketplace: [
    'marketplace', 'seller', 'buyer', 'vendor', 'listing', 'product catalog',
    'cart', 'checkout', 'escrow', 'commission', 'review', 'rating',
    'storefront', 'order tracking', 'refund', 'dispute', 'inventory',
    'ecommerce', 'e-commerce', 'shop', 'store',
  ],
  social: [
    'social', 'feed', 'post', 'comment', 'like', 'follow', 'profile',
    'content moderation', 'report abuse', 'block', 'mute', 'notification',
    'messaging', 'community', 'group', 'user-generated content',
    'influencer', 'share', 'timeline', 'story',
  ],
  logistics: [
    'logistics', 'delivery', 'shipment', 'tracking', 'dispatch',
    'warehouse', 'fleet', 'driver', 'route', 'pickup', 'drop-off',
    'consignment', 'freight', 'supply chain', 'last mile',
    'indent', 'procurement', 'purchase order', 'stock', 'godown',
  ],
  education: [
    'student', 'teacher', 'course', 'enrollment', 'grade', 'attendance',
    'lms', 'classroom', 'assignment', 'exam', 'syllabus', 'parent portal',
    'transcript', 'academic', 'semester', 'timetable', 'faculty',
    'college', 'university', 'school', 'institute', 'learning',
  ],
  fintech: [
    'payment', 'transaction', 'wallet', 'kyc', 'bank', 'loan',
    'interest', 'emi', 'ledger', 'reconciliation', 'compliance',
    'fraud detection', 'credit score', 'investment', 'portfolio',
    'upi', 'neft', 'rtgs', 'mutual fund', 'insurance', 'fintech',
  ],
};

const DOMAIN_PROMPT_FRAGMENTS: Record<Exclude<ProjectDomain, 'general'>, string> = {
  healthcare: `## DOMAIN: Healthcare

CRITICAL patterns for this domain:
- **Compliance**: Implement HIPAA/DISHA compliance — PHI data encrypted at rest and in transit, access logged
- **Audit Trail**: Every read/write of patient data logged (who, when, what, from where)
- **Consent Management**: Patient consent flow before sharing data — explicit opt-in, revocable
- **Appointment Scheduling**: Calendar with provider availability, time slots, buffer time, cancellation policy
- **Role Separation**: Strict doctor/nurse/admin/patient data boundaries — row-level security per role
- **Emergency Override**: Break-glass access pattern for emergencies with post-hoc audit
`,

  marketplace: `## DOMAIN: Marketplace

CRITICAL patterns for this domain:
- **Escrow Flow**: Hold buyer payment until delivery confirmed — release on acceptance or after dispute window
- **Dispute Resolution**: Buyer/seller dispute workflow with evidence upload, admin arbitration, refund rules
- **Seller Verification**: KYC/identity verification flow before sellers can list — document upload + review
- **Commission Calculation**: Platform fee deducted from seller payout — configurable per category, tiered pricing
- **Product Listing**: Structured catalog with categories, attributes, images, variants (size/color), inventory tracking
- **Trust & Safety**: Review authenticity, fake listing detection, seller rating decay on disputes
`,

  social: `## DOMAIN: Social Platform

CRITICAL patterns for this domain:
- **Content Moderation**: Automated + manual moderation pipeline — flag, queue, review, action (remove/warn/ban)
- **Reporting System**: User-to-user reports with categories, evidence, admin review queue
- **Block/Mute**: Per-user block (hide completely) and mute (hide from feed) with instant effect
- **Feed Algorithm**: Chronological + engagement-weighted feed — pagination via cursor, not offset
- **User-Generated Content**: Media upload pipeline — resize, compress, CDN, content hash for dedup
- **Rate Limiting**: Post/comment rate limits to prevent spam — exponential backoff on violations
`,

  logistics: `## DOMAIN: Logistics

CRITICAL patterns for this domain:
- **Real-Time Tracking**: GPS-based tracking with configurable update interval — map view + status timeline
- **Dispatch Engine**: Order-to-driver/vehicle matching — proximity, capacity, priority, manual override
- **Inventory Management**: Stock in/out with barcode/QR, bin locations, low-stock alerts, cycle counting
- **Delivery Status**: State machine: pending → assigned → picked_up → in_transit → delivered/failed → returned
- **Proof of Delivery**: Photo capture, signature pad, OTP verification at delivery point
- **Indent/Procurement**: Request → approval → PO → dispatch → receipt → reconciliation workflow
`,

  education: `## DOMAIN: Education

CRITICAL patterns for this domain:
- **LMS Core**: Course → Module → Lesson → Assessment hierarchy — progress tracking per student
- **Grading System**: Configurable grading scale (percentage, GPA, letter) — weighted components, grade book
- **Attendance**: Session-based attendance with late/absent/excused — parent notification on absence
- **Parent Portal**: Read-only view of child's grades, attendance, assignments — notification preferences
- **Academic Calendar**: Semester/term structure — exam schedules, holidays, academic events, timetable conflicts
- **Timetable**: Class-teacher-room-time slot matrix — conflict detection, substitution management
`,

  fintech: `## DOMAIN: Fintech

CRITICAL patterns for this domain:
- **KYC Flow**: Identity verification pipeline — document upload, liveness check, PAN/Aadhaar validation, manual review
- **Transaction Reconciliation**: Double-entry ledger — every debit has a credit, end-of-day reconciliation, discrepancy alerts
- **Regulatory Reporting**: Automated report generation for RBI/SEBI compliance — audit-ready data export
- **Fraud Detection**: Rule-based + anomaly detection — velocity checks, amount thresholds, device fingerprinting
- **Idempotency**: All payment operations must be idempotent — unique transaction IDs, retry-safe APIs
- **Data Retention**: Financial records retention per regulatory requirements — archival policy, encrypted backups
`,
};

export function detectProjectDomain(specsJson: string, brief: string): DomainDetection {
  const searchText = (brief + ' ' + specsJson).toLowerCase();

  const scores: Array<{ domain: Exclude<ProjectDomain, 'general'>; count: number; matched: string[] }> = [];

  for (const [domain, keywords] of Object.entries(DOMAIN_KEYWORDS) as Array<[Exclude<ProjectDomain, 'general'>, string[]]>) {
    const matched: string[] = [];
    for (const keyword of keywords) {
      if (searchText.includes(keyword.toLowerCase())) {
        matched.push(keyword);
      }
    }
    if (matched.length > 0) {
      scores.push({ domain, count: matched.length, matched });
    }
  }

  scores.sort((a, b) => b.count - a.count);

  if (scores.length === 0) {
    return { domain: 'general', confidence: 'medium', matchedKeywords: [] };
  }

  const top = scores[0];
  const confidence = top.count >= 3 && (!scores[1] || top.count >= scores[1].count * 2)
    ? 'high' : 'medium';

  return {
    domain: top.domain,
    confidence,
    matchedKeywords: top.matched,
  };
}

export function getDomainPromptFragment(domain: ProjectDomain): string {
  if (domain === 'general') return '';
  return DOMAIN_PROMPT_FRAGMENTS[domain] || '';
}

// --- Operational Defaults (vibe-check compliance in every build prompt) ---

interface OperationalNeed {
  id: string;
  category: 'observability' | 'boundaries' | 'data' | 'quality';
  title: string;
  instruction: string;
}

const STATIC_OPERATIONAL_DEFAULTS: OperationalNeed[] = [
  {
    id: 'O1', category: 'observability', title: 'Health endpoint',
    instruction: 'Create `GET /api/health` returning `{ status: "ok", version: pkg.version, timestamp: new Date().toISOString() }`. No auth required.',
  },
  {
    id: 'O5', category: 'observability', title: 'Error boundaries',
    instruction: 'Add `error.tsx` at root layout and each route group. Show user-friendly fallback UI. Log errors to console in dev, to monitoring service in prod.',
  },
  {
    id: 'B1', category: 'boundaries', title: 'No hardcoded secrets',
    instruction: 'ALL secrets via `process.env`. Zero string literals for API keys, DB URLs, or tokens.',
  },
  {
    id: 'B2', category: 'boundaries', title: 'No secrets in client code',
    instruction: 'Only `NEXT_PUBLIC_*` vars accessible client-side. Server secrets (`SERVICE_ROLE_KEY`, API secrets) imported ONLY in server components, API routes, or server actions.',
  },
  {
    id: 'B3', category: 'boundaries', title: 'Service layer pattern',
    instruction: 'Components NEVER call `fetch()` to external APIs or database client directly. Create service files in `lib/services/`. Components call hooks or service functions.',
  },
  {
    id: 'B8', category: 'boundaries', title: 'Pattern consistency',
    instruction: 'Pick ONE approach per concern and use it everywhere: one data-fetching pattern, one form library, one error handling style, one state management approach.',
  },
  {
    id: 'E2', category: 'quality', title: 'Environment documentation',
    instruction: 'Create `.env.example` listing every required variable with placeholder values (no real secrets). Document purpose of each var in comments.',
  },
  {
    id: 'D2', category: 'data', title: 'Explicit column selection',
    instruction: 'Always specify columns in database queries: `.select(\'id, name, email, created_at\')` not `.select(\'*\')`. Reduces payload, prevents accidental PII exposure.',
  },
  {
    id: 'D3', category: 'data', title: 'Timezone handling',
    instruction: 'Store ALL timestamps as UTC in database (`timestamptz` columns). Convert to user\'s local timezone only at display time. Never use `new Date().toString()` for storage.',
  },
  {
    id: 'D5', category: 'data', title: 'Input validation',
    instruction: 'Validate ALL API route inputs with Zod schemas. Create shared schemas in `lib/schemas/`. Reuse between frontend forms and API validation. Return typed validation errors.',
  },
  {
    id: 'C2', category: 'quality', title: 'Component size limit',
    instruction: 'No component file exceeds 200 lines. Extract sub-components. Separate data-fetching logic (hooks) from presentation (components).',
  },
  {
    id: 'C3', category: 'quality', title: 'README',
    instruction: 'Generate README.md with: project description, tech stack, setup instructions (clone, install, env vars, run), folder structure overview, API endpoint summary.',
  },
  {
    id: 'A1', category: 'quality', title: 'Architecture layers',
    instruction: 'Consistent layer pattern throughout: Component/Page → Hook → API Route → Service → Database. No layer skipping.',
  },
  {
    id: 'A3', category: 'quality', title: 'API completeness',
    instruction: 'Every database table with user-facing data must have API routes for at least READ operations. No orphan tables without API access.',
  },
  {
    id: 'A4', category: 'quality', title: 'B2A API auth',
    instruction: 'Add API key authentication middleware alongside session auth. Every API route must accept BOTH browser sessions (cookies) AND API keys (Bearer token). Store keys in database with scoping and rate limits. Provide key management in admin panel. This enables mobile apps, AI agents, and external integrations to access all features.',
  },
];

interface ConditionalOpsCheck {
  need: OperationalNeed;
  detect: (allText: string, domain: ProjectDomain, integrationCount: number, featureCount: number) => boolean;
}

const CONDITIONAL_OPS_CHECKS: ConditionalOpsCheck[] = [
  {
    need: {
      id: 'O2', category: 'observability', title: 'Analytics',
      instruction: 'Add Vercel Analytics (`@vercel/analytics`) or PostHog for user behavior tracking. Track key user actions (signup, purchase, feature usage).',
    },
    detect: (text) => /analytics|dashboard.*metric|user.?behav|tracking.*user/i.test(text),
  },
  {
    need: {
      id: 'O3', category: 'observability', title: 'Error monitoring',
      instruction: 'Install Sentry (`@sentry/nextjs`). Initialize in `sentry.client.config.ts` and `sentry.server.config.ts`. Capture unhandled exceptions and rejected promises.',
    },
    detect: (text, _domain, integrationCount, featureCount) =>
      featureCount > 3 || integrationCount >= 2 || /auth|login|payment|checkout/i.test(text),
  },
  {
    need: {
      id: 'O4', category: 'observability', title: 'Structured logging',
      instruction: 'Use `pino` with JSON output for server-side logging. Create logger in `lib/logger.ts`. Log: API requests, auth events, payment events, errors. Never log secrets or PII.',
    },
    detect: (_text, domain) =>
      domain === 'healthcare' || domain === 'fintech',
  },
  {
    need: {
      id: 'B5', category: 'boundaries', title: 'Centralized config',
      instruction: 'Create `lib/config.ts` that reads all env vars with validation. Import config object instead of `process.env` throughout codebase. Enables key rotation without code changes.',
    },
    detect: (_text, _domain, integrationCount) => integrationCount >= 3,
  },
  {
    need: {
      id: 'B6', category: 'boundaries', title: 'Row-Level Security',
      instruction: 'Enable RLS on EVERY user-facing Supabase table. Write policies for SELECT, INSERT, UPDATE, DELETE per role. Test policies with different role JWTs.',
    },
    detect: (text) => /supabase/i.test(text),
  },
  {
    need: {
      id: 'C1', category: 'quality', title: 'Rate limiting',
      instruction: 'Add rate limiting on auth endpoints (5 req/min), payment endpoints (10/min), and public API routes. Use `@upstash/ratelimit` or in-memory token bucket. Return 429 with Retry-After header.',
    },
    detect: (text) => /auth|login|sign.?up|payment|checkout|public.?api/i.test(text),
  },
  {
    need: {
      id: 'C4', category: 'quality', title: 'Feature flags',
      instruction: 'Create `lib/feature-flags.ts` with `isEnabled(flagName)` backed by env vars or database table. Wrap experimental features with flag checks.',
    },
    detect: (text, _domain, _ic, featureCount) =>
      featureCount > 5 || /beta|rollout|a.?b.?test|phased|gradual/i.test(text),
  },
  {
    need: {
      id: 'A4', category: 'quality', title: 'External API auth',
      instruction: 'Add API key authentication middleware for external consumers. Store keys in database with rate limits and scoping. Provide key management in admin panel.',
    },
    detect: (text) => /external.?api|webhook|third.?party.?access|api.?key|api.?consumer|public.?endpoint/i.test(text),
  },
];

export function detectOperationalNeeds(
  specsJson: string,
  brief: string,
  domain: ProjectDomain,
  integrationCount: number,
): OperationalNeed[] {
  const allText = (brief + ' ' + specsJson).toLowerCase();

  // Count features
  let featureCount = 0;
  try {
    const specs = JSON.parse(specsJson);
    if (specs?.features) {
      featureCount = Object.keys(specs.features).filter(
        (k: string) => !k.startsWith('follow_up_cycle_') && k !== 'system_integration'
      ).length;
    }
  } catch { /* ignore parse errors */ }

  const needs: OperationalNeed[] = [...STATIC_OPERATIONAL_DEFAULTS];

  for (const check of CONDITIONAL_OPS_CHECKS) {
    if (check.detect(allText, domain, integrationCount, featureCount)) {
      needs.push(check.need);
    }
  }

  return needs;
}

export function buildOperationalDefaultsSection(needs: OperationalNeed[]): string {
  if (needs.length === 0) return '';

  const categories: Record<string, { label: string; items: OperationalNeed[] }> = {
    observability: { label: 'Observability', items: [] },
    boundaries: { label: 'Code Boundaries', items: [] },
    data: { label: 'Data Integrity', items: [] },
    quality: { label: 'Code Quality', items: [] },
  };

  for (const need of needs) {
    categories[need.category]?.items.push(need);
  }

  let section = `## OPERATIONAL DEFAULTS (Auto-Applied)

These production-readiness requirements apply to every build. Implement them alongside functional features.\n\n`;

  let counter = 1;
  for (const cat of Object.values(categories)) {
    if (cat.items.length === 0) continue;
    section += `### ${cat.label}\n`;
    for (const item of cat.items) {
      section += `${counter}. **${item.title}** — ${item.instruction}\n`;
      counter++;
    }
    section += '\n';
  }

  return section;
}
