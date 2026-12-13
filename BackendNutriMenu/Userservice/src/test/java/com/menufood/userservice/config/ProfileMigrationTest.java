package com.menufood.userservice.config;

import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationVersion;
import org.flywaydb.core.api.configuration.FluentConfiguration;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@EnabledIfEnvironmentVariable(named = "USER_TEST_DB_URL", matches = "jdbc:postgresql://.+")
class ProfileMigrationTest {
    private final DriverManagerDataSource dataSource = new DriverManagerDataSource(
            System.getenv("USER_TEST_DB_URL"), System.getenv("DB_USERNAME"), System.getenv("DB_PASSWORD"));
    private final JdbcTemplate jdbc = new JdbcTemplate(dataSource);
    private final String schema = "test_user_" + UUID.randomUUID().toString().replace("-", "");

    private FluentConfiguration config() {
        return Flyway.configure().dataSource(dataSource).schemas(schema).defaultSchema(schema);
    }

    private Flyway current() {
        var configuration = config();
        new ProfileMigrationConfig().customize(configuration);
        return configuration.load();
    }

    @ParameterizedTest
    @ValueSource(strings = {"weight", "redis", "fresh"})
    void upgradesWithoutChangingHistoryOrProfile(String path) {
        jdbc.execute("CREATE SCHEMA " + schema);
        try {
            boolean weight = path.equals("weight");
            String history = schema + ".flyway_schema_history";
            String profiles = schema + ".user_profiles";
            var id = UUID.randomUUID();
            Integer checksum = null;
            if (!path.equals("fresh")) {
                config().locations("classpath:db/migration", "classpath:db/v8-" + path)
                        .target(MigrationVersion.fromVersion(weight ? "9" : "8")).load().migrate();
                checksum = jdbc.queryForObject("SELECT checksum FROM " + history + " WHERE version='8'", Integer.class);
                jdbc.update("INSERT INTO " + schema + ".users(id,email,password_hash,full_name,created_at,updated_at)"
                        + " VALUES (?, 'test@example.com', 'test', 'Test', now(), now())", id);
                jdbc.update("INSERT INTO " + profiles + "(user_id,date_of_birth,gender,height,weight,activity_level,"
                        + "goal,created_at,updated_at) VALUES (?, '1980-01-01','FEMALE',160,55,'LIGHT','MAINTAIN_WEIGHT',now(),now())", id);
                if (weight) jdbc.update("UPDATE " + profiles + " SET weight_pace='GRADUAL', stable_type2_only=true");
            }
            current().migrate();
            assertEquals(0, current().migrate().migrationsExecuted);
            current().validate();
            assertEquals("11", current().info().current().getVersion().getVersion());
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM information_schema.columns WHERE table_schema=?"
                    + " AND table_name='users' AND column_name LIKE 'registration_otp_%'", Integer.class, schema));
            if (checksum != null) {
                assertEquals("FIXED_V1", jdbc.queryForObject(
                        "SELECT energy_formula FROM " + profiles + " WHERE user_id=?", String.class, id));
                assertEquals(checksum, jdbc.queryForObject("SELECT checksum FROM " + history + " WHERE version='8'", Integer.class));
                assertEquals(weight ? "GRADUAL" : "MODERATE", jdbc.queryForObject(
                        "SELECT weight_pace FROM " + profiles + " WHERE user_id=?", String.class, id));
                assertEquals(weight, jdbc.queryForObject(
                        "SELECT stable_type2_only FROM " + profiles + " WHERE user_id=?", Boolean.class, id));
                assertTrue(jdbc.queryForObject("SELECT email_verified FROM " + schema + ".users WHERE id=?", Boolean.class, id));
            }
        } finally {
            jdbc.execute("DROP SCHEMA " + schema + " CASCADE");
        }
    }
}
