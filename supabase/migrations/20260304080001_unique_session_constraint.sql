-- EC-12: Prevent duplicate sessions via unique constraint
--
-- When two requests hit getOrCreateSession() simultaneously for the same
-- solution_id + visitor_id + interview_round, both SELECT-then-INSERT race
-- can create duplicate sessions. A partial unique index enforces uniqueness
-- at the database level while allowing multiple anonymous sessions.
--
-- Column mapping:
--   - visitor_id: stores the user identifier (despite the name)
--   - interview_round: 1 = initial interview, 2 = validation round

-- =============================================================================
-- Step 1: Deduplicate existing rows
--
-- For each (solution_id, visitor_id, interview_round) group with duplicates,
-- keep only the EARLIEST session (by created_at). Delete the rest.
-- This preserves the session most likely to have meaningful data.
-- =============================================================================
DELETE FROM intent_sessions
WHERE id IN (
  SELECT id FROM (
    SELECT
      id,
      ROW_NUMBER() OVER (
        PARTITION BY solution_id, visitor_id, interview_round
        ORDER BY created_at ASC
      ) AS rn
    FROM intent_sessions
    WHERE visitor_id IS NOT NULL
      -- Exclude auto-generated anonymous visitor IDs
      AND visitor_id NOT LIKE 'visitor-%'
  ) ranked
  WHERE rn > 1
);

-- =============================================================================
-- Step 2: Add partial unique index
--
-- Only enforces uniqueness for real user sessions (visitor_id IS NOT NULL and
-- not an auto-generated anonymous ID). Anonymous sessions (visitor_id IS NULL
-- or visitor_id LIKE 'visitor-%') can have duplicates.
-- =============================================================================
CREATE UNIQUE INDEX IF NOT EXISTS idx_sessions_unique_user
  ON intent_sessions(solution_id, visitor_id, interview_round)
  WHERE visitor_id IS NOT NULL
    AND visitor_id NOT LIKE 'visitor-%';
