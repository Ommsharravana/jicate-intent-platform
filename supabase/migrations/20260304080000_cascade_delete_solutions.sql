-- EC-3: Ensure ON DELETE CASCADE on all FKs pointing to intent_solutions
--
-- The deleteSolution() function manually deletes sessions before deleting the
-- solution. If any step fails mid-way, we get orphaned records. With proper
-- CASCADE constraints, a single DELETE on intent_solutions atomically removes
-- all dependent rows.
--
-- Tables referencing intent_solutions.id:
--   1. intent_sessions.solution_id
--   2. solution_builder_assignments.solution_id (already CASCADE from migration 20260130140000)
--
-- Tables referencing intent_sessions.id (cascade chain):
--   3. intent_capabilities.session_id
--   4. intent_questions.session_id
--   5. intent_prds.session_id
--
-- Strategy: Drop and re-add each FK with ON DELETE CASCADE.
-- We look up constraint names dynamically to handle any naming variations
-- (the table was renamed from intent_projects to intent_solutions).

-- =============================================================================
-- 1. intent_sessions.solution_id -> intent_solutions.id
-- =============================================================================
DO $$
DECLARE
  fk_name text;
BEGIN
  -- Find the FK constraint name for intent_sessions.solution_id
  SELECT tc.constraint_name INTO fk_name
  FROM information_schema.table_constraints tc
  JOIN information_schema.key_column_usage kcu
    ON tc.constraint_name = kcu.constraint_name
    AND tc.table_schema = kcu.table_schema
  JOIN information_schema.constraint_column_usage ccu
    ON ccu.constraint_name = tc.constraint_name
    AND ccu.table_schema = tc.table_schema
  WHERE tc.constraint_type = 'FOREIGN KEY'
    AND tc.table_name = 'intent_sessions'
    AND kcu.column_name = 'solution_id'
    AND ccu.table_name = 'intent_solutions'
  LIMIT 1;

  IF fk_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE intent_sessions DROP CONSTRAINT %I', fk_name);
  END IF;
END $$;

ALTER TABLE intent_sessions
  ADD CONSTRAINT intent_sessions_solution_id_fkey
  FOREIGN KEY (solution_id) REFERENCES intent_solutions(id) ON DELETE CASCADE;

-- =============================================================================
-- 2. solution_builder_assignments.solution_id -> intent_solutions.id
--    (Already CASCADE from 20260130140000, but re-assert for safety)
-- =============================================================================
DO $$
DECLARE
  fk_name text;
BEGIN
  SELECT tc.constraint_name INTO fk_name
  FROM information_schema.table_constraints tc
  JOIN information_schema.key_column_usage kcu
    ON tc.constraint_name = kcu.constraint_name
    AND tc.table_schema = kcu.table_schema
  JOIN information_schema.constraint_column_usage ccu
    ON ccu.constraint_name = tc.constraint_name
    AND ccu.table_schema = tc.table_schema
  WHERE tc.constraint_type = 'FOREIGN KEY'
    AND tc.table_name = 'solution_builder_assignments'
    AND kcu.column_name = 'solution_id'
    AND ccu.table_name = 'intent_solutions'
  LIMIT 1;

  IF fk_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE solution_builder_assignments DROP CONSTRAINT %I', fk_name);
  END IF;
END $$;

ALTER TABLE solution_builder_assignments
  ADD CONSTRAINT solution_builder_assignments_solution_id_fkey
  FOREIGN KEY (solution_id) REFERENCES intent_solutions(id) ON DELETE CASCADE;

-- =============================================================================
-- 3. intent_capabilities.session_id -> intent_sessions.id
-- =============================================================================
DO $$
DECLARE
  fk_name text;
