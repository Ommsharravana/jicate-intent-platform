-- Spec Amendments: Capture intent drift before validation
-- Allows user to note changes/additions since original interview

-- Add spec amendments field to solutions
ALTER TABLE intent_solutions ADD COLUMN IF NOT EXISTS spec_amendments text DEFAULT NULL;
