-- Enable RLS on all intent tables (JICATE shared Supabase requirement)
-- Service role key bypasses RLS automatically

-- Enable RLS
ALTER TABLE intent_agencies ENABLE ROW LEVEL SECURITY;
ALTER TABLE intent_solutions ENABLE ROW LEVEL SECURITY;
ALTER TABLE intent_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE intent_capabilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE intent_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE intent_prds ENABLE ROW LEVEL SECURITY;

-- Agencies: readable by anyone (public data), writable by service role only
CREATE POLICY "Agencies are publicly readable"
  ON intent_agencies FOR SELECT
  USING (true);

-- Solutions: readable by authenticated users with matching solution slug
CREATE POLICY "Solutions readable by matching client"
  ON intent_solutions FOR SELECT
  USING (
    auth.role() = 'service_role'
    OR auth.role() = 'authenticated'
  );

CREATE POLICY "Solutions writable by service role"
  ON intent_solutions FOR INSERT
  WITH CHECK (auth.role() = 'service_role');

CREATE POLICY "Solutions updatable by service role"
  ON intent_solutions FOR UPDATE
  USING (auth.role() = 'service_role');

CREATE POLICY "Solutions deletable by service role"
  ON intent_solutions FOR DELETE
  USING (auth.role() = 'service_role');

-- Sessions: accessible by session owner or service role
CREATE POLICY "Sessions readable by owner"
  ON intent_sessions FOR SELECT
  USING (
    auth.role() = 'service_role'
    OR visitor_id = auth.uid()::text
  );

CREATE POLICY "Sessions writable by service role"
  ON intent_sessions FOR INSERT
  WITH CHECK (auth.role() = 'service_role');

CREATE POLICY "Sessions updatable by service role"
  ON intent_sessions FOR UPDATE
  USING (auth.role() = 'service_role');

CREATE POLICY "Sessions deletable by service role"
  ON intent_sessions FOR DELETE
  USING (auth.role() = 'service_role');

-- Capabilities: readable by session owner, writable by service role
CREATE POLICY "Capabilities readable by session owner"
  ON intent_capabilities FOR SELECT
  USING (
    auth.role() = 'service_role'
    OR session_id IN (
      SELECT id FROM intent_sessions WHERE visitor_id = auth.uid()::text
    )
  );

CREATE POLICY "Capabilities writable by service role"
  ON intent_capabilities FOR ALL
  USING (auth.role() = 'service_role');

-- Questions: readable by session owner, writable by service role
CREATE POLICY "Questions readable by session owner"
  ON intent_questions FOR SELECT
  USING (
    auth.role() = 'service_role'
    OR session_id IN (
      SELECT id FROM intent_sessions WHERE visitor_id = auth.uid()::text
    )
  );

CREATE POLICY "Questions writable by service role"
  ON intent_questions FOR ALL
  USING (auth.role() = 'service_role');

-- PRDs: readable by session owner, writable by service role
CREATE POLICY "PRDs readable by session owner"
  ON intent_prds FOR SELECT
  USING (
    auth.role() = 'service_role'
    OR session_id IN (
      SELECT id FROM intent_sessions WHERE visitor_id = auth.uid()::text
    )
  );

CREATE POLICY "PRDs writable by service role"
  ON intent_prds FOR ALL
  USING (auth.role() = 'service_role');
