-- Add validation cost tracking to solutions
ALTER TABLE intent_solutions 
ADD COLUMN IF NOT EXISTS validation_cost jsonb DEFAULT NULL;

-- Structure: { "inputTokens": number, "outputTokens": number, "totalCost": number, "validatedAt": timestamp }

COMMENT ON COLUMN intent_solutions.validation_cost IS 'API cost from running FST validation analysis';
