-- Run with older instances stopped. Flyway runs this migration in one transaction.
LOCK TABLE users, workspace_accounts, user_profiles, user_allergies,
    user_restricted_ingredients, user_preferences, recovery_alias IN ACCESS EXCLUSIVE MODE;

-- V6+ requests live in Redis. Do not discard a legacy OTP that is still valid.
DO $$
BEGIN
    IF EXISTS (SELECT FROM users WHERE otp_hash IS NOT NULL AND recovery_expires > now()) THEN
        RAISE EXCEPTION 'Legacy password OTP still active. Retry migration after it expires.';
    END IF;
END $$;

ALTER TABLE users RENAME TO accounts;
ALTER TABLE accounts RENAME CONSTRAINT users_pkey TO accounts_pkey;
ALTER TABLE accounts RENAME CONSTRAINT users_email_key TO accounts_email_key;
ALTER TABLE accounts RENAME CONSTRAINT users_recovery_digest_key TO accounts_recovery_digest_key;
ALTER TABLE accounts RENAME CONSTRAINT users_role_check TO accounts_role_check;
ALTER TABLE accounts
    ADD COLUMN service_user_id BIGINT,
    ADD COLUMN state JSONB NOT NULL DEFAULT '{}',
    DROP COLUMN otp_hash,
    DROP COLUMN recovery_requested,
    DROP COLUMN recovery_attempts;

UPDATE accounts a SET service_user_id = w.service_user_id, state = w.state::jsonb
FROM workspace_accounts w WHERE w.account_id = a.id;

-- Preserve both assigned IDs and the high-water mark, even after account deletions.
CREATE SEQUENCE accounts_service_user_id_seq START WITH 2000000000 OWNED BY accounts.service_user_id;
SELECT setval('accounts_service_user_id_seq',
    GREATEST(2000000000, (SELECT max(service_user_id) + 1 FROM accounts),
        (SELECT last_value + CASE WHEN is_called THEN 1 ELSE 0 END
         FROM workspace_accounts_service_user_id_seq)), false);
ALTER TABLE accounts ALTER COLUMN service_user_id SET DEFAULT nextval('accounts_service_user_id_seq');
UPDATE accounts SET service_user_id = DEFAULT WHERE service_user_id IS NULL;
ALTER TABLE accounts ALTER COLUMN service_user_id SET NOT NULL, ADD UNIQUE (service_user_id);

ALTER TABLE user_profiles RENAME TO users;
ALTER TABLE users RENAME COLUMN user_id TO account_id;
ALTER TABLE users RENAME CONSTRAINT user_profiles_pkey TO users_pkey;
ALTER TABLE users RENAME CONSTRAINT user_profiles_user_id_fkey TO users_account_id_fkey;
ALTER TABLE users
    ADD COLUMN allergies VARCHAR(100)[] NOT NULL DEFAULT '{}',
    ADD COLUMN restricted_ingredients VARCHAR(100)[] NOT NULL DEFAULT '{}',
    ADD COLUMN preferences VARCHAR(100)[] NOT NULL DEFAULT '{}';

UPDATE users u SET
    allergies = ARRAY(SELECT ingredient FROM user_allergies WHERE user_id = u.account_id ORDER BY ingredient),
    restricted_ingredients = ARRAY(SELECT ingredient FROM user_restricted_ingredients WHERE user_id = u.account_id ORDER BY ingredient),
    preferences = ARRAY(SELECT preference FROM user_preferences WHERE user_id = u.account_id ORDER BY preference);

DROP TABLE user_allergies, user_restricted_ingredients, user_preferences, workspace_accounts, recovery_alias;
