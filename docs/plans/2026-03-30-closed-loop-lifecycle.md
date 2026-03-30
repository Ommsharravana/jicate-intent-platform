# Closed-Loop Intent-to-Application Lifecycle — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use executing-plans to implement this plan task-by-task.

**Goal:** Transform the Intent Interview Platform into a closed-loop system with spec-to-code validation, automated builds via Claude Code CLI, client review walkthroughs, cross-project learning, and a Remote MCP Server for JICATE staff access via Claude.ai.

**Architecture:** Platform on Vercel (brain) + Remote MCP Server (JICATE interface) + Build Worker (Claude Code CLI executor). Two access paths: Claude.ai MCP connector and Claude Code CLI B2A API. Communication via Supabase real-time.

**Tech Stack:** Next.js 16.2, Supabase (PostgreSQL + Real-time), Claude API (Sonnet for validation), Claude Code CLI (builds), `mcp-handler` (MCP server), Vercel (hosting + preview deploys)

---

## Phase 1: Database Schema (T01-T04) — SEQUENTIAL

### Task T01: Create build_jobs migration

**Files:**
- Create: `supabase/migrations/20260330100000_build_jobs.sql`

**Step 1: Write the migration**

```sql
-- Build job tracking
CREATE TABLE build_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  solution_id UUID NOT NULL REFERENCES intent_solutions(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'building', 'completed', 'failed', 'cancelled')),
  worker_id TEXT,
  repo_url TEXT,
  repo_owner TEXT DEFAULT 'Ommsharravana',
  repo_name TEXT,
  build_log TEXT,
  build_spec TEXT,
  commit_sha TEXT,
  retry_count INTEGER DEFAULT 0,
  error TEXT,
  preview_url TEXT,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for worker polling
CREATE INDEX idx_build_jobs_status ON build_jobs(status) WHERE status = 'pending';
CREATE INDEX idx_build_jobs_solution ON build_jobs(solution_id);

-- RLS
ALTER TABLE build_jobs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Service role full access on build_jobs" ON build_jobs
  FOR ALL USING (auth.role() = 'service_role');

-- Worker heartbeat table
CREATE TABLE worker_heartbeats (
  id TEXT PRIMARY KEY,
  last_seen TIMESTAMPTZ DEFAULT NOW(),
  hostname TEXT,
  status TEXT DEFAULT 'idle' CHECK (status IN ('idle', 'building', 'offline'))
);

ALTER TABLE worker_heartbeats ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Service role full access on worker_heartbeats" ON worker_heartbeats
  FOR ALL USING (auth.role() = 'service_role');
```

**Step 2: Apply the migration**

Run: `~/bin/supabase db push --project-ref $(grep NEXT_PUBLIC_SUPABASE_URL .env.local | sed 's|.*//||;s|\.supabase.*||')`
Expected: Migration applied successfully

**Step 3: Commit**

```bash
git add supabase/migrations/20260330100000_build_jobs.sql
git commit -m "feat: add build_jobs + worker_heartbeats tables"
```

---

### Task T02: Create compliance tables migration

**Files:**
- Create: `supabase/migrations/20260330100001_compliance.sql`

**Step 1: Write the migration**

```sql
-- Compliance reports
CREATE TABLE compliance_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  solution_id UUID NOT NULL REFERENCES intent_solutions(id) ON DELETE CASCADE,
  build_job_id UUID REFERENCES build_jobs(id) ON DELETE SET NULL,
  repo_url TEXT NOT NULL,
  repo_commit_sha TEXT,
  score DECIMAL(5,2),
  total_items INTEGER DEFAULT 0,
  matched_items INTEGER DEFAULT 0,
  partial_items INTEGER DEFAULT 0,
  missing_items INTEGER DEFAULT 0,
  extra_items INTEGER DEFAULT 0,
  report_data JSONB NOT NULL DEFAULT '{}',
  amendments_sent BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_compliance_reports_solution ON compliance_reports(solution_id);

-- Individual compliance items
CREATE TABLE compliance_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES compliance_reports(id) ON DELETE CASCADE,
  feature_key TEXT NOT NULL,
  feature_name TEXT NOT NULL,
  territory TEXT,
  spec_summary TEXT NOT NULL,
  code_summary TEXT,
  status TEXT NOT NULL CHECK (status IN ('match', 'partial', 'missing', 'extra', 'wont_fix')),
  severity TEXT CHECK (severity IN ('critical', 'major', 'minor')),
  amendment_question TEXT,
  amendment_options JSONB,
  details TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_compliance_items_report ON compliance_items(report_id);

-- RLS
ALTER TABLE compliance_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE compliance_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Service role full access on compliance_reports" ON compliance_reports
  FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "Service role full access on compliance_items" ON compliance_items
  FOR ALL USING (auth.role() = 'service_role');
```

