-- Notification audit log
CREATE TABLE notification_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  solution_id UUID NOT NULL REFERENCES intent_solutions(id) ON DELETE CASCADE,
  event TEXT NOT NULL,           -- solution_created, interview_submitted, followup_ready, followup_answered
  channel TEXT NOT NULL,         -- email, whatsapp
  recipient_type TEXT NOT NULL,  -- client, admin
  recipient TEXT NOT NULL,       -- email address or phone number
  status TEXT NOT NULL DEFAULT 'pending',  -- pending, sent, delivered, bounced, failed, complained, skipped
  subject TEXT,                  -- email subject line (null for whatsapp)
  message_preview TEXT,          -- first ~200 chars of message body
  external_id TEXT,              -- Resend message ID for delivery tracking
  error_message TEXT,            -- error details when status is failed
  metadata JSONB DEFAULT '{}',  -- any additional context
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  delivered_at TIMESTAMPTZ,     -- when delivery confirmed (from webhook)
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Fast lookups for admin UI (per-solution notification history)
CREATE INDEX idx_notification_logs_solution ON notification_logs(solution_id, created_at DESC);

-- Webhook lookups by Resend message ID
CREATE INDEX idx_notification_logs_external_id ON notification_logs(external_id) WHERE external_id IS NOT NULL;

-- Enable RLS
ALTER TABLE notification_logs ENABLE ROW LEVEL SECURITY;

-- Service role only (API routes use service role client)
CREATE POLICY "Service role full access" ON notification_logs
  FOR ALL USING (true) WITH CHECK (true);

-- Auto-update updated_at
CREATE OR REPLACE FUNCTION update_notification_logs_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER notification_logs_updated_at
  BEFORE UPDATE ON notification_logs
  FOR EACH ROW
  EXECUTE FUNCTION update_notification_logs_updated_at();
