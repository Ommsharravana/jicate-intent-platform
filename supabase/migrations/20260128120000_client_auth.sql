-- Migration: Add client authentication support
-- Run this in your Supabase SQL editor

-- Add client_user_id to solutions for linking to auth users
ALTER TABLE intent_solutions
ADD COLUMN IF NOT EXISTS client_user_id TEXT;

-- Add session_token to sessions for API authentication
ALTER TABLE intent_sessions
ADD COLUMN IF NOT EXISTS session_token TEXT;

-- Add index for faster session token lookups
CREATE INDEX IF NOT EXISTS idx_intent_sessions_token
ON intent_sessions(session_token);

-- Add index for faster visitor_id (user_id) lookups
CREATE INDEX IF NOT EXISTS idx_intent_sessions_visitor
ON intent_sessions(visitor_id);

-- Add index for faster solution client lookups
CREATE INDEX IF NOT EXISTS idx_intent_solutions_client_user
ON intent_solutions(client_user_id);
