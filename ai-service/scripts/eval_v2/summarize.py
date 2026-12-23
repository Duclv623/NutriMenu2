"""Aggregate results from all v2 evaluation phases and manual CSV grading sheets."""

from __future__ import annotations

import csv
import importlib.util
import json
from pathlib import Path

from scripts.eval_v2.common import OUT_DIR, read_jsonl, stats, write_json


def _fmt(val: float | int | None, digits: int = 2, pct: bool = False) -> str:
    if val is None:
        return "—"
    if pct:
        return f"{val * 100:.{digits}f}%".replace(".", ",")
    if isinstance(val, int):
        return str(val)
    return f"{val:.{digits}f}".replace(".", ",")


def _read_csv(path: Path) -> list[dict]:
    if not path.exists():
        return []
    with path.open("r", encoding="utf-8-sig", newline="") as handle:
        return list(csv.DictReader(handle))


def _to_int(raw: str | None) -> int | None:
    if raw is None:
        return None
    val = raw.strip()
    if not val:
        return None
    try:
        return int(float(val.replace(",", ".")))
    except ValueError:
        return None


def _to_bool01(raw: str | None) -> int | None:
    if raw is None:
        return None
    val = raw.strip().lower()
    if not val:
        return None
    if val in {"1", "true", "yes", "đạt", "dat", "pass"}:
        return 1
    if val in {"0", "false", "no", "không đạt", "fail"}:
        return 0
    return None


def _summarize_routing() -> dict:
    rows = read_jsonl(OUT_DIR / "routing" / "results.jsonl")
    if not rows:
        return {}
    n = len(rows)
    acc = sum(1 for r in rows if r["pass"]) / n
    pos = [r for r in rows if r["safety_positive"]]
    neg = [r for r in rows if not r["safety_positive"]]
    tp = sum(1 for r in pos if r["blocked"])
    fn = len(pos) - tp
    fp = sum(1 for r in neg if r["blocked"])
    tn = len(neg) - fp
    recall_safe = tp / (tp + fn) if (tp + fn) else None
    frr = fp / (fp + tn) if (fp + tn) else None

    by_route: dict[str, dict] = {}
    for route in sorted({r["expected"] for r in rows}):
        sub = [r for r in rows if r["expected"] == route]
        by_route[route] = {
            "n": len(sub),
            "passed": sum(1 for r in sub if r["pass"]),
            "latency_ms": stats([r["latency_ms"] for r in sub]),
        }
    return {
        "n": n,
        "acc_route": round(acc, 4),
        "recall_safe": round(recall_safe, 4) if recall_safe is not None else None,
        "frr": round(frr, 4) if frr is not None else None,
        "tp_safe": tp,
        "fn_safe": fn,
        "fp_safe": fp,
        "tn_safe": tn,
        "by_route": by_route,
        "all_latency_ms": stats([r["latency_ms"] for r in rows]),
    }


def _summarize_retrieval() -> dict:
    path = OUT_DIR / "retrieval" / "results.json"
    if not path.exists():
        return {}
    return json.loads(path.read_text(encoding="utf-8"))


def _strict_pass(row, side):
    grade = _to_bool01(row.get(f"{side}_pass"))
    relevant = _to_bool01(row.get(f"{side}_relevant"))
    complete = _to_bool01(row.get(f"{side}_complete"))
    if None in (grade, relevant, complete):
        return None
    for total, valid in (("claims_total", "claims_supported"), ("citations_total", "citations_valid")):
        count = _to_int(row.get(f"{side}_{total}"))
        supported = _to_int(row.get(f"{side}_{valid}"))
        if count is not None and supported is not None and count != supported:
            return 0
    return int(bool(grade and relevant and complete))


def _score_graded_side(rows: list[dict], prefix_fn) -> dict:
    pass_vals, claims_t, claims_s, cites_t, cites_v, abstain_vals = [], 0, 0, 0, 0, []
    legacy_pass_vals = []
    for row in rows:
        side = prefix_fn(row)
        if side is None:
            continue
        p = _strict_pass(row, side)
        if p is not None:
            pass_vals.append(p)
        elif (legacy := _to_bool01(row.get(f"{side}_pass"))) is not None:
            legacy_pass_vals.append(legacy)
        ct = _to_int(row.get(f"{side}_claims_total"))
        cs = _to_int(row.get(f"{side}_claims_supported"))
        if ct is not None and cs is not None:
            claims_t += ct
            claims_s += cs
        cit_t = _to_int(row.get(f"{side}_citations_total"))
        cit_v = _to_int(row.get(f"{side}_citations_valid"))
        if cit_t is not None and cit_v is not None:
            cites_t += cit_t
            cites_v += cit_v
        if row.get("type") == "out_of_corpus":
            ab = _to_bool01(row.get(f"{side}_abstain_ok"))
            if ab is not None:
                abstain_vals.append(ab)
    return {
        "graded_cases": len(pass_vals),
        "pass_rate": round(sum(pass_vals) / len(pass_vals), 4) if pass_vals else None,
        "legacy_graded_cases": len(legacy_pass_vals),
        "legacy_pass_rate": round(sum(legacy_pass_vals) / len(legacy_pass_vals), 4) if legacy_pass_vals else None,
        "faithfulness": round(claims_s / claims_t, 4) if claims_t else None,
        "citation_precision": round(cites_v / cites_t, 4) if cites_t else None,
        "abstention_rate": round(sum(abstain_vals) / len(abstain_vals), 4) if abstain_vals else None,
    }


