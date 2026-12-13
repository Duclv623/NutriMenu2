"""Export one row per approved portion and the component ledger from the seeded test."""
import argparse
import csv
import hashlib
import json
from collections import defaultdict
from decimal import Decimal as D, ROUND_HALF_UP
from pathlib import Path

from build_glycemic_models import build, CHICKEN, SYD, VEG, FFQ

LABEL = {
    "COMPARABLE_PUBLISHED_GI": "GI tham chiếu từ mẫu tương tự",
    "ESTIMATE": "Ước tính có đối chiếu",
    "NOT_APPLICABLE": "Không áp dụng GI, GL 0 vì đã xác nhận 0 g carb",
    "IMPUTED_RECIPE": "GI giả định theo nhóm, GL tạm tính theo carb khả dụng",
    "IMPUTED_SOURCE": "GI giả định theo nhóm, GL tạm tính theo glucid nguồn",
    "GL_PROXY": "GI tham chiếu, GL tạm tính theo glucid nguồn",
    "SEASONING_SCENARIO": "Chưa đủ GI/GL của món. Chỉ minh họa lượng sả giả định",
}
SLOTS = {"BREAKFAST": "Sáng", "LUNCH": "Trưa", "DINNER": "Tối",
         "AFTERNOON_SNACK": "Phụ chiều", "MORNING_SNACK": "Phụ sáng"}
SOURCE = {"image": "Ảnh nguồn", "suggested": "Gợi ý, chưa xác nhận", "recipe": "Công thức"}
# SHA-256 over sorted, newline-separated INSUFFICIENT codes at 3614a1a.
# A new review must not silently replace a member of the original cohort.
TARGET_HASH = "ab36346def2f3e0465ac6e1798dd0a032cce5d6da05308bbd587725ea3285ab1"


def write_csv(path, header, records):
    def safe(x):
        value = "" if x is None else str(x)
        return "'" + value if value.startswith(("=", "@", "+", "-")) else value

    with path.open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f)
        w.writerow(header)
        for row in records:
            assert len(row) == len(header)
            w.writerow([safe(x) for x in row])
    with path.open(encoding="utf-8-sig", newline="") as f:
        data = list(csv.reader(f))
        assert len(data) == 1 + len(records) and all(len(row) == len(header) for row in data)


def alternative_chicken(out):
    """Sensitivity examples for a DIFFERENT dish, deliberately outside the catalog."""
    recipe = "https://delightfulplate.com/vietnamese-lemongrass-chicken-stir-fry-ga-xao-sa-ot/"
    label = "https://argostarch.com/wp-content/uploads/2025/05/nutrition-label-corn-starch@2x.png"
    # Three portions. The Argo label supplies 7 g total carbohydrate (negligible
    # fiber) per tablespoon. The recipe has two teaspoons in the entire batch.
    starch = D(7) * 2 / 3 / 3
    grams = D(9) - D(1)
    scenarios = []
    for gi_starch, gi_other, note, url in [
        (92, 15, "Mượn GI gừng, dòng 31, cho phần còn lại", VEG),
        (92, 30, "Mượn GI tỏi, dòng 30, cho phần còn lại", VEG),
        (101, 50, "Quy ước thực phẩm ít carb cho phần còn lại, bảng S1, GI 2", FFQ),
    ]:
        weighted = starch * gi_starch + (grams - starch) * gi_other
        scenarios.append([
            "Gà xào sả ớt, công thức Delightful Plate 255 kcal. Không áp dụng cho phần NIN 241 kcal.",
            "Minh họa độ nhạy theo giả định. Chưa đo GI. Các kịch bản không phải cận trên, cận dưới hay khuyến nghị.",
            "9 g carb trừ 1 g xơ theo công thức", "2 thìa cà phê bột bắp cho 3 phần × 7 g carb/thìa canh ÷ 3 thìa cà phê/thìa canh",
            round(starch, 5), round(grams - starch, 5), gi_starch, "Tinh bột ngô sáp hồ hóa, dòng Sydney 556 hoặc 557, khác nhãn và cách nấu",
            gi_other, note, (weighted / grams).quantize(D(".01"), ROUND_HALF_UP),
            (weighted / 100).quantize(D(".01"), ROUND_HALF_UP), recipe, label, SYD, url])
    write_csv(out / "ga-xao-sa-cong-thuc-khac-255-kcal.csv",
              ["Công thức ngoài danh mục", "Giới hạn", "Carb mỗi phần", "Giả định quy đổi nhãn",
               "Carb bột bắp (g)", "Carb còn lại (g)", "GI giả định của bột bắp", "Mẫu bột",
               "GI giả định phần còn lại", "Giả định", "GI minh họa", "GL minh họa", "Nguồn công thức",
               "Nhãn bột bắp", "Nguồn GI mẫu tinh bột", "Nguồn hệ số so sánh"], scenarios)


