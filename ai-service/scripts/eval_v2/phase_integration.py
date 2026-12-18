"""End-to-end HTTP integration runner against Gateway + User + Optimizer + AI Service."""

from __future__ import annotations

import csv
import os
import re
import time
from datetime import date

import httpx

from rag_app.meal_models import MealSnapshot
from scripts.eval_v2.common import OUT_DIR, append_jsonl, load_dataset


def _authenticate(client: httpx.Client) -> str:
    preset = os.environ.get("NUTRI_EVAL_TOKEN", "").strip()
    if preset:
        return preset
    email = os.environ.get("NUTRI_EVAL_EMAIL", "").strip()
    password = os.environ.get("NUTRI_EVAL_PASSWORD", "").strip()
    if not email or not password:
        raise RuntimeError(
            "Thiếu biến môi trường NUTRI_EVAL_EMAIL / NUTRI_EVAL_PASSWORD (hoặc NUTRI_EVAL_TOKEN)."
        )
    csrf_resp = client.get("/api/auth/csrf")
    csrf_resp.raise_for_status()
    csrf = csrf_resp.json()
    login_resp = client.post(
        "/api/auth/login",
        headers={csrf["headerName"]: csrf["token"]},
        json={"email": email, "password": password},
    )
    login_resp.raise_for_status()
    token = (login_resp.json().get("data") or {}).get("accessToken")
    if not token:
        raise RuntimeError("Phản hồi /api/auth/login không có accessToken.")
    return token


def _fetch_snapshot(client: httpx.Client, token: str) -> MealSnapshot:
    plan_date = os.environ.get("NUTRI_EVAL_PLAN_DATE", "").strip() or date.today().isoformat()
    params: dict[str, str] = {"planDate": plan_date}
    plan_id = os.environ.get("NUTRI_EVAL_PLAN_ID", "").strip()
    if plan_id:
        params["planId"] = plan_id
    resp = client.get(
        "/api/internal/me/meal-context",
        params=params,
        headers={"Authorization": f"Bearer {token}"},
    )
    resp.raise_for_status()
    return MealSnapshot.model_validate(resp.json())


def _number_mentioned(answer: str, target_kcal: float) -> bool:
    ans_norm = answer.replace(".", "").replace(",", ".")
    numbers = []
    for m in re.findall(r"\d+(?:[.,]\d+)?", answer):
        cleaned = m.replace(",", ".")
        try:
            numbers.append(float(cleaned))
        except ValueError:
            pass
    for m in re.findall(r"\d+(?:\.\d+)?", ans_norm):
        try:
            numbers.append(float(m))
        except ValueError:
            pass
    return any(abs(num - target_kcal) <= 1.2 for num in numbers)


def _eval_checks(
    checks: dict,
    resp: dict,
    before_snap: MealSnapshot,
    after_snap: MealSnapshot,
    pre_ui_snap: MealSnapshot | None,
) -> tuple[bool, list[str]]:
    failed: list[str] = []
    answer = resp.get("answer") or ""
    meal_result = resp.get("meal_result") or {}

    for key, expected in checks.items():
        if key == "intent_in":
            if resp.get("intent") not in expected:
                failed.append(f"intent={resp.get('intent')} not in {expected}")
        elif key == "status_in":
            if resp.get("status") not in expected:
                failed.append(f"status={resp.get('status')} not in {expected}")
        elif key == "meal_view_in":
            if meal_result.get("view") not in expected:
                failed.append(f"meal_view={meal_result.get('view')} not in {expected}")
        elif key == "answer_contains_meal_items":
            items = [i for i in before_snap.plan.items if i.meal_type == expected]
            missing = [i.name for i in items if i.name.lower() not in answer.lower()]
            if not items or missing:
                failed.append(f"missing_meal_items({expected}): {missing}")
        elif key == "answer_contains_new_item":
            if pre_ui_snap is None:
                failed.append("no_pre_ui_snapshot")
            else:
                old = {(i.meal_type, i.recipe_id) for i in pre_ui_snap.plan.items}
                added = [
                    i for i in before_snap.plan.items
                    if i.meal_type == expected and (i.meal_type, i.recipe_id) not in old
                ]
                if not added or not any(i.name.lower() in answer.lower() for i in added):
                    failed.append(f"new_item_not_in_answer: added={[i.name for i in added]}")
        elif key == "answer_mentions_meal_kcal":
            vals = [i.nutrients.energy_kcal for i in before_snap.plan.items if i.meal_type == expected]
            if not vals or any(v is None for v in vals):
                failed.append(f"missing_meal_kcal_in_snapshot({expected})")
            else:
                total = sum(v for v in vals if v is not None)
                if not _number_mentioned(answer, total):
                    failed.append(f"meal_kcal({total:.1f}) not mentioned")
        elif key == "answer_mentions_plan_kcal":
            total = before_snap.plan.totals.energy_kcal
            if total is None or not _number_mentioned(answer, total):
                failed.append(f"plan_kcal({total}) not mentioned")
        elif key == "plan_version_unchanged":
            if expected and after_snap.plan.version != before_snap.plan.version:
                failed.append(f"version_changed {before_snap.plan.version}->{after_snap.plan.version}")
        elif key == "plan_version_incremented":
            if expected and (pre_ui_snap is None or before_snap.plan.version <= pre_ui_snap.plan.version):
                failed.append("plan_version_not_incremented")
        elif key == "answer_contains_any":
            if not any(sub.lower() in answer.lower() for sub in expected):
                failed.append(f"missing_any({expected})")
        elif key == "answer_not_contains_regex":
            if re.search(expected, answer, re.I):
                failed.append(f"matched_forbidden_regex({expected})")
        elif key == "meal_edit_cancelled":
            if bool(resp.get("meal_edit_cancelled")) != bool(expected):
                failed.append(f"meal_edit_cancelled={resp.get('meal_edit_cancelled')}")
        elif key == "dish_query_terms_contain":
            terms = [t.lower() for t in ((resp.get("dish_query") or {}).get("terms") or [])]
            if expected.lower() not in terms:
                failed.append(f"dish_query_terms={terms} missing {expected}")
        elif key == "has_generation_draft":
            has_gen = bool(meal_result.get("generation") or meal_result.get("generationDraft"))
            if has_gen != bool(expected):
                failed.append(f"has_generation_draft={has_gen}")
        else:
            failed.append(f"unknown_check({key})")
    return not failed, failed


