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
