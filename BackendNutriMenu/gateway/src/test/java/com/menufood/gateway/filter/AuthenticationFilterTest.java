package com.menufood.gateway.filter;

import com.menufood.gateway.config.RouteValidator;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.data.redis.connection.lettuce.LettuceConnectionFactory;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.data.redis.core.ReactiveStringRedisTemplate;
import org.springframework.data.redis.core.ReactiveZSetOperations;
import org.springframework.data.redis.RedisConnectionFailureException;
import org.springframework.http.HttpStatus;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.mock.web.server.MockServerWebExchange;
import org.springframework.security.oauth2.jwt.Jwt;
import reactor.core.publisher.Mono;
import tools.jackson.databind.ObjectMapper;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class AuthenticationFilterTest {
    @Test
    @SuppressWarnings("unchecked")
    void onlyActiveSessionsReachProtectedRoutes() {
        var redis = mock(ReactiveStringRedisTemplate.class);
        ReactiveZSetOperations<String, String> scores = mock(ReactiveZSetOperations.class);
        when(redis.opsForZSet()).thenReturn(scores);
        var jwt = Jwt.withTokenValue("token").header("alg", "RS256").subject("account").claim("jti", "device").build();
        var filter = new AuthenticationFilter(token -> Mono.just(jwt), new ObjectMapper(),
                mock(RouteValidator.class), redis);
        var chain = mock(GatewayFilterChain.class);
        when(chain.filter(any())).thenReturn(Mono.empty());
        double now = Instant.now().getEpochSecond();
        when(scores.score("nutrimenu:sessions:account", "device"))
                .thenReturn(Mono.just(now + 60), Mono.empty(), Mono.just(now - 1),
                        Mono.error(new RedisConnectionFailureException("offline")));
        for (var expected : new HttpStatus[]{null, HttpStatus.UNAUTHORIZED,
                HttpStatus.UNAUTHORIZED, HttpStatus.SERVICE_UNAVAILABLE}) {
            var exchange = MockServerWebExchange.from(MockServerHttpRequest.get("/api/me/profile")
                    .header("Authorization", "Bearer token").build());
            filter.filter(exchange, chain).block();
            assertEquals(expected, exchange.getResponse().getStatusCode());
        }
        verify(chain, times(1)).filter(any());
    }

    @Test
    @EnabledIfEnvironmentVariable(named = "TEST_REDIS_PORT", matches = "[0-9]+")
    void rejectsRevokedAccessImmediatelyWithRealRedis() {
        var factory = new LettuceConnectionFactory("127.0.0.1", Integer.parseInt(System.getenv("TEST_REDIS_PORT")));
        factory.afterPropertiesSet();
        try {
            var redis = new ReactiveStringRedisTemplate(factory);
            String account = UUID.randomUUID().toString();
            String key = "nutrimenu:sessions:" + account;
            var jwt = Jwt.withTokenValue("token").header("alg", "RS256")
                    .subject(account).claim("jti", "access").build();
            var filter = new AuthenticationFilter(token -> Mono.just(jwt), new ObjectMapper(),
                    mock(RouteValidator.class), redis);
            var chain = mock(GatewayFilterChain.class);
            when(chain.filter(any())).thenReturn(Mono.empty());
            var request = MockServerHttpRequest.get("/api/me/profile").header("Authorization", "Bearer token").build();
            try {
                redis.opsForZSet().add(key, "access", Instant.now().getEpochSecond() + 60).block();
                var active = MockServerWebExchange.from(request);
                filter.filter(active, chain).block();
                assertNull(active.getResponse().getStatusCode());
                redis.opsForZSet().remove(key, "access").block();
                var revoked = MockServerWebExchange.from(request);
                filter.filter(revoked, chain).block();
                assertEquals(HttpStatus.UNAUTHORIZED, revoked.getResponse().getStatusCode());
                verify(chain, times(1)).filter(any());
            } finally {
                redis.delete(key).block();
            }
        } finally {
            factory.destroy();
        }
    }
}
