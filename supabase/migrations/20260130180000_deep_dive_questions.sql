-- Store deep dive questions for client to answer
ALTER TABLE intent_solutions
ADD COLUMN IF NOT EXISTS deep_dive_questions jsonb DEFAULT NULL;

-- Structure: {
--   "enabled": boolean,
--   "enabledAt": timestamp,
--   "enabledBy": userId,
--   "questions": [{ id, gap, question, context, territory }],
--   "completedAt": timestamp (null until client finishes)
-- }

COMMENT ON COLUMN intent_solutions.deep_dive_questions IS 'Deep dive questions enabled by admin for client to answer';
