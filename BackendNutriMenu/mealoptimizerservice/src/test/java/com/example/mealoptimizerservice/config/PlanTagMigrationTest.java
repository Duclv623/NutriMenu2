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