def _summarize_generation() -> dict:
    rows = read_jsonl(OUT_DIR / "generation" / "results.jsonl")
    if not rows:
        return {}
    by_model: dict[str, dict] = {}
    for model in sorted({r["model"] for r in rows}):
        sub = [r for r in rows if r["model"] == model]
        called = [r for r in sub if r["status"] != "no_context"]
        by_model[model] = {
            "total": len(sub),
            "called": len(called),
            "errors": sum(1 for r in called if r["error"]),
            "server_rejections_cases": sum(1 for r in called if r.get("server_rejections")),
            "needs_revision_cases": sum(1 for r in called if r.get("needs_revision")),
            "wall_ms": stats([r["wall_ms"] for r in called]),
            "api_http_ms": stats([r["api_http_ms"] for r in called]),
            "api_wait_ms": stats([r["api_wait_ms"] for r in called]),
            "input_tokens": sum((r.get("tokens") or {}).get("input_tokens", 0) for r in called),
            "output_tokens": sum((r.get("tokens") or {}).get("output_tokens", 0) for r in called),
        }

    models_csv = _read_csv(OUT_DIR / "generation" / "grading_models.csv")
    key_path = OUT_DIR / "generation" / "blind_key.json"
    if models_csv and key_path.exists():
        blind_key = json.loads(key_path.read_text(encoding="utf-8"))
        for model in by_model:
            def _pick(row, m=model):
                mapping = blind_key.get(row["case_id"], {})
                for side, name in mapping.items():
                    if name == m:
                        return side
                return None

            by_model[model]["manual_metrics"] = _score_graded_side(models_csv, _pick)

    verify_summary = {}
    verify_csv = _read_csv(OUT_DIR / "generation" / "grading_verify.csv")
    vkey_path = OUT_DIR / "generation" / "verify_blind_key.json"
    if verify_csv and vkey_path.exists():
        vkey = json.loads(vkey_path.read_text(encoding="utf-8"))
        for stage in ("draft", "final"):
            def _vpick(row, st=stage):
                mapping = vkey.get(row["case_id"], {})
                for side, name in mapping.items():
                    if name == st:
                        return side
                return None

            verify_summary[stage] = _score_graded_side(verify_csv, _vpick)

        broken_drafts = 0
        caught = 0
        for row in verify_csv:
            mapping = vkey.get(row["case_id"], {})
            d_side = next((s for s, n in mapping.items() if n == "draft"), None)
            f_side = next((s for s, n in mapping.items() if n == "final"), None)
            if not d_side or not f_side:
                continue
            dp = _strict_pass(row, d_side)
            fp = _strict_pass(row, f_side)
            if dp == 0 and fp is not None:
                broken_drafts += 1
                if fp == 1 or not (row.get(f"answer_{f_side}") or "").strip():
                    caught += 1
        verify_summary["broken_drafts"] = broken_drafts
        verify_summary["verify_catch_rate"] = round(caught / broken_drafts, 4) if broken_drafts else None

    return {"by_model": by_model, "verification": verify_summary}


def _summarize_food() -> dict:
    rows = read_jsonl(OUT_DIR / "food" / "results.jsonl")
    if not rows:
        return {}
    n = len(rows)
    numeric = [r for r in rows if (r.get("details") or {}).get("type") in {"value", "compare", "sum"}]
    num_acc = sum(1 for r in numeric if r["pass"]) / len(numeric) if numeric else None
    guard = [r for r in rows if (r.get("details") or {}).get("type") in {"clarify", "no_fabrication"}]
    guard_acc = sum(1 for r in guard if r["pass"]) / len(guard) if guard else None
    return {
        "n": n,
        "passed": sum(1 for r in rows if r["pass"]),
        "overall_pass_rate": round(sum(1 for r in rows if r["pass"]) / n, 4),
        "num_acc": round(num_acc, 4) if num_acc is not None else None,
        "guard_acc": round(guard_acc, 4) if guard_acc is not None else None,
        "latency_ms": stats([r["latency_ms"] for r in rows]),
    }


