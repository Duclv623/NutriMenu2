"""Build the team's quantified, single-serving recipe seed from the checked-in food tables."""

import csv
import hashlib
import json
import re
from collections import Counter
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path
import asian_recipes
from type2_evidence import add_usda_ingredients, supplement_ingredient, reference, FDC, FCT_URL, NIN_URL

SERVICE = Path(__file__).resolve().parents[1]
DATA = SERVICE.parents[1] / "ai-service/data/structured"
OUT = SERVICE / "src/main/resources/catalog"
REVIEW = SERVICE / "scripts/team-recipe-allergen-review.json"
GROUP_CODES = {
    "RICE_GRAIN": "1001 1002 1003 1004 1005 1006 1007 1008 13072",
    "NOODLE_TUBER": "2001 2002 2004 2005 2008 2009 2010 2011 2013 2014",
    "NUT_SEED": "3003 3004 3005 3006 3008 3009 3010 3011 3012 3015 3017 3020 4040",
    "SOY_TOFU": "3007 4035",
    "LEAFY_VEG": "4010 4011 4014 4015 4016 4018 4042 4066 4069 4070 4072 4073 4074 4075 4076 4081 4082 4083 4090 4101 4108 4110",
    "ROOT_FRUIT_VEG": "4001 4003 4005 4007 4021 4027 4030 4031 4032 4036 4039 4052 4054 4058 4059 4061 4063 4096 4098 4099 4100 4127 4128 4129 4133",
    "FRUIT": "5002 5003 5006 5007 5009 5010 5011 5012 5015 5016 5017 5020 5022 5023 5024 5027 5028 5031 5034 5037 5040 5041 5042 5048 5051 5052 5055 5056 5060 5061",
    "BEEF": "7002 7005 7011 7023",
    "PORK": "7017 7085",
    "POULTRY": "7013 7014 7028 7088",
    "FISH_SEAFOOD": "8001 8003 8006 8009 8011 8014 8019 8020 8022 8023 8024 8026 8029 8031 8034 8037 8038 8041 8048 8051 8054 8062 8063 8066",
    "EGG": "9001 9004 9007",
    "MILK_DAIRY": "10001 10002",
    "CONDIMENT": "4037 4103 13003 13004 13005 13007 13017 13022 13024",
    "OIL_FAT": "6001 6002",
}
# Each code above identifies an individually selected food, not a keyword search hit.
SHELLFISH = {"8034", "8037", "8041", "8048", "8051", "8054", "8066"}
TREE_NUTS_OR_SEEDS = {"3011", "3012", "3015", "3020", "4040"}
URL = "https://doi.org/10.1093/ajcn/nqab233"
TRANSCRIPTION = (
    "https://github.com/dellacortelab/nhanes_gigl/blob/main/data/gi_db_sydney.xlsx"
)
# Food description and preparation in the published table, glucose scale.
GI = {
    "2014": (66, 1842, "Potato, NS, boiled", "Khoai tây luộc", 160),
    "2008": (
        46,
        1895,
        "Sweet potato, NS, peeled, cubed, boiled 30 min",
        "Khoai lang gọt vỏ cắt khối luộc 30 phút",
        120,
    ),
    "2010": (56, 3676, "Taro, peeled, boiled", "Khoai môn gọt vỏ luộc", 140),
    "5040": (
        29,
        1131,
        "Guava, raw, cut into bite size pieces",
        "Ổi tươi cắt miếng",
        130,
    ),
    "5006": (
        49,
        2914,
        "Banana, seeni kesel-Pisang Awak ABB variety, ripe, raw",
        "Chuối tây chín bóc vỏ",
        100,
    ),
    "5015": (82, 1164, "Pineapple, raw", "Dứa tươi gọt vỏ", 130),
}


