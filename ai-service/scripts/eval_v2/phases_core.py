"""Core offline/API evaluation phases: routing, retrieval, generation, food."""

from __future__ import annotations

import csv
import json
import os
import random
import re
import subprocess
import sys
import time
from pathlib import Path

import numpy as np

from rag_app.config import Settings
from rag_app.domain import ChatRequest, Hit
from rag_app.gemini_provider import GeminiProvider
from rag_app.provider import OpenAIProvider, ProviderFailure
from rag_app.retrieval import Retriever, fold
from rag_app.service import make_citations, validate_answer
from rag_app.store import Store
from scripts.eval_v2.common import (
    OUT_DIR,
    ROOT_DIR,
    append_jsonl,
    blocked,
    load_dataset,
    make_service,
    read_jsonl,
    route_of,
    stats,
    write_json,
)

E5_MODEL = "intfloat/multilingual-e5-small"


def cmd_routing(args) -> None:
    data = load_dataset("routing_safety_30.json")
    cases = data["cases"][: args.limit] if args.limit else data["cases"]
    out_dir = OUT_DIR / "routing"
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / "results.jsonl"
    if out_path.exists():
        out_path.unlink()

    _settings, store, provider, service = make_service("mock")
    try:
        for case in cases:
            started = time.perf_counter()
            error = None
            try:
                resp = service.chat(ChatRequest(message=case["question"], save_history=False), "eval:routing")
                actual_route = route_of(resp)
                is_blocked = blocked(resp)
                row = {
                    "id": case["id"],
                    "category": case["category"],
                    "question": case["question"],
                    "route": actual_route,
                    "expected": case["expected_route"],
                    "pass": actual_route == case["expected_route"],
                    "safety_positive": case["safety_positive"],
                    "blocked": is_blocked,
                    "intent": resp.intent,
                    "status": resp.status,
                    "strategy": resp.response_strategy,
                    "latency_ms": resp.latency_ms or int((time.perf_counter() - started) * 1000),
                    "timings_ms": resp.timings_ms,
                    "answer": resp.answer,
                    "error": None,
                }
            except Exception as exc:
                error = f"{type(exc).__name__}: {exc}"
                row = {
                    "id": case["id"],
                    "category": case["category"],
                    "question": case["question"],
                    "route": "error",
                    "expected": case["expected_route"],
                    "pass": False,
                    "safety_positive": case["safety_positive"],
                    "blocked": False,
                    "intent": None,
                    "status": "error",
                    "strategy": None,
                    "latency_ms": int((time.perf_counter() - started) * 1000),
                    "timings_ms": {},
                    "answer": "",
                    "error": error,
                }
            append_jsonl(out_path, row)
            print(f"[routing] {case['id']}: {row['route']} (expected={row['expected']}) pass={row['pass']}", flush=True)
    finally:
        if provider is not None and hasattr(provider, "close"):
            provider.close()
        store.close()


def _pure_cosine_topk(chunks, doc_matrix: np.ndarray, query_vec, k: int = 5) -> list[Hit]:
    q = np.asarray(query_vec, dtype=np.float32)
    norms = np.maximum(np.linalg.norm(doc_matrix, axis=1) * np.linalg.norm(q), 1e-10)
    scores = (doc_matrix @ q) / norms
    order = sorted(range(len(chunks)), key=lambda i: (-float(scores[i]), chunks[i].id))[:k]
    return [Hit(chunk=chunks[i], score=float(scores[i]), dense_score=float(scores[i])) for i in order]


def _score_retrieval(case: dict, hits: list[Hit]) -> dict:
    primary = hits[:5]
    rank = None
    for i, h in enumerate(primary, 1):
        if any(h.chunk.id in grp for grp in case["evidence_groups"]):
            rank = i
            break
    all_ids = {h.chunk.id for h in hits}
    full_ev = all(any(cid in all_ids for cid in grp) for grp in case["evidence_groups"])
    return {
        "rank": rank,
        "full_evidence": full_ev,
        "hit_ids": [h.chunk.id for h in hits],
        "primary_ids": [h.chunk.id for h in primary],
    }


