"""CLI runner for the NutriGuide v2 thesis evaluation suite."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from rag_app.config import Settings  # noqa: E402
from rag_app.store import Store  # noqa: E402
from scripts.eval_v2.common import EVAL_DIR, write_json  # noqa: E402
from scripts.eval_v2.datasets import cmd_build_food_gold, cmd_validate  # noqa: E402
from scripts.eval_v2.phase_integration import cmd_integration  # noqa: E402
from scripts.eval_v2.phases_core import (  # noqa: E402
    cmd_food,
    cmd_generation,
    cmd_retrieval,
    cmd_routing,
)
from scripts.eval_v2.summarize import cmd_summarize  # noqa: E402


def cmd_snapshot_corpus(_args) -> None:
    settings = Settings()
    with Store.from_settings(settings) as store:
        chunks, _, metadata = store.load_index(include_vectors=False)
    if not chunks:
        raise RuntimeError("Chỉ mục ChromaDB rỗng; cần ingest trước khi snapshot.")

    EVAL_DIR.mkdir(parents=True, exist_ok=True)
    snapshot_path = EVAL_DIR / "corpus_snapshot.jsonl"
    with snapshot_path.open("w", encoding="utf-8") as stream:
        for chunk in chunks:
            row = {
                "id": chunk.id,
                "source_id": chunk.source_id,
                "title": chunk.title,
                "section": chunk.section,
                "token_count": chunk.token_count,
                "related_sections": chunk.related_sections,
                "text": chunk.text,
            }
            stream.write(json.dumps(row, ensure_ascii=False) + "\n")

    meta = {
        "revision": metadata.get("revision"),
        "chunk_count": len(chunks),
        "embedding_identity": metadata.get("embedding_identity") or metadata.get("embedding_model"),
    }
    write_json(EVAL_DIR / "corpus_snapshot_meta.json", meta)
    print(f"Snapshot written: revision={meta['revision']}, chunk_count={meta['chunk_count']}", flush=True)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="NutriGuide v2 thesis evaluation CLI")
    sub = parser.add_subparsers(dest="command", required=True)

    sub.add_parser("snapshot-corpus", help="Snapshot active Chroma corpus metadata and texts")
    sub.add_parser("build-food-gold", help="Compute independent gold values for food_20.json")

    p_val = sub.add_parser("validate", help="Validate all 4 datasets against active corpus and catalog")
    p_val.add_argument("--freeze", action="store_true", help="Write SHA-256 MANIFEST.sha256")

    p_rt = sub.add_parser("routing", help="Run routing and safety evaluation")
    p_rt.add_argument("--limit", type=int, default=None)

    p_ret = sub.add_parser("retrieval", help="Run retrieval comparison and ablation")
    p_ret.add_argument("--models", default="gemini,openai,e5", help="Comma-separated: gemini,openai,e5")
    p_ret.add_argument("--limit", type=int, default=None)

    p_gen = sub.add_parser("generation", help="Run generation comparison and 2-layer verification")
    p_gen.add_argument("--models", default=None, help="Comma-separated model names")
    p_gen.add_argument("--limit", type=int, default=None)

    p_fd = sub.add_parser("food", help="Run food lookup and arithmetic evaluation")
    p_fd.add_argument("--limit", type=int, default=None)

    p_int = sub.add_parser("integration", help="Run end-to-end integration evaluation over HTTP")
    p_int.add_argument("--scenario", default=None, help="Run a single scenario ID (e.g., INT-02)")
    p_int.add_argument("--base-url", default="http://127.0.0.1:8080")
    p_int.add_argument("--validate-only", action="store_true")

    sub.add_parser("summarize", help="Summarize all phase results and CSV grading sheets")
    return parser


def main() -> None:
    parser = build_parser()
    args = parser.parse_args()
    handlers = {
        "snapshot-corpus": cmd_snapshot_corpus,
        "build-food-gold": cmd_build_food_gold,
        "validate": cmd_validate,
        "routing": cmd_routing,
        "retrieval": cmd_retrieval,
        "generation": cmd_generation,
        "food": cmd_food,
        "integration": cmd_integration,
        "summarize": cmd_summarize,
    }
    handlers[args.command](args)


if __name__ == "__main__":
    main()