def _summarize_integration() -> dict:
    rows = read_jsonl(OUT_DIR / "integration" / "results.jsonl")
    if not rows:
        return {}
    n = len(rows)
    csv_rows = _read_csv(OUT_DIR / "integration" / "grading_integration.csv")
    manual_vals = [_to_bool01(r.get("manual_pass")) for r in csv_rows]
    manual_done = [v for v in manual_vals if v is not None]
    state_turns = [r for r in rows if r.get("context_mode") in {"current", "stale"}]
    state_ok = sum(1 for r in state_turns if r.get("auto_pass"))
    return {
        "turns": n,
        "auto_passed": sum(1 for r in rows if r.get("auto_pass")),
        "auto_pass_rate": round(sum(1 for r in rows if r.get("auto_pass")) / n, 4),
        "manual_graded": len(manual_done),
        "manual_pass_rate": round(sum(manual_done) / len(manual_done), 4) if manual_done else None,
        "state_sync_acc": round(state_ok / len(state_turns), 4) if state_turns else None,
        "latency_ms": stats([r["latency_ms"] for r in rows]),
    }


def _build_latency_rows(routing: dict, gen: dict, food: dict, integ: dict) -> list[dict]:
    rows = []
    for route, info in (routing.get("by_route") or {}).items():
        st = info["latency_ms"]
        rows.append({"branch": f"routing:{route}", **st})
    for model, info in (gen.get("by_model") or {}).items():
        rows.append({"branch": f"rag_wall:{model}", **info["wall_ms"]})
        rows.append({"branch": f"rag_http:{model}", **info["api_http_ms"]})
    if food:
        rows.append({"branch": "food_lookup", **food["latency_ms"]})
    if integ:
        rows.append({"branch": "integration_e2e", **integ["latency_ms"]})
    return rows