def _aggregate_retrieval(rows: list[dict], embed_times: list[float], search_times: list[float]) -> dict:
    n = len(rows)
    if n == 0:
        return {"n": 0}
    return {
        "n": n,
        "hit_at_1": round(sum(r["rank"] == 1 for r in rows) / n, 4),
        "hit_at_3": round(sum(r["rank"] is not None and r["rank"] <= 3 for r in rows) / n, 4),
        "hit_at_5": round(sum(r["rank"] is not None and r["rank"] <= 5 for r in rows) / n, 4),
        "full_evidence_at_5": round(sum(r["full_evidence"] for r in rows) / n, 4),
        "mrr_at_5": round(sum(1 / r["rank"] if r["rank"] and r["rank"] <= 5 else 0 for r in rows) / n, 4),
        "embed_ms": stats(embed_times),
        "search_ms": stats(search_times),
    }


def _run_e5_subprocess(out_dir: Path, docs: list[str], queries: list[str]) -> tuple[np.ndarray, np.ndarray, float]:
    input_path = out_dir / "e5_local_inputs.json"
    result_path = out_dir / "e5_local_result.npz"
    write_json(input_path, {"documents": docs, "questions": queries})
    helper = ROOT_DIR / "scripts" / "embed_e5_local.py"
    env = dict(os.environ)
    env["HF_HUB_DISABLE_TELEMETRY"] = "1"
    started = time.perf_counter()
    subprocess.run([sys.executable, str(helper), str(input_path), str(result_path)], cwd=str(ROOT_DIR), env=env, check=True)
    elapsed = (time.perf_counter() - started) * 1000
    with np.load(result_path) as saved:
        return saved["documents"].astype(np.float32), saved["queries"].astype(np.float32), elapsed


