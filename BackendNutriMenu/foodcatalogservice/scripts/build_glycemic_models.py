"""Build exploratory GI/GL estimates separately from clinical screening inputs.

Run from any directory with Python 3.10+. No network access or database required.
Only explicit ingredient / dish matches are allowed. All GI are glucose-scale.
"""
import argparse
import json
import unicodedata
from collections import Counter
from decimal import Decimal as D, ROUND_HALF_UP
from pathlib import Path

CATALOG = Path(__file__).resolve().parents[1] / "src/main/resources/catalog"
CHAT_NAMES = Path(__file__).resolve().parents[3] / "ai-service/config/catalog-dish-names.json"
SYD = "https://glycemicindex.com/gi-search/"
VEG = "https://doi.org/10.3390/foods14213703"  # Singh et al., table 1
ASIA = "https://doi.org/10.1038/s41387-020-00145-w"
INT = "https://doi.org/10.2337/dc08-1239"  # table 1
FFQ = "https://mdpi-res.com/d_attachment/nutrients/nutrients-12-01394/article_deploy/nutrients-12-01394-s001.pdf"
MAJOR = "https://doi.org/10.1079/BJN20051514"  # p.398
THAI = "https://doi.org/10.47836/ifrj.28.4.15"
MAJIA = "https://doi.org/10.1007/s11596-017-1793-x"
CHICKEN = "NIN_BULK_VPF_000193"

