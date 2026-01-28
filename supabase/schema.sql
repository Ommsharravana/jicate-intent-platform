-- Intent Interview Platform - Schema
-- Client: intent-interview
-- Shared Supabase: jicate-prototypes (ileccfzrcrkoglssvxgm)

-- =====================================================
-- REGISTER CLIENT
-- =====================================================
INSERT INTO client_registry (client_id, client_name, department, status)
VALUES (
  'intent-interview',
  'Intent Interview Platform',
  'JICATE-Products',
  'prototype'
) ON CONFLICT (client_id) DO NOTHING;

-- =====================================================
-- AGENCIES TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS intent_agencies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text UNIQUE NOT NULL,
  logo_url text,
  primary_color text DEFAULT '#0b6d41',
  settings jsonb DEFAULT '{}',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE intent_agencies ENABLE ROW LEVEL SECURITY;

-- Agencies are public readable (for branding on interview pages)
CREATE POLICY "intent_agencies_public_read" ON intent_agencies
  FOR SELECT USING (true);

CREATE POLICY "intent_agencies_auth_write" ON intent_agencies
  FOR ALL USING (
    (SELECT raw_user_meta_data->>'client_id' FROM auth.users WHERE id = auth.uid()) = 'intent-interview'
  );

-- =====================================================
-- PROJECTS TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS intent_solutions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id uuid REFERENCES intent_agencies(id) ON DELETE CASCADE,
  name text NOT NULL,
  slug text NOT NULL,
  client_name text,
  client_email text,
  status text DEFAULT 'active' CHECK (status IN ('active', 'completed', 'expired', 'archived')),
  settings jsonb DEFAULT '{}',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE(agency_id, slug)
);

ALTER TABLE intent_solutions ENABLE ROW LEVEL SECURITY;

-- Solutions are public readable (for interview pages)
CREATE POLICY "intent_solutions_public_read" ON intent_solutions
  FOR SELECT USING (true);

CREATE POLICY "intent_solutions_auth_write" ON intent_solutions
  FOR ALL USING (
    (SELECT raw_user_meta_data->>'client_id' FROM auth.users WHERE id = auth.uid()) = 'intent-interview'
  );

-- =====================================================
-- SESSIONS TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS intent_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  solution_id uuid REFERENCES intent_solutions(id) ON DELETE CASCADE,
  visitor_id text, -- anonymous visitor tracking
  status text DEFAULT 'not_started' CHECK (status IN (
    'not_started', 'brief_submitted', 'capabilities_confirmed',
    'interviewing', 'completed', 'prd_generated', 'submitted', 'expired'
  )),
  brief text,
  brief_word_count integer,
  current_capability_id uuid,
  current_question_index integer DEFAULT 0,
  total_questions integer DEFAULT 0,
  answered_questions integer DEFAULT 0,
  agent_state jsonb DEFAULT '{}',
  started_at timestamptz,
  completed_at timestamptz,
  last_active_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now()
);

ALTER TABLE intent_sessions ENABLE ROW LEVEL SECURITY;

-- Sessions are accessible by visitor_id cookie match
CREATE POLICY "intent_sessions_visitor_access" ON intent_sessions
  FOR ALL USING (true); -- Public for MVP, tighten later with visitor_id

-- =====================================================
-- CAPABILITIES TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS intent_capabilities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid REFERENCES intent_sessions(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  user_type text,
  order_index integer DEFAULT 0,
  status text DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed')),
  question_count integer DEFAULT 0,
  answered_count integer DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE intent_capabilities ENABLE ROW LEVEL SECURITY;

CREATE POLICY "intent_capabilities_access" ON intent_capabilities
  FOR ALL USING (true);

-- =====================================================
-- QUESTIONS TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS intent_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid REFERENCES intent_sessions(id) ON DELETE CASCADE,
  capability_id uuid REFERENCES intent_capabilities(id) ON DELETE CASCADE,
  territory text NOT NULL CHECK (territory IN (
    'true_goal', 'who_when', 'current_state', 'happy_path', 'sad_path',
    'recovery', 'edge_cases', 'permissions', 'data_needs', 'connections', 'success_metrics'
  )),
  question_text text NOT NULL,
  options jsonb NOT NULL DEFAULT '[]',
  answer text,
  answer_type text CHECK (answer_type IN ('selected', 'custom', 'multi_select')),
  custom_text text,
  order_index integer DEFAULT 0,
  answered_at timestamptz,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE intent_questions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "intent_questions_access" ON intent_questions
  FOR ALL USING (true);

-- =====================================================
-- PRDS TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS intent_prds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid REFERENCES intent_sessions(id) ON DELETE CASCADE,
  content text NOT NULL,
  version integer DEFAULT 1,
  generation_time_ms integer,
  generated_at timestamptz DEFAULT now(),
  submitted_at timestamptz
);

ALTER TABLE intent_prds ENABLE ROW LEVEL SECURITY;

CREATE POLICY "intent_prds_access" ON intent_prds
  FOR ALL USING (true);

-- =====================================================
-- INDEXES
-- =====================================================
CREATE INDEX IF NOT EXISTS idx_intent_solutions_slug ON intent_solutions(slug);
CREATE INDEX IF NOT EXISTS idx_intent_sessions_solution ON intent_sessions(solution_id);
CREATE INDEX IF NOT EXISTS idx_intent_sessions_visitor ON intent_sessions(visitor_id);
CREATE INDEX IF NOT EXISTS idx_intent_capabilities_session ON intent_capabilities(session_id);
CREATE INDEX IF NOT EXISTS idx_intent_questions_session ON intent_questions(session_id);
CREATE INDEX IF NOT EXISTS idx_intent_questions_capability ON intent_questions(capability_id);

-- =====================================================
-- SEED DATA: Demo Agency and Solution
-- =====================================================
INSERT INTO intent_agencies (id, name, slug, primary_color)
VALUES (
  'a0000001-0000-0000-0000-000000000001',
  'JICATE Solutions',
  'jicate',
  '#0b6d41'
) ON CONFLICT (slug) DO NOTHING;

INSERT INTO intent_solutions (id, agency_id, name, slug, client_name, client_email, status)
VALUES (
  'b0000001-0000-0000-0000-000000000001',
  'a0000001-0000-0000-0000-000000000001',
  'pApAmA - Food Token Platform',
  'papama',
  'Ramesh Bafna',
  'ramesh@example.com',
  'active'
) ON CONFLICT (agency_id, slug) DO NOTHING;
