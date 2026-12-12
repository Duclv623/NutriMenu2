package com.menufood.userservice.controller;

import com.menufood.userservice.dto.request.RegisterRequestDTO;
import com.menufood.userservice.dto.response.CustomResponse;
import com.menufood.userservice.dto.response.UserResponseDTO;
import com.menufood.userservice.service.UserService;
import com.menufood.userservice.service.TokenService;
import com.menufood.userservice.dto.request.LoginRequestDTO;
import com.menufood.userservice.dto.response.LoginResponseDTO;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.JWKSet;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.beans.factory.annotation.Value;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {
    private final com.menufood.userservice.service.AccessSessions sessions;
    private final UserService userService;
    private final TokenService tokenService;
    private final RSAKey signingKey;
    private final com.menufood.userservice.service.RegistrationVerificationService verification;

    @PostMapping("/register/verify")
    public CustomResponse<Void> verifyEmail(@Valid @RequestBody com.menufood.userservice.dto.request.VerifyEmailRequestDTO request) {
        verification.verify(request.email(), request.otp());
        return new CustomResponse<>(true, null, "Xác thực email thành công. Bạn có thể đăng nhập.");
    }

    @PostMapping("/register/resend")
    public CustomResponse<Void> resendVerification(@Valid @RequestBody com.menufood.userservice.dto.request.ForgotPasswordRequestDTO request) {
        verification.resend(request.getEmail());
        return new CustomResponse<>(true, null, "Nếu tài khoản cần xác thực, mã sẽ được gửi qua email. Mỗi lần gửi cách nhau ít nhất 60 giây.");
    }
    @Value("${app.auth.secure-cookie:false}")
    private boolean secureCookie;

    @GetMapping("/jwks")
    public Map<String, Object> jwks() {
        return new JWKSet(signingKey.toPublicJWK()).toJSONObject();
    }

    @PostMapping("/login")
    public CustomResponse<LoginResponseDTO> login(@Valid @RequestBody LoginRequestDTO request, HttpServletResponse response) {
        return respond(tokenService.login(request), response);
    }

    @PostMapping("/refresh")
    public CustomResponse<LoginResponseDTO> refresh(
            @CookieValue(name = "nutriguide_refresh", defaultValue = "") String cookie,
            @RequestHeader(name = "X-Session-Id", defaultValue = "") String sessionId,
            HttpServletResponse response) {
        return respond(tokenService.refresh(cookie, sessionId), response);
    }

    private CustomResponse<LoginResponseDTO> respond(TokenService.Issued issued, HttpServletResponse response) {
        LoginResponseDTO login = issued.login();
        response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
        refreshCookie(response, issued.cookie(), issued.deadline().getEpochSecond() - java.time.Instant.now().getEpochSecond());
        response.addHeader(HttpHeaders.SET_COOKIE, ResponseCookie.from("nutriguide_access", login.accessToken())
                .httpOnly(true).secure(secureCookie).sameSite("Strict").path("/api/chatbot")
                .maxAge(java.time.Duration.between(java.time.Instant.now(), login.expiresAt())).build().toString());
        return new CustomResponse<>(true, login, "Đăng nhập thành công");
    }

    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void logout(HttpServletResponse response, org.springframework.security.core.Authentication auth) {
        if (auth.getPrincipal() instanceof org.springframework.security.oauth2.jwt.Jwt jwt) {
            sessions.revoke(jwt);
        }
        clearCookie(response);
    }

    @PostMapping("/logout-all")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void logoutAll(HttpServletResponse response,
            @org.springframework.security.core.annotation.AuthenticationPrincipal org.springframework.security.oauth2.jwt.Jwt jwt) {
        if (jwt == null) throw new org.springframework.web.server.ResponseStatusException(HttpStatus.UNAUTHORIZED);
        sessions.revokeAll(java.util.UUID.fromString(jwt.getSubject()));
        clearCookie(response);
    }

    private void refreshCookie(HttpServletResponse response, String value, long seconds) {
        response.addHeader(HttpHeaders.SET_COOKIE, ResponseCookie.from("nutriguide_refresh", value)
                .httpOnly(true).secure(secureCookie).sameSite("Strict").path("/api/auth/refresh")
                .maxAge(Math.max(0, seconds)).build().toString());
    }

    private void clearCookie(HttpServletResponse response) {
        refreshCookie(response, "", 0);
        response.addHeader(HttpHeaders.SET_COOKIE, ResponseCookie.from("nutriguide_access", "")
                .httpOnly(true).secure(secureCookie).sameSite("Strict").path("/api/chatbot").maxAge(0).build().toString());
    }

    @GetMapping("/csrf")
    public Map<String, String> csrf(CsrfToken token) {
        return Map.of("headerName", token.getHeaderName(), "token", token.getToken());
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    public CustomResponse<UserResponseDTO> register(@Valid @RequestBody RegisterRequestDTO request) {
        return new CustomResponse<>(true, userService.register(request), "Đăng ký thành công. Vui lòng nhập mã xác thực gửi qua email; mã có hiệu lực 2 phút.");
    }
}
