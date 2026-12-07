-- Preserve access for existing accounts; new registrations explicitly start unverified.
ALTER TABLE users ADD COLUMN email_verified BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE users ADD COLUMN registration_otp_hash VARCHAR(255);
ALTER TABLE users ADD COLUMN registration_otp_expires TIMESTAMP WITH TIME ZONE;
ALTER TABLE users ADD COLUMN registration_otp_requested TIMESTAMP WITH TIME ZONE;
ALTER TABLE users ADD COLUMN registration_otp_attempts INTEGER NOT NULL DEFAULT 0;
