-- Outstanding V7 codes can be reissued from the email verification screen.
-- Keep the permanent verification status in PostgreSQL.
ALTER TABLE users
    DROP COLUMN registration_otp_hash,
    DROP COLUMN registration_otp_expires,
    DROP COLUMN registration_otp_requested,
    DROP COLUMN registration_otp_attempts;