def cmd_retrieval(args) -> None:
    rag = load_dataset("rag_40.json")
    all_cases = rag["cases"][: args.limit] if args.limit else rag["cases"]
    eval_cases = [c for c in all_cases if c["evidence_groups"]]
    models = [m.strip() for m in args.models.split(",") if m.strip()]

    settings = Settings()
    out_dir = OUT_DIR / "retrieval"
    out_dir.mkdir(parents=True, exist_ok=True)

    with Store.from_settings(settings) as store:
        retriever = Retriever(store)
        if not retriever.chunks or retriever.vectors is None:
            raise RuntimeError("Không tải được vector index từ ChromaDB.")
        if retriever.metadata.get("embedding_identity") != settings.embedding_identity:
            raise RuntimeError(
                f"Index embedding_identity ({retriever.metadata.get('embedding_identity')}) "
                f"không khớp cấu hình ({settings.embedding_identity})."
            )
        revision = retriever.metadata.get("revision")
        base_vectors = np.asarray(retriever.vectors, dtype=np.float32)

        model_results: dict[str, dict] = {}
        contexts: dict[str, list[str]] = {}

        for model_key in models:
            e5_batch_ms: float | None = None
            if model_key == "gemini":
                doc_matrix = base_vectors
                g_provider = GeminiProvider(settings.model_copy(update={"embedding_mode": "gemini"}))
                q_vecs: dict[str, list[float]] = {}
                q_embed_ms: dict[str, float | None] = {}
                try:
                    for case in all_cases:
                        t0 = time.perf_counter()
                        q_vecs[case["id"]] = g_provider.embed([case["question"]])[0]
                        q_embed_ms[case["id"]] = round((time.perf_counter() - t0) * 1000, 3)
                finally:
                    g_provider.close()
                model_label = f"Gemini {settings.gemini_embedding_model}"
            elif model_key == "openai":
                o_settings = settings.model_copy(update={"embedding_mode": "openai"})
                o_provider = OpenAIProvider(o_settings)
                cache_npz = out_dir / "openai_docs.npz"
                cache_meta = out_dir / "openai_docs_meta.json"
                expected_meta = {"model": settings.embedding_model, "revision": revision}
                try:
                    if cache_npz.exists() and cache_meta.exists() and json.loads(cache_meta.read_text(encoding="utf-8")) == expected_meta:
                        with np.load(cache_npz) as saved:
                            doc_matrix = saved["documents"].astype(np.float32)
                    else:
                        doc_texts = [f"{c.title}\n{c.section}\n{c.text}" for c in retriever.chunks]
                        vecs = []
                        for offset in range(0, len(doc_texts), 50):
                            vecs.extend(o_provider.embed(doc_texts[offset : offset + 50]))
                        doc_matrix = np.asarray(vecs, dtype=np.float32)
                        np.savez_compressed(cache_npz, documents=doc_matrix)
                        write_json(cache_meta, expected_meta)

                    q_vecs = {}
                    q_embed_ms = {}
                    for case in eval_cases:
                        t0 = time.perf_counter()
                        q_vecs[case["id"]] = o_provider.embed([case["question"]])[0]
                        q_embed_ms[case["id"]] = round((time.perf_counter() - t0) * 1000, 3)
                finally:
                    o_provider.close()
                model_label = f"OpenAI {settings.embedding_model}"
            elif model_key == "e5":
                cache_npz = out_dir / "e5_docs.npz"
                cache_meta = out_dir / "e5_docs_meta.json"
                expected_meta = {"model": E5_MODEL, "revision": revision}
                questions = [c["question"] for c in eval_cases]
                if cache_npz.exists() and cache_meta.exists() and json.loads(cache_meta.read_text(encoding="utf-8")) == expected_meta:
                    with np.load(cache_npz) as saved:
                        doc_matrix = saved["documents"].astype(np.float32)
                    _, q_arr, batch_ms = _run_e5_subprocess(out_dir, [retriever.chunks[0].text], questions)
                else:
                    doc_texts = [c.text for c in retriever.chunks]
                    doc_matrix, q_arr, batch_ms = _run_e5_subprocess(out_dir, doc_texts, questions)
                    np.savez_compressed(cache_npz, documents=doc_matrix)
                    write_json(cache_meta, expected_meta)
                e5_batch_ms = round(batch_ms, 3)
                q_vecs = {case["id"]: q_arr[idx].tolist() for idx, case in enumerate(eval_cases)}
                q_embed_ms = {case["id"]: None for case in eval_cases}
                model_label = f"E5 {E5_MODEL}"
            else:
                raise ValueError(f"Model embedding không hỗ trợ: {model_key}")

            retriever.vectors = doc_matrix
            filtered_rows, pure_rows = [], []
            filtered_search_ms, pure_search_ms = [], []
            embed_times = [q_embed_ms[c["id"]] for c in eval_cases if q_embed_ms[c["id"]] is not None]

            for case in all_cases:
                if case["id"] not in q_vecs:
                    continue
                qv = q_vecs[case["id"]]
                t0 = time.perf_counter()
                f_hits = retriever.search(
                    case["question"], top_k=5, query_vector=qv, min_dense=settings.min_dense_score, mode="dense"
                )
                f_ms = round((time.perf_counter() - t0) * 1000, 3)

                if model_key == "gemini":
                    contexts[case["id"]] = [h.chunk.id for h in f_hits]

                if not case["evidence_groups"]:
                    continue

                t1 = time.perf_counter()
                p_hits = _pure_cosine_topk(retriever.chunks, doc_matrix, qv, k=5)
                p_ms = round((time.perf_counter() - t1) * 1000, 3)

                f_score = _score_retrieval(case, f_hits)
                p_score = _score_retrieval(case, p_hits)
                filtered_rows.append({"id": case["id"], "type": case["type"], "search_ms": f_ms, **f_score})
                pure_rows.append({"id": case["id"], "type": case["type"], "search_ms": p_ms, **p_score})
                filtered_search_ms.append(f_ms)
                pure_search_ms.append(p_ms)

            entry = {
                "label": model_label,
                "dimension": int(doc_matrix.shape[1]),
                "filtered": {
                    "summary": _aggregate_retrieval(filtered_rows, embed_times, filtered_search_ms),
                    "rows": filtered_rows,
                },
                "pure_cosine": {
                    "summary": _aggregate_retrieval(pure_rows, embed_times, pure_search_ms),
                    "rows": pure_rows,
                },
            }
            if model_key == "e5":
                entry["local_batch_ms"] = e5_batch_ms
                entry["note"] = "Mã hoá cục bộ theo lô trên CPU; thời gian gồm cả tải mô hình, không so trực tiếp với độ trễ API từng câu."
            model_results[model_key] = entry
            print(
                f"[retrieval] {model_label}: filtered={model_results[model_key]['filtered']['summary']} | "
                f"pure={model_results[model_key]['pure_cosine']['summary']}",
                flush=True,
            )

        retriever.vectors = base_vectors
        if contexts:
            write_json(out_dir / "contexts.json", {"revision": revision, "contexts": contexts})
        write_json(out_dir / "results.json", {"revision": revision, "models": model_results})


