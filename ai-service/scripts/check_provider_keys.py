"""Check provider credentials using model-list endpoints (no generation calls)."""

from __future__ import annotations

import sys
import argparse
from pathlib import Path

import httpx
from openai import OpenAI

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from rag_app.config import Settings  # noqa: E402


def _model_state(model: str, model_ids: set[str]) -> str:
    if not model:
        return "model not configured"
    normalized = model.removeprefix("models/")
    if normalized in model_ids:
        return "selected model listed"
    return "key accepted; selected model not listed (check its ID/access)"


def _check_openai_compatible(
    name: str, key: str, base_url: str, model: str, show_models: bool = False
) -> bool | None:
    if not key.strip():
        print(f"{name}: key missing; skipped")
        return None
    try:
        kwargs: dict[str, object] = {
            "api_key": key,
            "timeout": 20.0,
            "max_retries": 0,
        }
        if base_url.strip():
            kwargs["base_url"] = base_url.strip()
        client = OpenAI(**kwargs)
        try:
            models = client.models.list().data
        finally:
            client.close()
        ids = {str(item.id).removeprefix("models/") for item in models}
        print(f"{name}: authenticated; {_model_state(model, ids)}")
        if show_models:
            print(f"{name} available model IDs:")
            print("\n".join(sorted(ids)))
        return True
    except Exception as error:  # Do not print provider error text; it may contain request details.
        status = getattr(error, "status_code", None)
        detail = f"HTTP {status}" if status is not None else type(error).__name__
        print(f"{name}: check failed ({detail})")
        return False


def _check_gemini(key: str, model: str, show_models: bool = False) -> bool | None:
    if not key.strip():
        print("Gemini: key missing; skipped")
        return None
    try:
        response = httpx.get(
            "https://generativelanguage.googleapis.com/v1beta/models",
            headers={"x-goog-api-key": key},
            timeout=20.0,
        )
        response.raise_for_status()
        payload = response.json()
        ids = {
            str(item.get("name", "")).removeprefix("models/")
            for item in payload.get("models", [])
            if isinstance(item, dict)
        }
        print(f"Gemini: authenticated; {_model_state(model, ids)}")
        if show_models:
            print("Gemini available model IDs:")
            print("\n".join(sorted(ids)))
        return True
    except Exception as error:  # Do not print provider error text or response bodies.
        status = getattr(error, "response", None)
        status_code = getattr(status, "status_code", None)
        detail = f"HTTP {status_code}" if status_code is not None else type(error).__name__
        print(f"Gemini: check failed ({detail})")
        return False


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--include-deepseek",
        action="store_true",
        help="Also check the optional DeepSeek key.",
    )
    parser.add_argument(
        "--provider",
        choices=("openai", "gemini", "groq", "deepseek"),
        action="append",
        help="Check only the selected provider(s); may be passed more than once.",
    )
    parser.add_argument(
        "--show-models",
        action="store_true",
        help="Print model IDs returned by the selected provider's model-list endpoint.",
    )
    args = parser.parse_args()
    settings = Settings()
    selected = args.provider or ["openai", "gemini", "groq"]
    if args.include_deepseek and "deepseek" not in selected:
        selected.append("deepseek")
    checks = {
        "openai": lambda: _check_openai_compatible(
            "OpenAI", settings.openai_api_key.get_secret_value(),
            settings.openai_base_url, settings.openai_model, args.show_models,
        ),
        "gemini": lambda: _check_gemini(
            settings.gemini_api_key.get_secret_value(), settings.gemini_model,
            args.show_models,
        ),
        "groq": lambda: _check_openai_compatible(
            "Groq", settings.groq_api_key.get_secret_value(), settings.groq_base_url,
            settings.groq_model, args.show_models,
        ),
        "deepseek": lambda: _check_openai_compatible(
            "DeepSeek (optional)", settings.deepseek_api_key.get_secret_value(),
            settings.deepseek_base_url, settings.deepseek_model, args.show_models,
        ),
    }
    results = [checks[name]() for name in selected]
    if all(result is None for result in results):
        print("No provider keys are configured in ai-service/.env.")
        return 2
    return 1 if any(result is False for result in results) else 0


if __name__ == "__main__":
    raise SystemExit(main())
