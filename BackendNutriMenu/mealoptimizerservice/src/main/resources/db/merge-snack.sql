-- Run atomically before Hibernate reads enums. Fresh databases are created by Hibernate.
DO $migration$
DECLARE
    tbl text;
    check_name text;
BEGIN
    PERFORM pg_advisory_xact_lock(8132, 5);
    FOREACH tbl IN ARRAY ARRAY['meal_slot_templates', 'meal_plan_items', 'curated_fallback_items'] LOOP
        check_name := tbl || '_meal_slot_check';
        IF to_regclass(tbl) IS NULL OR EXISTS (
            SELECT 1 FROM pg_constraint
            WHERE conrelid = to_regclass(tbl) AND conname = check_name
              AND pg_get_constraintdef(oid) !~ 'MORNING_SNACK|AFTERNOON_SNACK'
        ) THEN
            CONTINUE;
        END IF;

        EXECUTE format('ALTER TABLE %I DROP CONSTRAINT IF EXISTS %I', tbl, check_name);
        IF tbl = 'meal_slot_templates' THEN
            -- Only template slots are unique. Preserve the existing row for a single snack.
            WITH split AS (
                SELECT template_code, min(id) AS keep_id, sum(calorie_ratio_pct) AS total_pct
                FROM meal_slot_templates
                WHERE meal_slot IN ('MORNING_SNACK', 'AFTERNOON_SNACK', 'SNACK')
                GROUP BY template_code HAVING count(*) > 1
            )
            UPDATE meal_slot_templates t
            SET calorie_ratio_pct = CASE WHEN t.template_code = 'STANDARD_4_MEALS' THEN 10 ELSE split.total_pct END
            FROM split WHERE t.id = split.keep_id;

            DELETE FROM meal_slot_templates t USING meal_slot_templates earlier
            WHERE earlier.template_code = t.template_code AND earlier.id < t.id
              AND earlier.meal_slot IN ('MORNING_SNACK', 'AFTERNOON_SNACK', 'SNACK')
              AND t.meal_slot IN ('MORNING_SNACK', 'AFTERNOON_SNACK', 'SNACK');
        END IF;

        -- Every historical plan item keeps its ID, portion, status and nutrient snapshot.
        EXECUTE format('UPDATE %I SET meal_slot = ''SNACK'' WHERE meal_slot IN (''MORNING_SNACK'', ''AFTERNOON_SNACK'')', tbl);
        EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (meal_slot IN (''BREAKFAST'', ''LUNCH'', ''SNACK'', ''DINNER''))',
                       tbl, check_name);
    END LOOP;
END;
$migration$;;