**Step 2: Apply migration**

Run: `~/bin/supabase db push --project-ref $(grep NEXT_PUBLIC_SUPABASE_URL .env.local | sed 's|.*//||;s|\.supabase.*||')`
Expected: Migration applied successfully

**Step 3: Commit**

```bash
git add supabase/migrations/20260330100001_compliance.sql
git commit -m "feat: add compliance_reports + compliance_items tables"
```

---

### Task T03: Create client_reviews + interview_learnings migration

**Files:**
- Create: `supabase/migrations/20260330100002_reviews_and_learnings.sql`

**Step 1: Write the migration**

```sql
-- Client review tracking
CREATE TABLE client_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  solution_id UUID NOT NULL REFERENCES intent_solutions(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'in_progress', 'completed')),
  preview_url TEXT,
  review_data JSONB DEFAULT '{}',
  approved_count INTEGER DEFAULT 0,
  needs_changes_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX idx_client_reviews_solution ON client_reviews(solution_id);

-- Individual review items per feature
CREATE TABLE client_review_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  review_id UUID NOT NULL REFERENCES client_reviews(id) ON DELETE CASCADE,
  feature_key TEXT NOT NULL,
  feature_name TEXT NOT NULL,
  spec_summary TEXT NOT NULL,
  verdict TEXT CHECK (verdict IN ('approved', 'needs_changes')),
  feedback_type TEXT CHECK (feedback_type IN ('fix', 'new_requirement')),
  comment TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_client_review_items_review ON client_review_items(review_id);

-- Cross-project learning patterns
CREATE TABLE interview_learnings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_solution_id UUID REFERENCES intent_solutions(id) ON DELETE SET NULL,
  source_report_id UUID REFERENCES compliance_reports(id) ON DELETE SET NULL,
  category TEXT NOT NULL CHECK (category IN ('interview_gap', 'inference_gap', 'pattern')),
  pattern TEXT NOT NULL,
  template TEXT,
  territory TEXT,
  suggested_question TEXT,
  suggested_options JSONB,
  occurrences INTEGER DEFAULT 1,
  affected_solutions UUID[] DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'active', 'dismissed')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_interview_learnings_status ON interview_learnings(status) WHERE status = 'active';

-- RLS
ALTER TABLE client_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE client_review_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE interview_learnings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Service role full access on client_reviews" ON client_reviews
  FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "Service role full access on client_review_items" ON client_review_items
  FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "Service role full access on interview_learnings" ON interview_learnings
  FOR ALL USING (auth.role() = 'service_role');
```

**Step 2: Apply migration**

Run: `~/bin/supabase db push --project-ref $(grep NEXT_PUBLIC_SUPABASE_URL .env.local | sed 's|.*//||;s|\.supabase.*||')`
Expected: Migration applied successfully

**Step 3: Commit**

```bash
git add supabase/migrations/20260330100002_reviews_and_learnings.sql
git commit -m "feat: add client_reviews + interview_learnings tables"
```

---

### Task T04: Add TypeScript types

**Files:**
- Modify: `src/types/database.ts`

**Step 1: Add new types at end of file**

