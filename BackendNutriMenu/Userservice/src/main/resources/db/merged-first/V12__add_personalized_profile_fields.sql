-- NutriMenu3 already merged accounts and profiles in V9 after the Redis V8.
-- Apply the same profile defaults as the V9-V11 path, without moving data again.
ALTER TABLE users
    ADD COLUMN stable_type2_only boolean NOT NULL DEFAULT false,
    ADD COLUMN weight_pace varchar(12) NOT NULL DEFAULT 'MODERATE'
        CHECK (weight_pace IN ('GRADUAL', 'MODERATE', 'STRONG')),
    ADD COLUMN energy_formula varchar(16) NOT NULL DEFAULT 'FIXED_V1'
        CHECK (energy_formula IN ('FIXED_V1', 'PERCENT_V2')),
    ADD COLUMN unintentional_weight_loss boolean,
    ADD COLUMN gain_review_confirmed boolean NOT NULL DEFAULT false,
    ADD COLUMN energy_review_started_on date;

ALTER TABLE users ALTER COLUMN energy_formula SET DEFAULT 'PERCENT_V2';
