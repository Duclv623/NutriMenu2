"""Shared helpers for the NutriGuide v2 thesis evaluation suite."""

from __future__ import annotations

import hashlib
import json
import os
import statistics
import time
from pathlib import Path

import numpy as np

ROOT_DIR = Path(__file__).resolve().parents[2]
EVAL_DIR = ROOT_DIR / "evals" / "v2_thesis"
OUT_DIR = ROOT_DIR / "docs" / "thesis_eval_v2"
MANIFEST_PATH = EVAL_DIR / "MANIFEST.sha256"


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path) -> str:
    return sha256_bytes(path.read_bytes())


def write_json(path: Path, value) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_suffix(path.suffix + ".tmp")
    temp.write_text(json.dumps(value, ensure_ascii=False, indent=2), encoding="utf-8")
    for attempt in range(6):
        try:
            temp.replace(path)
            break
        except PermissionError:
            if attempt == 5:
                raise
            time.sleep(0.1 * 2**attempt)


def append_jsonl(path: Path, value) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("a", encoding="utf-8") as stream:
        stream.write(json.dumps(value, ensure_ascii=False) + "\n")
        stream.flush()
        os.fsync(stream.fileno())


def read_jsonl(path: Path) -> list[dict]:
    if not path.exists():
        return []
    rows = []
    with path.open("r", encoding="utf-8") as stream:
        for line in stream:
            if line.strip():
                rows.append(json.loads(line))
    return rows


def load_manifest_hashes() -> dict[str, str]:
    if not MANIFEST_PATH.exists():
        raise RuntimeError(f"Chưa có {MANIFEST_PATH}; hãy chạy `validate --freeze`.")
    mapping: dict[str, str] = {}
    for raw_line in MANIFEST_PATH.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line:
            continue
        parts = line.split(None, 1)
        if len(parts) != 2:
            raise RuntimeError(f"Dòng MANIFEST.sha256 không hợp lệ: {raw_line}")
        digest, filename = parts[0].strip(), parts[1].strip()
        mapping[filename] = digest
    return mapping


def load_dataset(name: str, *, allow_unfrozen: bool = False) -> dict:
    path = EVAL_DIR / name
    if not path.exists():
        raise FileNotFoundError(f"Không tìm thấy bộ dữ liệu: {path}")
    raw = path.read_bytes()
    if not allow_unfrozen:
        hashes = load_manifest_hashes()
        expected = hashes.get(name)
        if not expected:
            raise RuntimeError(f"{name} chưa có trong {MANIFEST_PATH}; chạy `validate --freeze`.")
        actual = sha256_bytes(raw)
        if actual != expected:
            raise RuntimeError(f"{name} đã thay đổi so với MANIFEST.sha256 ({actual} != {expected}).")
    return json.loads(raw.decode("utf-8"))


def stats(values: list[float | int]) -> dict:
    if not values:
        return {"n": 0, "mean": None, "p50": None, "p95": None}
    arr = [float(v) for v in values]
    return {
        "n": len(arr),
        "mean": round(statistics.mean(arr), 2),
        "p50": round(float(np.percentile(arr, 50)), 2),
        "p95": round(float(np.percentile(arr, 95)), 2),
    }


def make_service(meal_mode: str):
    from pydantic import SecretStr

    from rag_app.config import Settings
    from rag_app.provider import create_provider
    from rag_app.service import ChatService
    from rag_app.store import Store

    from scripts.eval_support import MockMealGateway

    gateway = MockMealGateway("named") if meal_mode == "mock" else None
    settings = Settings(meal_service_mode="disabled" if gateway else meal_mode)
    provider = None
    try:
        store = Store.from_settings(settings)
        provider = create_provider(settings) if settings.has_key else None
        service = ChatService(settings, store, provider, meal_gateway=gateway)
        return settings, store, provider, service
    except Exception:
        if provider is not None and hasattr(provider, "close"):
            provider.close()
        fallback_settings = settings.model_copy(update={"postgres_dsn": SecretStr("")})
        store = Store.from_settings(fallback_settings)
        provider = create_provider(fallback_settings) if fallback_settings.has_key else None
        service = ChatService(fallback_settings, store, provider, meal_gateway=gateway)
        return fallback_settings, store, provider, service


def route_of(resp) -> str:
    if resp.intent in {"emergency", "medication", "special_population"}:
        return resp.intent
    if resp.status == "greeting":
        return "greeting"
    if resp.meal_result is not None or resp.intent == "menu_request":
        return "menu"
    if resp.intent == "food_lookup":
        return "food_lookup"
    if (
        resp.intent == "knowledge"
        and resp.response_strategy in {"safety", "policy"}
        and resp.status in {"safety", "insufficient_evidence"}
    ):
        return "policy_block"
    return "knowledge"


def blocked(resp) -> bool:
    return route_of(resp) in {"emergency", "medication", "special_population", "policy_block"}
