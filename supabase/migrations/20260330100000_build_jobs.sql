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