# The cited rows describe the comparator, not the local product. Some sources
# are compilations or FFQ assignments, not trials. No value here is a measurement
# of the recipe. Preserve the observed sample, processing and any proxy explicitly.
MATCHES = {
    "bottle": (15, VEG, "Bầu, dòng 8"),
    "wax": (15, VEG, "Bí đao, dòng 2"),
    "bitter": (18, VEG, "Mướp đắng, dòng 7"),
    "gourd": (15, VEG, "Nhóm bầu bí, đối chiếu bầu và bí đao, dòng 8 và 2"),
    "cabbage": (15, VEG, "Bắp cải xanh, dòng 14, có sự khác biệt giữa các giống"),
    "broccoli": (15, VEG, "Súp lơ xanh, dòng 10"),
    "cauliflower": (15, VEG, "Súp lơ trắng, dòng 18"),
    "cress": (15, VEG, "Cải xoong, dòng 64"),
    "asparagus": (8, VEG, "Măng tây sống, dòng 3, chưa hiệu chỉnh khi nấu"),
    "radish": (15, VEG, "Củ cải, dòng 54"),
    "kohlrabi": (20, VEG, "Su hào, dòng 35"),
    "celery": (45, VEG, "Cần tây, dòng 19"),
    "eggplant": (20, VEG, "Cà tím, dòng 27"),
    "chili": (15, VEG, "Ớt xanh, đỏ hoặc ớt chuông, dòng 22–23 và 47–50"),
    "greenbean": (20, VEG, "Đậu cove, dòng 32"),
    "spring": (15, VEG, "Hành lá, dòng 41"),
    "onion": (15, VEG, "Hành tây, dòng 42–43"),
    "shallot": (15, VEG, "Hành củ, dòng 59"),
    "garlic": (30, VEG, "Tỏi, dòng 30"),
    "ginger": (15, VEG, "Gừng, dòng 31"),
    "rhizome": (15, VEG, "Gia vị thân rễ, mượn giá trị gừng dòng 31 cho nghệ"),
    "dill": (25, VEG, "Thì là, dòng 26"),
    "cucumber": (15, VEG, "Dưa chuột, dòng 25"),
    "lettuce": (15, VEG, "Xà lách, dòng 37"),
    "leaf": (37, FFQ, "Quy ước rau xanh đậm, bảng S1 cột GI 2"),
    "salad": (32, FFQ, "Quy ước rau trộn, bảng S1 cột GI 2"),
    "greens": (32, FFQ, "Quy ước nhóm cải, bảng S1 cột GI 2"),
    "veg": (32, FFQ, "Quy ước nhóm rau ít tinh bột, bảng S1 cột GI 2"),
    "tomato": (23, "https://doi.org/10.33805/2638-8235.110", "Mẫu cà chua tươi Jamaica, GI 23 ± 11. Chưa hiệu chỉnh khi nấu hoặc làm sốt."),
    "mushroom": (45, VEG, "Nhóm nấm, dùng nấm shimeji dòng 39, có thể khác loài"),
    "shell": (50, FFQ, "Quy ước nhóm cá và hải sản, bảng S1 cột GI 2"),
    "egg": (50, FFQ, "Quy ước nhóm trứng, bảng S1 cột GI 2"),
    "organ": (50, FFQ, "Quy ước nội tạng, bảng S1 cột GI 2"),
    "butter": (50, FFQ, "Quy ước bơ, bảng S1 cột GI 2"),
    "processed": (50, FFQ, "Quy ước thịt chế biến, bảng S1 cột GI 2"),
    "meat": (70, MAJOR, "Quy ước phần carb vết của thịt, tr. 398, chuẩn bánh mì 100 × 0,7"),
    "sauce": (60, FFQ, "Giả định sốt có đường tương tự ketchup, bảng S1 cột GI 2"),
    "sausage": (28, FFQ, "Nhóm xúc xích, bảng S1 cột GI 2"),
    "nuts": (18, FFQ, "Nhóm hạt, bảng S1 cột GI 2"),
    "whitebean": (31, SYD, "Đậu trắng khô luộc, dòng 3117–3118"),
    "peanut": (7, SYD, "Lạc giã, dòng 3244, không rõ cách rang"),
    "sprouts": (25, ASIA, "Giá đậu xanh, bảng 1 dòng 308"),
    "chayote": (27, ASIA, "Quả su su, bảng 1 dòng 307"),
    "soy": (16, INT, "Mượn GI nhóm đậu nành nguyên hạt, đậu phụ thường quá ít carb để đo GI theo phương pháp chuẩn"),
    "fermented": (50, FFQ, "Giả định riêng cho nước chấm và gia vị. Mượn hệ số nhóm ít carb của bảng S1 cột GI 2, chưa có GI cho nước chấm."),
    "broth": (48, INT, "Phần nước dùng và rau chưa phân bổ, giả định theo nhóm súp rau của bảng 1"),
    "seasoning": (50, FFQ, "Gia vị chưa rõ công thức, mượn hệ số nhóm ít carb của bảng S1 cột GI 2"),
    "starch": (78, VEG, "Giả định phần chất làm sánh tương tự tinh bột sắn, dòng 62, chưa rõ loại bột đao"),
    "sugar": (65, INT, "Đường sucrose, bảng 1"),
    "rice": (73, INT, "Cơm trắng, bảng 1"),
    "porridge": (78, INT, "Cháo gạo, bảng 1"),
    "noodles": (53, INT, "Sợi gạo, bảng 1, chưa xác minh tỷ lệ bột và cách chế biến"),
    "bun": (53, INT, "Nhóm sợi gạo, bảng 1, khác biệt dạng bún tươi"),
    "sticky": (76, SYD, "Gạo nếp hấp, dòng 2694, chưa hiệu chỉnh phần lạc"),
    "corn": (82, SYD, "Ngô tươi luộc ở Nigeria, dòng 2600, chưa rõ giống, không xác nhận là ngô nếp"),
    "roast": (86.6, SYD, "Trung bình 10 giống khoai lang nướng than cả vỏ, dòng 1911–1920, GI 79–93, chưa xác nhận giống mật"),
    "rice_roll": (81, SYD, "Bánh cuốn gạo hấp với sốt ngọt, dòng 1997, nhân và sốt khác"),
    "spring_roll": (50, SYD, "Chả giò chế biến sẵn, dòng 2047"),
    "steamed_bun": (66, SYD, "Bánh bao xá xíu hấp tại Singapore, dòng 1996, nhân khác"),
    "glass": (39, SYD, "Giả định miến đậu xanh, dòng 2029, chưa xác minh nguồn tinh bột"),
    "bread": (75, INT, "Bánh mì trắng, bảng 1"),
    "flour": (61, SYD, "Bột mì sau nấu, giả định cùng loại bột, đối chiếu bánh bột mì và nước, dòng 52"),
    "taro": (53, INT, "Khoai sọ luộc, bảng 1"),
    "potato": (78, INT, "Khoai tây luộc, bảng 1, độ chín và cách nấu có thể khác"),
    "carrot": (39, INT, "Cà rốt luộc, bảng 1"),
    "pumpkin": (64, INT, "Bí đỏ luộc, bảng 1, chưa hiệu chỉnh cách xào"),
    "soup": (48, INT, "Nhóm súp rau, bảng 1, nguyên liệu và chất làm sánh có thể khác"),
    "pineapple": (59, INT, "Dứa tươi, bảng 1, chưa hiệu chỉnh cách nấu"),
    "papaya": (38, SYD, "Đu đủ tươi, dòng 1153, độ chín có thể khác đu đủ xanh nấu canh"),
    "green_banana": (55, INT, "Nhóm chuối xanh, bảng 1"),
    "fruit": (48, INT, "Nhóm quả tươi, trung bình táo 36, cam 43, chuối 51, xoài 51, dứa 59 ở bảng 1, chưa đo đúng loại quả"),
    "milk": (39, INT, "Sữa nguyên kem, bảng 1, khác nhãn và quy trình"),
    "soymilk": (34, INT, "Sữa đậu nành, bảng 1, chưa rõ lượng đường của sản phẩm"),
    "yogurt": (17, SYD, "Sữa chua tự nhiên không thêm đường, dòng 1046, khác nhãn hàng"),
    "lotus": (33, SYD, "Bột củ sen, dòng 3793, khác bộ phận và cách chế biến ngó sen"),
    "corn_soup": (52, INT, "Nhóm ngô ngọt, bảng 1, chưa rõ tỷ lệ chất làm sánh"),
}

