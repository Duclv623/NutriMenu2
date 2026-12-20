package com.menufood.userservice.service;

import lombok.RequiredArgsConstructor;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Service;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

@Service
@RequiredArgsConstructor
public class RedisOtpStore {
    static final Duration LIFETIME = Duration.ofMinutes(2);
    private static final String PREFIX = "nutrimenu:recovery:";
    private static final String REGISTRATION = "nutrimenu:registration:";
    private final StringRedisTemplate redis;

    private static final DefaultRedisScript<Long> CREATE = new DefaultRedisScript<>("""
            if ARGV[3] and redis.call('PTTL', KEYS[1]) > tonumber(ARGV[3]) then return 0 end
            redis.call('HSET', KEYS[1], 'hash', ARGV[1], 'attempts', 0)
            return redis.call('EXPIRE', KEYS[1], ARGV[2])
            """, Long.class);

    private static final DefaultRedisScript<String> TRY_OTP = new DefaultRedisScript<>("""
            local hash = redis.call('HGET', KEYS[1], 'hash')
            if not hash or tonumber(redis.call('HGET', KEYS[1], 'attempts')) >= 5 then return nil end
            redis.call('HINCRBY', KEYS[1], 'attempts', 1)
            return hash
            """, String.class);

    private static final DefaultRedisScript<Long> DELETE_MATCHING = new DefaultRedisScript<>("""
            if redis.call('HGET', KEYS[1], 'hash') ~= ARGV[1] then return 0 end
            return redis.call('DEL', KEYS[1])
            """, Long.class);

    // A new submission replaces both the draft and its code, never just the password.
    private static final DefaultRedisScript<Long> ISSUE = new DefaultRedisScript<>("""
            local now = redis.call('TIME')
            local ms = tonumber(now[1]) * 1000 + math.floor(tonumber(now[2]) / 1000)
            local last = redis.call('HGET', KEYS[2], 'issued')
            if last and ms - tonumber(last) < tonumber(ARGV[3]) then return 0 end
            if ARGV[5] then
                redis.call('HSET', KEYS[1], 'name', ARGV[5], 'passwordHash', ARGV[6])
                redis.call('EXPIRE', KEYS[1], ARGV[4])
            end
            local remaining = redis.call('PTTL', KEYS[1])
            if remaining <= 0 then return -1 end
            redis.call('HSET', KEYS[2], 'hash', ARGV[1], 'attempts', 0, 'issued', ms)
            return redis.call('PEXPIRE', KEYS[2], math.min(remaining, tonumber(ARGV[2])))
            """, Long.class);

    private static final DefaultRedisScript<Long> CLEAR = new DefaultRedisScript<>("""
            if redis.call('HGET', KEYS[2], 'hash') ~= ARGV[1] then return 0 end
            if ARGV[2] == 'both' then redis.call('DEL', KEYS[1]) end
            return redis.call('DEL', KEYS[2])
            """, Long.class);

    private String draft(String email) { return REGISTRATION + "pending:" + email; }
    private String code(String email) { return REGISTRATION + "code:" + email; }

    public boolean issue(String email, String hash, String name, String passwordHash) {
        var args = new java.util.ArrayList<>(List.of(hash, Long.toString(LIFETIME.toMillis()),
                "60000", "600"));
        if (name != null) {
            args.add(name);
            args.add(passwordHash);
        }
        return Long.valueOf(1).equals(redis.execute(ISSUE, List.of(draft(email), code(email)), args.toArray()));
    }

    public String attemptPending(String email) {
        return redis.execute(TRY_OTP, List.of(code(email)));
    }

    public record Pending(String name, String passwordHash) {}

    public Pending pending(String email, String expectedHash) {
        var fields = redis.opsForHash().entries(draft(email));
        if (fields.isEmpty() || !expectedHash.equals(redis.opsForHash().get(code(email), "hash"))) return null;
        return new Pending((String) fields.get("name"), (String) fields.get("passwordHash"));
    }

    public boolean clearPending(String email, String hash, boolean includeDraft) {
        return Long.valueOf(1).equals(redis.execute(CLEAR, List.of(draft(email), code(email)),
                hash, includeDraft ? "both" : "code"));
    }

    public boolean createRegistration(UUID userId, String hash) {
        return Long.valueOf(1).equals(redis.execute(CREATE, List.of(REGISTRATION + userId), hash,
                Long.toString(LIFETIME.toSeconds()), Long.toString(LIFETIME.minusSeconds(60).toMillis())));
    }

    public String takeRegistrationAttempt(UUID userId) {
        return redis.execute(TRY_OTP, List.of(REGISTRATION + userId));
    }

    public boolean removeRegistration(UUID userId, String hash) {
        return Long.valueOf(1).equals(redis.execute(DELETE_MATCHING, List.of(REGISTRATION + userId), hash));
    }

    public void create(String digest, String hash) {
        redis.execute(CREATE, List.of(PREFIX + digest), hash, Long.toString(LIFETIME.toSeconds()));
    }

    public boolean reuseDuringCooldown(String digest, String alias) {
        Long remaining = redis.getExpire(PREFIX + digest, TimeUnit.MILLISECONDS);
        if (remaining == null || remaining > LIFETIME.toMillis()
                || remaining <= LIFETIME.minusSeconds(60).toMillis()) return false;
        redis.opsForValue().set(PREFIX + "alias:" + alias, digest, Duration.ofMillis(remaining));
        return true;
    }

    public String resolveAlias(String digest) {
        return redis.opsForValue().get(PREFIX + "alias:" + digest);
    }

    public String takeAttempt(String digest) {
        return redis.execute(TRY_OTP, List.of(PREFIX + digest));
    }
}
