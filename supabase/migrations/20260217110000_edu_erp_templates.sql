-- Add edu-erp-* templates for AI agentic ERP at any educational institution
-- Also adds institution_config JSONB column for institution-specific context

-- Drop existing constraint
ALTER TABLE intent_solutions
DROP CONSTRAINT IF EXISTS intent_solutions_template_check;

-- Re-create with all template variants including edu-erp-*
ALTER TABLE intent_solutions
ADD CONSTRAINT intent_solutions_template_check
CHECK (template IN (
  'generic',
  -- MyJKKN Platform (JKKN Institutions)
  'myjkkn-module',
  'myjkkn-module-ai-assisted',
  'myjkkn-module-agentic',
  'myjkkn-standalone',
  'myjkkn-standalone-ai-assisted',
  'myjkkn-standalone-agentic',
  'myjkkn-child-app',
  'myjkkn-child-app-ai-assisted',
  'myjkkn-child-app-agentic',
  -- Edu-ERP (Any Educational Institution)
  'edu-erp-module',
  'edu-erp-module-ai-assisted',
  'edu-erp-module-agentic',
  'edu-erp-standalone',
  'edu-erp-standalone-ai-assisted',
  'edu-erp-standalone-agentic',
  'edu-erp-child-app',
  'edu-erp-child-app-ai-assisted',
  'edu-erp-child-app-agentic',
  -- JICATE Services
  'service-software',
  'service-training',
  'service-content'
));

-- Add institution config column for edu-erp-* templates
ALTER TABLE intent_solutions
ADD COLUMN IF NOT EXISTS institution_config JSONB DEFAULT NULL;

COMMENT ON COLUMN intent_solutions.institution_config IS
'Institution configuration for edu-erp-* templates. Contains institution name, roles, terminology, etc.';