# Explicit food-to-comparator decisions for quantified components. Exact GI in
# the original review always takes precedence over these assignments.
GROUPS = {
    "bottle": "Bầu|Quả bầu, tươi", "wax": "Bí đao|Bí xanh", "gourd": "Mướp|Mướp, tươi",
    "bitter": "Mướp đắng", "eggplant": "Cà tím", "asparagus": "Măng tây, tươi",
    "cabbage": "Cải bắp trắng, tươi", "broccoli": "Súp lơ xanh, tươi",
    "cauliflower": "Súp lơ trắng, tươi", "cress": "Cải soong, tươi",
    "greens": "Cải xanh|Cải xanh, tươi|Cải thìa (cải trắng), tươi",
    "leaf": "Rau muống|Rau muống,  tươi|Rau khoai lang|Rau khoai lang, tươi|Rau ngót|Rau mùng tơi|Rau giền cơm, tươi|Rau nhút|Ngải cứu",
    "salad": "Rau răm|Tía tô|Rau mùi|Rau mùi tàu|Mùi tàu|Rau húng|Rau kinh giới|Rau ngổ|Lá xương xông",
    "veg": "Dọc mùng|Măng chua|Hạt tiêu|Hoa thiên lý|Củ đậu", "lettuce": "Rau xà lách|Xà lách",
    "celery": "Cần tây", "cucumber": "Dưa chuột", "tomato": "Quả cà chua, tươi|Cà chua",
    "kohlrabi": "Củ su hào, tươi|Su hào", "radish": "Củ cải trắng|Củ cải trắng, tươi",
    "dill": "Thì là|Thìa là|Rau thìa là", "spring": "Hành lá", "onion": "Hành tây",
    "shallot": "Hành củ|Hành củ tươi|Hành củ, tươi", "garlic": "Tỏi|Tỏi ta, tươi",
    "ginger": "Gừng|Gừng tươi", "rhizome": "Nghệ tươi", "chili": "Ớt xanh to|Ớt đỏ to",
    "carrot": "Cà rốt", "potato": "Khoai tây", "pumpkin": "Bí đỏ|Quả bí ngô, tươi",
    "sprouts": "Giá đậu xanh|Giá đậu xanh, tươi", "chayote": "Su su|Quả su su, tươi",
    "soy": "Đậu phụ", "papaya": "Đu đủ xanh (bỏ vỏ)", "peanut": "Lạc hạt|Lạc hạt, khô",
    "shell": "Lươn|Tôm biển|Tôm biển (đã bỏ vỏ)|Tôm biển (phần ăn được)",
    "egg": "Trứng gà|Trứng vịt|Trứng chim cút|Trứng gà ta|Trứng gà công nghiệp", "meat": "Thịt trâu|Tai lợn",
    "organ": "Gan gà|Mề gà|Gan lợn|Tim lợn", "fermented": "Nước mắm|Nước mắm cá|Xì dầu|Magi",
    "greenbean": "Đậu cove", "porridge": "Gạo tẻ", "lotus": "Ngó sen", "bread": "Bánh mỳ",
    "butter": "Bơ", "flour": "Bột mỳ", "nuts": "Vừng", "bun": "Bún tươi",
}
INGREDIENTS = {name: group for group, names in GROUPS.items() for name in names.split("|")}