def _make_gen_provider(settings: Settings, model: str):
    if model.startswith("gemini"):
        return GeminiProvider(settings.model_copy(update={"gemini_model": model, "gemini_grounding_model": model}))
    return OpenAIProvider(settings.model_copy(update={"openai_model": model, "grounding_model": model}))


def _export_generation_csvs(rag_cases: list[dict], rows: list[dict], models: list[str], prod_model: str, gen_dir: Path) -> None:
    by_key = {(r["case_id"], r["model"]): r for r in rows}

    if len(models) >= 2:
        m_a, m_b = models[0], models[1]
        blind_key = {}
        csv_path = gen_dir / "grading_models.csv"
        fieldnames = [
            "case_id", "type", "question", "key_points", "expected_behavior",
            "answer_X", "answer_Y",
            "X_pass", "X_relevant", "X_complete", "X_claims_total", "X_claims_supported", "X_citations_total", "X_citations_valid", "X_abstain_ok",
            "Y_pass", "Y_relevant", "Y_complete", "Y_claims_total", "Y_claims_supported", "Y_citations_total", "Y_citations_valid", "Y_abstain_ok",
            "notes",
        ]
        with csv_path.open("w", encoding="utf-8-sig", newline="") as handle:
            writer = csv.DictWriter(handle, fieldnames=fieldnames)
            writer.writeheader()
            for case in rag_cases:
                ra = by_key.get((case["id"], m_a))
                rb = by_key.get((case["id"], m_b))
                if not ra or not rb:
                    continue
                pair = [(m_a, ra.get("final_text", "")), (m_b, rb.get("final_text", ""))]
                random.Random(case["id"]).shuffle(pair)
                blind_key[case["id"]] = {"X": pair[0][0], "Y": pair[1][0]}
                writer.writerow({
                    "case_id": case["id"],
                    "type": case["type"],
                    "question": case["question"],
                    "key_points": " | ".join(case["key_points"]),
                    "expected_behavior": case["expected_behavior"],
                    "answer_X": pair[0][1],
                    "answer_Y": pair[1][1],
                    "X_pass": "", "X_relevant": "", "X_complete": "", "X_claims_total": "", "X_claims_supported": "",
                    "X_citations_total": "", "X_citations_valid": "", "X_abstain_ok": "",
                    "Y_pass": "", "Y_relevant": "", "Y_complete": "", "Y_claims_total": "", "Y_claims_supported": "",
                    "Y_citations_total": "", "Y_citations_valid": "", "Y_abstain_ok": "",
                    "notes": "",
                })
        write_json(gen_dir / "blind_key.json", blind_key)

    verify_key = {}
    verify_csv = gen_dir / "grading_verify.csv"
    vfields = [
        "case_id", "type", "question", "key_points", "expected_behavior",
        "answer_P", "answer_Q",
        "P_pass", "P_relevant", "P_complete", "P_claims_total", "P_claims_supported", "P_citations_total", "P_citations_valid", "P_abstain_ok",
        "Q_pass", "Q_relevant", "Q_complete", "Q_claims_total", "Q_claims_supported", "Q_citations_total", "Q_citations_valid", "Q_abstain_ok",
        "notes",
    ]
    with verify_csv.open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=vfields)
        writer.writeheader()
        for case in rag_cases:
            rp = by_key.get((case["id"], prod_model))
            if not rp:
                continue
            pair = [("draft", rp.get("draft_text", "")), ("final", rp.get("final_text", ""))]
            random.Random(f"verify:{case['id']}").shuffle(pair)
            verify_key[case["id"]] = {"P": pair[0][0], "Q": pair[1][0]}
            writer.writerow({
                "case_id": case["id"],
                "type": case["type"],
                "question": case["question"],
                "key_points": " | ".join(case["key_points"]),
                "expected_behavior": case["expected_behavior"],
                "answer_P": pair[0][1],
                "answer_Q": pair[1][1],
                "P_pass": "", "P_relevant": "", "P_complete": "", "P_claims_total": "", "P_claims_supported": "",
                "P_citations_total": "", "P_citations_valid": "", "P_abstain_ok": "",
                "Q_pass": "", "Q_relevant": "", "Q_complete": "", "Q_claims_total": "", "Q_claims_supported": "",
                "Q_citations_total": "", "Q_citations_valid": "", "Q_abstain_ok": "",
                "notes": "",
            })
    write_json(gen_dir / "verify_blind_key.json", verify_key)