```typescript
// === Closed-Loop Lifecycle Types ===

export type BuildJobStatus = 'pending' | 'building' | 'completed' | 'failed' | 'cancelled';

export interface BuildJob {
  id: string;
  solution_id: string;
  status: BuildJobStatus;
  worker_id: string | null;
  repo_url: string | null;
  repo_owner: string;
  repo_name: string | null;
  build_log: string | null;
  build_spec: string | null;
  commit_sha: string | null;
  retry_count: number;
  error: string | null;
  preview_url: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export type ComplianceStatus = 'match' | 'partial' | 'missing' | 'extra' | 'wont_fix';
export type ComplianceSeverity = 'critical' | 'major' | 'minor';

export interface ComplianceReport {
  id: string;
  solution_id: string;
  build_job_id: string | null;
  repo_url: string;
  repo_commit_sha: string | null;
  score: number | null;
  total_items: number;
  matched_items: number;
  partial_items: number;
  missing_items: number;
  extra_items: number;
  report_data: Record<string, unknown>;
  amendments_sent: boolean;
  created_at: string;
}

export interface ComplianceItem {
  id: string;
  report_id: string;
  feature_key: string;
  feature_name: string;
  territory: string | null;
  spec_summary: string;
  code_summary: string | null;
  status: ComplianceStatus;
  severity: ComplianceSeverity | null;
  amendment_question: string | null;
  amendment_options: Record<string, unknown> | null;
  details: string | null;
  created_at: string;
}

export type ReviewStatus = 'pending' | 'in_progress' | 'completed';
export type ReviewVerdict = 'approved' | 'needs_changes';
export type FeedbackType = 'fix' | 'new_requirement';

export interface ClientReview {
  id: string;
  solution_id: string;
  status: ReviewStatus;
  preview_url: string | null;
  review_data: Record<string, unknown>;
  approved_count: number;
  needs_changes_count: number;
  created_at: string;
  completed_at: string | null;
}

export interface ClientReviewItem {
  id: string;
  review_id: string;
  feature_key: string;
  feature_name: string;
  spec_summary: string;
  verdict: ReviewVerdict | null;
  feedback_type: FeedbackType | null;
  comment: string | null;
  created_at: string;
}

export type LearningCategory = 'interview_gap' | 'inference_gap' | 'pattern';
export type LearningStatus = 'pending' | 'active' | 'dismissed';

export interface InterviewLearning {
  id: string;
  source_solution_id: string | null;
  source_report_id: string | null;
  category: LearningCategory;
  pattern: string;
  template: string | null;
  territory: string | null;
  suggested_question: string | null;
  suggested_options: Record<string, unknown> | null;
  occurrences: number;
  affected_solutions: string[];
  status: LearningStatus;
  created_at: string;
  updated_at: string;
}

export interface WorkerHeartbeat {
  id: string;
  last_seen: string;
  hostname: string | null;
  status: 'idle' | 'building' | 'offline';
}
```

**Step 2: Verify types compile**

Run: `npx tsc --noEmit 2>&1 | head -20`
Expected: No errors

**Step 3: Commit**

```bash
git add src/types/database.ts
git commit -m "feat: add TypeScript types for closed-loop lifecycle"
```

---

## Phase 2: Database Helpers (T05-T09) — SEQUENTIAL

### Task T05: Build jobs CRUD

**Files:**
- Modify: `src/lib/db.ts`

**Step 1: Add imports**

Add to the import line at the top of `src/lib/db.ts`:

```typescript
import type { ..., BuildJob, ComplianceReport, ComplianceItem, ClientReview, ClientReviewItem, InterviewLearning, WorkerHeartbeat, BuildJobStatus } from '@/types/database';
```

**Step 2: Add build jobs functions at end of file**

