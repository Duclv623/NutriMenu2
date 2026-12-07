package com.menufood.userservice.service;

import com.menufood.userservice.dao.repository.UserRepository;
import com.menufood.userservice.entity.User;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.ObjectProvider;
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
import java.util.Locale;

@Service
@RequiredArgsConstructor
public class RegistrationVerificationService {
    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final ObjectProvider<JavaMailSender> senders;
    private final SecureRandom random = new SecureRandom();
    @Value("${app.mail.from:${spring.mail.username:no-reply@localhost}}")
    private String from;

    public void send(User user) {
        Instant now = Instant.now();
        if (user.getRegistrationOtpRequested() != null
                && user.getRegistrationOtpRequested().isAfter(now.minusSeconds(60))) return;
        JavaMailSender sender = senders.getIfAvailable();
        if (sender == null) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                "Dịch vụ email chưa sẵn sàng. Vui lòng thử lại sau.");
        String otp = String.format(Locale.ROOT, "%06d", random.nextInt(1_000_000));
        user.setRegistrationOtpHash(encoder.encode(otp));
        user.setRegistrationOtpExpires(now.plusSeconds(120));
        user.setRegistrationOtpRequested(now);
        user.setRegistrationOtpAttempts(0);
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(user.getEmail());
        message.setSubject("NutriMenu - xác thực email đăng ký");
        message.setText("Mã xác thực đăng ký của bạn là " + otp + ". Mã có hiệu lực 2 phút.");
        sender.send(message);
    }

    @Transactional
    public void resend(String email) {
        users.findLockedByEmail(normalize(email))
                .filter(User::isEnabled).filter(user -> !user.isEmailVerified()).ifPresent(this::send);
    }

    @Transactional(noRollbackFor = ResponseStatusException.class)
    public void verify(String email, String otp) {
        User user = users.findLockedByEmail(normalize(email)).filter(User::isEnabled)
                .orElseThrow(this::invalid);
        if (user.isEmailVerified() || user.getRegistrationOtpHash() == null
                || user.getRegistrationOtpExpires() == null
                || !user.getRegistrationOtpExpires().isAfter(Instant.now())
                || user.getRegistrationOtpAttempts() >= 5) throw invalid();
        user.setRegistrationOtpAttempts(user.getRegistrationOtpAttempts() + 1);
        if (!encoder.matches(otp, user.getRegistrationOtpHash())) throw invalid();
        user.setEmailVerified(true);
        user.setRegistrationOtpHash(null);
        user.setRegistrationOtpExpires(null);
    }

    private String normalize(String email) { return email.strip().toLowerCase(Locale.ROOT); }
    private ResponseStatusException invalid() {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST,
                "Mã xác thực không hợp lệ hoặc hết hạn. Vui lòng yêu cầu mã mới.");
    }
}
