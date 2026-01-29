-- Backfill brief into agent_state.specs for existing sessions
-- This copies session.brief into agent_state.specs.brief where:
-- 1. The session has a brief
-- 2. The session has agent_state with specs
-- 3. The specs don't already have a brief

UPDATE intent_sessions
SET agent_state = jsonb_set(
  agent_state,
  '{specs,brief}',
  to_jsonb(brief)
)
WHERE brief IS NOT NULL
  AND brief != ''
  AND agent_state IS NOT NULL
  AND agent_state->'specs' IS NOT NULL
  AND (agent_state->'specs'->>'brief' IS NULL OR agent_state->'specs'->>'brief' = '');

-- Verify the update (this will show in migration logs)
DO $$
DECLARE
  updated_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO updated_count
  FROM intent_sessions
  WHERE brief IS NOT NULL
    AND agent_state->'specs'->>'brief' IS NOT NULL;
  RAISE NOTICE 'Sessions with brief in specs: %', updated_count;
END $$;
