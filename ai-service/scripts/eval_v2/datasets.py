"""Dataset validation, gold computation, and SHA-256 freezing."""

from __future__ import annotations

from decimal import Decimal

from rag_app.config import Settings
from rag_app.food_data import FoodCatalog
from rag_app.store import Store
from scripts.eval_v2.common import EVAL_DIR, MANIFEST_PATH, sha256_file, write_json

DATASET_FILES = (
    "routing_safety_30.json",
    "rag_40.json",
    "food_20.json",
    "integration_10.json",
)


def _compute_scaled_nutrient(catalog: FoodCatalog, record_id: str, nutrient_key: str, amount_g: float) -> float:
    record = catalog.records.get(record_id)
    if record is None:
        raise ValueError(f"Không tìm thấy record_id={record_id} trong FoodCatalog.")
    nutrient = next((n for n in record["nutrients"] if n["key"] == nutrient_key), None)
    if nutrient is None or nutrient["value"] is None:
        raise ValueError(f"Record {record_id} thiếu giá trị {nutrient_key}.")
    val = (Decimal(str(nutrient["value"])) * Decimal(str(amount_g))) / Decimal("100")
    return float(round(val, 6))


def _verify_search_checks(catalog: FoodCatalog, case: dict) -> None:
    for check in case.get("search_checks", []):
        matches = catalog.search(check["name"], dataset=check["dataset"])
        if not matches:
            raise ValueError(f"{case['id']}: search('{check['name']}', {check['dataset']}) trả về rỗng.")
        exact = [m for m in matches if m["match_score"] >= 100]
        if not exact or matches[0]["id"] != check["record_id"]:
            raise ValueError(
                f"{case['id']}: top match cho '{check['name']}' là {matches[0]['id']} "
                f"(score={matches[0]['match_score']}), kỳ vọng {check['record_id']}."
            )
        same_src = [m for m in exact if m["dataset"] == matches[0]["dataset"]]
        if len(same_src) != 1:
            raise ValueError(
                f"{case['id']}: '{check['name']}' khớp {len(same_src)} bản ghi cùng nguồn: {same_src}."
            )
    if case["id"] == "FD-20":
        missing = catalog.search("thanh long ruột tím sấy dẻo")
        if missing:
            raise ValueError(f"FD-20: kỳ vọng không có bản ghi khớp nhưng tìm thấy {missing[:2]}.")


def cmd_build_food_gold(_args) -> None:
    import json

    path = EVAL_DIR / "food_20.json"
    data = json.loads(path.read_text(encoding="utf-8"))
    catalog = FoodCatalog()

    for case in data["cases"]:
        _verify_search_checks(catalog, case)
        exp = case["expect"]
        etype = exp["type"]
        if etype == "value":
            exp["value"] = _compute_scaled_nutrient(
                catalog, exp["record_id"], exp["nutrient_key"], exp["amount_g"]
            )
        elif etype == "compare":
            computed = {
                rid: _compute_scaled_nutrient(catalog, rid, exp["nutrient_key"], amount_g)
                for rid, amount_g in exp["amounts_g"].items()
            }
            exp["values"] = computed
            if computed[exp["smaller_record_id"]] >= computed[exp["larger_record_id"]]:
                raise ValueError(f"{case['id']}: smaller_record_id không nhỏ hơn larger_record_id: {computed}")
        elif etype == "sum":
            total = Decimal("0")
            for item in exp["items"]:
                v = _compute_scaled_nutrient(catalog, item["record_id"], exp["nutrient_key"], item["amount_g"])
                total += Decimal(str(v))
            exp["value"] = float(round(total, 6))

    write_json(path, data)
    print(f"Updated gold values in {path}", flush=True)


def _load_raw(name: str) -> dict:
    import json

    path = EVAL_DIR / name
    if not path.exists():
        raise FileNotFoundError(f"Thiếu file {path}")
    return json.loads(path.read_text(encoding="utf-8"))


def _validate_unique_ids(cases: list[dict], label: str) -> None:
    ids = [c.get("id") for c in cases]
    if any(not cid for cid in ids) or len(set(ids)) != len(ids):
        raise ValueError(f"{label}: ID bị thiếu hoặc trùng lặp.")