```typescript
// === Build Jobs ===

export async function createBuildJob(data: {
  solution_id: string;
  build_spec: string;
  repo_url?: string;
  repo_owner?: string;
  repo_name?: string;
}): Promise<BuildJob | null> {
  const supabase = getSupabase();
  const { data: job, error } = await supabase
    .from('build_jobs')
    .insert(data)
    .select()
    .single();
  if (error) { console.error('createBuildJob error:', error); return null; }
  return job as BuildJob;
}

export async function updateBuildJob(id: string, updates: Partial<BuildJob>): Promise<BuildJob | null> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('build_jobs')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single();
  if (error) { console.error('updateBuildJob error:', error); return null; }
  return data as BuildJob;
}

export async function getBuildJobs(solutionId: string): Promise<BuildJob[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('build_jobs')
    .select('*')
    .eq('solution_id', solutionId)
    .order('created_at', { ascending: false });
  if (error) { console.error('getBuildJobs error:', error); return []; }
  return (data || []) as BuildJob[];
}

export async function getLatestBuild(solutionId: string): Promise<BuildJob | null> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('build_jobs')
    .select('*')
    .eq('solution_id', solutionId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) { console.error('getLatestBuild error:', error); return null; }
  return data as BuildJob | null;
}

export async function getPendingBuildJobs(): Promise<BuildJob[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('build_jobs')
    .select('*')
    .eq('status', 'pending')
    .order('created_at', { ascending: true });
  if (error) { console.error('getPendingBuildJobs error:', error); return []; }
  return (data || []) as BuildJob[];
}

export async function claimBuildJob(jobId: string, workerId: string): Promise<boolean> {
  const supabase = getSupabase();
  // Optimistic locking: only claim if still pending
  const { data, error } = await supabase
    .from('build_jobs')
    .update({
      status: 'building' as BuildJobStatus,
      worker_id: workerId,
      started_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', jobId)
    .eq('status', 'pending')
    .select()
    .single();
  if (error || !data) return false;
  return true;
}
```

**Step 3: Verify compilation**

Run: `npx tsc --noEmit 2>&1 | head -20`
Expected: No errors

**Step 4: Commit**

```bash
git add src/lib/db.ts
git commit -m "feat: add build_jobs CRUD functions"
```

---

### Task T06: Compliance CRUD

**Files:**
- Modify: `src/lib/db.ts`

**Step 1: Add compliance functions**

```typescript
// === Compliance Reports ===

export async function createComplianceReport(data: {
  solution_id: string;
  build_job_id?: string;
  repo_url: string;
  repo_commit_sha?: string;
  score?: number;
  total_items?: number;
  matched_items?: number;
  partial_items?: number;
  missing_items?: number;
  extra_items?: number;
  report_data?: Record<string, unknown>;
}): Promise<ComplianceReport | null> {
  const supabase = getSupabase();
  const { data: report, error } = await supabase
    .from('compliance_reports')
    .insert(data)
    .select()
    .single();
  if (error) { console.error('createComplianceReport error:', error); return null; }
  return report as ComplianceReport;
}

export async function addComplianceItems(items: Array<{
  report_id: string;
  feature_key: string;
  feature_name: string;
  territory?: string;
  spec_summary: string;
  code_summary?: string;
  status: string;
  severity?: string;
  amendment_question?: string;
  amendment_options?: Record<string, unknown>;
  details?: string;
}>): Promise<ComplianceItem[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('compliance_items')
    .insert(items)
    .select();
  if (error) { console.error('addComplianceItems error:', error); return []; }
  return (data || []) as ComplianceItem[];
}

export async function getLatestCompliance(solutionId: string): Promise<{
  report: ComplianceReport;
  items: ComplianceItem[];
} | null> {
  const supabase = getSupabase();
  const { data: report, error } = await supabase
    .from('compliance_reports')
    .select('*')
    .eq('solution_id', solutionId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || !report) return null;

  const { data: items } = await supabase
    .from('compliance_items')
    .select('*')
    .eq('report_id', report.id)
    .order('created_at', { ascending: true });

  return {
    report: report as ComplianceReport,
    items: (items || []) as ComplianceItem[],
  };
}

export async function updateComplianceItem(
  itemId: string,
  updates: Partial<Pick<ComplianceItem, 'status' | 'amendment_question' | 'amendment_options'>>
): Promise<ComplianceItem | null> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('compliance_items')
    .update(updates)
    .eq('id', itemId)
    .select()
    .single();
  if (error) { console.error('updateComplianceItem error:', error); return null; }
  return data as ComplianceItem;
}
```

**Step 2: Verify & commit**

Run: `npx tsc --noEmit 2>&1 | head -20`

