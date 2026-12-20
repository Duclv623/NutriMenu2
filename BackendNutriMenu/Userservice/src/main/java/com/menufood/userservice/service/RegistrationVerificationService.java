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

    public void begin(User user) {
        deliver(user.getEmail(), user, null);
    }

    // Only legacy, unverified accounts have a database ID before verification.
    void send(User user) {
        deliver(user.getEmail(), null, user.getId());
    }

    private void deliver(String email, User draft, java.util.UUID legacyId) {
        JavaMailSender sender = senders.getIfAvailable();
        if (sender == null) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                "Dịch vụ email chưa sẵn sàng. Vui lòng thử lại sau.");
        String otp = String.format(Locale.ROOT, "%06d", random.nextInt(1_000_000));
        String hash = encoder.encode(otp);
        if (legacyId != null) {
            if (!otpStore.createRegistration(legacyId, hash)) return;
        } else if (!otpStore.issue(email, hash, draft == null ? null : draft.getFullName(),
                draft == null ? null : draft.getPasswordHash())) {
            if (draft == null) return;
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                    "Vui lòng chờ 60 giây trước khi đăng ký lại.");
        }
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(email);
        message.setSubject("NutriMenu - xác thực email đăng ký");
        message.setText("Mã xác thực đăng ký của bạn là " + otp + ". Mã có hiệu lực tối đa 2 phút.");
        try {
            sender.send(message);
        } catch (RuntimeException ex) {
            if (legacyId != null) otpStore.removeRegistration(legacyId, hash);
            else otpStore.clearPending(email, hash, draft != null);
            throw ex;
        }
    }

    @Transactional
    public void resend(String email) {
        String address = normalize(email);
        var existing = users.findLockedByEmail(address);
        if (existing.isEmpty()) deliver(address, null, null);
        else existing.filter(User::isEnabled).filter(user -> !user.isEmailVerified()).ifPresent(this::send);
    }

    @Transactional
    public void verify(String email, String otp) {
        String address = normalize(email);
        User user = users.findLockedByEmail(address).orElse(null);
        if (user == null) {
            String hash = otpStore.attemptPending(address);
            if (hash == null || !encoder.matches(otp, hash)) throw invalid();
            var draft = otpStore.pending(address, hash);
            if (draft == null) throw invalid();
            User account = new User();
            account.setEmail(address);
            account.setFullName(draft.name());
            account.setPasswordHash(draft.passwordHash());
            account.setEmailVerified(true);
            users.saveAndFlush(account);
            // Roll back the insert if the code expired or was replaced during verification.
            if (!otpStore.clearPending(address, hash, true)) throw invalid();
            return;
        }
        if (!user.isEnabled() || user.isEmailVerified()) throw invalid();
        String hash = otpStore.takeRegistrationAttempt(user.getId());
        if (hash == null || !encoder.matches(otp, hash)
                || !otpStore.removeRegistration(user.getId(), hash)) throw invalid();
        user.setEmailVerified(true);
    }

    private String normalize(String email) { return email.strip().toLowerCase(Locale.ROOT); }
    private ResponseStatusException invalid() {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST,
                "Mã xác thực không hợp lệ hoặc hết hạn. Hãy gửi lại mã hoặc đăng ký lại nếu đã quá 10 phút.");
    }
}