def by_name(out, rows):
    """Keep each GI paired with its own serving and GL even for repeated names."""
    groups = defaultdict(list)
    for row in rows:
        groups[row["nameVi"]].append(row)
    width = max(map(len, groups.values()))
    fields = ["Mã", "Đơn vị", "Căn cứ", "GI tham khảo hoặc giả định", "GL ước tính hoặc tạm tính mỗi phần",
              "Điều kiện dữ liệu típ 2 trước khi lọc hồ sơ và ngưỡng GI"]
    header = ["Tên món", "Số phiên bản", "Mức tin cậy"]
    for i in range(1, width + 1):
        header.extend(f"{label} ({i})" for label in fields)
    records = []
    for name, variants in groups.items():
        values, labels = [], []
        for row in variants:
            review = row["glycemicReview"]
            model = review.get("model")
            method = model["method"] if model else review["status"]
            scenario = method == "SEASONING_SCENARIO"
            if scenario:
                label, gi, gl = "Thiếu lượng sả và GI phù hợp", None, None
            elif model:
                label, gi, gl = "Thấp, chỉ tạm tính", model["gi"], model["gl"]
            else:
                label, gi, gl = "Ước tính có đối chiếu", review["gi"], review["gl"]
            assert scenario or (gi is not None and gl is not None)
            labels.append(label)
            eligible = json.loads(row["nutritionQualityJson"])["type2ReferenceEligible"]
            condition = "Đạt bước dữ liệu" if eligible else (
                "Thiếu dữ liệu khẩu phần" if scenario else "Cần GL có căn cứ cho tinh bột chính hoặc bữa phụ")
            values.extend([row["code"], row["householdUnitLabel"], LABEL[method], gi, gl, condition])
        values.extend([None] * ((width - len(variants)) * len(fields)))
        records.append([name, len(variants), " | ".join(dict.fromkeys(labels)), *values])
    assert len(records) == 284 and sum(v[1] for v in records) == 307
    write_csv(out / "tom-tat-GI-GL-284-ten-mon.csv", header, records)