```bash
git add src/lib/db.ts
git commit -m "feat: add compliance CRUD functions"
```

---

### Task T07: Client reviews CRUD

**Files:**
- Modify: `src/lib/db.ts`

**Step 1: Add client review functions**

```typescript
// === Client Reviews ===

export async function createClientReview(data: {
  solution_id: string;
  preview_url?: string;
  items: Array<{
    feature_key: string;
    feature_name: string;
    spec_summary: string;
  }>;
}): Promise<ClientReview | null> {
  const supabase = getSupabase();
  const { data: review, error } = await supabase
    .from('client_reviews')
    .insert({
      solution_id: data.solution_id,
      preview_url: data.preview_url,
    })
    .select()
    .single();
  if (error || !review) { console.error('createClientReview error:', error); return null; }

  // Insert review items
  if (data.items.length > 0) {
    await supabase.from('client_review_items').insert(
      data.items.map(item => ({
        review_id: review.id,
        ...item,
      }))
    );
  }

  return review as ClientReview;
}

export async function getClientReview(solutionId: string): Promise<{
  review: ClientReview;
  items: ClientReviewItem[];
} | null> {
  const supabase = getSupabase();
  const { data: review } = await supabase
    .from('client_reviews')
    .select('*')
    .eq('solution_id', solutionId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!review) return null;

  const { data: items } = await supabase
    .from('client_review_items')
    .select('*')
    .eq('review_id', review.id)
    .order('created_at', { ascending: true });

  return {
    review: review as ClientReview,
    items: (items || []) as ClientReviewItem[],
  };
}

export async function updateReviewItem(
  itemId: string,
  updates: Partial<Pick<ClientReviewItem, 'verdict' | 'feedback_type' | 'comment'>>
): Promise<ClientReviewItem | null> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('client_review_items')
    .update(updates)
    .eq('id', itemId)
    .select()
    .single();
  if (error) return null;
  return data as ClientReviewItem;
}

export async function completeClientReview(reviewId: string): Promise<ClientReview | null> {
  const supabase = getSupabase();
  // Count verdicts
  const { data: items } = await supabase
    .from('client_review_items')
    .select('verdict')
    .eq('review_id', reviewId);

  const approved = (items || []).filter(i => i.verdict === 'approved').length;
  const needsChanges = (items || []).filter(i => i.verdict === 'needs_changes').length;

  const { data, error } = await supabase
    .from('client_reviews')
    .update({
      status: 'completed',
      approved_count: approved,
      needs_changes_count: needsChanges,
      completed_at: new Date().toISOString(),
    })
    .eq('id', reviewId)
    .select()
    .single();
  if (error) return null;
  return data as ClientReview;
}
```

**Step 2: Verify & commit**

Run: `npx tsc --noEmit 2>&1 | head -20`

```bash
git add src/lib/db.ts
git commit -m "feat: add client_reviews CRUD functions"
```

---

### Task T08: Learnings CRUD

**Files:**
- Modify: `src/lib/db.ts`

**Step 1: Add learnings functions**

