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

    // One sorted set tracks access and session deadlines. The hash maps each
    // session to its current access ID and refresh digest. Rotate atomically.
    private static final DefaultRedisScript<Long> ISSUE = new DefaultRedisScript<>("""
            local now, sid, previous, digest = ARGV[1], ARGV[2], ARGV[3], ARGV[4]
            local jti, accessEnd, sessionEnd = ARGV[5], ARGV[6], ARGV[7]
            local old = redis.call('HGET', KEYS[2], sid)
            if previous ~= '' then
                local deadline = redis.call('ZSCORE', KEYS[1], sid)
                if not old or not deadline or tonumber(deadline) <= tonumber(now)
                   or tonumber(deadline) ~= tonumber(sessionEnd) or string.match(old, ':(.+)$') ~= previous then return 0 end
                redis.call('ZREM', KEYS[1], string.match(old, '^([^:]+)'))
            end
            for _, id in ipairs(redis.call('ZRANGEBYSCORE', KEYS[1], '-inf', now)) do
                if string.sub(id, 1, 2) == 's:' then redis.call('HDEL', KEYS[2], id) end
            end
            redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now)
            redis.call('ZADD', KEYS[1], accessEnd, jti, sessionEnd, sid)
            redis.call('HSET', KEYS[2], sid, jti .. ':' .. digest)
            local last = redis.call('ZREVRANGE', KEYS[1], 0, 0, 'WITHSCORES')
            redis.call('EXPIREAT', KEYS[1], last[2])
            redis.call('EXPIREAT', KEYS[2], last[2])
            return 1
            """, Long.class);

    private static final DefaultRedisScript<Long> REVOKE = new DefaultRedisScript<>("""
            local old = redis.call('HGET', KEYS[2], ARGV[1])
            if old then redis.call('ZREM', KEYS[1], string.match(old, '^([^:]+)')) end
            redis.call('HDEL', KEYS[2], ARGV[1])
            return redis.call('ZREM', KEYS[1], ARGV[1], ARGV[2])
            """, Long.class);

    private String key(String subject) {
        return "nutrimenu:sessions:" + subject;
    }

    private List<String> keys(String user) {
        return List.of(key(user), "nutrimenu:refresh:" + user);
    }

    // Reject invalid credentials before loading a profile or signing a new JWT.
    // ISSUE repeats the comparison to protect against concurrent rotation/logout.
    public boolean matches(UUID user, String sid, String digest) {
        Object stored = redis.opsForHash().get("nutrimenu:refresh:" + user, "s:" + sid);
        return stored instanceof String value && value.endsWith(":" + digest);
    }

    public boolean issue(UUID user, String sid, String previous, String digest,
                         String jti, Instant accessEnd, Instant sessionEnd) {
        return Long.valueOf(1).equals(redis.execute(ISSUE, keys(user.toString()),
                Long.toString(Instant.now().getEpochSecond()), "s:" + sid, previous, digest, jti,
                Long.toString(accessEnd.getEpochSecond()), Long.toString(sessionEnd.getEpochSecond())));
    }

    public boolean active(Jwt jwt) {
        if (jwt.getId() == null) return false;
        Double expiry = redis.opsForZSet().score(key(jwt.getSubject()), jwt.getId());
        return expiry != null && expiry > Instant.now().getEpochSecond();
    }

    public void revoke(Jwt jwt) {
        redis.execute(REVOKE, keys(jwt.getSubject()), "s:" + jwt.getClaimAsString("sid"), jwt.getId());
    }

    public void revokeAll(UUID userId) {
        redis.delete(keys(userId.toString()));
    }
}
