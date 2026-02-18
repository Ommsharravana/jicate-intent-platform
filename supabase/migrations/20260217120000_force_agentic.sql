-- Add force_agentic toggle for generic/JICATE solutions
-- When true, forces agentic interview questions regardless of brief keyword detection
ALTER TABLE intent_solutions ADD COLUMN IF NOT EXISTS force_agentic boolean DEFAULT false;