def gi_sources():
    # Six reference rows extracted from the Sydney GI Search table (snapshot 2026-10-08).
    table = SERVICE / "scripts/team-recipe-gi-references.csv"
    with table.open(encoding="utf-8-sig", newline="") as file:
        rows = {int(row["source_row"]): row for row in csv.DictReader(file)}
    for value, entry, sample, _, _ in GI.values():
        row = rows[entry]
        # Sydney includes the botanical name in parentheses and marks some entries with '#'.
        name = re.sub(r"\s*\([^()]+\)", "", row["Food Name"]).removesuffix(" #")
        if (
            name != sample
            or Decimal(row["GI"]) != value
            or not row["Reference:"].strip()
            or "unpublished" in row["Reference:"].casefold()
        ):
            raise ValueError(
                f"Review the GI reference for {sample}, Sydney row {entry}"
            )
    return rows


def rounded(number):
    return float(Decimal(str(number)).quantize(Decimal(".01"), rounding=ROUND_HALF_UP))


def optional(text):
    return None if text in (None, "", "-", "–") else float(text)


def tags(code, group, name):
    label = name.casefold()
    result = set()
    if group == "CONDIMENT" and re.search(r"nước mắm cá", label):
        result.update(["FISH", "SEAFOOD"])
    if group == "CONDIMENT" and re.search(r"xì dầu|nước tương", label):
        result.update(["SOY", "WHEAT"])
    if re.search(r"đậu tương|đậu nành", label):
        result.add("SOY")
    if re.search(r"\b(lạc|đậu phộng)\b", label):
        result.add("PEANUT")
    if group == "NUT_SEED" and re.search(
        r"hạt dẻ|hạt điều|hạnh nhân|óc chó|vừng", label
    ):
        result.add("NUT")
    if group == "FISH_SEAFOOD":
        result.add("SEAFOOD")
        if code not in SHELLFISH:
            result.add("FISH")
    if group == "EGG":
        result.add("EGG")
    if group == "MILK_DAIRY" or code == "6001":
        result.add("DAIRY")
    if group == "SOY_TOFU" or code == "13022":
        result.add("SOY")
    if code == "13022":
        result.add("WHEAT")
    if code == "13017":
        result.update(["FISH", "SEAFOOD"])
    if code in ("3017", "6002"):
        result.add("PEANUT")
    if code in TREE_NUTS_OR_SEEDS or code == "6002":
        result.add("NUT")
    return sorted("ALLERGEN_" + t for t in result)


def fct_nutrient(nutrients, term, unit):
    return next(
        (
            n["value"]
            for n in nutrients
            if term in n["name"].lower() and n["unit"].lower() == unit
        ),
        None,
    )


