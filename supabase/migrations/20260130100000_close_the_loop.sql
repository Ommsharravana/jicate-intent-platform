-- Close the Loop: Build Report + Validation Interview
-- Adds build context tracking and round 2 validation interview support

-- Add build report to solutions (admin-entered: what was actually built)
ALTER TABLE intent_solutions ADD COLUMN IF NOT EXISTS build_report jsonb DEFAULT NULL;

-- Add validation report to solutions (generated after round 2 interview)
ALTER TABLE intent_solutions ADD COLUMN IF NOT EXISTS validation_report text DEFAULT NULL;

-- Add interview round tracking to sessions (1 = initial, 2 = validation)
ALTER TABLE intent_sessions ADD COLUMN IF NOT EXISTS interview_round integer DEFAULT 1;

-- Index for efficient round-based session queries
CREATE INDEX IF NOT EXISTS idx_intent_sessions_round ON intent_sessions(interview_round);
