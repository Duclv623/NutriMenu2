package com.example.mealoptimizerservice.config;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;

import java.sql.DriverManager;

import static org.junit.jupiter.api.Assertions.*;

@EnabledIfEnvironmentVariable(named = "OPTIMIZER_TEST_DB_URL", matches = "jdbc:postgresql://.+")
class PlanTagMigrationTest {
    @Test
    void oldSnackBecomesAfternoonAndRestartPreservesAllThreeTimes() throws Exception {
        try (var connection = DriverManager.getConnection(System.getenv("OPTIMIZER_TEST_DB_URL"),
                System.getenv("DB_USERNAME"), System.getenv("DB_PASSWORD"));
             var sql = connection.createStatement()) {
            connection.setAutoCommit(false);
            var tables = java.util.List.of("meal_slot_templates", "meal_plan_items");
            for (String table : tables) {
                sql.execute("CREATE TEMP TABLE " + table + " (id bigint, meal_slot varchar(30) "
                        + "CHECK (meal_slot IN ('BREAKFAST','LUNCH','SNACK','DINNER'))) ON COMMIT DROP");
                sql.execute("INSERT INTO " + table + " VALUES (1, 'SNACK')");
            }
            var script = new ResourceDatabasePopulator(new ClassPathResource("db/merge-snack.sql"));
            script.setSeparator(";;");
            script.populate(connection);
            for (String table : tables)
                sql.execute("INSERT INTO " + table + " VALUES (2, 'MORNING_SNACK'), (3, 'EVENING_SNACK')");
            script.populate(connection);
            for (String table : tables) {
                try (var rows = sql.executeQuery("SELECT meal_slot FROM " + table + " ORDER BY id")) {
                    for (String slot : java.util.List.of("AFTERNOON_SNACK", "MORNING_SNACK", "EVENING_SNACK")) {
                        assertTrue(rows.next());
                        assertEquals(slot, rows.getString(1));
                    }
                    assertFalse(rows.next());
                }
            }
            connection.rollback();
        }
    }

    @Test
    void energyPolicyUpgradeLeavesExistingPlansUnversioned() throws Exception {
        try (var connection = DriverManager.getConnection(System.getenv("OPTIMIZER_TEST_DB_URL"),
                System.getenv("DB_USERNAME"), System.getenv("DB_PASSWORD"));
             var sql = connection.createStatement()) {
            connection.setAutoCommit(false);
            sql.execute("CREATE TEMP TABLE meal_plans (id bigint) ON COMMIT DROP");
            sql.execute("INSERT INTO meal_plans VALUES (1)");
            String upgrade = java.nio.file.Files.readString(java.nio.file.Path.of("schema/20261214_energy_policy.sql"));
            sql.execute(upgrade);
            sql.execute(upgrade);
            sql.execute("INSERT INTO meal_plans VALUES (2, 2)");
            try (var rows = sql.executeQuery("SELECT energy_policy_version FROM meal_plans ORDER BY id")) {
                assertTrue(rows.next());
                assertNull(rows.getObject(1));
                assertTrue(rows.next());
                assertEquals(2, rows.getInt(1));
            }
            connection.rollback();
        }
    }

    @Test
    void repeatedUpgradePreservesPlanIdsAndAllergies() throws Exception {
        try (var connection = DriverManager.getConnection(System.getenv("OPTIMIZER_TEST_DB_URL"),
                System.getenv("DB_USERNAME"), System.getenv("DB_PASSWORD"));
             var sql = connection.createStatement()) {
            connection.setAutoCommit(false);
            sql.execute("""
                    CREATE TEMP TABLE meal_plan_contraindications (
                        plan_id bigint, medical_tag varchar(30) CHECK (medical_tag IN
                        ('HIGH_SATURATED_FAT','HIGH_PURINE','HIGH_POTASSIUM','ALLERGEN_EGG','ALLERGEN_FISH'))
                    ) ON COMMIT DROP
                    """);
            sql.execute("""
                    INSERT INTO meal_plan_contraindications VALUES (5,'HIGH_SATURATED_FAT'),
                        (5,'HIGH_PURINE'), (6,'HIGH_POTASSIUM'), (5,'ALLERGEN_EGG'), (6,'ALLERGEN_FISH')
                    """);
            var script = new ResourceDatabasePopulator(new ClassPathResource("db/retire-nutrients.sql"));
            script.setSeparator(";;");
            script.populate(connection);
            script.populate(connection);
            try (var rows = sql.executeQuery("SELECT plan_id, medical_tag FROM meal_plan_contraindications ORDER BY plan_id")) {
                assertTrue(rows.next());
                assertEquals(5, rows.getLong(1));
                assertEquals("ALLERGEN_EGG", rows.getString(2));
                assertTrue(rows.next());
                assertEquals(6, rows.getLong(1));
                assertEquals("ALLERGEN_FISH", rows.getString(2));
                assertFalse(rows.next());
            }
            connection.rollback();
        }
    }
}