def ingredients():
    nin_file = next(DATA.glob("nin_foods*/foods_core.csv"))
    fct_file = DATA / "fct2007/foods.json"
    for file, manifest in [
        (nin_file, nin_file.parent / "manifest.json"),
        (fct_file, fct_file.parent / "quality_report.json"),
    ]:
        expected = json.loads(manifest.read_text("utf8"))["exports"][file.name]
        if hashlib.sha256(file.read_bytes()).hexdigest() != expected:
            raise ValueError(f"Source checksum changed: {file}")
    fct = {
        r["code"]: r
        for r in json.loads((DATA / "fct2007/foods.json").read_text("utf8"))
    }
    with nin_file.open(encoding="utf-8-sig") as file:
        nin = {r["food_code"]: r for r in csv.DictReader(file)}
    result = {}
    for group, codes in GROUP_CODES.items():
        for code in codes.split():
            if code in result:
                raise ValueError(f"Ingredient code selected twice: {code}")
            row = nin.get(code, {})
            energy, protein, fat, carb, fiber, sodium = [
                optional(row.get(k))
                for k in (
                    "energy_kcal",
                    "protein_g",
                    "fat_g",
                    "carbohydrate_g",
                    "dietary_fiber_g",
                    "sodium_mg",
                )
            ]
            old = fct.get(code, {})
            nutrients = old.get("nutrients", [])

            fct_carb = fct_nutrient(nutrients, "glucid", "g")
            available = None
            basis = "UNKNOWN"
            total = None
            if (
                None not in (carb, fiber, fct_carb)
                and 0 <= fiber <= carb
                and abs(carb - fiber - fct_carb) <= 0.2
            ):
                total = carb
                available = rounded(carb - fiber)
                basis = "NIN_DIFFERENCE_MINUS_FIBER_FCT_CORROBORATED"
            source = "NIN"
            name = row.get("name_vi", "").strip()
            if (None in (energy, protein, fat, carb) or available is None) and old:
                other = (
                    fct_nutrient(nutrients, "energy", "kcal"),
                    fct_nutrient(nutrients, "protein", "g"),
                    fct_nutrient(nutrients, "lipid", "g"),
                    fct_carb,
                )
                if None not in other:
                    source = "FCT2007"
                    name = old["name"].lower().capitalize()
                    energy, protein, fat, carb = other
                    total, fiber, sodium = (
                        None,
                        None,
                        fct_nutrient(nutrients, "sodium", "mg"),
                    )
                    available, basis = carb, "FCT2007_GLUCID_P10"
            if None in (energy, protein, fat, carb):
                continue
            result[code] = {
                "code": code,
                "source": source,
                "page": old.get("page")
                if source == "FCT2007" or basis.endswith("CORROBORATED")
                else None,
                "name": name,
                "group": group,
                "energy": energy,
                "protein": protein,
                "fat": fat,
                "carb": carb,
                "total": total,
                "fiber": fiber,
                "sodium": sodium,
                "cholesterol": None,
                "available": available,
                "basis": basis,
                "tags": tags(code, group, name),
            }
    for item in result.values():
        supplement_ingredient(item, nin.get(item['code'], {}))
    add_usda_ingredients(result, asian_recipes.INGREDIENTS)
    return result