```typescript
// === Interview Learnings ===

export async function createLearning(data: {
  source_solution_id?: string;
  source_report_id?: string;
  category: string;
  pattern: string;
  template?: string;
  territory?: string;
  suggested_question?: string;
  suggested_options?: Record<string, unknown>;
}): Promise<InterviewLearning | null> {
  const supabase = getSupabase();
  const { data: learning, error } = await supabase
    .from('interview_learnings')
    .insert(data)
    .select()
    .single();
  if (error) { console.error('createLearning error:', error); return null; }
  return learning as InterviewLearning;
}

export async function getLearnings(filters?: {
  status?: string;
  template?: string;
}): Promise<InterviewLearning[]> {
  const supabase = getSupabase();
  let query = supabase.from('interview_learnings').select('*');
  if (filters?.status) query = query.eq('status', filters.status);
  if (filters?.template) query = query.eq('template', filters.template);
  const { data, error } = await query.order('occurrences', { ascending: false });
  if (error) return [];
  return (data || []) as InterviewLearning[];
}

export async function getActiveLearnings(template?: string): Promise<InterviewLearning[]> {
  return getLearnings({ status: 'active', template });
}

export async function updateLearningStatus(
  id: string,
  status: string
): Promise<InterviewLearning | null> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('interview_learnings')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single();
  if (error) return null;
  return data as InterviewLearning;
}

export async function incrementLearningOccurrence(
  id: string,
  solutionId: string
): Promise<InterviewLearning | null> {
  const supabase = getSupabase();
  // Get current
  const { data: current } = await supabase
    .from('interview_learnings')
    .select('occurrences, affected_solutions')
    .eq('id', id)
    .single();
  if (!current) return null;

  const affected = [...(current.affected_solutions || [])];
  if (!affected.includes(solutionId)) affected.push(solutionId);

  const { data, error } = await supabase
    .from('interview_learnings')
    .update({
      occurrences: (current.occurrences || 0) + 1,
      affected_solutions: affected,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select()
    .single();
  if (error) return null;
  return data as InterviewLearning;
}

// === Worker Heartbeats ===

export async function updateWorkerHeartbeat(workerId: string, hostname: string, status: string): Promise<void> {
  const supabase = getSupabase();
  await supabase.from('worker_heartbeats').upsert({
    id: workerId,
    last_seen: new Date().toISOString(),
    hostname,
    status,
  });
}

export async function getActiveWorkers(): Promise<WorkerHeartbeat[]> {
  const supabase = getSupabase();
  const cutoff = new Date(Date.now() - 60000).toISOString(); // 60s timeout
  const { data } = await supabase
    .from('worker_heartbeats')
    .select('*')
    .gt('last_seen', cutoff);
  return (data || []) as WorkerHeartbeat[];
}
```

**Step 2: Verify & commit**

Run: `npx tsc --noEmit 2>&1 | head -20`

```bash
git add src/lib/db.ts
git commit -m "feat: add learnings + worker heartbeat CRUD"
```

---

### Task T09: Notification events

**Files:**
- Modify: `src/lib/notifications.ts`

**Step 1: Add new event types**

Update the `NotificationEvent` type:

```typescript
export type NotificationEvent =
  | 'solution_created'
  | 'interview_submitted'
  | 'followup_ready'
  | 'followup_answered'
  | 'build_started'
  | 'build_completed'
  | 'build_failed'
  | 'preview_ready'
  | 'review_submitted'
  | 'amendments_ready';
```

Add to `NotificationData`:

```typescript
export interface NotificationData {
  // ... existing fields ...
  buildStatus?: string;
  previewUrl?: string;
  complianceScore?: number;
  approvedCount?: number;
  needsChangesCount?: number;
}
```

**Step 2: Add dispatch cases for new events in the `_dispatch` function**

Add new cases following the existing pattern (tagged tasks with email + WhatsApp). Admin notifications for build events, client notifications for preview_ready.

**Step 3: Verify & commit**

Run: `npx next build 2>&1 | tail -5`

```bash
git add src/lib/notifications.ts
git commit -m "feat: add notification events for build + review lifecycle"
```

---

## Phase 3: Remote MCP Server (T10-T16) — PARALLEL with Phase 4, 5

### Task T10: Install mcp-handler and create route

**Files:**
- Create: `src/app/api/mcp/route.ts`
- Create: `src/lib/mcp/server.ts`

**Step 1: Install package**

Run: `npm install mcp-handler @modelcontextprotocol/sdk`

**Step 2: Create MCP route handler**

```typescript
// src/app/api/mcp/route.ts
import { mcpHandler } from 'mcp-handler';
import { createMcpServer } from '@/lib/mcp/server';

const handler = mcpHandler(createMcpServer);

export { handler as GET, handler as POST, handler as DELETE };
```

**Step 3: Create MCP server definition**

```typescript
// src/lib/mcp/server.ts
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { registerTools } from './tools';

export function createMcpServer() {
  const server = new McpServer({
    name: 'Intent Interview Platform',
    version: '1.0.0',
  });

  registerTools(server);

  return server;
}
```

**Step 4: Verify & commit**

