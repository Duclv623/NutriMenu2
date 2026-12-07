package com.menufood.userservice.service;

import com.menufood.userservice.dao.repository.UserRepository;
import com.menufood.userservice.entity.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.web.server.ResponseStatusException;
import java.time.Instant;
import java.util.Optional;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class RegistrationVerificationServiceTest {
    private final UserRepository users = mock(UserRepository.class);
    private final JavaMailSender sender = mock(JavaMailSender.class);
    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder(4);
    private RegistrationVerificationService service;
    private User user;

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setup() {
        ObjectProvider<JavaMailSender> provider = mock(ObjectProvider.class);
        when(provider.getIfAvailable()).thenReturn(sender);
        service = new RegistrationVerificationService(users, encoder, provider);
        user = new User();
        user.setEmail("test@example.com");
        when(users.findLockedByEmail(user.getEmail())).thenReturn(Optional.of(user));
    }

    @Test
    void emailedCodeIsHashedExpiresInTwoMinutesAndCannotBeReplayed() {
        Instant before = Instant.now();
        service.send(user);
        var mail = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(sender).send(mail.capture());
        var matcher = java.util.regex.Pattern.compile("[0-9]{6}").matcher(mail.getValue().getText());
        assertTrue(matcher.find());
        String code = matcher.group();
        assertNotEquals(code, user.getRegistrationOtpHash());
        assertTrue(encoder.matches(code, user.getRegistrationOtpHash()));
        assertTrue(user.getRegistrationOtpExpires().isAfter(before.plusSeconds(119)));
        assertTrue(user.getRegistrationOtpExpires().isBefore(Instant.now().plusSeconds(121)));
        service.verify(" TEST@example.com ", code);
        assertTrue(user.isEmailVerified());
        assertNull(user.getRegistrationOtpHash());
        assertThrows(ResponseStatusException.class, () -> service.verify(user.getEmail(), code));
    }

    @Test
    void expiredCodeAndFiveWrongAttemptsCannotVerifyAccount() {
        user.setRegistrationOtpHash(encoder.encode("123456"));
        user.setRegistrationOtpExpires(Instant.now().minusSeconds(1));
        assertThrows(ResponseStatusException.class, () -> service.verify(user.getEmail(), "123456"));
        user.setRegistrationOtpExpires(Instant.now().plusSeconds(120));
        for (int i = 0; i < 5; i++) {
            assertThrows(ResponseStatusException.class, () -> service.verify(user.getEmail(), "000000"));
        }
        assertThrows(ResponseStatusException.class, () -> service.verify(user.getEmail(), "123456"));
        assertFalse(user.isEmailVerified());
    }

    @Test
    void resendHonorsCooldownAndDoesNotOverwritePasswordRecoveryState() {
        user.setOtpHash("recovery-hash");
        user.setRecoveryDigest("recovery-challenge");
        service.send(user);
        String firstHash = user.getRegistrationOtpHash();
        service.resend(user.getEmail());
        verify(sender, times(1)).send(any(SimpleMailMessage.class));
        assertEquals(firstHash, user.getRegistrationOtpHash());
        user.setRegistrationOtpRequested(Instant.now().minusSeconds(61));
        service.resend(user.getEmail());
        verify(sender, times(2)).send(any(SimpleMailMessage.class));
        assertEquals("recovery-hash", user.getOtpHash());
        assertEquals("recovery-challenge", user.getRecoveryDigest());
        user.setEmailVerified(true);
        service.resend(user.getEmail());
        verify(sender, times(2)).send(any(SimpleMailMessage.class));
    }
}