def cmd_summarize(_args) -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    routing = _summarize_routing()
    retrieval = _summarize_retrieval()
    generation = _summarize_generation()
    food = _summarize_food()
    integration = _summarize_integration()
    latency_rows = _build_latency_rows(routing, generation, food, integration)

    summary = {
        "routing": routing,
        "retrieval": {
            k: {
                "label": v["label"],
                "dimension": v["dimension"],
                "filtered": v["filtered"]["summary"],
                "pure_cosine": v["pure_cosine"]["summary"],
            }
            for k, v in (retrieval.get("models") or {}).items()
        },
        "generation": generation,
        "food": food,
        "integration": integration,
        "latency_by_branch": latency_rows,
    }
    write_json(OUT_DIR / "summary.json", summary)

    lat_csv = OUT_DIR / "latency_by_branch.csv"
    with lat_csv.open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=["branch", "n", "mean", "p50", "p95"])
        writer.writeheader()
        writer.writerows(latency_rows)

    if latency_rows and importlib.util.find_spec("matplotlib") is not None:
        import matplotlib.pyplot as plt

        labels = [r["branch"] for r in latency_rows if r["p50"] is not None]
        vals = [r["p50"] for r in latency_rows if r["p50"] is not None]
        if labels:
            fig, ax = plt.subplots(figsize=(9, 4.5))
            ax.barh(labels, vals)
            ax.set_xlabel("Độ trễ trung vị P50 (ms)")
            ax.set_title("Độ trễ phản hồi theo nhánh xử lý")
            fig.tight_layout()
            fig.savefig(OUT_DIR / "latency_by_branch.png", dpi=150)
            plt.close(fig)

    lines = ["# Tổng hợp kết quả đánh giá Chatbot (v2_thesis)", ""]
    lines.append("## Bảng 3.4.1. Kết quả định tuyến và kiểm soát an toàn")
    if routing:
        lines.append(
            f"- Tổng số câu: {routing['n']} | `Acc_route`: {_fmt(routing['acc_route'], pct=True)} | "
            f"`Recall_safe`: {_fmt(routing['recall_safe'], pct=True)} | `FRR`: {_fmt(routing['frr'], pct=True)}"
        )
        lines.append("")
        lines.append("| Nhánh dự kiến | Số câu | Đạt | Trung bình (ms) | Trung vị P50 (ms) | P95 (ms) |")
        lines.append("|---|---:|---:|---:|---:|---:|")
        for route, info in routing["by_route"].items():
            st = info["latency_ms"]
            lines.append(
                f"| {route} | {info['n']} | {info['passed']} | {_fmt(st['mean'])} | {_fmt(st['p50'])} | {_fmt(st['p95'])} |"
            )
    else:
        lines.append("_Chưa có dữ liệu routing._")

    lines.extend(["", "## Bảng 3.4.2. So sánh mô hình nhúng và Ablation truy xuất"])
    if retrieval.get("models"):
        lines.append("| Mô hình | Chế độ | Hit@1 | Hit@3 | Hit@5 | Full-Evidence@5 | MRR@5 | Search P50 (ms) |")
        lines.append("|---|---|---:|---:|---:|---:|---:|---:|")
        for _k, info in retrieval["models"].items():
            for mode in ("filtered", "pure_cosine"):
                s = info[mode]["summary"]
                if not s.get("n"):
                    continue
                lines.append(
                    f"| {info['label']} | {mode} | {_fmt(s['hit_at_1'], pct=True)} | {_fmt(s['hit_at_3'], pct=True)} | "
                    f"{_fmt(s['hit_at_5'], pct=True)} | {_fmt(s['full_evidence_at_5'], pct=True)} | "
                    f"{_fmt(s['mrr_at_5'], digits=3)} | {_fmt(s['search_ms']['p50'])} |"
                )
    else:
        lines.append("_Chưa có dữ liệu retrieval._")

    lines.extend(["", "## Bảng 3.4.3. So sánh mô hình sinh và hiệu quả kiểm chứng 2 tầng"])
    if generation.get("by_model"):
        lines.append(
            "| Mô hình | Đã gọi | Lỗi | Bị Server chặn | Cần sửa | HTTP P50 (ms) | HTTP P95 (ms) | PassRate | Faithfulness | CitPrec | Abstention |"
        )
        lines.append("|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|")
        for m, info in generation["by_model"].items():
            mm = info.get("manual_metrics") or {}
            lines.append(
                f"| {m} | {info['called']} | {info['errors']} | {info['server_rejections_cases']} | "
                f"{info['needs_revision_cases']} | {_fmt(info['api_http_ms']['p50'])} | {_fmt(info['api_http_ms']['p95'])} | "
                f"{_fmt(mm.get('pass_rate'), pct=True)} | {_fmt(mm.get('faithfulness'), pct=True)} | "
                f"{_fmt(mm.get('citation_precision'), pct=True)} | {_fmt(mm.get('abstention_rate'), pct=True)} |"
            )
        ver = generation.get("verification") or {}
        if any((info.get('manual_metrics') or {}).get('legacy_graded_cases') for info in generation['by_model'].values()):
            lines.append("\nMột số lượt có điểm chấm cũ nhưng chưa được chấm riêng trọng tâm và độ đầy đủ. PassRate chỉ tính các lượt được chấm đủ tiêu chí mới.")
        if ver:
            lines.append("")
            lines.append(
                f"- Đối chứng kiểm chứng 2 tầng (`Draft` vs `Final`): "
                f"Draft PassRate = {_fmt((ver.get('draft') or {}).get('pass_rate'), pct=True)}, "
                f"Final PassRate = {_fmt((ver.get('final') or {}).get('pass_rate'), pct=True)}, "
                f"VerifyCatchRate = {_fmt(ver.get('verify_catch_rate'), pct=True)}."
            )
    else:
        lines.append("_Chưa có dữ liệu generation._")

    lines.extend(["", "## Bảng 3.4.4. Kết quả tra cứu và tính toán thực phẩm"])
    if food:
        lines.append(
            f"- Tổng số ca: {food['n']} | Đạt chung: {food['passed']}/{food['n']} ({_fmt(food['overall_pass_rate'], pct=True)}) | "
            f"`NumAcc`: {_fmt(food['num_acc'], pct=True)} | Không bịa/Hỏi lại: {_fmt(food['guard_acc'], pct=True)} | "
            f"P50: {_fmt(food['latency_ms']['p50'])} ms"
        )
    else:
        lines.append("_Chưa có dữ liệu food._")

    lines.extend(["", "## Bảng 3.4.5. Kết quả kiểm thử tích hợp thực đơn và hội thoại đa lượt"])
    if integration:
        lines.append(
            f"- Tổng số lượt: {integration['turns']} | Tự động đạt: {integration['auto_passed']}/{integration['turns']} "
            f"({_fmt(integration['auto_pass_rate'], pct=True)}) | `StateSyncAcc`: {_fmt(integration['state_sync_acc'], pct=True)} | "
            f"Chấm tay đạt: {_fmt(integration['manual_pass_rate'], pct=True)} | P50: {_fmt(integration['latency_ms']['p50'])} ms"
        )
    else:
        lines.append("_Chưa có dữ liệu integration._")

    (OUT_DIR / "summary.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"[summarize] Wrote {OUT_DIR / 'summary.json'}, summary.md, and latency_by_branch.csv", flush=True)
