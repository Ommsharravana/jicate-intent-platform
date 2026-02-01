-- Migration: Add service types support for Services Hub integration
-- Created: 2026-02-01

-- 1. Add service_type to intent_solutions (what kind of service is this?)
ALTER TABLE intent_solutions
ADD COLUMN IF NOT EXISTS service_type TEXT DEFAULT 'software'
  CHECK (service_type IN ('software', 'training', 'content'));

-- 2. Add service_type to intent_sessions to track interview type
ALTER TABLE intent_sessions
ADD COLUMN IF NOT EXISTS service_type TEXT DEFAULT 'software'
  CHECK (service_type IN ('software', 'training', 'content'));

-- 3. Add training-specific details as JSONB
ALTER TABLE intent_sessions
ADD COLUMN IF NOT EXISTS training_details JSONB;

-- COMMENT: training_details structure:
-- {
--   "type": "workshop" | "phase1_champion" | "phase2_implementation" | "phase3_training" | "full_journey",
--   "track": "track_a" | "track_b",
--   "participant_count": number,
--   "location_preference": "on_site" | "remote" | "hybrid",
--   "scheduled_dates": ["2026-02-15"],
--   "industry_context": "manufacturing" | "healthcare" | etc,
--   "ai_readiness_level": "beginner" | "intermediate" | "advanced"
-- }

-- 4. Add content-specific details as JSONB
ALTER TABLE intent_sessions
ADD COLUMN IF NOT EXISTS content_details JSONB;

-- COMMENT: content_details structure:
-- {
--   "order_type": "video" | "social_media" | "presentation" | "writing" | "branding" | "podcast",
--   "quantity": number,
--   "style_references": ["url1", "url2"],
--   "brand_guidelines_url": "url",
--   "deadline": "2026-02-28",
--   "revision_rounds": 2
-- }

-- 5. Add partner pricing fields
ALTER TABLE intent_sessions
ADD COLUMN IF NOT EXISTS partner_status TEXT DEFAULT 'standard'
  CHECK (partner_status IN ('standard', 'yi', 'alumni', 'mou', 'referral'));

ALTER TABLE intent_sessions
ADD COLUMN IF NOT EXISTS partner_discount DECIMAL(3,2) DEFAULT 0.00;

-- 6. Add pricing calculations
ALTER TABLE intent_sessions
ADD COLUMN IF NOT EXISTS base_price DECIMAL(12,2);

ALTER TABLE intent_sessions
ADD COLUMN IF NOT EXISTS final_price DECIMAL(12,2);

-- 7. Update intent_solutions template constraint to include new service templates
ALTER TABLE intent_solutions
DROP CONSTRAINT IF EXISTS intent_solutions_template_check;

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

-- 8. Add estimated question ranges for UI
ALTER TABLE intent_solutions
ADD COLUMN IF NOT EXISTS estimated_questions_min INTEGER DEFAULT 60;

ALTER TABLE intent_solutions
ADD COLUMN IF NOT EXISTS estimated_questions_max INTEGER DEFAULT 100;

-- 9. Create index for filtering by service type
CREATE INDEX IF NOT EXISTS idx_solutions_service_type ON intent_solutions(service_type);
CREATE INDEX IF NOT EXISTS idx_sessions_service_type ON intent_sessions(service_type);

-- 10. Seed training and content templates (if using templates table approach)
-- Note: Skip this if solutions are created dynamically

-- DOWN (rollback)
-- ALTER TABLE intent_solutions DROP COLUMN IF EXISTS service_type;
-- ALTER TABLE intent_sessions DROP COLUMN IF EXISTS service_type;
-- ALTER TABLE intent_sessions DROP COLUMN IF EXISTS training_details;
-- ALTER TABLE intent_sessions DROP COLUMN IF EXISTS content_details;
-- ALTER TABLE intent_sessions DROP COLUMN IF EXISTS partner_status;
-- ALTER TABLE intent_sessions DROP COLUMN IF EXISTS partner_discount;
-- ALTER TABLE intent_sessions DROP COLUMN IF EXISTS base_price;
-- ALTER TABLE intent_sessions DROP COLUMN IF EXISTS final_price;
-- ALTER TABLE intent_solutions DROP COLUMN IF EXISTS estimated_questions_min;
-- ALTER TABLE intent_solutions DROP COLUMN IF EXISTS estimated_questions_max;
-- DROP INDEX IF EXISTS idx_solutions_service_type;
-- DROP INDEX IF EXISTS idx_sessions_service_type;