def dishes(foods):
    references = gi_sources()
    result = []

    def add(code, name, role, method, amounts, note, ref=None):
        ref = ref or reference('NHOM_' + code)
        lines = [{"code": k, "grams": g} for k, g in amounts]
        if any(k not in foods for k, g in amounts):
            raise ValueError((name, amounts))

        def nutrient(field):
            if any(foods[k][field] is None for k, g in amounts):
                return None
            return sum(
                Decimal(str(foods[k][field])) * Decimal(str(g)) / 100
                for k, g in amounts
            )

        totals = {
            k: nutrient(k)
            for k in (
                "energy",
                "protein",
                "fat",
                "carb",
                "total",
                "available",
                "fiber",
                "sodium",
                "cholesterol",
            )
        }
        available = totals["available"]
        if available is None:
            return
        if ref and 'availableCarbG' in ref and Decimal(str(ref['availableCarbG'])) != available:
            raise ValueError(f"Carbohydrate changed for {code}")
        glycemic_load = rounded(Decimal(str(ref["gi"])) * available / 100) if ref else None
        result.append(
            dict(
                code="NHOM_" + code,
                source="NHOM_RECIPE",
                name=name,
                role=role,
                method=method,
                servings=1,
                lines=lines,
                prep=note
                + (
                    " Dùng nước mắm chỉ gồm cá và muối."
                    if "13017" in dict(amounts)
                    else " Dùng nước tương chỉ gồm đậu nành, lúa mì, muối và nước."
                    if "13022" in dict(amounts)
                    else ""
                ),
                group=foods[amounts[0][0]]["group"],
                tags=sorted(set().union(*(foods[k]["tags"] for k, g in amounts))),
                **{k: rounded(v) if v is not None else None for k, v in totals.items()},
                # Eligibility compares the exact total before display rounding.
                availableExact=str(available),
                giReference=ref,
                gl=glycemic_load,
            )
        )

    protein = {
        "7002": "Bê nạc",
        "7005": "Bò nạc lưng",
        "7011": "Dê nạc",
        "7013": "Gà ta",
        "7014": "Gà tây",
        "7017": "Thịt lợn nạc",
        "7023": "Thịt trâu",
        "7028": "Thịt vịt",
        "8001": "Cá bống",
        "8003": "Cá chép",
        "8009": "Cá đối",
        "8011": "Cá hồi",
        "8019": "Cá ngừ",
        "8020": "Cá nục",
        "8022": "Cá quả",
        "8023": "Cá rô đồng",
        "8024": "Cá rô phi",
        "8026": "Cá thu",
        "8029": "Cá trắm cỏ",
        "8051": "Tôm biển",
    }
    for k, name in protein.items():
        for method, suffix, extra, note in [
            (
                "STEAMED",
                "hấp gừng",
                [("13003", 4), ("4037", 3), ("13005", 0.4)],
                "Thái gừng và hành, hấp cùng đạm đến chín.",
            ),
            (
                "GRILLED",
                "nướng nghệ",
                [("13007", 4), ("4103", 2), ("13017", 3)],
                "Giã nghệ, tỏi, ướp nước mắm rồi nướng chín.",
            ),
            (
                "BRAISED",
                "om cà chua",
                [("4005", 65), ("4037", 4), ("13005", 0.4)],
                "Om cùng cà chua và hành, dùng cả phần sốt.",
            ),
        ]:
            add(
                k + "_" + method,
                name + " " + suffix,
                "PROTEIN_DISH",
                method,
                [(k, 110)] + extra,
                note,
            )
    for k, name in {
        "9001": "Trứng gà",
        "9004": "Trứng vịt",
        "9007": "Trứng cút",
    }.items():
        add(
            k + "_BOILED",
            name + " luộc",
            "PROTEIN_DISH",
            "BOILED",
            [(k, 85)],
            "Luộc chín, bóc vỏ. Khối lượng tính theo phần ăn được.",
        )
        add(
            k + "_STEAMED",
            name + " hấp hành",
            "PROTEIN_DISH",
            "STEAMED",
            [(k, 85), ("4037", 4), ("13022", 2)],
            "Đánh trứng với hành và nước tương, hấp chín.",
        )
    veg = {
        "4001": "Bầu",
        "4003": "Bí đỏ",
        "4007": "Cà rốt",
        "4010": "Bắp cải",
        "4011": "Bắp cải tím",
        "4014": "Cải xoong",
        "4015": "Cải thìa",
        "4016": "Cải xanh",
        "4021": "Củ cải trắng",
        "4030": "Đậu đũa",
        "4036": "Giá đậu xanh",
        "4052": "Măng tây",
        "4054": "Mướp",
        "4066": "Rau bí",
        "4072": "Rau dền cơm",
        "4076": "Rau khoai lang",
        "4083": "Rau muống",
        "4096": "Su hào",
        "4098": "Su su",
        "4099": "Súp lơ trắng",
        "4100": "Súp lơ xanh",
        "4108": "Cải ngọt",
    }
    for k, name in veg.items():
        add(
            k + "_BOILED",
            name + " luộc",
            "VEGGIE_DISH",
            "BOILED",
            [(k, 120)],
            "Luộc vừa chín, để ráo.",
        )
        add(
            k + "_STIR",
            name + " xào bơ tỏi",
            "VEGGIE_DISH",
            "STIR_FRIED",
            [(k, 110), ("6001", 5), ("4103", 3)],
            "Làm nóng bơ, thêm tỏi và rau. Dùng hết phần bơ trong chảo.",
        )
    for k, name in {
        "4001": "bầu",
        "4054": "mướp",
        "4015": "cải thìa",
        "4030": "đậu đũa",
        "4010": "bắp cải",
        "4099": "súp lơ",
    }.items():
        add(
            k + "_SOUP",
            "Canh " + name + " nấu tôm",
            "SOUP",
            "SOUP_SIMMERED",
            [(k, 90), ("8051", 35), ("4037", 3), ("13005", 0.3)],
            "Thêm 180 ml nước uống, nấu chín rau và tôm. Dùng cả nước canh.",
        )
    for k, name in {
        "4030": "Đậu đũa",
        "4010": "Bắp cải",
        "4099": "Súp lơ trắng",
    }.items():
        add(
            k + "_PEANUT",
            name + " trộn lạc rang",
            "VEGGIE_DISH",
            "BOILED",
            [(k, 90), ("3017", 9), ("13005", 0.3)],
            "Rang chín lạc, giã dập. Luộc rau, để ráo rồi trộn với lạc và muối.",
        )
    for k, (gi, entry, sample, name, grams) in GI.items():
        role = "SNACK" if foods[k]["group"] == "FRUIT" else "MAIN_STARCH"
        ref = {
            "gi": gi,
            "food": sample,
            "source": URL,
            "locator": f"GI description {entry}",
            "tableCopy": TRANSCRIPTION,
            "tableUrl": "https://glycemicindex.com/gi-search/",
            "studyCitation": references[entry]["Reference:"],
            "sampleCountry": references[entry]["Country of food production"],
            "scale": "GLUCOSE_100",
            "limitation": "GI của mẫu công bố cùng thực phẩm và kiểu chế biến. Giống và lô thực phẩm có thể khác.",
        }
        if k == "5006":
            ref["studyDoi"] = "https://doi.org/10.3109/09637486.2010.537254"
            ref["scaleNote"] = (
                "Nghiên cứu gốc báo cáo GI 69 với bánh mì trắng làm chuẩn. Bảng Sydney ghi 49 trên thang glucose = 100."
            )
        add(
            k + "_GI",
            name,
            role,
            "RAW" if role == "SNACK" else "BOILED",
            [(k, grams)],
            name + ". Cân phần ăn được trước chế biến.",
            ref,
        )
    for code, name, role, method, amounts, steps, ref in asian_recipes.recipes():
        add('ASIA_' + code, name, role, method, amounts, ' '.join(steps), ref)
    for dish in result:
        sources = set()
        for line in dish['lines']:
            item = foods[line['code']]
            if item['source'] == 'USDA':
                sources.add(FDC.format(item['code']))
            if item['source'] == 'NIN' or item.get('additionalSource', '').startswith('NIN '):
                sources.add(NIN_URL)
            if item['page'] is not None:
                sources.add(FCT_URL)
            if item.get('additionalSource', '').startswith('https://'):
                sources.add(item['additionalSource'])
        dish['nutrientSources'] = sorted(sources)
    return result


def main():
    foods = ingredients()
    recipes = dishes(foods)
    bundle = {
        "source": "NHOM_RECIPE",
        "ingredients": list(foods.values()),
        "dishes": recipes,
    }
    review = [
        {
            "foodCode": f["code"],
            "source": f["source"],
            "fctPage": f["page"],
            "name": f["name"],
            "group": f["group"],
            "allergenTags": f["tags"],
            "reviewStatus": "PENDING_MANUAL_REVIEW",
        }
        for f in foods.values()
        if f["tags"]
    ]
    for target, data in [(OUT / "team-recipes.json", bundle), (REVIEW, review)]:
        target.write_text(
            json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf8", newline="\n"
        )
    eligible = [d for d in recipes if d["giReference"] and d["giReference"]["gi"] <= 50
                and all(d[k] is not None for k in ("gl", "fiber", "sodium", "cholesterol"))]
    print(
        len(foods),
        Counter(x["source"] for x in foods.values()),
        len(recipes),
        Counter(d["role"] for d in eligible),
    )
    for tag in sorted(set().union(*(f["tags"] for f in foods.values()))):
        print(tag, sum(tag not in d["tags"] for d in eligible))


if __name__ == "__main__":
    main()
