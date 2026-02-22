-- Add repository_url for GitHub Build Analysis
ALTER TABLE intent_solutions ADD COLUMN IF NOT EXISTS repository_url text DEFAULT null;

-- Add build_analysis JSONB to store AI gap report
ALTER TABLE intent_solutions ADD COLUMN IF NOT EXISTS build_analysis jsonb DEFAULT null;