def export(path, out):
    rows = json.loads(path.read_text(encoding="utf8"), parse_float=D)
    catalog, models = build()
    assert len(rows) == len(catalog) and {v["code"] for v in rows} == set(catalog)
    summary, ledger = [], []
    for v in sorted(rows, key=lambda row: (row["nameVi"].casefold(), row["code"])):
        code, name, review = v["code"], v["nameVi"], v["glycemicReview"]
        model = review.get("model")
        assert model == models.get(code), f"Rebuild the catalog test export for {code}"
        status = review["status"]
        method = model["method"] if model else status
        available, gi, gl = review["availableCarbG"], review["gi"], review["gl"]
        if status == "NOT_APPLICABLE":
            assert gi is None and gl == 0 and v["netCarbG"] == 0
        if status in {"GI_ONLY", "INSUFFICIENT"}:
            assert gl is None and model is not None
        scenario = method == "SEASONING_SCENARIO"
        if scenario:
            assert code == CHICKEN and gi is None and v["netCarbG"] is None
        if gi is not None and gl is not None:
            c = available if available is not None else v["netCarbG"]
            assert abs(D(gl) - D(c)*D(gi)/100) <= D("0.00501"), code
        terms = model["terms"] if model else []
        if terms:
            grams = sum(t["carbG"] for t in terms)
            weighted = sum(t["gi"] * t["carbG"] for t in terms)
            assert grams == model["carbG"] and grams > 0
            assert model["gi"] == (weighted / grams).quantize(D(".001"), ROUND_HALF_UP)
            assert model["gl"] == (weighted / 100).quantize(D(".01"), ROUND_HALF_UP)
            for t in terms:
                ledger.append([name, code, LABEL[method], t["name"], t["carbG"], t["gi"],
                               t["carbG"] * t["gi"] / 100, t["match"], t["source"]])
        ingredients = review.get("ingredients") or []
        eligible = json.loads(v["nutritionQualityJson"])["type2ReferenceEligible"]
        sources = list(dict.fromkeys([s["url"] for s in review["sources"]] + [t["source"] for t in terms]))
        summary.append([
            name, code, LABEL[method], v["householdUnitLabel"], gi, gl if available is not None else None,
            gl if available is None else None, model["gi"] if model and gi is None and not scenario else None,
            model["gl"] if model and not scenario else None, available, v["netCarbG"],
            ", ".join(SLOTS[s] for s in SLOTS if s in v["mealSlots"]), SOURCE[v["allergenScreening"]["basis"]],
            "Có" if eligible else "Chưa", model["basis"] if model else "",
            " | ".join(t["name"] + " — " + t["match"] for t in terms),
            ", ".join(i["name"] for i in ingredients if i["availableCarbG"] is None),
            ", ".join(i["name"] for i in ingredients if i["availableCarbG"] and i["gi"] is None),
            review["basis"], " | ".join(sources),
            model["gi"] if scenario else None, model["gl"] if scenario else None,
            "Ảnh NIN ngày 04/12/2026" if review.get("portionImage") else SOURCE[v["allergenScreening"]["basis"]],
            " | ".join(i["name"] + " — " + i["amount"] for i in ingredients)])
    out.mkdir(exist_ok=True, parents=True)
    header = ["Tên món", "Mã phiên bản", "Mức căn cứ", "Đơn vị của 1 phần", "GI tham chiếu hoặc ước tính có đối chiếu",
              "GL ước tính theo carb khả dụng / phần", "GL theo GI đối chiếu × glucid nguồn / phần",
              "GI giả định theo nhóm (độ tin cậy thấp)", "GL tạm tính / phần (không xác nhận đạt ngưỡng)",
              "Carb khả dụng / phần (g)", "Glucid nguồn hoặc carb công thức / phần (g)", "Bữa", "Nguồn dùng để sàng lọc dị ứng",
              "Qua điều kiện dữ liệu típ 2 trước khi lọc hồ sơ và ngưỡng GI", "Giả định tính toán", "Các mẫu so sánh",
              "Chưa xác nhận carb của", "Chưa có GI trực tiếp của thành phần có carb", "Căn cứ và giới hạn", "Nguồn",
              "GI chỉ minh họa nếu dùng lượng sả giả định", "GL chỉ minh họa nếu dùng lượng sả giả định",
              "Cơ sở định lượng GI/GL", "Nguyên liệu theo phần"]
    write_csv(out / "doi-chieu-GI-GL-326-mon.csv", header, summary)
    # Dưa lê was promoted after the original audit. Red dragon fruit was GI_ONLY.
    codes = {"NIN_BULK_VPF_000403"} | {code for code, m in models.items() if m["method"] != "GL_PROXY"}
    assert hashlib.sha256("\n".join(sorted(codes)).encode()).hexdigest() == TARGET_HASH
    targets = [row for row in summary if row[1] in codes]
    assert len(targets) == 307 and len({t[0] for t in targets}) == 284
    assert all((t[4] is not None and t[5] is not None) or (t[7] is not None and t[8] is not None)
               or (t[1] == CHICKEN and t[20] is not None and t[21] is not None) for t in targets)
    assert sum(t[20] is not None for t in targets) == 1
    assert all(t[13] == "Chưa" for t in targets if t[1] == CHICKEN)
    write_csv(out / "GI-GL-284-mon.csv", header, targets)
    indexed = {row["code"]: row for row in rows}
    by_name(out, [indexed[t[1]] for t in targets])
    write_csv(out / "phep-tinh-GI-GL.csv", ["Tên món", "Mã phiên bản", "Mức căn cứ", "Thành phần hoặc nhóm",
              "Carb dùng tính (g)", "GI dùng trong mô hình", "Đóng góp GL tạm tính chưa làm tròn",
              "Mẫu và giới hạn", "Nguồn đối chiếu"], ledger)
    alternative_chicken(out)
    print("Variants, target variants, model terms", len(summary), len(targets), len(ledger))
    print("Names with reference GI and GL, numeric pairs excluding scenarios, eligible",
          len({r[0] for r in summary if r[4] is not None and (r[5] is not None or r[6] is not None)}),
          len({r[0] for r in summary if r[8] is not None or (r[4] is not None and (r[5] is not None or r[6] is not None))}),
          len({r[0] for r in summary if r[13] == "Có"}))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("reviews", type=Path)
    parser.add_argument("--out", type=Path, default=Path("outputs"))
    opts = parser.parse_args()
    export(opts.reviews, opts.out)
