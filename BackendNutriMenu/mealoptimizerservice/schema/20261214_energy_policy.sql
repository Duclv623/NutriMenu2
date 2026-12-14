-- Existing NULL versions keep their original 10% daily tolerance.
ALTER TABLE meal_plans ADD COLUMN IF NOT EXISTS energy_policy_version integer;
