package com.menufood.userservice.config;

import com.menufood.userservice.dao.repository.AccountStateRepository;
import com.menufood.userservice.entity.EnergyFormula;
import com.menufood.userservice.entity.WeightPace;
import com.menufood.userservice.entity.User;
import com.menufood.userservice.entity.UserProfile;
import org.flywaydb.core.Flyway;
import org.hibernate.boot.model.naming.PhysicalNamingStrategySnakeCaseImpl;
import org.hibernate.cfg.Configuration;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import tools.jackson.databind.ObjectMapper;

import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@EnabledIfEnvironmentVariable(named = "USER_TEST_DB_URL", matches = "jdbc:postgresql://.+")
class AccountMigrationTest {
    @ParameterizedTest
    @ValueSource(strings = {"merged-first", "profile-first"})
    void upgradeExistingProfilesAndCreateNewAccounts(String history) {
        var db = new DriverManagerDataSource(System.getenv("USER_TEST_DB_URL"),
                System.getenv("DB_USERNAME"), System.getenv("DB_PASSWORD"));
        var jdbc = new JdbcTemplate(db);
        String schema = "test_users_" + UUID.randomUUID().toString().replace("-", "");
        jdbc.execute("CREATE SCHEMA " + schema);
        try {
            boolean merged = history.equals("merged-first");
            var config = Flyway.configure().dataSource(db).schemas(schema).defaultSchema(schema)
                    .locations("classpath:db/migration", "classpath:db/v8-redis", "classpath:db/" + history);
            config.target("8").load().migrate();
            UUID owner = UUID.randomUUID();
            UUID pending = UUID.randomUUID();
            for (UUID id : List.of(owner, pending)) {
                jdbc.update("INSERT INTO " + schema + ".users (id,email,password_hash,full_name,created_at,updated_at) " +
                        "VALUES (?,?, 'test','An',now(),now())", id, id + "@example.test");
            }
            jdbc.update("INSERT INTO " + schema + ".workspace_accounts(account_id,service_user_id,state) " +
                    "VALUES (?,2100000123,'{\"checkedShopping\":[\"rice\"],\"pantry\":[{\"key\":\"egg\"}]}')", owner);
            jdbc.update("INSERT INTO " + schema + ".user_profiles(user_id,date_of_birth,gender,height,weight," +
                    "activity_level,goal,created_at,updated_at,version) " +
                    "VALUES (?,DATE '1990-01-01','OTHER',170,70,'LIGHT','MAINTAIN_WEIGHT',now(),now(),4)", owner);
            jdbc.update("INSERT INTO " + schema + ".user_allergies VALUES (?, 'Tôm'), (?, 'Cua')", owner, owner);
            jdbc.update("INSERT INTO " + schema + ".user_restricted_ingredients VALUES (?, 'Muối')", owner);
            jdbc.update("INSERT INTO " + schema + ".user_preferences VALUES (?, 'Ít dầu, ít mỡ')", owner);
            jdbc.update("UPDATE " + schema + ".users SET redis_otp_pending=true, recovery_digest='pending', " +
                    "recovery_expires=now()+interval '2 minutes' WHERE id=?", pending);

            config.target(merged ? "9" : "11").load().migrate();
            if (!merged) {
                jdbc.update("UPDATE " + schema + ".user_profiles SET stable_type2_only=true, weight_pace='STRONG', " +
                        "energy_formula='PERCENT_V2', gain_review_confirmed=true, energy_review_started_on=DATE '2026-12-01'");
            }
            var version9 = "SELECT checksum FROM " + schema + ".flyway_schema_history WHERE version='9'";
            int checksum = jdbc.queryForObject(version9, Integer.class);
            var upgrade = Flyway.configure().dataSource(db).schemas(schema).defaultSchema(schema);
            new ProfileMigrationConfig().customize(upgrade);
            assertEquals(1, upgrade.load().migrate().migrationsExecuted);
            assertEquals(checksum, jdbc.queryForObject(version9, Integer.class));
            var restart = Flyway.configure().dataSource(db).schemas(schema).defaultSchema(schema);
            new ProfileMigrationConfig().customize(restart);
            assertEquals(0, restart.load().migrate().migrationsExecuted);
            restart.load().validate();
            assertEquals(List.of("accounts", "users"), jdbc.queryForList(
                    "SELECT tablename FROM pg_tables WHERE schemaname=? AND tablename <> 'flyway_schema_history' ORDER BY 1",
                    String.class, schema));
            var store = new AccountStateRepository(jdbc, new ObjectMapper(), schema);
            var account = store.load(owner);
            assertEquals(2100000123L, account.serviceId());
            assertEquals("rice", account.state().path("checkedShopping").path(0).asString());
            assertEquals("egg", account.state().path("pantry").path(0).path("key").asString());
            account.state().put("edited", true);
            store.save(account);
            assertTrue(store.load(owner).state().path("edited").asBoolean());
            assertTrue(store.load(pending).serviceId() > account.serviceId());

            var cfg = new Configuration().addAnnotatedClass(User.class).addAnnotatedClass(UserProfile.class)
                    .setPhysicalNamingStrategy(new PhysicalNamingStrategySnakeCaseImpl())
                    .setProperty("hibernate.default_schema", schema)
                    .setProperty("hibernate.hbm2ddl.auto", "validate");
            cfg.getProperties().put("hibernate.connection.datasource", db);
            try (var sessions = cfg.buildSessionFactory()) {
                var fresh = new User();
                fresh.setFullName("Bình");
                fresh.setEmail("new@example.test");
                fresh.setPasswordHash("test");
                sessions.inTransaction(session -> {
                    assertNull(session.find(UserProfile.class, pending));
                    assertTrue(session.find(User.class, pending).isRedisOtpPending());
                    var profile = session.find(UserProfile.class, owner);
                    assertEquals(4L, profile.getVersion());
                    assertEquals(!merged, profile.isStableType2Only());
                    assertEquals(merged ? WeightPace.MODERATE : WeightPace.STRONG, profile.getWeightPace());
                    assertEquals(merged ? EnergyFormula.FIXED_V1 : EnergyFormula.PERCENT_V2, profile.getEnergyFormula());
                    assertEquals(!merged, profile.isGainReviewConfirmed());
                    if (!merged) assertEquals(java.time.LocalDate.of(2026,12,1), profile.getEnergyReviewStartedOn());
                    assertEquals(Set.of("Tôm", "Cua"), profile.getAllergies());
                    assertEquals(Set.of("Muối"), profile.getRestrictedIngredients());
                    assertEquals(Set.of("Ít dầu, ít mỡ"), profile.getPreferences());
                    profile.getPreferences().add("Rau");
                    session.persist(fresh);
                });
                assertTrue(store.load(fresh.getId()).serviceId() > store.load(pending).serviceId());
                sessions.inTransaction(session -> {
                    var profile = session.find(UserProfile.class, owner);
                    assertEquals(5L, profile.getVersion());
                    assertTrue(profile.getPreferences().contains("Rau"));
                    var added = new UserProfile();
                    added.setUser(session.find(User.class, fresh.getId()));
                    added.setDateOfBirth(profile.getDateOfBirth());
                    added.setGender(profile.getGender());
                    added.setHeight(profile.getHeight());
                    added.setWeight(profile.getWeight());
                    added.setActivityLevel(profile.getActivityLevel());
                    added.setGoal(profile.getGoal());
                    session.persist(added);
                });
                sessions.inTransaction(session -> {
                    var added = session.find(UserProfile.class, fresh.getId());
                    assertTrue(added.getAllergies().isEmpty());
                    assertEquals(EnergyFormula.PERCENT_V2, added.getEnergyFormula());
                });
            }
        } finally {
            jdbc.execute("DROP SCHEMA " + schema + " CASCADE");
        }
    }
}
