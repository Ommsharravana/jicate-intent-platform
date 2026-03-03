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