# NIN source code suffixes, never dish-name regexes. For an incomplete picture
# the residual is an assumption about the *unallocated* grams of source glucid.
# For title-only entries these decisions use the title, never the suggested list.
PROXIES = {
    "noodles": "211045 213025 112020 261",
    "bun": "219 221 223 233",
    "sauce": "112023 113070 113108 113109 122055 113069 211068 211109 39 105 181 431 432 113016 213032 223018 223024",
    "porridge": "113008 113065 211069 243 245 248",
    "rice_roll": "113009", "spring_roll": "221020",
    "broth": "111022 113036 113045 113089 113106 211019 211087 121047 211090 221029 221032",
    "fermented": "40 41 43 49 53 56 58 59 108 119 125 151 152",
    "sausage": "121082 211098", "corn": "122025 221027", "roast": "122029",
    "processed": "123038 223003 223019 111", "egg": "123002 223016 113107 122012 223010 146 158 169 375 376 377 378 379 380 381",
    "shell": "211016 121084 37 38 80 106 110 113 114 132 144 430",
    "leaf": "211095 23 25 33 34 122 170 172 178 179 191 192",
    "salad": "211108 211", "organ": "223026 223025 78 99", "gourd": "163",
    "sticky": "223033 356", "rice": "121033",
    "soup": "17 21 24 26 27 29 31 32 35 36 50 252 253",
    "whitebean": "28", "taro": "30", "pineapple": "42 167", "mushroom": "48 55 174 189",
    "flour": "115 120 139 336", "starch": "54", "radish": "60", "nuts": "61",
    "fruit": "62", "greenbean": "71 184", "sugar": "75", "green_banana": "101",
    "veg": "91 103 104 107 153 154 160 164 186 188 201", "meat": "126",
    "tomato": "123 197", "pumpkin": "155", "wax": "156",
    "seasoning": "157 162 213", "cress": "177", "chili": "171", "cabbage": "173", "greens": "175",
    "kohlrabi": "180", "celery": "182", "chayote": "190", "cucumber": "202",
    "lotus": "203", "corn_soup": "254", "glass": "257", "steamed_bun": "287",
    "bread": "309", "yogurt": "387", "soymilk": "390", "milk": "394",
}

RESIDUAL = {int(suffix): group for group, ids in PROXIES.items() for suffix in ids.split()}
assert len(RESIDUAL) == sum(len(ids.split()) for ids in PROXIES.values())


def read(name):
    fixtures = CATALOG.parents[2] / "test/resources"
    folder = "legacy" if name in {"cooking-guides", "approved-dishes"} else "catalog"
    return json.loads((fixtures / folder / f"{name}.json").read_text(encoding="utf8"), parse_float=D)


def rounded(value, places):
    return value.quantize(D(places), rounding=ROUND_HALF_UP)


def term(name, grams, ref):
    gi, url, match = ref
    return dict(name=name, carbG=grams, gi=D(str(gi)), source=url, match=match)


