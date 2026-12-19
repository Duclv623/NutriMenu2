package com.menufood.userservice.config;

import org.flywaydb.core.api.Location;
import org.flywaydb.core.api.configuration.FluentConfiguration;
import org.springframework.boot.flyway.autoconfigure.FlywayConfigurationCustomizer;
import org.springframework.stereotype.Component;

import java.sql.SQLException;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

@Component
public class ProfileMigrationConfig implements FlywayConfigurationCustomizer {
    // V8 and V9 each shipped with two different scripts. Resolve the original
    // files so Flyway validates their checksums before upgrading either history.
    @Override
    public void customize(FluentConfiguration config) {
        var locations = config.getLocations();
        var scripts = appliedScripts(config);
        var selected = Arrays.copyOf(locations, locations.length + 2);
        selected[locations.length] = new Location(scripts.contains("V8__registration_otp_in_redis.sql")
                ? "classpath:db/v8-redis" : "classpath:db/v8-weight");
        selected[locations.length + 1] = new Location(scripts.contains("V9__merge_accounts_and_user_profiles.sql")
                ? "classpath:db/merged-first" : "classpath:db/profile-first");
        config.locations(selected);
    }

    private Set<String> appliedScripts(FluentConfiguration config) {
        try (var connection = config.getDataSource().getConnection();
             var statement = connection.createStatement()) {
            var schema = config.getDefaultSchema();
            if (schema == null) schema = connection.getSchema();
            var history = statement.enquoteIdentifier(schema, true) + "."
                    + statement.enquoteIdentifier(config.getTable(), true);
            try (var exists = connection.prepareStatement("SELECT to_regclass(?) IS NOT NULL")) {
                exists.setString(1, history);
                try (var result = exists.executeQuery()) {
                    if (!result.next() || !result.getBoolean(1)) return Set.of();
                }
            }
            try (var row = statement.executeQuery("SELECT script FROM " + history
                    + " WHERE version IN ('8','9') AND success")) {
                var scripts = new HashSet<String>();
                while (row.next()) scripts.add(row.getString(1));
                return scripts;
            }
        } catch (SQLException ex) {
            throw new IllegalStateException("Cannot determine User Service migration history", ex);
        }
    }
}
