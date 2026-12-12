-- V8 shipped independently on the two branches. Apply only the missing changes.
ALTER TABLE user_profiles
    ADD COLUMN IF NOT EXISTS weight_pace varchar(12) NOT NULL DEFAULT 'MODERATE'
        CHECK (weight_pace IN ('GRADUAL', 'MODERATE', 'STRONG'));

-- Verification status stays in users. Pending codes must be reissued in Redis.
ALTER TABLE users
    DROP COLUMN IF EXISTS registration_otp_hash,
    DROP COLUMN IF EXISTS registration_otp_expires,
    DROP COLUMN IF EXISTS registration_otp_requested,
    DROP COLUMN IF EXISTS registration_otp_attempts;