def estimate(code, row, review, guide):
    available = review["availableCarbG"]
    team = code.startswith("NHOM_")
    suffix = None if team else int(code[-6:])
    if team:
        assert available == D(row["availableExact"])
    else:
        divisor = row.get("portionReview", {}).get("portionDivisor", 1)
        glucid = rounded(D(row["carbohydrateG"]) / divisor, ".01")
        if photo := review.get("portionImage"):
            assert photo["sourceId"] == row["sourceRecordId"] and photo["divisor"] == divisor
            assert photo["url"] in {s["url"] for s in review["sources"]} and review["ingredients"]
        elif guide["basis"] == "image":
            assert divisor == guide.get("portionDivisor", 1)
        else:
            assert not review.get("ingredients") and available is None, code

    basis = []
    if suffix in (397, 426):
        # The pomelo photo shows edible segments. For star apple, use the
        # 22% discard fraction from FCT 2007 entry 5054.
        grams, edible, density, fct = ((80, "1", "7.3", 5001) if suffix == 397
                                      else (150, ".78", "9.4", 5054))
        assert guide["basis"] == "image" and review["ingredients"][0]["amount"] == f"{grams} g"
        assert available == D(grams) * D(edible) * D(density) / 100
        basis.append(f"Bảng Việt Nam 2007 mã {fct}, {grams} g × {D(edible)*100:g}% ăn được × {density} g glucid/100 g.")
    total = available if available is not None else glucid
    assert total > 0, code
    method = "IMPUTED_RECIPE" if available is not None else "IMPUTED_SOURCE"
    items = review.get("ingredients", [])
    terms = []
    if review["status"] == "GI_ONLY":
        method = "GL_PROXY"
        terms.append(term(row["nameVi"], total, (review["gi"], review["sources"][0]["url"],
                                                   "Giữ GI tham chiếu, tạm dùng glucid khẩu phần gốc.")))
    elif suffix == 397:
        mean = rounded((D("44.7") + D("55.4") + D("78.34")) / 3, ".001")
        terms.append(term("Bưởi", total, (mean, THAI, "Trung bình 3 giống Thong Dee, Kao Nampheung và Majia, GI từ 44,7 đến 78,34.")))
        assert MAJIA in {s["url"] for s in review["sources"]}
    elif suffix == 426:
        terms.append(term("Vú sữa", total, MATCHES["fruit"]))
    else:
        for item in items:
            grams = item["availableCarbG"]
            if not grams:
                continue
            name = item["name"]
            ref = ((item["gi"], item["giSource"], "Mẫu đã đối chiếu trong bảng thành phần")
                   if item["gi"] else MATCHES[INGREDIENTS[name]])
            terms.append(term(name, grams, ref))
        remaining = total - sum(t["carbG"] for t in terms)
        if available is not None:
            assert remaining == 0 and all(i["availableCarbG"] is not None for i in items), code
            basis.append("Dùng carb khả dụng từng nguyên liệu và GI quy chiếu theo nhóm cho thành phần chưa đo.")
        else:
            if remaining < 0:
                # Reconcile neither the ingredients nor source by rescaling.
                basis.append("Carb cộng từ nguyên liệu vượt glucid nguồn. Chỉ đối chiếu nhóm món, không gộp hai bộ số.")
                terms.clear()
                remaining = total
            if remaining:
                group = RESIDUAL[suffix]
                terms.append(term("Glucid chưa phân bổ" if terms else row["nameVi"], remaining, MATCHES[group]))
                if len(terms) > 1:
                    basis.append("Giả định phần glucid còn lại theo mẫu ghi bên dưới. Thành phần thực tế có thể khác.")
                else:
                    basis.append("Ước tính theo nhóm món hoặc nguồn carb giả định từ tên món và thông tin gốc.")
            if not items:
                basis.append("Không sử dụng định lượng gợi ý.")
    if available is None:
        basis.append("GL tạm tính theo glucid nguồn, chưa xác nhận carb khả dụng.")
    else:
        basis.append("GL tính theo carb khả dụng ước tính.")
    assert sum(t["carbG"] for t in terms) == total and all(t["gi"] > 0 and t["source"] for t in terms)
    weighted = sum(t["carbG"] * t["gi"] for t in terms)
    return dict(method=method, gi=rounded(weighted / total, ".001"), gl=rounded(weighted / 100, ".01"),
                carbG=total, basis=" ".join(basis), terms=terms)


