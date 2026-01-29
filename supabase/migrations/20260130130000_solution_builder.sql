-- Solution Builder: Assign a builder (Supabase user) to each solution
-- Builders can see/manage only their assigned solutions

-- Add builder_user_id to solutions (nullable - not all solutions need a builder)
ALTER TABLE intent_solutions ADD COLUMN IF NOT EXISTS builder_user_id uuid DEFAULT NULL;

-- Index for efficient filtering by builder
CREATE INDEX IF NOT EXISTS idx_intent_solutions_builder ON intent_solutions(builder_user_id);

-- Note: User roles are stored in auth.users.raw_user_meta_data.role
-- Values: 'admin' (full access) or 'builder' (assigned solutions only)
-- Default for new users should be 'builder' for safety
-- Existing admin users need manual role assignment via Supabase dashboard

-- RLS policy: builders can only see their assigned solutions
-- (This is defense-in-depth; app also filters)
DROP POLICY IF EXISTS "Builders see assigned solutions" ON intent_solutions;
CREATE POLICY "Builders see assigned solutions" ON intent_solutions
  FOR SELECT
  USING (
    -- Admins see all
    (auth.jwt() ->> 'role' = 'admin')
    OR
    (auth.jwt() -> 'user_metadata' ->> 'role' = 'admin')
    OR
    ((auth.jwt() -> 'raw_user_meta_data' ->> 'role') = 'admin')
    -- Builders see only assigned
    OR (builder_user_id = auth.uid())
    -- Also allow if no builder assigned (backward compat for existing solutions)
    OR (builder_user_id IS NULL)
  );
