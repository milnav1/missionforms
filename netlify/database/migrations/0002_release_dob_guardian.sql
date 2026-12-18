-- Media release: signer date of birth, plus parent/legal guardian
-- details and signature when the signer is under 18.

ALTER TABLE releases ADD COLUMN IF NOT EXISTS date_of_birth DATE;
ALTER TABLE releases ADD COLUMN IF NOT EXISTS is_minor BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE releases ADD COLUMN IF NOT EXISTS guardian_name TEXT;
ALTER TABLE releases ADD COLUMN IF NOT EXISTS guardian_relationship TEXT;
ALTER TABLE releases ADD COLUMN IF NOT EXISTS guardian_signature_key TEXT;
