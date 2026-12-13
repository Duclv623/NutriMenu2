-- Preserve every existing pace and calculation until the owner opts in.
ALTER TABLE user_profiles
    ADD COLUMN energy_formula varchar(16) NOT NULL DEFAULT 'FIXED_V1'
        CHECK (energy_formula IN ('FIXED_V1', 'PERCENT_V2')),
    ADD COLUMN unintentional_weight_loss boolean,
    ADD COLUMN gain_review_confirmed boolean NOT NULL DEFAULT false,
    ADD COLUMN energy_review_started_on date;

ALTER TABLE user_profiles ALTER COLUMN energy_formula SET DEFAULT 'PERCENT_V2';
