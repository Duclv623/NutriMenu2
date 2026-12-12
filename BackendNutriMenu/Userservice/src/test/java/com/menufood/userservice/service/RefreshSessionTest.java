package com.menufood.userservice.service;

import com.menufood.userservice.dao.repository.UserRepository;
import com.menufood.userservice.dto.request.LoginRequestDTO;
import com.menufood.userservice.entity.User;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.data.redis.connection.lettuce.LettuceConnectionFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class RefreshSessionTest {
    @Test
    void missingOrUnrelatedCookieCannotRefresh() {
        var service = new TokenService(null, null, null, null, null);
        assertThrows(BadCredentialsException.class, () -> service.refresh("", ""));
        assertThrows(BadCredentialsException.class, () -> service.refresh("a:b:123:c", "other"));
    }

    @Test
    void refreshCredentialOnlyTravelsInScopedCookie() {
        var tokens = mock(TokenService.class);
        var controller = new com.menufood.userservice.controller.AuthController(null, null, tokens, null, null);
        ReflectionTestUtils.setField(controller, "secureCookie", true);
        var now = java.time.Instant.now();
        var login = new com.menufood.userservice.dto.response.LoginResponseDTO("jwt", "Bearer", now.plusSeconds(900), null);
        when(tokens.refresh("old", "sid")).thenReturn(new TokenService.Issued(login, "new", now.plusSeconds(604800)));
        var response = new org.springframework.mock.web.MockHttpServletResponse();
        assertSame(login, controller.refresh("old", "sid", response).getData());
        var cookie = response.getHeaders("Set-Cookie").stream()
                .filter(value -> value.startsWith("nutriguide_refresh=new")).findFirst().orElseThrow();
        assertTrue(cookie.contains("HttpOnly") && cookie.contains("Secure") && cookie.contains("SameSite=Strict"));
        assertTrue(cookie.contains("Path=/api/auth/refresh"));
        assertEquals("no-store", response.getHeader("Cache-Control"));
    }

    @Test
    @EnabledIfEnvironmentVariable(named = "TEST_REDIS_PORT", matches = "[0-9]+")
    void rotationReplayLogoutAndRevocation() {
        var factory = new LettuceConnectionFactory("127.0.0.1", Integer.parseInt(System.getenv("TEST_REDIS_PORT")));
        factory.afterPropertiesSet();
        var sessions = new AccessSessions(new StringRedisTemplate(factory));
        var user = new User();
        user.setId(UUID.randomUUID());
        user.setEmail("example@example.com");
        user.setEmailVerified(true);
        user.setPasswordHash("hash");
        try {
            var users = mock(UserRepository.class);
            when(users.findLockedByEmail(user.getEmail())).thenReturn(Optional.of(user));
            when(users.findById(user.getId())).thenReturn(Optional.of(user));
            var passwords = mock(PasswordEncoder.class);
            when(passwords.matches("pass", "hash")).thenReturn(true);
            var encoder = mock(JwtEncoder.class);
            var tokens = new java.util.ArrayList<Jwt>();
            when(encoder.encode(any())).thenAnswer(call -> {
                org.springframework.security.oauth2.jwt.JwtEncoderParameters params = call.getArgument(0);
                var jwt = Jwt.withTokenValue("test").header("alg", "RS256")
                        .claims(c -> c.putAll(params.getClaims().getClaims())).build();
                tokens.add(jwt);
                return jwt;
            });
            var service = new TokenService(users, mock(UserService.class), passwords, encoder, sessions);
            ReflectionTestUtils.setField(service, "issuer", "test");
            ReflectionTestUtils.setField(service, "audience", "test");
            ReflectionTestUtils.setField(service, "ttl", 900L);
            ReflectionTestUtils.setField(service, "refreshTtl", 604800L);
            var request = new LoginRequestDTO(user.getEmail(), "pass");
            var first = service.login(request);
            var original = tokens.getFirst();
            String sid = original.getClaimAsString("sid");
            assertEquals(original.getIssuedAt().plusSeconds(900), original.getExpiresAt());
            assertTrue(sessions.active(original));
            var second = service.login(request);
            var other = tokens.getLast();
            assertThrows(BadCredentialsException.class, () -> service.refresh(second.cookie(), sid));
            assertThrows(BadCredentialsException.class, () -> service.refresh(
                    first.cookie().replace(":" + first.deadline().getEpochSecond() + ":", ":1:"), sid));
            var next = service.refresh(first.cookie(), sid);
            var current = tokens.getLast();
            assertEquals(first.deadline(), next.deadline());
            assertNotEquals(first.cookie(), next.cookie());
            assertFalse(sessions.active(original));
            assertTrue(sessions.active(current));
            assertThrows(BadCredentialsException.class, () -> service.refresh(first.cookie(), sid));
            sessions.revoke(original);
            assertFalse(sessions.active(current));
            assertThrows(BadCredentialsException.class, () -> service.refresh(next.cookie(), sid));
            assertTrue(sessions.active(other));
            sessions.revokeAll(user.getId());
            assertFalse(sessions.active(other));
            assertThrows(BadCredentialsException.class,
                    () -> service.refresh(second.cookie(), other.getClaimAsString("sid")));
        } finally {
            sessions.revokeAll(user.getId());
            factory.destroy();
        }
    }
}
