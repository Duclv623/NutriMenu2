"""Interactive routing at verified operation boundaries, never across embedding spaces."""

import hashlib
import logging
import threading
import time
from dataclasses import dataclass, field

from rag_app.chat_stream import StreamClosed, active_reply
from rag_app.circuit_breaker import CircuitBreaker
from rag_app.config import Settings
from rag_app.gemini_provider import GeminiProvider
from rag_app.provider import OpenAIProvider, ProviderUnavailable, operation_deadline, remaining_time

logger = logging.getLogger(__name__)


@dataclass
class Turn:
    # The budget starts on the first external model operation, after local routing.
    started: float | None = None
    unavailable: set[str] = field(default_factory=set)
    timings_ms: dict[str, int] = field(default_factory=dict)


class RuntimeProvider:
    def __init__(self, settings: Settings):
        self.settings = settings
        self.order = [settings.answer_mode]
        if settings.answer_mode == "gemini" and settings.openai_fallback_enabled:
            self.order.append("openai")
        # Do not instantiate unused providers or give an SDK its own retry loop.
        constructors = {"gemini": GeminiProvider, "openai": OpenAIProvider}
        config = settings.model_copy(update={"openai_max_retries": 0})
        self.providers = {
            name: constructors[name](config)
            for name in set(self.order) | {settings.embedding_mode}
            if settings.key_configured(name)
        }
        self._scope = {}
        for name in self.providers:
            key = settings.gemini_api_key if name == "gemini" else settings.openai_api_key
            endpoint = "generativelanguage.googleapis.com" if name == "gemini" else settings.openai_base_url
            identity = f"{endpoint}\0{key.get_secret_value()}"
            self._scope[name] = hashlib.sha256(identity.encode()).hexdigest()[:20]
        self.breaker = CircuitBreaker(settings.breaker_redis_url.get_secret_value())
        self._local = threading.local()

    @property
    def client(self):
        # ChatService calls client.start_trace() once per synchronous chat worker.
        return self

    def start_trace(self):
        self._local.turn = Turn()
        if gemini := self.providers.get("gemini"):
            gemini.client.start_trace()

    def trace(self):
        gemini = self.providers.get("gemini")
        turn = getattr(self._local, "turn", None)
        return {**(gemini.client.trace() if gemini else {}), **(turn.timings_ms if turn else {})}

    def close(self):
        for provider in self.providers.values():
            provider.close()
        self.breaker.close()

    def _call(self, method, *args, **kwargs):
        cfg = self.settings
        embedding = method in {"embed", "embed_documents"}
        names = [cfg.embedding_mode] if embedding else self.order
        turn = getattr(self._local, "turn", None) or Turn()
        if turn.started is None:
            turn.started = time.monotonic()
        end = turn.started + cfg.chat_provider_budget
        for name in names:
            provider = self.providers.get(name)
            if provider is None:
                continue
            if live := active_reply.get():
                live.check()
            deadline = end
            if embedding:
                key = f"embed:{name}:{cfg.active_embedding_model}"
                deadline = min(end, time.monotonic() + cfg.chat_embedding_timeout)
            else:
                key = f"generate:{name}:{provider.settings.openai_model}"
                if name == "gemini" and "openai" in names and "openai" in self.providers:
                    deadline = min(end, turn.started + cfg.chat_primary_budget)
            key += ":" + self._scope[name]
            if key in turn.unavailable or time.monotonic() >= deadline:
                continue
            permit = self.breaker.acquire(key)
            if permit is None:
                turn.unavailable.add(key)
                continue
            token = operation_deadline.set(deadline)
            stage = time.perf_counter()
            failure_metric = None
            try:
                result = getattr(provider, method)(*args, **kwargs)
                remaining_time(cfg.chat_provider_budget)
            except ProviderUnavailable as exc:
                # Keep time spent on the failed attempt separate from fallback.
                # A transport or budget failure need not have an HTTP status.
                failure_metric = f"failed_{name}_{method}_{exc.status or 'no_status'}"
                # Local pacing and a depleted turn budget are not upstream incidents.
                if exc.upstream:
                    self.breaker.failure(permit)
                else:
                    self.breaker.cancel(permit)
                turn.unavailable.add(key)
                logger.warning("provider_unavailable operation=%s provider=%s status=%s",
                               method, name, exc.status)
                if live and live.text:
                    live.reset_draft()
            except StreamClosed:
                self.breaker.cancel(permit)
                raise
            except Exception:
                # Includes cancellation, schema rejection and safety refusals.
                self.breaker.cancel(permit)
                if live and live.text:
                    live.reset_draft()
                raise
            else:
                self.breaker.success(permit)
                return result
            finally:
                metric = f'provider_{name}_{method}'
                elapsed = round((time.perf_counter() - stage) * 1000)
                turn.timings_ms[metric] = turn.timings_ms.get(metric, 0) + elapsed
                if failure_metric:
                    turn.timings_ms[failure_metric] = turn.timings_ms.get(failure_metric, 0) + elapsed
                operation_deadline.reset(token)
        raise ProviderUnavailable()

    def embed(self, texts):
        return self._call("embed", texts)

    def embed_documents(self, texts):
        return self._call("embed_documents", texts)

    def plan_response(self, question, history):
        return self._call("plan_response", question, history)

    def plan_food(self, question, history):
        return self._call("plan_food", question, history)

    def generate(self, question, hits, history, **kwargs):
        return self._call("generate", question, hits, history, **kwargs)

    def generate_direct(self, question, plan, history):
        return self._call("generate_direct", question, plan, history)

    def generate_practical(self, question, hits, history, plan):
        return self._call("generate_practical", question, hits, history, plan)

    def generate_policy(self, question, approved_message, history):
        return self._call("generate_policy", question, approved_message, history)

    def generate_food(self, question, hits, history):
        return self._call("generate_food", question, hits, history)
