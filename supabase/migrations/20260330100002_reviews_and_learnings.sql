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
