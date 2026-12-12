package com.menufood.userservice.service;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class AccessSessions {
    private final StringRedisTemplate redis;

    // Atomic cleanup and registration. Keep the account key until its last JWT expires.
    private static final DefaultRedisScript<Long> REGISTER = new DefaultRedisScript<>("""
            redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', ARGV[1])
            redis.call('ZADD', KEYS[1], ARGV[2], ARGV[3])
            local last = redis.call('ZREVRANGE', KEYS[1], 0, 0, 'WITHSCORES')
            return redis.call('EXPIREAT', KEYS[1], last[2])
            """, Long.class);

    private String key(String subject) {
        return "nutrimenu:sessions:" + subject;
    }

    public void register(UUID userId, String id, Instant expiry) {
        redis.execute(REGISTER, List.of(key(userId.toString())),
                Long.toString(Instant.now().getEpochSecond()), Long.toString(expiry.getEpochSecond()), id);
    }

    public boolean active(Jwt jwt) {
        if (jwt.getId() == null) return false;
        Double expiry = redis.opsForZSet().score(key(jwt.getSubject()), jwt.getId());
        return expiry != null && expiry > Instant.now().getEpochSecond();
    }

    public void revoke(Jwt jwt) {
        redis.opsForZSet().remove(key(jwt.getSubject()), jwt.getId());
    }

    public void revokeAll(UUID userId) {
        redis.delete(key(userId.toString()));
    }
}
