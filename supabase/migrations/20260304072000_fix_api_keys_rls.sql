-- Fix: RLS policy on admin_api_keys was USING (true) which grants ALL authenticated users access
-- Correct: Only service_role should access this table (API routes use createServiceRoleClient)
DROP POLICY IF EXISTS "Service role full access" ON admin_api_keys;
CREATE POLICY "Service role full access" ON admin_api_keys
  FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');
