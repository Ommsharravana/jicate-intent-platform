-- Add client website and company context fields to intent_solutions
-- These fields enable company-aware interview customization across ALL solution types

ALTER TABLE intent_solutions
  ADD COLUMN IF NOT EXISTS client_website TEXT,
  ADD COLUMN IF NOT EXISTS client_company_context TEXT;

-- Add a comment for documentation
COMMENT ON COLUMN intent_solutions.client_website IS 'Optional client company website URL for context enrichment';
COMMENT ON COLUMN intent_solutions.client_company_context IS 'Extracted or manually provided company context (industry, products, size, etc.) injected into interview system prompt';
