-- The solver DTO now derives tenths from the per-serving nutrient columns.
DO $migration$
BEGIN
    PERFORM pg_advisory_xact_lock(8132, 8);
    IF EXISTS (
        SELECT 1 FROM pg_attribute
        WHERE attrelid = to_regclass('dishes') AND NOT attisdropped
          AND attname IN ('calories_scaled_x10', 'net_carb_scaled_x10', 'fiber_scaled_x10',
                          'protein_scaled_x10', 'fat_scaled_x10', 'gl_scaled_x10',
                          'sodium_scaled_x10', 'cholesterol_scaled_x10')
    ) THEN
        ALTER TABLE dishes
            DROP COLUMN IF EXISTS calories_scaled_x10,
            DROP COLUMN IF EXISTS net_carb_scaled_x10,
            DROP COLUMN IF EXISTS fiber_scaled_x10,
            DROP COLUMN IF EXISTS protein_scaled_x10,
            DROP COLUMN IF EXISTS fat_scaled_x10,
            DROP COLUMN IF EXISTS gl_scaled_x10,
            DROP COLUMN IF EXISTS sodium_scaled_x10,
            DROP COLUMN IF EXISTS cholesterol_scaled_x10;
    END IF;
END;
$migration$;;
