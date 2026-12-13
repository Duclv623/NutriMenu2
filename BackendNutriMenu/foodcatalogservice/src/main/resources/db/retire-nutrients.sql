-- Run before Hibernate reads the tag collections, including when catalog seeding is disabled.
DO $migration$
DECLARE
    tbl text;
    tag_column text;
    check_name text;
    retired text[] := ARRAY['HIGH_SATURATED_FAT', 'HIGH_POTASSIUM', 'HIGH_PURINE'];
BEGIN
    PERFORM pg_advisory_xact_lock(8132, 6);
    FOR tbl, tag_column IN VALUES ('dish_medical_tags', 'medical_tag'), ('ingredient_allergens', 'allergen_tag') LOOP
        IF to_regclass(tbl) IS NULL THEN
            CONTINUE;
        END IF;
        check_name := tbl || '_' || tag_column || '_check';
        IF EXISTS (
            SELECT 1 FROM pg_constraint WHERE conrelid = to_regclass(tbl) AND conname = check_name
              AND pg_get_constraintdef(oid) !~ array_to_string(retired, '|')
        ) THEN
            CONTINUE;
        END IF;

        EXECUTE format('DELETE FROM %I WHERE %I = ANY ($1)', tbl, tag_column) USING retired;
        EXECUTE format('ALTER TABLE %I DROP CONSTRAINT IF EXISTS %I', tbl, check_name);
        EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (%I IN (
            ''HIGH_GI'', ''HIGH_GL'', ''HIGH_SODIUM'', ''ALLERGEN_SEAFOOD'', ''ALLERGEN_PEANUT'',
            ''ALLERGEN_EGG'', ''ALLERGEN_DAIRY'', ''ALLERGEN_SOY'', ''ALLERGEN_FISH'',
            ''ALLERGEN_NUT'', ''ALLERGEN_WHEAT'', ''VEGETARIAN''))', tbl, check_name, tag_column);
    END LOOP;

    FOREACH tbl IN ARRAY ARRAY['ingredients', 'dishes'] LOOP
        IF EXISTS (
            SELECT 1 FROM pg_attribute WHERE attrelid = to_regclass(tbl) AND NOT attisdropped
              AND attname IN ('saturated_fat_g', 'potassium_mg', 'purine_mg')
        ) THEN
            EXECUTE format('ALTER TABLE %I DROP COLUMN IF EXISTS saturated_fat_g,
                DROP COLUMN IF EXISTS potassium_mg, DROP COLUMN IF EXISTS purine_mg', tbl);
        END IF;
    END LOOP;
END;
$migration$;;