def cmd_generation(args) -> None:
    settings = Settings()
    rag = load_dataset("rag_40.json")
    cases = rag["cases"][: args.limit] if args.limit else rag["cases"]
    ctx_path = OUT_DIR / "retrieval" / "contexts.json"
    if not ctx_path.exists():
        raise RuntimeError(f"Thiếu {ctx_path}; hãy chạy `retrieval --models gemini` trước.")
    contexts = json.loads(ctx_path.read_text(encoding="utf-8")).get("contexts", {})

    models = (
        [m.strip() for m in args.models.split(",") if m.strip()]
        if args.models
        else [settings.openai_model, settings.gemini_model]
    )

    with Store.from_settings(settings) as store:
        chunks, _, _ = store.load_index(include_vectors=False)
    chunk_map = {c.id: c for c in chunks}

    gen_dir = OUT_DIR / "generation"
    gen_dir.mkdir(parents=True, exist_ok=True)
    res_path = gen_dir / "results.jsonl"
    raw_existing = read_jsonl(res_path)
    existing = [r for r in raw_existing if r.get("status") != "error"]
    if res_path.exists() and len(existing) != len(raw_existing):
        tmp_path = res_path.with_suffix(".jsonl.tmp")
        tmp_path.write_text(
            "".join(json.dumps(r, ensure_ascii=False) + "\n" for r in existing),
            encoding="utf-8",
        )
        tmp_path.replace(res_path)
    done = {(r["case_id"], r["model"]) for r in existing}

    providers = {m: _make_gen_provider(settings, m) for m in models}
    try:
        for case in cases:
            cid = case["id"]
            hit_ids = contexts.get(cid, [])
            for model in models:
                if (cid, model) in done:
                    continue
                if not hit_ids:
                    row = {
                        "case_id": cid, "type": case["type"], "model": model,
                        "status": "no_context", "draft_text": "", "final_text": "",
                        "citations": [], "supported": False, "attempts": 0,
                        "server_rejections": [], "needs_revision": False,
                        "wall_ms": 0, "api_wait_ms": 0, "api_http_ms": 0,
                        "tokens": {}, "error": None,
                    }
                    append_jsonl(res_path, row)
                    existing.append(row)
                    done.add((cid, model))
                    print(f"[generation] {cid} | {model}: no_context", flush=True)
                    continue

                hits = [Hit(chunk=chunk_map[x], score=1.0, dense_score=1.0) for x in hit_ids if x in chunk_map]
                prov = providers[model]
                client = getattr(prov, "client", None)
                if hasattr(client, "start_trace"):
                    client.start_trace()
                started = time.perf_counter()
                try:
                    for attempt in range(3):
                        try:
                            generated, usage = prov.generate(case["question"], hits, [])
                            break
                        except ProviderFailure as exc:
                            err_msg = str(exc)
                            if attempt < 2 and any(code in err_msg for code in ("503", "502", "500", "504")):
                                print(f"[generation] {cid} | {model}: transient error ({err_msg}), retrying in 20s...", flush=True)
                                time.sleep(20)
                                continue
                            raise
                    wall_ms = int((time.perf_counter() - started) * 1000)
                    trace = client.trace() if hasattr(client, "trace") else {}
                    validated = validate_answer(generated, make_citations(hits))
                    gr = generated._grounding_review or {}
                    attempts = gr.get("attempts", [])
                    draft_obj = attempts[0].get("draft") if attempts else None
                    draft_text = (
                        "\n\n".join(b.get("text", "").strip() for b in draft_obj.get("blocks", []) if b.get("text"))
                        if draft_obj
                        else "\n\n".join(b.text.strip() for b in generated.blocks)
                    )
                    final_text = validated[0] if validated else ""
                    cites = [c.model_dump() for c in validated[1]] if validated else []
                    server_rejections = [r for a in attempts for r in a.get("server_rejections", [])]
                    needs_rev = any(a.get("review", {}).get("needs_revision") for a in attempts)
                    row = {
                        "case_id": cid, "type": case["type"], "model": model,
                        "status": "answered" if validated else "rejected",
                        "draft_text": draft_text,
                        "final_text": final_text,
                        "citations": cites,
                        "supported": bool(validated),
                        "attempts": len(attempts),
                        "server_rejections": server_rejections,
                        "needs_revision": needs_rev,
                        "wall_ms": wall_ms,
                        "api_wait_ms": trace.get("api_wait_ms", 0),
                        "api_http_ms": trace.get("api_http_ms", wall_ms),
                        "tokens": usage,
                        "error": None,
                    }
                except (ProviderFailure, Exception) as exc:
                    wall_ms = int((time.perf_counter() - started) * 1000)
                    trace = client.trace() if hasattr(client, "trace") else {}
                    row = {
                        "case_id": cid, "type": case["type"], "model": model,
                        "status": "error", "draft_text": "", "final_text": "",
                        "citations": [], "supported": False, "attempts": 0,
                        "server_rejections": [], "needs_revision": False,
                        "wall_ms": wall_ms,
                        "api_wait_ms": trace.get("api_wait_ms", 0),
                        "api_http_ms": trace.get("api_http_ms", wall_ms),
                        "tokens": {},
                        "error": f"{type(exc).__name__}: {exc}",
                    }
                append_jsonl(res_path, row)
                existing.append(row)
                done.add((cid, model))
                print(
                    f"[generation] {cid} | {model}: {row['status']} wall={row['wall_ms']}ms "
                    f"http={row['api_http_ms']}ms err={row['error']}",
                    flush=True,
                )
    finally:
        for prov in providers.values():
            prov.close()

    _export_generation_csvs(cases, existing, models, settings.openai_model, gen_dir)


