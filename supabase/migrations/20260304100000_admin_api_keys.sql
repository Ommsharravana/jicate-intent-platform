-- Admin API Keys for B2A compliance
-- Enables external consumers (mobile, AI agents, scripts) to access admin API routes
CREATE TABLE IF NOT EXISTS admin_api_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key_hash text NOT NULL,
  key_prefix text NOT NULL, -- first 8 chars for identification
  name text NOT NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'admin' CHECK (role IN ('superadmin', 'jicate_admin', 'admin', 'builder')),
  scopes text[] DEFAULT '{}', -- future: granular permissions
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz,
  expires_at timestamptz
);

-- Index for fast key lookup
CREATE INDEX idx_admin_api_keys_hash ON admin_api_keys(key_hash) WHERE is_active = true;
CREATE INDEX idx_admin_api_keys_user ON admin_api_keys(user_id);

-- RLS
ALTER TABLE admin_api_keys ENABLE ROW LEVEL SECURITY;

-- Only service role can manage keys (API routes use service role client)
CREATE POLICY "Service role full access" ON admin_api_keys
  FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');