Run: `npx next build 2>&1 | tail -5`

```bash
git add package.json package-lock.json src/app/api/mcp/ src/lib/mcp/
git commit -m "feat: add MCP server route with mcp-handler"
```

---

### Task T11: Implement MCP tools

**Files:**
- Create: `src/lib/mcp/tools.ts`

**Step 1: Create tools file with all 12 tools**

Each tool is a thin wrapper that calls existing db.ts functions. Tools defined with `server.tool()` following MCP SDK patterns. Input schemas use Zod.

Tools to implement:
1. `list_solutions` — calls `getAllSolutions()` or `getSolutionsForUser()`
2. `get_solution` — calls `getSolutionById()`
3. `create_solution` — calls `createSolution()`
4. `get_specs` — calls `getSolutionById()` then extracts `agent_state.specs`
5. `get_build_prompt` — calls existing synthesize logic
6. `trigger_build` — calls `createBuildJob()`
7. `get_build_status` — calls `getBuildJobs()`
8. `run_validation` — calls validator (Phase 4)
9. `get_compliance` — calls `getLatestCompliance()`
10. `send_preview` — calls `createClientReview()` + `notify()`
11. `get_learnings` — calls `getLearnings()`
12. `activate_learning` — calls `updateLearningStatus()`

Note: Tools 8 (run_validation) and 6 (trigger_build) may need placeholder implementations that return "not yet implemented" until Phases 4 and 5 are built. Wire them up during Phase 11 integration.

**Step 2: Verify & commit**

```bash
git add src/lib/mcp/tools.ts
git commit -m "feat: implement 12 MCP tools for platform access"
```

---

### Task T12-T13: OAuth flow

**Files:**
- Create: `src/lib/mcp/oauth.ts`
- Create: `src/app/api/mcp/oauth/route.ts`

Implement OAuth 2.0 using Supabase auth. The flow:
1. Claude.ai redirects user to `/api/mcp/oauth?action=authorize`
2. User logs in via Supabase auth (same credentials as admin panel)
3. Platform issues an access token
4. Token stored by Claude.ai, passed in subsequent MCP requests
5. MCP tools validate token via Supabase `auth.getUser()`

**Step 1: Implement OAuth provider in `oauth.ts`**
**Step 2: Implement callback route in `oauth/route.ts`**
**Step 3: Verify & commit**

---

### Task T14-T16: Role filtering + local testing

- T14: Add role-based filtering to each MCP tool (check user role, filter solutions)
- T15: Create `.mcp.json` config for local testing with Claude Code
- T16: Test all 12 tools via Claude Code locally

---

## Phase 4: Spec-to-Code Validator (T17-T21) — PARALLEL with Phase 3, 5

### Task T17: Core validator — repo reading

**Files:**
- Create: `src/lib/code-validator.ts`

**Step 1: Create validator with GitHub API integration**

Uses `GITHUB_TOKEN` to clone repo contents via GitHub API (no local filesystem needed — runs on Vercel serverless). Reads all `.ts`, `.tsx`, `.js`, `.jsx`, `.sql`, `.json` files. Returns structured file tree.

