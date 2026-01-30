-- Add validation_state column for iterative validation flow
-- This replaces the one-shot deep_dive_questions approach with an iterative loop

-- Add validation_state JSONB column
ALTER TABLE intent_solutions ADD COLUMN IF NOT EXISTS validation_state jsonb DEFAULT NULL;

-- Comment explaining the structure
COMMENT ON COLUMN intent_solutions.validation_state IS 'Iterative validation state: { currentScore: number, lastEvaluatedAt: string, cycles: [{ cycleNumber, score, gaps[], questions[], answersSubmittedAt }] }';

-- Create index for querying solutions with pending validation
CREATE INDEX IF NOT EXISTS idx_intent_solutions_validation_state ON intent_solutions USING gin(validation_state);
