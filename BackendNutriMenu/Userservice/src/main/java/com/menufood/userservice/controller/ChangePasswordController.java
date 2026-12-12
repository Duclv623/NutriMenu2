package com.menufood.userservice.controller;

import com.menufood.userservice.dao.repository.UserRepository;
import com.menufood.userservice.service.CurrentUserService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.nio.charset.StandardCharsets;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequiredArgsConstructor
public class ChangePasswordController {
    private final com.menufood.userservice.service.AccessSessions sessions;
    private final UserRepository users;
    private final CurrentUserService currentUser;
    private final PasswordEncoder encoder;

    public record ChangeRequest(@NotBlank @Size(max = 64) String currentPassword,
                                @NotBlank @Size(min = 8, max = 64) String newPassword) {
        @AssertTrue
        public boolean isWithinByteLimit() {
            return (newPassword == null || newPassword.getBytes(StandardCharsets.UTF_8).length <= 72)
                    && (currentPassword == null || currentPassword.getBytes(StandardCharsets.UTF_8).length <= 72);
        }
    }

    @PostMapping("/api/auth/change-password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void change(Authentication auth, @Valid @RequestBody ChangeRequest request) {
        var user = users.findLockedByEmail(currentUser.email(auth))
                .filter(u -> u.isEnabled() && u.isEmailVerified())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN));
        if (!encoder.matches(request.currentPassword(), user.getPasswordHash()))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mật khẩu hiện tại chưa đúng.");
        if (request.currentPassword().equals(request.newPassword()))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mật khẩu mới phải khác mật khẩu hiện tại.");
        sessions.revokeAll(user.getId());
        user.setPasswordHash(encoder.encode(request.newPassword()));
        user.setRecoveryDigest(null);
        user.setRecoveryExpires(null);
        user.setRecoveryRequested(null);
        user.setOtpHash(null);
        user.setRedisOtpPending(false);
        user.setRecoveryAttempts(0);
    }
}
