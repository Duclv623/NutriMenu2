-- Keep historical plans and their portions. Only retire the obsolete tag associations.
DO $migration$
BEGIN
    PERFORM pg_advisory_xact_lock(8132, 7);
    IF to_regclass('meal_plan_contraindications') IS NULL OR EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = to_regclass('meal_plan_contraindications')
          AND conname = 'meal_plan_contraindications_medical_tag_check'
          AND pg_get_constraintdef(oid) LIKE '%ALLERGEN_FISH%'
          AND pg_get_constraintdef(oid) !~ 'HIGH_SATURATED_FAT|HIGH_POTASSIUM|HIGH_PURINE'
    ) THEN
        RETURN;
    END IF;

    DELETE FROM meal_plan_contraindications
        WHERE medical_tag IN ('HIGH_SATURATED_FAT', 'HIGH_POTASSIUM', 'HIGH_PURINE');
    ALTER TABLE meal_plan_contraindications
        DROP CONSTRAINT IF EXISTS meal_plan_contraindications_medical_tag_check,
        ADD CONSTRAINT meal_plan_contraindications_medical_tag_check CHECK (medical_tag IN (
            'HIGH_GI', 'HIGH_GL', 'HIGH_SODIUM', 'ALLERGEN_SEAFOOD', 'ALLERGEN_PEANUT',
            'ALLERGEN_EGG', 'ALLERGEN_DAIRY', 'ALLERGEN_SOY', 'ALLERGEN_FISH',
            'ALLERGEN_NUT', 'ALLERGEN_WHEAT', 'VEGETARIAN'));
END;
$migration$;;
