-- Upgrade the optimizer only. The food catalog continues to use a single SNACK group.
-- New tables are created by Hibernate with the six values from MealSlot.
DO $migration$
DECLARE
    tbl text;
    check_name text;
BEGIN
    PERFORM pg_advisory_xact_lock(8132, 5);
    FOREACH tbl IN ARRAY ARRAY['meal_slot_templates', 'meal_plan_items'] LOOP
        check_name := tbl || '_meal_slot_check';
        IF to_regclass(tbl) IS NULL OR EXISTS (
            SELECT 1 FROM pg_constraint
            WHERE conrelid = to_regclass(tbl) AND conname = check_name
              AND pg_get_constraintdef(oid) LIKE '%EVENING_SNACK%'
        ) THEN
            CONTINUE;
        END IF;

        EXECUTE format('ALTER TABLE %I DROP CONSTRAINT IF EXISTS %I', tbl, check_name);
        -- The previous single snack was served at 15:00. Preserve IDs and snapshots.
        EXECUTE format('UPDATE %I SET meal_slot = ''AFTERNOON_SNACK'' WHERE meal_slot = ''SNACK''', tbl);
        EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (meal_slot IN (
                ''BREAKFAST'', ''MORNING_SNACK'', ''LUNCH'', ''AFTERNOON_SNACK'', ''DINNER'', ''EVENING_SNACK''))',
                tbl, check_name);
    END LOOP;
END;
$migration$;;