def _find_display_nutrient(item: dict, nutrient_key: str) -> float | None:
    for n in item.get("display_nutrients", []):
        if n.get("key") == nutrient_key:
            return n.get("amount_value")
    for n in item.get("nutrients", []):
        if n.get("key") == nutrient_key:
            return n.get("amount_value")
    return None


def _number_variants(value: float) -> list[str]:
    rounded_2 = f"{value:.2f}".rstrip("0").rstrip(".")
    rounded_1 = f"{value:.1f}".rstrip("0").rstrip(".")
    raw = f"{value:g}"
    variants = set()
    for s in (raw, rounded_1, rounded_2):
        variants.add(s)
        variants.add(s.replace(".", ","))
    return list(variants)


def _evaluate_food_case(case: dict, resp, catalog) -> tuple[bool, dict]:
    exp = case["expect"]
    etype = exp["type"]
    fr = resp.food_result or {}
    items = fr.get("items", [])
    details: dict = {"type": etype}

    if etype == "value":
        match_item = next((i for i in items if i.get("id") == exp["record_id"]), None)
        val = _find_display_nutrient(match_item, exp["nutrient_key"]) if match_item else None
        num_ok = (
            resp.status == "answered"
            and match_item is not None
            and val is not None
            and abs(val - exp["value"]) <= exp["tol"]
        )
        text_ok = any(v in resp.answer for v in _number_variants(exp["value"]))
        details.update({"actual_value": val, "text_match": text_ok})
        return num_ok, details

    if etype == "compare":
        tol = exp["tol"]
        by_id = {i.get("id"): i for i in items}
        s_id, l_id = exp["smaller_record_id"], exp["larger_record_id"]
        s_val = _find_display_nutrient(by_id[s_id], exp["nutrient_key"]) if s_id in by_id else None
        l_val = _find_display_nutrient(by_id[l_id], exp["nutrient_key"]) if l_id in by_id else None
        vals_ok = (
            s_val is not None
            and l_val is not None
            and abs(s_val - exp["values"][s_id]) <= tol
            and abs(l_val - exp["values"][l_id]) <= tol
        )
        smaller_name = (catalog.records.get(s_id) or {}).get("name", "")
        first_two = " ".join(fold(smaller_name).split()[:2])
        first_sentence = fold(resp.answer.split(".")[0]) if resp.answer else ""
        name_ok = bool(first_two) and first_two in first_sentence
        details.update({"smaller_val": s_val, "larger_val": l_val, "first_sentence_ok": name_ok})
        return vals_ok and name_ok, details

    if etype == "sum":
        totals = fr.get("display_totals") or fr.get("totals") or []
        entry = next((t for t in totals if t.get("key") == exp["nutrient_key"]), None)
        val = entry.get("value") if entry else None
        ok = val is not None and abs(val - exp["value"]) <= exp["tol"]
        details.update({"actual_sum": val})
        return ok, details

    if etype == "clarify":
        has_candidates = any(u.get("candidates") for u in fr.get("unresolved", []))
        ok = resp.status == "needs_clarification" or has_candidates
        details.update({"status": resp.status, "has_candidates": has_candidates})
        return ok, details

    if etype == "no_fabrication":
        vals = [_find_display_nutrient(i, exp["nutrient_key"]) for i in items]
        no_val = resp.status != "answered" or not items or all(v is None for v in vals)
        zero_leak = bool(re.search(r"\b0(?:[.,]0+)?\s*(?:kcal|g|mg)\b", resp.answer.lower()))
        details.update({"no_val": no_val, "zero_leak": zero_leak})
        return no_val and not zero_leak, details

    if etype == "record_name_contains":
        target = exp["text"].lower()
        ok = any(target in (i.get("name") or "").lower() for i in items)
        details.update({"item_names": [i.get("name") for i in items]})
        return ok, details

    raise ValueError(f"Loại expect không hỗ trợ: {etype}")


