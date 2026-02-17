-- Add AI capability level variants for MyJKKN templates
-- Each base template (module, standalone, child-app) gets two AI variants:
--   -ai-assisted: AI provides recommendations and alerts
--   -agentic: Fully autonomous AI behavior

-- Drop existing constraint
ALTER TABLE intent_solutions
DROP CONSTRAINT IF EXISTS intent_solutions_template_check;

-- Re-create with all template variants
ALTER TABLE intent_solutions
ADD CONSTRAINT intent_solutions_template_check
CHECK (template IN (
  'generic',
  'myjkkn-module',
  'myjkkn-module-ai-assisted',
  'myjkkn-module-agentic',
  'myjkkn-standalone',
  'myjkkn-standalone-ai-assisted',
  'myjkkn-standalone-agentic',
  'myjkkn-child-app',
  'myjkkn-child-app-ai-assisted',
  'myjkkn-child-app-agentic',
  'service-software',
  'service-training',
  'service-content'
));
