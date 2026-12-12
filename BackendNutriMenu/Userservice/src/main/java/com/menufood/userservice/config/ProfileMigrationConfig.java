package com.menufood.userservice.config;

import org.flywaydb.core.api.Location;
import org.flywaydb.core.api.configuration.FluentConfiguration;
import org.springframework.boot.flyway.autoconfigure.FlywayConfigurationCustomizer;
import org.springframework.stereotype.Component;

import java.sql.SQLException;
import java.util.Arrays;

@Component
public class ProfileMigrationConfig implements FlywayConfigurationCustomizer {
    // Keep Flyway validation (including checksums) for both previously released V8 scripts.
    @Override
    public void customize(FluentConfiguration config) {
        var locations = config.getLocations();
        var selected = Arrays.copyOf(locations, locations.length + 1);
        selected[locations.length] = new Location(redisAlreadyApplied(config)
                ? "classpath:db/v8-redis" : "classpath:db/v8-weight");
        config.locations(selected);
    }

    private boolean redisAlreadyApplied(FluentConfiguration config) {
        try (var connection = config.getDataSource().getConnection();
             var statement = connection.createStatement()) {
            var schema = config.getDefaultSchema();
            if (schema == null) schema = connection.getSchema();
            var history = statement.enquoteIdentifier(schema, true) + "."
                    + statement.enquoteIdentifier(config.getTable(), true);
            try (var exists = connection.prepareStatement("SELECT to_regclass(?) IS NOT NULL")) {
                exists.setString(1, history);
                try (var result = exists.executeQuery()) {
                    if (!result.next() || !result.getBoolean(1)) return false;
                }
            }
            try (var row = statement.executeQuery("SELECT script FROM " + history
                    + " WHERE version = '8' AND success")) {
                return row.next() && "V8__registration_otp_in_redis.sql".equals(row.getString(1));
            }
        } catch (SQLException ex) {
            throw new IllegalStateException("Cannot determine User Service migration history", ex);
        }
    }
}