```typescript
// src/lib/code-validator.ts
import Anthropic from '@anthropic-ai/sdk';

const anthropic = new Anthropic();

interface FileEntry {
  path: string;
  content: string;
}

export async function readRepoFiles(repoUrl: string): Promise<FileEntry[]> {
  // Parse owner/repo from URL
  const match = repoUrl.match(/github\.com\/([^/]+)\/([^/]+)/);
  if (!match) throw new Error('Invalid GitHub repo URL');
  const [, owner, repo] = match;

  // Use GitHub API to get repo tree
  const token = process.env.GITHUB_TOKEN;
  const headers: Record<string, string> = { Accept: 'application/vnd.github.v3+json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  // Get default branch
  const repoResp = await fetch(`https://api.github.com/repos/${owner}/${repo}`, { headers });
  const repoData = await repoResp.json();
  const branch = repoData.default_branch || 'main';

  // Get full tree recursively
  const treeResp = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/git/trees/${branch}?recursive=1`,
    { headers }
  );
  const treeData = await treeResp.json();

  // Filter for source files
  const sourceExtensions = ['.ts', '.tsx', '.js', '.jsx', '.sql', '.json', '.md'];
  const sourceFiles = (treeData.tree || [])
    .filter((f: { type: string; path: string }) =>
      f.type === 'blob' &&
      sourceExtensions.some(ext => f.path.endsWith(ext)) &&
      !f.path.includes('node_modules') &&
      !f.path.includes('.next')
    );

  // Read file contents (batch — max 50 files for context limits)
  const files: FileEntry[] = [];
  for (const file of sourceFiles.slice(0, 100)) {
    const contentResp = await fetch(
      `https://api.github.com/repos/${owner}/${repo}/contents/${file.path}?ref=${branch}`,
      { headers }
    );
    const contentData = await contentResp.json();
    if (contentData.content) {
      files.push({
        path: file.path,
        content: Buffer.from(contentData.content, 'base64').toString('utf-8'),
      });
    }
  }

  return files;
}
```

**Step 2: Verify & commit**

---

### Task T18-T21: Comparison logic, role checks, integration checks, amendment generator

These tasks implement the core validation logic using Claude Sonnet API:

- T18: `validateSpecAgainstCode()` — sends structured spec + file contents to Claude Sonnet, gets back ComplianceItem[] classifications
- T19: `checkRoleImplementation()` — extracts roles from spec, checks auth patterns in code
- T20: `checkIntegrations()` — uses `detectIntegrations()` output, verifies in code
- T21: `generateAmendmentQuestions()` — creates FollowUpQuestion[] from gaps, compatible with existing follow-up cycle

---

## Phase 5: Build Worker (T22-T28) — PARALLEL with Phase 3, 4

### Task T22: Repo manager

**Files:**
- Create: `worker/repo-manager.ts`

Implements `cloneOrCreateRepo()` and `pushChanges()` using `gh` CLI and `git` commands via `child_process.execSync()`.

---

### Task T23: Build executor

**Files:**
- Create: `worker/build-executor.ts`

Implements `executeBuild()`:
1. Spawns `claude -p "..." --cwd /path --output-format stream-json`
2. Parses streaming JSON output
3. Captures progress events, writes to Supabase
4. Auto-retry up to 3 times (changes instructions, keeps spec)

---

### Task T24: Main worker

**Files:**
- Create: `worker/build-worker.ts`

Main loop:
1. Connect to Supabase with service role key
2. Subscribe to `build_jobs` table changes
3. On new pending job: claim it (optimistic locking), run build, push, update status
4. Heartbeat every 30s

---

### Task T25-T28: Progress streaming, build API routes, cancel, health check

Standard Next.js API route implementations following existing patterns in the codebase (`getAdminAuth()`, error handling, response format).

---

## Phases 6-12: Detailed in docs/SPEC.md

Phases 6-12 (Auto-Deploy, Learning Engine, Client Review UI, Admin UI, Learning Dashboard, Integration, Verification) follow the same pattern: exact file paths, implementations that call existing db.ts functions, and components matching existing admin page patterns.

Each phase has clear entry/exit criteria defined in the SPEC.md task breakdown.

---

## Execution Order

```
SEQUENTIAL: Phase 1 → Phase 2
                ↓
PARALLEL:   Phase 3 (MCP)  |  Phase 4 (Validator)  |  Phase 5 (Worker)
                ↓                    ↓                      ↓
SEQUENTIAL: Phase 6 (Deploy + APIs)
                ↓
SEQUENTIAL: Phase 7 (Learning Engine)
                ↓
PARALLEL:   Phase 8 (Client Review UI)  |  Phase 9 (Admin UI)
                ↓
SEQUENTIAL: Phase 10 (Learning Dashboard) → Phase 11 (Polish) → Phase 12 (Verify)
```

**Total: 64 tasks across 12 phases**
**Estimated parallel execution time: Phases 1-2 (foundation) + max(3,4,5) + 6-7 + max(8,9) + 10-11-12**
**Critical path: 9 sequential phases (with 2 parallel windows)**
