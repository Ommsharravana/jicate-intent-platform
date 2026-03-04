-- Add client phone number for WhatsApp notifications
ALTER TABLE intent_solutions ADD COLUMN IF NOT EXISTS client_phone TEXT DEFAULT NULL;