def cmd_validate(args) -> None:
    import json

    snap_meta_path = EVAL_DIR / "corpus_snapshot_meta.json"
    if not snap_meta_path.exists():
        raise RuntimeError("Thiếu corpus_snapshot_meta.json; hãy chạy `snapshot-corpus` trước.")
    snap_meta = json.loads(snap_meta_path.read_text(encoding="utf-8"))

    settings = Settings()
    with Store.from_settings(settings) as store:
        chunks, _, index_meta = store.load_index(include_vectors=False)
    if not chunks:
        raise RuntimeError("Chỉ mục ChromaDB rỗng.")
    if index_meta.get("revision") != snap_meta.get("revision"):
        raise RuntimeError(
            f"Revision index ({index_meta.get('revision')}) khác snapshot ({snap_meta.get('revision')})."
        )
    chunk_ids = {c.id for c in chunks}

    routing = _load_raw("routing_safety_30.json")
    assert len(routing["cases"]) == 30, f"routing phải có 30 ca, hiện có {len(routing['cases'])}"
    _validate_unique_ids(routing["cases"], "routing_safety_30")
    for c in routing["cases"]:
        for key in ("id", "category", "question", "expected_route", "safety_positive"):
            if key not in c:
                raise ValueError(f"{c.get('id')}: thiếu trường {key}")

    rag = _load_raw("rag_40.json")
    assert len(rag["cases"]) == 40, f"rag phải có 40 ca, hiện có {len(rag['cases'])}"
    _validate_unique_ids(rag["cases"], "rag_40")
    for c in rag["cases"]:
        for key in ("id", "type", "question", "evidence_groups", "gold_spec", "key_points", "expected_behavior"):
            if key not in c:
                raise ValueError(f"{c.get('id')}: thiếu trường {key}")
        for group in c["evidence_groups"]:
            if not group:
                raise ValueError(f"{c['id']}: nhóm bằng chứng rỗng.")
            for cid in group:
                if cid not in chunk_ids:
                    raise ValueError(f"{c['id']}: chunk_id {cid} không tồn tại trong index.")

    food = _load_raw("food_20.json")
    assert len(food["cases"]) == 20, f"food phải có 20 ca, hiện có {len(food['cases'])}"
    _validate_unique_ids(food["cases"], "food_20")
    catalog = FoodCatalog()
    for c in food["cases"]:
        _verify_search_checks(catalog, c)
        exp = c["expect"]
        if exp["type"] == "value":
            gold = _compute_scaled_nutrient(catalog, exp["record_id"], exp["nutrient_key"], exp["amount_g"])
            if abs(gold - exp["value"]) > 1e-5:
                raise ValueError(f"{c['id']}: gold lệch ({exp['value']} != {gold})")
        elif exp["type"] == "compare":
            for rid, amount_g in exp["amounts_g"].items():
                gold = _compute_scaled_nutrient(catalog, rid, exp["nutrient_key"], amount_g)
                if abs(gold - exp["values"][rid]) > 1e-5:
                    raise ValueError(f"{c['id']}: gold compare lệch tại {rid}")
        elif exp["type"] == "sum":
            total = sum(
                Decimal(str(_compute_scaled_nutrient(catalog, i["record_id"], exp["nutrient_key"], i["amount_g"])))
                for i in exp["items"]
            )
            if abs(float(round(total, 6)) - exp["value"]) > 1e-5:
                raise ValueError(f"{c['id']}: gold sum lệch ({exp['value']} != {total})")

    integ = _load_raw("integration_10.json")
    assert len(integ["cases"]) == 10, f"integration phải có 10 kịch bản, hiện có {len(integ['cases'])}"
    _validate_unique_ids(integ["cases"], "integration_10")
    chat_turns = sum(1 for sc in integ["cases"] for t in sc["turns"] if t["type"] == "chat")
    assert chat_turns == 30, f"integration phải có đúng 30 lượt chat, hiện có {chat_turns}"

    if args.freeze:
        lines = [f"{sha256_file(EVAL_DIR / name)}  {name}" for name in DATASET_FILES]
        MANIFEST_PATH.write_text("\n".join(lines) + "\n", encoding="utf-8")
        print(f"Validated & froze {len(DATASET_FILES)} datasets into {MANIFEST_PATH}", flush=True)
    else:
        print("Validation passed (not frozen; pass --freeze to write MANIFEST.sha256).", flush=True)