BEGIN
  SELECT tc.constraint_name INTO fk_name
  FROM information_schema.table_constraints tc
  JOIN information_schema.key_column_usage kcu
    ON tc.constraint_name = kcu.constraint_name
    AND tc.table_schema = kcu.table_schema
  JOIN information_schema.constraint_column_usage ccu
    ON ccu.constraint_name = tc.constraint_name
    AND ccu.table_schema = tc.table_schema
  WHERE tc.constraint_type = 'FOREIGN KEY'
    AND tc.table_name = 'intent_capabilities'
    AND kcu.column_name = 'session_id'
    AND ccu.table_name = 'intent_sessions'
  LIMIT 1;

  IF fk_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE intent_capabilities DROP CONSTRAINT %I', fk_name);
  END IF;
END $$;

ALTER TABLE intent_capabilities
  ADD CONSTRAINT intent_capabilities_session_id_fkey
  FOREIGN KEY (session_id) REFERENCES intent_sessions(id) ON DELETE CASCADE;

-- =============================================================================
-- 4. intent_questions.session_id -> intent_sessions.id
-- =============================================================================
DO $$
DECLARE
  fk_name text;
BEGIN
  SELECT tc.constraint_name INTO fk_name
  FROM information_schema.table_constraints tc
  JOIN information_schema.key_column_usage kcu
    ON tc.constraint_name = kcu.constraint_name
    AND tc.table_schema = kcu.table_schema
  JOIN information_schema.constraint_column_usage ccu
    ON ccu.constraint_name = tc.constraint_name
    AND ccu.table_schema = tc.table_schema
  WHERE tc.constraint_type = 'FOREIGN KEY'
    AND tc.table_name = 'intent_questions'
    AND kcu.column_name = 'session_id'
    AND ccu.table_name = 'intent_sessions'
  LIMIT 1;

  IF fk_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE intent_questions DROP CONSTRAINT %I', fk_name);
  END IF;
END $$;

ALTER TABLE intent_questions
  ADD CONSTRAINT intent_questions_session_id_fkey
  FOREIGN KEY (session_id) REFERENCES intent_sessions(id) ON DELETE CASCADE;

-- =============================================================================
-- 5. intent_questions.capability_id -> intent_capabilities.id
-- =============================================================================
DO $$
DECLARE
  fk_name text;
BEGIN
  SELECT tc.constraint_name INTO fk_name
  FROM information_schema.table_constraints tc
  JOIN information_schema.key_column_usage kcu
    ON tc.constraint_name = kcu.constraint_name
    AND tc.table_schema = kcu.table_schema
  JOIN information_schema.constraint_column_usage ccu
    ON ccu.constraint_name = tc.constraint_name
    AND ccu.table_schema = tc.table_schema
  WHERE tc.constraint_type = 'FOREIGN KEY'
    AND tc.table_name = 'intent_questions'
    AND kcu.column_name = 'capability_id'
    AND ccu.table_name = 'intent_capabilities'
  LIMIT 1;

  IF fk_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE intent_questions DROP CONSTRAINT %I', fk_name);
  END IF;
END $$;

ALTER TABLE intent_questions
  ADD CONSTRAINT intent_questions_capability_id_fkey
  FOREIGN KEY (capability_id) REFERENCES intent_capabilities(id) ON DELETE CASCADE;

-- =============================================================================
-- 6. intent_prds.session_id -> intent_sessions.id
-- =============================================================================
DO $$
DECLARE
  fk_name text;
BEGIN
  SELECT tc.constraint_name INTO fk_name
  FROM information_schema.table_constraints tc
  JOIN information_schema.key_column_usage kcu
    ON tc.constraint_name = kcu.constraint_name
    AND tc.table_schema = kcu.table_schema
  JOIN information_schema.constraint_column_usage ccu
    ON ccu.constraint_name = tc.constraint_name
    AND ccu.table_schema = tc.table_schema
  WHERE tc.constraint_type = 'FOREIGN KEY'
    AND tc.table_name = 'intent_prds'
    AND kcu.column_name = 'session_id'
    AND ccu.table_name = 'intent_sessions'
  LIMIT 1;

  IF fk_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE intent_prds DROP CONSTRAINT %I', fk_name);
  END IF;
END $$;

ALTER TABLE intent_prds
  ADD CONSTRAINT intent_prds_session_id_fkey
  FOREIGN KEY (session_id) REFERENCES intent_sessions(id) ON DELETE CASCADE;
