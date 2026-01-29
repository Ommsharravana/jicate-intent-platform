-- Many-to-many relationship between solutions and builders
-- Allows multiple builders per solution and multiple solutions per builder

-- Create junction table
CREATE TABLE IF NOT EXISTS solution_builder_assignments (
  solution_id uuid NOT NULL REFERENCES intent_solutions(id) ON DELETE CASCADE,
  builder_user_id uuid NOT NULL,
  assigned_at timestamptz DEFAULT now(),
  PRIMARY KEY (solution_id, builder_user_id)
);

-- Index for lookups by builder
CREATE INDEX IF NOT EXISTS idx_solution_builder_by_builder 
  ON solution_builder_assignments(builder_user_id);

-- Migrate existing single assignments to new table
INSERT INTO solution_builder_assignments (solution_id, builder_user_id, assigned_at)
SELECT id, builder_user_id, now()
FROM intent_solutions
WHERE builder_user_id IS NOT NULL
ON CONFLICT DO NOTHING;

-- Note: We keep builder_user_id column for now for backward compatibility
-- Can be removed in a future migration after verifying the new system works

-- RLS policies for the junction table
ALTER TABLE solution_builder_assignments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage all assignments" ON solution_builder_assignments
  FOR ALL
  USING (
    auth.jwt() -> 'user_metadata' ->> 'role' = 'admin'
  );

CREATE POLICY "Builders can view their assignments" ON solution_builder_assignments
  FOR SELECT
  USING (
    builder_user_id = auth.uid()
  );
