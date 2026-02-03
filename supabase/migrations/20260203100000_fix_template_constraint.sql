-- Fix: Drop old constraint name and add new template values
-- The original constraint was created when table was named intent_projects
-- so it has the name intent_projects_template_check instead of intent_solutions_template_check

-- Drop the OLD constraint (from when table was named intent_projects)
ALTER TABLE intent_solutions
DROP CONSTRAINT IF EXISTS intent_projects_template_check;

-- Drop any existing new constraint (in case it was partially applied)
ALTER TABLE intent_solutions
DROP CONSTRAINT IF EXISTS intent_solutions_template_check;

-- Add the constraint with all template types
ALTER TABLE intent_solutions
ADD CONSTRAINT intent_solutions_template_check
CHECK (template IN (
  'generic',
  'myjkkn-module',
  'myjkkn-standalone',
  'myjkkn-child-app',
  'service-software',
  'service-training',
  'service-content'
));
