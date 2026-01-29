-- User Context: Capture who the user is before interview starts
-- Helps AI ask better, more targeted questions

-- Add user context field to sessions
ALTER TABLE intent_sessions ADD COLUMN IF NOT EXISTS user_context jsonb DEFAULT NULL;

-- Structure:
-- {
--   "technical_level": "non_technical" | "somewhat_technical" | "developer",
--   "role": "business_owner" | "manager" | "end_user" | "developer",
--   "audience": "myself" | "my_team" | "my_customers"
-- }