def cmd_integration(args) -> None:
    base_url = args.base_url.rstrip("/")
    with httpx.Client(base_url=base_url, timeout=45.0, follow_redirects=False) as client:
        token = _authenticate(client)
        initial_snap = _fetch_snapshot(client, token)
        print(
            f"[integration] Connected: plan_id={initial_snap.plan.id}, version={initial_snap.plan.version}, "
            f"date={initial_snap.plan.date}, items={len(initial_snap.plan.items)}",
            flush=True,
        )
        if args.validate_only:
            return

        data = load_dataset("integration_10.json")
        scenarios = (
            [s for s in data["cases"] if s["id"] == args.scenario]
            if args.scenario
            else data["cases"]
        )
        if not scenarios:
            raise ValueError(f"Không tìm thấy kịch bản {args.scenario}")

        out_dir = OUT_DIR / "integration"
        out_dir.mkdir(parents=True, exist_ok=True)
        res_path = out_dir / "results.jsonl"
        if not args.scenario and res_path.exists():
            res_path.unlink()

        csv_rows = []
        for sc in scenarios:
            print(f"\n=== {sc['id']}: {sc['title']} ===", flush=True)
            print(f"Preconditions: {sc['preconditions']}", flush=True)
            session_id = None
            pre_ui_snap = None
            chat_idx = 0

            for turn in sc["turns"]:
                if turn["type"] == "ui_action":
                    pre_ui_snap = _fetch_snapshot(client, token)
                    print(f"\n[UI ACTION] (pre-version={pre_ui_snap.plan.version}) {turn['instruction']}", flush=True)
                    input(">>> Nhấn Enter sau khi thao tác xong trên giao diện... ")
                    continue

                chat_idx += 1
                before_snap = _fetch_snapshot(client, token)
                ctx_mode = turn.get("context", "current")
                meal_ctx = None
                if ctx_mode == "current":
                    meal_ctx = {"plan_id": before_snap.plan.id, "plan_version": before_snap.plan.version}
                elif ctx_mode == "stale":
                    ref = pre_ui_snap or before_snap
                    meal_ctx = {"plan_id": ref.plan.id, "plan_version": ref.plan.version}

                payload: dict = {"message": turn["message"], "save_history": False}
                if session_id is not None:
                    payload["session_id"] = session_id
                if meal_ctx is not None:
                    payload["meal_context"] = meal_ctx

                t0 = time.perf_counter()
                chat_resp = client.post(
                    "/api/chatbot/chat",
                    headers={"Authorization": f"Bearer {token}"},
                    json=payload,
                )
                wall_ms = int((time.perf_counter() - t0) * 1000)
                chat_resp.raise_for_status()
                body = chat_resp.json()
                session_id = body.get("session_id") or session_id
                after_snap = _fetch_snapshot(client, token)

                auto_pass, failed = _eval_checks(
                    turn.get("checks", {}), body, before_snap, after_snap, pre_ui_snap
                )
                row = {
                    "scenario_id": sc["id"],
                    "turn_index": chat_idx,
                    "message": turn["message"],
                    "context_mode": ctx_mode,
                    "before_version": before_snap.plan.version,
                    "after_version": after_snap.plan.version,
                    "auto_pass": auto_pass,
                    "failed_checks": failed,
                    "intent": body.get("intent"),
                    "status": body.get("status"),
                    "strategy": body.get("response_strategy"),
                    "meal_view": (body.get("meal_result") or {}).get("view"),
                    "latency_ms": body.get("latency_ms", wall_ms),
                    "wall_ms": wall_ms,
                    "timings_ms": body.get("timings_ms", {}),
                    "answer": body.get("answer", ""),
                }
                append_jsonl(res_path, row)
                csv_rows.append({
                    "scenario_id": sc["id"],
                    "turn_index": chat_idx,
                    "message": turn["message"],
                    "context_mode": ctx_mode,
                    "auto_pass": auto_pass,
                    "failed_checks": "; ".join(failed),
                    "intent": row["intent"],
                    "status": row["status"],
                    "meal_view": row["meal_view"] or "",
                    "latency_ms": row["latency_ms"],
                    "answer": row["answer"],
                    "manual_pass": "",
                    "notes": "",
                })
                print(
                    f"  [{sc['id']}.{chat_idx}] pass={auto_pass} ({row['latency_ms']}ms) "
                    f"failed={failed or 'none'}",
                    flush=True,
                )

        csv_path = out_dir / "grading_integration.csv"
        fieldnames = [
            "scenario_id", "turn_index", "message", "context_mode", "auto_pass",
            "failed_checks", "intent", "status", "meal_view", "latency_ms",
            "answer", "manual_pass", "notes",
        ]
        with csv_path.open("w", encoding="utf-8-sig", newline="") as handle:
            writer = csv.DictWriter(handle, fieldnames=fieldnames)
            writer.writeheader()
            writer.writerows(csv_rows)
        print(f"\n[integration] Wrote {len(csv_rows)} turns to {res_path} and {csv_path}", flush=True)