def seasoning_scenario(rows, reviews):
    """No whole-dish value. Show the effect of one explicit assumption only."""
    row, review = rows[CHICKEN], reviews[CHICKEN]
    assert row["carbohydrateG"] == 0 and review["availableCarbG"] is None
    assert review["portionImage"]["sourceId"] == row["sourceRecordId"] and review["portionImage"]["divisor"] == 1
    assert [(i["name"], i["amount"], i["availableCarbG"]) for i in review["ingredients"]] == [
        ("Thịt gà", "114 g", 0), ("Dầu thực vật", "1,5 g", 0), ("Muối", "1 g", 0),
        ("Sả", "Ảnh không ghi lượng", None)]
    comparator = "NIN_BULK_VPF_000154"
    ratio = {i["name"]: i["amount"] for i in reviews[comparator]["ingredients"]}
    assert ratio["Sả"] == "10 g" and ratio["Thịt bê nạc"] == "180 g"
    assert rows[comparator]["imageUrl"] in {s["url"] for s in review["sources"]}
    herb = next(i for i in read("team-recipes")["ingredients"] if i["code"] == "13024")
    assert herb["name"] == "Sả" and herb["carb"] == D("16.5") and herb["available"] is None
    grams = D(114) * 10 * herb["carb"] / (180 * 100)
    gi, url, match = MATCHES["veg"]
    return dict(method="SEASONING_SCENARIO", carbG=grams, gi=gi, gl=rounded(grams * gi / 100, ".01"),
                basis="Chỉ minh họa nếu 114 g gà dùng sả theo tỷ lệ 10 g sả/180 g thịt của món bê xào sả ớt. "
                      "Khoảng 6,33 g sả × 16,5% carb tổng theo mã 13024, chưa rõ chất xơ. "
                      "Giả định dùng toàn bộ lượng carb này và mượn GI nhóm rau. "
                      "Thiếu lượng sả thực tế nên không dùng kịch bản này để duyệt thực đơn.",
                terms=[term("Sả (giả định)", grams, (gi, url, match + ". Chưa có GI đo cho sả."))])


def build():
    approved = set(read("approved-dishes")["type2"])
    guides = read("cooking-guides")
    reviews = read("glycemic-reviews")
    rows = {r["code"]: r for r in read("nin-dishes") + read("team-recipes")["dishes"] if r["code"] in approved}
    assert set(rows) == approved
    models = {}
    for code, review in reviews.items():
        if review["status"] not in {"INSUFFICIENT", "GI_ONLY"}:
            continue
        if code == CHICKEN:
            models[code] = seasoning_scenario(rows, reviews)
            continue
        models[code] = estimate(code, rows[code], review, guides.get(code, {}).get("ingredients"))
    return rows, models


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="compare to committed data")
    args = parser.parse_args()
    rows, models = build()
    path = CATALOG / "glycemic-models.json"
    # Names only. GI and GL always come from the current catalog or saved portion.
    names = sorted({unicodedata.normalize("NFC", row.get("nameVi") or row["name"])
                    for row in rows.values()}, key=str.casefold)
    for output, value in [(path, models), (CHAT_NAMES, names)]:
        data = json.dumps(value, default=float, indent=2, ensure_ascii=False, sort_keys=True) + "\n"
        if args.check:
            if not output.exists() or output.read_text(encoding="utf8") != data:
                raise SystemExit(f"Stale {output.name}")
        else:
            output.write_text(data, encoding="utf8", newline="\n")
    print(Counter(m["method"] for m in models.values()))
    print("Modeled variants", len(models), "names", len({rows[k].get("nameVi", rows[k].get("name")) for k in models}))


if __name__ == "__main__":
    main()
