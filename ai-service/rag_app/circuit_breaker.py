"""Provider availability per operation/model. Store only timestamps and opaque tokens."""

import json
import logging
import time
from dataclasses import asdict, dataclass, field
from threading import Lock
from uuid import uuid4

from redis import Redis, RedisError, WatchError
from redis.backoff import NoBackoff
from redis.retry import Retry

logger = logging.getLogger(__name__)

WINDOW = 60
OPEN_SECONDS = 60
PROBE_LEASE = 60


@dataclass(frozen=True)
class Permit:
    key: str
    epoch: str
    probe: str = ""


@dataclass
class _State:
    epoch: str = ""
    outcomes: list = field(default_factory=list)
    open_until: float = 0
    probe: str = ""
    probe_until: float = 0

    def acquire(self, key, now):
        if self.open_until > now or self.probe_until > now:
            return None
        if self.open_until:
            # Keep the open marker after cooldown so only one worker can probe.
            self.probe = uuid4().hex
            self.probe_until = now + PROBE_LEASE
        return Permit(key, self.epoch, self.probe)

    def finish(self, permit, now, failed):
        if permit.epoch != self.epoch or permit.probe != self.probe:
            return  # A late completion must never undo a newer trip/probe.
        if permit.probe:
            self.probe, self.probe_until = "", 0
            if failed is None:
                return  # Cancelled. Let the next request probe immediately.
            self.epoch = uuid4().hex
            self.open_until = now + OPEN_SECONDS if failed else 0
            return
        if failed is None:
            return
        self.outcomes = [item for item in self.outcomes if item[0] > now - WINDOW][-9:]
        self.outcomes.append([now, failed])
        errors = [item[1] for item in self.outcomes]
        if (len(errors) >= 5 and all(errors[-5:])) or (len(errors) == 10 and sum(errors) > 5):
            self.epoch = uuid4().hex
            self.open_until = now + OPEN_SECONDS
            self.outcomes.clear()


class CircuitBreaker:
    """One permit per logical call, regardless of transient transport retries."""

    def __init__(self, redis_url: str = "", *, prefix="nutriguide:ai:breaker", clock=time.time):
        self._clock = clock
        self._prefix = prefix
        self._lock = Lock()
        self._local: dict[str, _State] = {}
        self._redis = None
        self._retry_at = 0
        if redis_url:
            try:
                self._redis = Redis.from_url(
                    redis_url, socket_connect_timeout=0.2, socket_timeout=0.2,
                    retry=Retry(NoBackoff(), 0),
                )
            except (RedisError, ValueError):
                logger.warning("Invalid breaker Redis configuration. Using local state.")

    def close(self):
        if self._redis is not None:
            self._redis.close()

    def acquire(self, key: str) -> Permit | None:
        return self._update(key, lambda state, now: state.acquire(key, now))

    def success(self, permit: Permit):
        self._finish(permit, False)

    def failure(self, permit: Permit):
        self._finish(permit, True)

    def cancel(self, permit: Permit):
        if permit.probe:
            self._finish(permit, None)

    def _finish(self, permit, failed):
        self._update(permit.key, lambda state, now: state.finish(permit, now, failed))

    def _update(self, key, transition):
        if self._redis is not None and self._clock() >= self._retry_at:
            try:
                state, result = self._shared_update(f"{self._prefix}:{key}", transition)
            except (RedisError, ValueError, TypeError):
                # Avoid making every chat pay a Redis connection timeout during outages.
                self._retry_at = self._clock() + 10
                logger.warning("Breaker Redis unavailable. Using local state for 10s.")
            else:
                with self._lock:
                    self._local[key] = state
                return result
        with self._lock:
            return transition(self._local.setdefault(key, _State()), self._clock())

    def _shared_update(self, key, transition):
        # WATCH/MULTI commits probe acquisition and state changes atomically. The
        # longer storage TTL retains the half-open marker past the open interval.
        for _ in range(5):
            try:
                with self._redis.pipeline() as pipe:
                    pipe.watch(key)
                    raw = pipe.get(key)
                    state = _State(**json.loads(raw)) if raw else _State()
                    before = asdict(state)
                    result = transition(state, self._clock())
                    if before != asdict(state):
                        pipe.multi()
                        pipe.set(key, json.dumps(asdict(state)), ex=10 * WINDOW)
                        pipe.execute()
                    return state, result
            except WatchError as error:
                if error.__cause__:
                    raise
        # Contention on the same provider. Never grant an uncoordinated probe.
        return state, None
