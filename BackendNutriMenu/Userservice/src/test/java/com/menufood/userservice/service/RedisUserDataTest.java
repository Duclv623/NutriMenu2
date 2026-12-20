package com.menufood.userservice.service;

import com.menufood.userservice.dao.repository.UserProfileRepository;
import com.menufood.userservice.dao.repository.UserRepository;
import com.menufood.userservice.dto.request.UserProfileRequestDTO;
import com.menufood.userservice.entity.User;
import com.menufood.userservice.entity.WeightPace;
import com.menufood.userservice.entity.UserProfile;
import com.menufood.userservice.mapper.UserProfileMapper;
import com.menufood.userservice.service.impl.UserProfileServiceImpl;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.data.redis.connection.lettuce.LettuceConnectionFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import tools.jackson.databind.ObjectMapper;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@EnabledIfEnvironmentVariable(named = "TEST_REDIS_PORT", matches = "[0-9]+")
class RedisUserDataTest {
    private final UUID id = UUID.randomUUID();
    private final String registration = "nutrimenu:registration:" + id;
    private final String recovery = "nutrimenu:recovery:" + id;
    private final String profileKey = "nutrimenu:profile:" + id;
    private LettuceConnectionFactory factory;
    private StringRedisTemplate redis;

    @Test
    @SuppressWarnings("unchecked")
    void registrationCreatesAccountOnlyAfterSuccessfulVerification() {
        var users = mock(UserRepository.class);
        var sender = mock(org.springframework.mail.javamail.JavaMailSender.class);
        var provider = mock(org.springframework.beans.factory.ObjectProvider.class);
        when(provider.getIfAvailable()).thenReturn(sender);
        var encoder = new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder(4);
        var store = new RedisOtpStore(redis);
        var verification = new RegistrationVerificationService(users, store, encoder, provider);
        var service = new com.menufood.userservice.service.impl.UserServiceImpl(users, encoder, verification);
        var request = new com.menufood.userservice.dto.request.RegisterRequestDTO();
        String email = id + "@example.org";
        String draft = "nutrimenu:registration:pending:" + email;
        String code = "nutrimenu:registration:code:" + email;
        request.setEmail(email.toUpperCase(java.util.Locale.ROOT));
        request.setFullName(" Test User ");
        request.setPassword("test-password");
        try {
            service.register(request);
            assertTrue(redis.getExpire(draft) > 590 && redis.getExpire(draft) <= 600);
            assertTrue(redis.getExpire(code) > 115 && redis.getExpire(code) <= 120);
            assertFalse(store.issue(email, "other", "Other", "password"));
            for (int i = 0; i < 5; i++) assertNotNull(store.attemptPending(email));
            assertNull(store.attemptPending(email));
            redis.delete(code);
            verification.resend(email);
            var mail = org.mockito.ArgumentCaptor.forClass(org.springframework.mail.SimpleMailMessage.class);
            verify(sender, times(2)).send(mail.capture());
            var matcher = java.util.regex.Pattern.compile("[0-9]{6}").matcher(mail.getValue().getText());
            assertTrue(matcher.find());
            String otp = matcher.group();
            assertThrows(org.springframework.web.server.ResponseStatusException.class,
                    () -> verification.verify(email, otp.equals("123456") ? "654321" : "123456"));
            verify(users, never()).saveAndFlush(any());
            verification.verify(email, otp);
            var account = org.mockito.ArgumentCaptor.forClass(User.class);
            verify(users).saveAndFlush(account.capture());
            assertTrue(account.getValue().isEmailVerified());
            assertEquals("Test User", account.getValue().getFullName());
            assertEquals(email, account.getValue().getEmail());
            assertTrue(encoder.matches(request.getPassword(), account.getValue().getPasswordHash()));
            assertFalse(redis.hasKey(code));
            assertFalse(redis.hasKey(draft));
            assertThrows(org.springframework.web.server.ResponseStatusException.class,
                    () -> verification.verify(email, otp));
            assertFalse(store.issue(email, "expired", null, null));
        } finally {
            redis.delete(List.of(draft, code));
        }
    }

    @BeforeEach
    void connect() {
        factory = new LettuceConnectionFactory("127.0.0.1", Integer.parseInt(System.getenv("TEST_REDIS_PORT")));
        factory.afterPropertiesSet();
        redis = new StringRedisTemplate(factory);
    }

    @AfterEach
    void disconnect() {
        try {
            redis.delete(List.of(registration, recovery, profileKey));
        } finally {
            factory.destroy();
        }
    }

