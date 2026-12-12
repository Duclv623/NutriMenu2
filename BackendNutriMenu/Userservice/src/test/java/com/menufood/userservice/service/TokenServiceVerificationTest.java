package com.menufood.userservice.service;

import com.menufood.userservice.dao.repository.UserRepository;
import com.menufood.userservice.dto.request.LoginRequestDTO;
import com.menufood.userservice.entity.User;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.web.server.ResponseStatusException;
import java.util.Optional;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class TokenServiceVerificationTest {
    @Test
    void correctPasswordCannotIssueAccessTokenBeforeEmailVerification() {
        var users = mock(UserRepository.class);
        var passwords = mock(PasswordEncoder.class);
        var jwt = mock(JwtEncoder.class);
        var user = new User();
        user.setEmail("test@example.com");
        user.setPasswordHash("hashed-password");
        when(users.findLockedByEmail(user.getEmail())).thenReturn(Optional.of(user));
        when(passwords.matches("password123", user.getPasswordHash())).thenReturn(true);
        var service = new TokenService(users, mock(UserService.class), passwords, jwt, mock(AccessSessions.class));
        var error = assertThrows(ResponseStatusException.class,
                () -> service.login(new LoginRequestDTO(user.getEmail(), "password123")));
        assertEquals(403, error.getStatusCode().value());
        verifyNoInteractions(jwt);
        when(users.findByEmail(user.getEmail())).thenReturn(Optional.of(user));
        var basic = new com.menufood.userservice.config.DatabaseUserDetailsService(users);
        assertFalse(basic.loadUserByUsername(user.getEmail()).isEnabled());
        user.setEmailVerified(true);
        assertTrue(basic.loadUserByUsername(user.getEmail()).isEnabled());
    }
}
