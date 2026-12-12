package com.menufood.userservice.service;

import com.menufood.userservice.dto.request.LoginRequestDTO;
import com.menufood.userservice.dto.response.LoginResponseDTO;
import com.menufood.userservice.entity.User;
import com.menufood.userservice.dao.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.stereotype.Service;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

@Service
@RequiredArgsConstructor
public class TokenService {
    private final UserRepository users;
    private final UserService userService;
    private final PasswordEncoder passwordEncoder;
    private final JwtEncoder encoder;
    private final AccessSessions sessions;
    @Value("${app.jwt.issuer}") private String issuer;
    @Value("${app.jwt.audience}") private String audience;
    @Value("${app.jwt.ttl-seconds:900}") private long ttl;

    @Value("${app.jwt.refresh-ttl-seconds:604800}") private long refreshTtl;
    private static final SecureRandom RANDOM = new SecureRandom();

    public record Issued(LoginResponseDTO login, String cookie, Instant deadline) {}

    @org.springframework.transaction.annotation.Transactional
    public Issued login(LoginRequestDTO request) {
        User user = users.findLockedByEmail(request.email().strip().toLowerCase(Locale.ROOT))
                .orElseThrow(() -> new BadCredentialsException("Email hoặc mật khẩu không chính xác"));
        if (!user.isEnabled() || !passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw new BadCredentialsException("Email hoặc mật khẩu không chính xác");
        }
        if (!user.isEmailVerified()) {
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.FORBIDDEN,
                    "Vui lòng xác thực email trước khi đăng nhập.");
        }
        return issue(user, UUID.randomUUID().toString(), "", Instant.ofEpochSecond(Instant.now().getEpochSecond() + refreshTtl));
    }

    public Issued refresh(String cookie, String sid) {
        String[] parts = cookie.split(":", -1);
        if (parts.length != 4 || !parts[1].equals(sid) || parts[3].length() != 43) throw invalid();
        UUID id;
        Instant deadline;
        try {
            id = UUID.fromString(parts[0]);
            UUID.fromString(sid);
            deadline = Instant.ofEpochSecond(Long.parseLong(parts[2]));
        } catch (IllegalArgumentException | java.time.DateTimeException ex) {
            throw invalid();
        }
        String previous = digest(cookie);
        if (!deadline.isAfter(Instant.now()) || !sessions.matches(id, sid, previous)) throw invalid();
        User user = users.findById(id).filter(u -> u.isEnabled() && u.isEmailVerified())
                .orElseThrow(TokenService::invalid);
        return issue(user, sid, previous, deadline);
    }

    private static BadCredentialsException invalid() {
        return new BadCredentialsException("Invalid refresh session");
    }

    private static String digest(String token) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException(ex);
        }
    }

    private Issued issue(User user, String sid, String previous, Instant deadline) {
        byte[] secret = new byte[32];
        RANDOM.nextBytes(secret);
        String cookie = user.getId() + ":" + sid + ":" + deadline.getEpochSecond() + ":"
                + Base64.getUrlEncoder().withoutPadding().encodeToString(secret);
        String jti = UUID.randomUUID().toString();
        Instant now = Instant.ofEpochSecond(Instant.now().getEpochSecond());
        Instant expires = now.plusSeconds(ttl);
        if (expires.isAfter(deadline)) expires = deadline;
        JwtClaimsSet claims = JwtClaimsSet.builder().issuer(issuer).subject(user.getId().toString())
                .id(jti).claim("sid", sid).audience(List.of(audience)).issuedAt(now).expiresAt(expires)
                .claim("roles", List.of(user.getRole())).build();
        String token = encoder.encode(JwtEncoderParameters.from(
                JwsHeader.with(SignatureAlgorithm.RS256).build(), claims)).getTokenValue();
        var login = new LoginResponseDTO(token, "Bearer", expires, userService.getCurrentUser(user.getEmail()));
        if (!sessions.issue(user.getId(), sid, previous, digest(cookie), jti, expires, deadline)) throw invalid();
        return new Issued(login, cookie, deadline);
    }
}
