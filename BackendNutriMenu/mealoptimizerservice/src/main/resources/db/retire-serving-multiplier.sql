-- Preserve the integer number of half portions for every historical item.
DO $migration$
BEGIN
    PERFORM pg_advisory_xact_lock(8132, 9);
    IF EXISTS (
        SELECT 1 FROM pg_attribute
        WHERE attrelid = to_regclass('meal_plan_items') AND NOT attisdropped
          AND attname = 'serving_multiplier'
    ) THEN
        LOCK TABLE meal_plan_items IN ACCESS EXCLUSIVE MODE;
        IF EXISTS (
            SELECT 1 FROM meal_plan_items
            WHERE serving_scaled_x2 IS NULL OR serving_multiplier IS DISTINCT FROM serving_scaled_x2 / 2.0
        ) THEN
            RAISE EXCEPTION 'Resolve inconsistent serving multipliers before upgrading meal_plan_items';
        END IF;
        ALTER TABLE meal_plan_items DROP COLUMN serving_multiplier;
    END IF;
END;
$migration$;;
