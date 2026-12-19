package com.menufood.userservice.service;

import com.menufood.userservice.dao.repository.UserRepository;
import com.menufood.userservice.entity.User;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class PasswordRecoveryServiceTest {
    @Test
    void resetRequiresVerifiedCodeAndRevokesExistingSessions() {
        var users = mock(UserRepository.class);
        var sessions = mock(AccessSessions.class);
        var tokens = mock(RecoveryJwtService.class);
        var encoder = mock(PasswordEncoder.class);
        var service = new PasswordRecoveryService(sessions, users, mock(RedisOtpStore.class), tokens, encoder, null);
        var user = new User();
        user.setId(UUID.randomUUID());
        user.setRedisOtpPending(true);
        user.setRecoveryExpires(Instant.now().plusSeconds(120));
        user.setRecoveryDigest("pending");
        when(users.findLockedByRecoveryDigest(anyString())).thenReturn(Optional.of(user));
        when(encoder.encode("new-password")).thenReturn("new-hash");
        assertThrows(ResponseStatusException.class, () -> service.reset("token", "new-password"));
        verifyNoInteractions(sessions);
        user.setRedisOtpPending(false);
        service.reset("token", "new-password");
        verify(sessions).revokeAll(user.getId());
        assertEquals("new-hash", user.getPasswordHash());
        assertNull(user.getRecoveryDigest());
        assertNull(user.getRecoveryExpires());
    }

    @Test
    void verificationResolvesRedisAliasAndAdvancesOnlyOnce() {
        var users = mock(UserRepository.class);
        var otp = mock(RedisOtpStore.class);
        var tokens = mock(RecoveryJwtService.class);
        var encoder = mock(PasswordEncoder.class);
        var service = new PasswordRecoveryService(mock(AccessSessions.class), users, otp, tokens, encoder, null);
        var user = new User();
        user.setRedisOtpPending(true);
        user.setRecoveryDigest("original");
        user.setRecoveryExpires(Instant.now().plusSeconds(120));
        when(otp.resolveAlias(anyString())).thenReturn("original");
        when(users.findLockedByRecoveryDigest("original")).thenReturn(Optional.of(user));
        when(otp.takeAttempt("original")).thenReturn("test-hash");
        when(encoder.matches("test-code", "test-hash")).thenReturn(true);
        when(tokens.issue(RecoveryJwtService.Purpose.RESET_PASSWORD)).thenReturn("reset");

        assertThrows(ResponseStatusException.class, () -> service.verify("alias", "wrong"));
        assertTrue(user.isRedisOtpPending());
        assertEquals("reset", service.verify("alias", "test-code"));
        assertFalse(user.isRedisOtpPending());
        assertNotEquals("original", user.getRecoveryDigest());
        assertThrows(ResponseStatusException.class, () -> service.verify("alias", "test-code"));
        verify(otp, times(2)).takeAttempt("original");
    }
}
