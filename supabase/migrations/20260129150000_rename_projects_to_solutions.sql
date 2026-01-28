-- Rename intent_projects → intent_solutions and project_id → solution_id
-- This migration renames all database objects to align with the "Solutions" naming convention.

-- Step 1: Drop existing RLS policies (they reference old table name)
DROP POLICY IF EXISTS "Solutions insert" ON intent_projects;
DROP POLICY IF EXISTS "Solutions select" ON intent_projects;
DROP POLICY IF EXISTS "Solutions update" ON intent_projects;
DROP POLICY IF EXISTS "Solutions delete" ON intent_projects;
DROP POLICY IF EXISTS "Projects insert" ON intent_projects;
DROP POLICY IF EXISTS "Projects select" ON intent_projects;
DROP POLICY IF EXISTS "Projects update" ON intent_projects;
DROP POLICY IF EXISTS "Projects delete" ON intent_projects;

DROP POLICY IF EXISTS "Sessions insert" ON intent_sessions;
DROP POLICY IF EXISTS "Sessions select" ON intent_sessions;
DROP POLICY IF EXISTS "Sessions update" ON intent_sessions;

-- Step 2: Drop indexes that reference old names
DROP INDEX IF EXISTS idx_intent_projects_slug;
DROP INDEX IF EXISTS idx_intent_projects_agency;
DROP INDEX IF EXISTS idx_intent_projects_client_user;
DROP INDEX IF EXISTS idx_intent_sessions_project;
DROP INDEX IF EXISTS idx_intent_sessions_solution;
DROP INDEX IF EXISTS idx_intent_solutions_slug;

-- Step 3: Rename the table
ALTER TABLE intent_projects RENAME TO intent_solutions;

-- Step 4: Rename the foreign key column in sessions
ALTER TABLE intent_sessions RENAME COLUMN project_id TO solution_id;

-- Step 5: Recreate indexes with new names
CREATE INDEX IF NOT EXISTS idx_intent_solutions_slug ON intent_solutions(slug);
CREATE INDEX IF NOT EXISTS idx_intent_solutions_agency ON intent_solutions(agency_id);
CREATE INDEX IF NOT EXISTS idx_intent_solutions_client_user ON intent_solutions(client_user_id);
CREATE INDEX IF NOT EXISTS idx_intent_sessions_solution ON intent_sessions(solution_id);

-- Step 6: Recreate RLS policies with new names
-- Solutions table policies
CREATE POLICY "Solutions insert" ON intent_solutions FOR INSERT WITH CHECK (true);
CREATE POLICY "Solutions select" ON intent_solutions FOR SELECT USING (true);
CREATE POLICY "Solutions update" ON intent_solutions FOR UPDATE USING (true);
CREATE POLICY "Solutions delete" ON intent_solutions FOR DELETE USING (true);

-- Sessions table policies (unchanged logic, just ensuring they exist)
CREATE POLICY "Sessions insert" ON intent_sessions FOR INSERT WITH CHECK (true);
CREATE POLICY "Sessions select" ON intent_sessions FOR SELECT USING (true);
CREATE POLICY "Sessions update" ON intent_sessions FOR UPDATE USING (true);
