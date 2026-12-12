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
import java.util.Locale;

@Service
@RequiredArgsConstructor
public class RegistrationVerificationService {
    private final UserRepository users;
    private final RedisOtpStore otpStore;
    private final PasswordEncoder encoder;
    private final ObjectProvider<JavaMailSender> senders;
    private final SecureRandom random = new SecureRandom();
    @Value("${app.mail.from:${spring.mail.username:no-reply@localhost}}")
    private String from;

    public void send(User user) {
        JavaMailSender sender = senders.getIfAvailable();
        if (sender == null) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                "Dịch vụ email chưa sẵn sàng. Vui lòng thử lại sau.");
        String otp = String.format(Locale.ROOT, "%06d", random.nextInt(1_000_000));
        String hash = encoder.encode(otp);
        if (!otpStore.createRegistration(user.getId(), hash)) return;
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(user.getEmail());
        message.setSubject("NutriMenu - xác thực email đăng ký");
        message.setText("Mã xác thực đăng ký của bạn là " + otp + ". Mã có hiệu lực 2 phút.");
        try {
            sender.send(message);
        } catch (RuntimeException ex) {
            otpStore.removeRegistration(user.getId(), hash);
            throw ex;
        }
    }

    @Transactional
    public void resend(String email) {
        users.findLockedByEmail(normalize(email))
                .filter(User::isEnabled).filter(user -> !user.isEmailVerified()).ifPresent(this::send);
    }

    @Transactional
    public void verify(String email, String otp) {
        User user = users.findLockedByEmail(normalize(email)).filter(User::isEnabled)
                .orElseThrow(this::invalid);
        if (user.isEmailVerified()) throw invalid();
        String hash = otpStore.takeRegistrationAttempt(user.getId());
        if (hash == null || !encoder.matches(otp, hash)
                || !otpStore.removeRegistration(user.getId(), hash)) throw invalid();
        user.setEmailVerified(true);
    }

    private String normalize(String email) { return email.strip().toLowerCase(Locale.ROOT); }
    private ResponseStatusException invalid() {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST,
                "Mã xác thực không hợp lệ hoặc hết hạn. Vui lòng yêu cầu mã mới.");
    }
}
