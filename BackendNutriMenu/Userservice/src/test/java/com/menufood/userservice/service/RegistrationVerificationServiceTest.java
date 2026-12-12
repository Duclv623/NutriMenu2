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
import java.util.UUID;
import org.springframework.mail.MailSendException;
import java.util.Optional;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class RegistrationVerificationServiceTest {
    private final UserRepository users = mock(UserRepository.class);
    private final JavaMailSender sender = mock(JavaMailSender.class);
    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder(4);
    private final RedisOtpStore store = mock(RedisOtpStore.class);
    private RegistrationVerificationService service;
    private User user;

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setup() {
        ObjectProvider<JavaMailSender> provider = mock(ObjectProvider.class);
        when(provider.getIfAvailable()).thenReturn(sender);
        service = new RegistrationVerificationService(users, store, encoder, provider);
        user = new User();
        user.setId(UUID.randomUUID());
        user.setEmail("test@example.com");
        when(store.createRegistration(eq(user.getId()), anyString())).thenReturn(true);
        when(users.findLockedByEmail(user.getEmail())).thenReturn(Optional.of(user));
    }

    @Test
    void storesOnlyTheHashAndConsumesTheCodeOnce() {
        service.send(user);
        var mail = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(sender).send(mail.capture());
        var matcher = java.util.regex.Pattern.compile("[0-9]{6}").matcher(mail.getValue().getText());
        assertTrue(matcher.find());
        String code = matcher.group();
        var hash = ArgumentCaptor.forClass(String.class);
        verify(store).createRegistration(eq(user.getId()), hash.capture());
        assertNotEquals(code, hash.getValue());
        assertTrue(encoder.matches(code, hash.getValue()));
        when(store.takeRegistrationAttempt(user.getId())).thenReturn(hash.getValue());
        when(store.removeRegistration(user.getId(), hash.getValue())).thenReturn(true);
        service.verify(" TEST@example.com ", code);
        assertTrue(user.isEmailVerified());
        assertThrows(ResponseStatusException.class, () -> service.verify(user.getEmail(), code));
        verify(store).takeRegistrationAttempt(user.getId());
    }

    @Test
    void missingWrongAndReplacedCodesAreRejected() {
        String hash = encoder.encode("123456");
        when(store.takeRegistrationAttempt(user.getId())).thenReturn(null, hash, hash);
        assertThrows(ResponseStatusException.class, () -> service.verify(user.getEmail(), "123456"));
        assertThrows(ResponseStatusException.class, () -> service.verify(user.getEmail(), "000000"));
        assertThrows(ResponseStatusException.class, () -> service.verify(user.getEmail(), "123456"));
        verify(store).removeRegistration(user.getId(), hash);
        assertFalse(user.isEmailVerified());
    }

    @Test
    void resendHonorsCooldownAndSkipsVerifiedUsers() {
        when(store.createRegistration(eq(user.getId()), anyString())).thenReturn(false, true);
        service.resend(user.getEmail());
        verifyNoInteractions(sender);
        service.resend(user.getEmail());
        user.setEmailVerified(true);
        service.resend(user.getEmail());
        verify(sender).send(any(SimpleMailMessage.class));
    }

    @Test
    void failedDeliveryAllowsImmediateResend() {
        doThrow(new MailSendException("offline")).when(sender).send(any(SimpleMailMessage.class));
        assertThrows(MailSendException.class, () -> service.send(user));
        var hash = ArgumentCaptor.forClass(String.class);
        verify(store).createRegistration(eq(user.getId()), hash.capture());
        verify(store).removeRegistration(user.getId(), hash.getValue());
    }
}
