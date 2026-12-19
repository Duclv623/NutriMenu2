package com.menufood.userservice.config;

import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationVersion;
import org.flywaydb.core.api.FlywayException;
import org.flywaydb.core.api.configuration.FluentConfiguration;
import org.junit.jupiter.api.Test;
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

    @Test
    void waitsForLegacyOtpBeforeDroppingColumnsAndPreservesVerifiedReset() {
        jdbc.execute("CREATE SCHEMA " + schema);
        try {
            config().locations("classpath:db/migration", "classpath:db/v8-weight", "classpath:db/profile-first")
                    .target("11").load().migrate();
            jdbc.update("INSERT INTO " + schema + ".users(id,email,password_hash,full_name,created_at,updated_at,"
                    + "otp_hash,recovery_digest,recovery_expires) VALUES (?, 'legacy@example.test','test','Test',"
                    + "now(),now(),'hash','legacy',now()+interval '2 minutes'), (?, 'reset@example.test','test',"
                    + "'Test',now(),now(),null,'verified',now()+interval '10 minutes')", UUID.randomUUID(), UUID.randomUUID());
            assertThrows(FlywayException.class, () -> current().migrate());
            assertEquals("hash", jdbc.queryForObject("SELECT otp_hash FROM " + schema +
                    ".users WHERE recovery_digest='legacy'", String.class));
            jdbc.update("UPDATE " + schema + ".users SET recovery_expires=now() WHERE recovery_digest='legacy'");
            current().migrate();
            assertTrue(jdbc.queryForObject("SELECT recovery_expires > now() FROM " + schema +
                    ".accounts WHERE recovery_digest='verified'", Boolean.class));
        } finally {
            jdbc.execute("DROP SCHEMA " + schema + " CASCADE");
        }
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
                config().locations("classpath:db/migration", "classpath:db/v8-" + path, "classpath:db/profile-first")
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
            assertEquals("12", current().info().current().getVersion().getVersion());
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM information_schema.columns WHERE table_schema=?"
                    + " AND table_name='accounts' AND (column_name LIKE 'registration_otp_%'"
                    + " OR column_name IN ('recovery_attempts','otp_hash','recovery_requested'))", Integer.class, schema));
            if (checksum != null) {
                profiles = schema + ".users";
                assertEquals("FIXED_V1", jdbc.queryForObject(
                        "SELECT energy_formula FROM " + profiles + " WHERE account_id=?", String.class, id));
                assertEquals(checksum, jdbc.queryForObject("SELECT checksum FROM " + history + " WHERE version='8'", Integer.class));
                assertEquals(weight ? "GRADUAL" : "MODERATE", jdbc.queryForObject(
                        "SELECT weight_pace FROM " + profiles + " WHERE account_id=?", String.class, id));
                assertEquals(weight, jdbc.queryForObject(
                        "SELECT stable_type2_only FROM " + profiles + " WHERE account_id=?", Boolean.class, id));
                assertTrue(jdbc.queryForObject("SELECT email_verified FROM " + schema + ".accounts WHERE id=?", Boolean.class, id));
            }
        } finally {
            jdbc.execute("DROP SCHEMA " + schema + " CASCADE");
        }
    }
}