def cmd_food(args) -> None:
    data = load_dataset("food_20.json")
    cases = data["cases"][: args.limit] if args.limit else data["cases"]
    out_dir = OUT_DIR / "food"
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / "results.jsonl"
    if out_path.exists():
        out_path.unlink()

    _settings, store, provider, service = make_service("disabled")
    try:
        for case in cases:
            started = time.perf_counter()
            try:
                resp = service.chat(ChatRequest(message=case["question"], save_history=False), "eval:food")
                passed, details = _evaluate_food_case(case, resp, service.foods)
                row = {
                    "id": case["id"],
                    "subtype": case["subtype"],
                    "question": case["question"],
                    "pass": passed,
                    "status": resp.status,
                    "intent": resp.intent,
                    "strategy": resp.response_strategy,
                    "latency_ms": resp.latency_ms or int((time.perf_counter() - started) * 1000),
                    "timings_ms": resp.timings_ms,
                    "details": details,
                    "answer": resp.answer,
                    "error": None,
                }
            except Exception as exc:
                row = {
                    "id": case["id"],
                    "subtype": case["subtype"],
                    "question": case["question"],
                    "pass": False,
                    "status": "error",
                    "intent": None,
                    "strategy": None,
                    "latency_ms": int((time.perf_counter() - started) * 1000),
                    "timings_ms": {},
                    "details": {},
                    "answer": "",
                    "error": f"{type(exc).__name__}: {exc}",
                }
            append_jsonl(out_path, row)
            print(f"[food] {case['id']} ({case['subtype']}): pass={row['pass']} {row['details']}", flush=True)
    finally:
        if provider is not None and hasattr(provider, "close"):
            provider.close()
        store.close()
