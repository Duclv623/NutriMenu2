package com.menufood.userservice.service;

import com.menufood.userservice.dto.response.UserProfileResponseDTO;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataAccessException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;

import java.time.Duration;
import java.time.LocalDate;
import java.time.Period;
import java.util.Optional;
import java.util.UUID;

@Slf4j
@Component
@RequiredArgsConstructor
public class UserProfileCache {
    private static final Duration TTL = Duration.ofMinutes(10);
    private static final String PREFIX = "nutrimenu:profile:";
    private final StringRedisTemplate redis;
    private final ObjectMapper json;

    // Check the committed version even if a concurrent reader refilled an evicted key.
    public Optional<UserProfileResponseDTO> get(UUID userId, Long version) {
        try {
            String value = redis.opsForValue().get(PREFIX + userId);
            if (value == null) return Optional.empty();
            var profile = json.readValue(value, UserProfileResponseDTO.class);
            if (profile != null && profile.getEnergyFormula() != null
                    && userId.equals(profile.getUserId()) && version.equals(profile.getVersion())
                    && profile.getDateOfBirth() != null
                    && profile.getAge() == Period.between(profile.getDateOfBirth(), LocalDate.now()).getYears()) {
                return Optional.of(profile);
            }
        } catch (DataAccessException | JacksonException ex) {
            log.warn("Profile cache read failed ({})", ex.getClass().getSimpleName());
        }
        return Optional.empty();
    }

    public void put(UserProfileResponseDTO profile) {
        try {
            redis.opsForValue().set(PREFIX + profile.getUserId(), json.writeValueAsString(profile), TTL);
        } catch (DataAccessException | JacksonException ex) {
            log.warn("Profile cache write failed ({})", ex.getClass().getSimpleName());
        }
    }

    public void evictAfterCommit(UUID userId) {
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                try {
                    redis.delete(PREFIX + userId);
                } catch (DataAccessException ex) {
                    log.warn("Profile cache eviction failed ({})", ex.getClass().getSimpleName());
                }
            }
        });
    }
}
