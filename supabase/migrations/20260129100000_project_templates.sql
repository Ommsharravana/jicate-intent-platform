-- Add project template support for MyJKKN and other template types
-- Templates customize the interview system prompt and output format

-- Add template column to projects
ALTER TABLE intent_projects
ADD COLUMN IF NOT EXISTS template text DEFAULT 'generic'
CHECK (template IN ('generic', 'myjkkn-module', 'myjkkn-standalone', 'myjkkn-child-app'));

-- Add index for template filtering
CREATE INDEX IF NOT EXISTS idx_intent_projects_template ON intent_projects(template);
