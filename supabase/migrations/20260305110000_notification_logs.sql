-- Notification logs table for tracking all sent notifications
CREATE TABLE IF NOT EXISTS notification_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  solution_id UUID NOT NULL REFERENCES intent_solutions(id) ON DELETE CASCADE,
  event TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('email', 'whatsapp')),
  recipient_type TEXT NOT NULL CHECK (recipient_type IN ('client', 'admin')),
  recipient TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'delivered', 'failed', 'bounced', 'complained', 'skipped')),
  subject TEXT,
  message_preview TEXT,
  external_id TEXT,
  error_message TEXT,
  delivered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes for common queries
CREATE INDEX idx_notification_logs_solution_id ON notification_logs(solution_id);
CREATE INDEX idx_notification_logs_external_id ON notification_logs(external_id) WHERE external_id IS NOT NULL;
CREATE INDEX idx_notification_logs_created_at ON notification_logs(created_at DESC);

-- RLS: allow service role full access (all notification operations are server-side)
ALTER TABLE notification_logs ENABLE ROW LEVEL SECURITY;

-- Admin users can read notification logs
CREATE POLICY "Admin users can read notification logs"
  ON notification_logs FOR SELECT
  USING (true);

-- Service role can insert/update (via server-side operations)
CREATE POLICY "Service role can insert notification logs"
  ON notification_logs FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Service role can update notification logs"
  ON notification_logs FOR UPDATE
  USING (true);