    @Test
    void recoveryAliasSharesTheOriginalExpiryAndAttemptBudget() {
        var store = new RedisOtpStore(redis);
        String digest = id.toString();
        String alias = UUID.randomUUID().toString();
        try {
            store.create(digest, "recovery-hash");
            assertTrue(redis.getExpire(recovery) > 115 && redis.getExpire(recovery) <= 120);
            assertTrue(store.reuseDuringCooldown(digest, alias));
            assertEquals(digest, store.resolveAlias(alias));
            for (int i = 0; i < 5; i++) {
                assertEquals("recovery-hash", store.takeAttempt(i % 2 == 0 ? digest : store.resolveAlias(alias)));
            }
            assertNull(store.takeAttempt(digest));
            assertNull(store.takeAttempt(store.resolveAlias(alias)));
            redis.expire(recovery, Duration.ofSeconds(59));
            assertFalse(store.reuseDuringCooldown(digest, alias));
            redis.expire(recovery, Duration.ZERO);
            assertNull(store.takeAttempt(store.resolveAlias(alias)));
        } finally {
            redis.delete("nutrimenu:recovery:alias:" + alias);
        }
    }

    @Test
    void registrationExpiresLimitsAttemptsAndNeverReplacesRecovery() {
        var store = new RedisOtpStore(redis);
        store.create(id.toString(), "recovery");
        assertTrue(store.createRegistration(id, "first"));
        assertTrue(redis.getExpire(registration) > 115 && redis.getExpire(registration) <= 120);
        assertFalse(store.createRegistration(id, "blocked"));
        for (int i = 0; i < 5; i++) assertEquals("first", store.takeRegistrationAttempt(id));
        assertNull(store.takeRegistrationAttempt(id));
        redis.expire(registration, Duration.ofSeconds(59));
        assertTrue(store.createRegistration(id, "second"));
        assertFalse(store.removeRegistration(id, "first"));
        assertEquals("second", store.takeRegistrationAttempt(id));
        assertTrue(store.removeRegistration(id, "second"));
        assertFalse(store.removeRegistration(id, "second"));
        assertNull(store.takeRegistrationAttempt(id));
        assertTrue(store.createRegistration(id, "third"));
        redis.expire(registration, Duration.ZERO);
        assertNull(store.takeRegistrationAttempt(id));
        assertEquals("recovery", store.takeAttempt(id.toString()));
    }

    @Test
    void profileCacheSkipsFullLoadChecksVersionAndEvictsOnlyAfterCommit() {
        var users = mock(UserRepository.class);
        var profiles = mock(UserProfileRepository.class);
        var cache = new UserProfileCache(redis, new ObjectMapper());
        var service = new UserProfileServiceImpl(cache, new UserProfileMapper(), users, profiles);
        var user = new User();
        user.setId(id);
        user.setEmail("profile@example.com");
        var profile = new UserProfile();
        profile.setUserId(id);
        profile.setVersion(3L);
        profile.setStableType2Only(true);
        profile.setWeightPace(WeightPace.GRADUAL);
        profile.setEnergyReviewStartedOn(LocalDate.of(2026, 1, 2));
        profile.setUnintentionalWeightLoss(true);
        profile.setGainReviewConfirmed(true);
        profile.setDateOfBirth(LocalDate.of(1998, 4, 13));
        profile.setWeight(new BigDecimal("65.25"));
        profile.setUpdatedAt(Instant.now());
        profile.getAllergies().add("milk");
        profile.getPreferences().addAll(List.of("zucchini", "apple", "banana"));
        when(users.findByEmail(user.getEmail())).thenReturn(Optional.of(user));
        when(profiles.findVersionByUserId(id)).thenReturn(Optional.of(3L));
        when(profiles.findById(id)).thenReturn(Optional.of(profile));
        when(profiles.saveAndFlush(profile)).thenReturn(profile);
        assertTrue(service.findProfile(UUID.randomUUID()).isEmpty());
        var original = service.getProfile(user.getEmail());
        assertTrue(redis.getExpire(profileKey) > 595 && redis.getExpire(profileKey) <= 600);
        var cached = service.findProfile(id).orElseThrow();
        assertEquals(original.getUpdatedAt(), cached.getUpdatedAt());
        assertEquals(original.getWeight(), cached.getWeight());
        assertEquals(WeightPace.GRADUAL, cached.getWeightPace());
        assertEquals(original.getEnergyFormula(), cached.getEnergyFormula());
        assertEquals(original.getEnergyReviewStartedOn(), cached.getEnergyReviewStartedOn());
        assertTrue(cached.getUnintentionalWeightLoss());
        assertTrue(cached.isGainReviewConfirmed());
        assertTrue(cached.isStableType2Only());
        assertEquals(original.getAllergies(), cached.getAllergies());
        assertIterableEquals(original.getPreferences(), cached.getPreferences());
        verify(profiles, times(1)).findById(id);

        profile.setVersion(4L);
        when(profiles.findVersionByUserId(id)).thenReturn(Optional.of(4L));
        assertEquals(4L, service.findProfile(id).orElseThrow().getVersion());
        verify(profiles, times(2)).findById(id);
        var update = new UserProfileRequestDTO();
        update.setExpectedVersion(4L);
        update.setDateOfBirth(profile.getDateOfBirth());
        TransactionSynchronizationManager.initSynchronization();
        try {
            service.saveProfile(user.getEmail(), update);
            assertTrue(redis.hasKey(profileKey));
            TransactionSynchronizationManager.getSynchronizations().forEach(sync -> sync.afterCommit());
            assertFalse(redis.hasKey(profileKey));
        } finally {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }
}
