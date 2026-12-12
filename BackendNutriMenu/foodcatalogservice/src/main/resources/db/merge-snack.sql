-- Runs before Hibernate and the seeders. Hibernate creates the new check on a fresh database.
DO $migration$
BEGIN
    PERFORM pg_advisory_xact_lock(8132, 4);
    IF to_regclass('dish_meal_slots') IS NULL OR EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = to_regclass('dish_meal_slots') AND conname = 'dish_meal_slots_meal_slot_check'
          AND pg_get_constraintdef(oid) !~ 'MORNING_SNACK|AFTERNOON_SNACK'
    ) THEN
        RETURN;
    END IF;

    ALTER TABLE dish_meal_slots DROP CONSTRAINT IF EXISTS dish_meal_slots_meal_slot_check;
    -- A dish can have both old labels. Keep a single association, including for personal recipes.
    INSERT INTO dish_meal_slots (dish_id, meal_slot)
        SELECT DISTINCT dish_id, 'SNACK' FROM dish_meal_slots
        WHERE meal_slot IN ('MORNING_SNACK', 'AFTERNOON_SNACK')
        ON CONFLICT DO NOTHING;
    DELETE FROM dish_meal_slots WHERE meal_slot IN ('MORNING_SNACK', 'AFTERNOON_SNACK');
    ALTER TABLE dish_meal_slots ADD CONSTRAINT dish_meal_slots_meal_slot_check
        CHECK (meal_slot IN ('BREAKFAST', 'LUNCH', 'SNACK', 'DINNER'));
END;
$migration$;;
