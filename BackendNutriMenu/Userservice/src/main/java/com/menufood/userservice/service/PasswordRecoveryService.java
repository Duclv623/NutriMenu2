package com.menufood.userservice.service;

import com.menufood.userservice.dao.repository.UserRepository;
import com.menufood.userservice.entity.User;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Locale;
import org.springframework.beans.factory.ObjectProvider;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.nio.charset.StandardCharsets;

@Service
@RequiredArgsConstructor
public class PasswordRecoveryService {
    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final ObjectProvider<JavaMailSender> senders;
    private final SecureRandom random = new SecureRandom();
    @Value("${app.mail.from:${spring.mail.username:no-reply@localhost}}")
    private String from;

    @Transactional
    public String start(String email) {
        JavaMailSender sender = senders.getIfAvailable();
        if (sender == null) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Email service unavailable");
        String challenge = token();
        Instant now = Instant.now();
        users.findLockedByEmail(email.strip().toLowerCase(Locale.ROOT)).filter(User::isEnabled)
                .filter(user -> user.getRecoveryRequested() == null || user.getRecoveryRequested().isBefore(now.minusSeconds(60)))
                .ifPresent(user -> {
                    String otp = String.format(Locale.ROOT, "%06d", random.nextInt(1_000_000));
                    user.setRecoveryDigest(digest(challenge));
                    user.setOtpHash(encoder.encode(otp));
                    user.setRecoveryAttempts(0);
                    user.setRecoveryRequested(now);
                    user.setRecoveryExpires(now.plusSeconds(600));
                    SimpleMailMessage message = new SimpleMailMessage();
                    message.setFrom(from);
                    message.setTo(user.getEmail());
                    message.setSubject("NutriMenu - mã đặt lại mật khẩu");
                    message.setText("Mã xác minh của bạn là " + otp + ". Mã có hiệu lực 10 phút.");
                    sender.send(message);
                });
        return challenge;
    }

    @Transactional(noRollbackFor = ResponseStatusException.class)
    public String verify(String challenge, String otp) {
        User user = lookup(challenge);
        if (user.getOtpHash() == null || user.getRecoveryAttempts() >= 5) throw invalid();
        if (!encoder.matches(otp, user.getOtpHash())) {
            user.setRecoveryAttempts(user.getRecoveryAttempts() + 1);
            throw invalid();
        }
        String resetToken = token();
        user.setRecoveryDigest(digest(resetToken));
        user.setOtpHash(null);
        user.setRecoveryExpires(Instant.now().plusSeconds(600));
        return resetToken;
    }

    @Transactional
    public void reset(String token, String password) {
        User user = lookup(token);
        if (user.getOtpHash() != null) throw invalid();
        user.setPasswordHash(encoder.encode(password));
        user.setRecoveryDigest(null);
        user.setRecoveryExpires(null);
    }

    private User lookup(String token) {
        return users.findLockedByRecoveryDigest(digest(token)).filter(User::isEnabled)
                .filter(user -> user.getRecoveryExpires().isAfter(Instant.now()))
                .orElseThrow(this::invalid);
    }

    private ResponseStatusException invalid() {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid or expired verification");
    }

    private String token() {
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        return HexFormat.of().formatHex(bytes);
    }

    private String digest(String token) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
