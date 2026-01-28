-- Add solution template support for MyJKKN and other template types
-- Templates customize the interview system prompt and output format

-- Add template column to solutions
ALTER TABLE intent_solutions
ADD COLUMN IF NOT EXISTS template text DEFAULT 'generic'
CHECK (template IN ('generic', 'myjkkn-module', 'myjkkn-standalone', 'myjkkn-child-app'));

-- Add index for template filtering
CREATE INDEX IF NOT EXISTS idx_intent_solutions_template ON intent_solutions(template);
