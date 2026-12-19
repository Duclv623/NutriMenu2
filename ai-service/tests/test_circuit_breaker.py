from concurrent.futures import ThreadPoolExecutor

import fakeredis
import pytest

from rag_app.circuit_breaker import CircuitBreaker

GENERATE = "generate:gemini:model"
EMBED = "embed:gemini:model"


class Clock:
    now = 1000

    def __call__(self):
        return self.now


def fail(breaker, count):
    for _ in range(count):
        permit = breaker.acquire(GENERATE)
        assert permit
        breaker.failure(permit)


@pytest.fixture(params=["local", "redis"])
def pair(request, monkeypatch):
    clock = Clock()
    if request.param == "redis":
        server = fakeredis.FakeServer()
        monkeypatch.setattr(
            "rag_app.circuit_breaker.Redis.from_url",
            lambda *args, **kwargs: fakeredis.FakeRedis(server=server),
        )
        first = CircuitBreaker("redis://unused", clock=clock)
        second = CircuitBreaker("redis://unused", clock=clock)
    else:
        first = second = CircuitBreaker(clock=clock)
    yield clock, first, second
    first.close()
    if second is not first:
        second.close()


def test_timed_window_separate_operations_and_single_recovery_probe(pair):
    clock, a, b = pair
    fail(a, 4)
    clock.now += 61
    old = b.acquire(GENERATE)
    fail(b, 4)
    fail(a, 1)
    b.success(old)
    assert b.acquire(GENERATE) is None
    assert a.acquire(EMBED)
    clock.now += 60
    with ThreadPoolExecutor(max_workers=4) as pool:
        attempts = list(pool.map(lambda worker: worker.acquire(GENERATE), [a, b] * 4))
    probe, = [item for item in attempts if item]
    b.failure(probe)
    assert a.acquire(GENERATE) is None
    clock.now += 60
    a.success(a.acquire(GENERATE))
    assert b.acquire(GENERATE)


def test_error_ratio_and_expired_or_cancelled_probe(pair):
    clock, a, b = pair
    for _ in range(5):
        a.success(a.acquire(GENERATE))
        fail(b, 1)
    fail(a, 1)  # Sliding window: now 6 failures out of 10.
    assert b.acquire(GENERATE) is None
    clock.now += 61
    abandoned = a.acquire(GENERATE)
    clock.now += 61
    active = b.acquire(GENERATE)
    assert active and active != abandoned
    a.success(abandoned)
    assert a.acquire(GENERATE) is None
    b.cancel(active)
    assert a.acquire(GENERATE)


def test_redis_outage_keeps_last_state_and_does_not_block_chat(monkeypatch):
    clock = Clock()
    server = fakeredis.FakeServer()
    monkeypatch.setattr(
        "rag_app.circuit_breaker.Redis.from_url",
        lambda *args, **kwargs: fakeredis.FakeRedis(server=server),
    )
    breaker = CircuitBreaker("redis://unused", clock=clock)
    fail(breaker, 4)
    server.connected = False
    fail(breaker, 1)
    assert breaker.acquire(GENERATE) is None
    assert breaker.acquire(EMBED)
    breaker.close()
