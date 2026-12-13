"""Build the catalog seed from the NIN export and the app's 1,023 source IDs."""

import csv
import json
import re
import unicodedata
from collections import Counter, defaultdict
from decimal import Decimal
from pathlib import Path
from type2_evidence import nin_supplement, reference as reviewed_reference


ROOT = Path(__file__).resolve().parents[3]
SOURCE = ROOT / "ai-service/data/structured/nin_dishes_2026-10-06"
OUTPUT = ROOT / "BackendNutriMenu/foodcatalogservice/src/test/resources/catalog/nin-dishes.json"


def read_csv(name):
    with (SOURCE / name).open(encoding="utf-8-sig", newline="") as file:
        return list(csv.DictReader(file))


def normalize(value):
    value = unicodedata.normalize("NFD", value.lower().replace("đ", "d"))
    return " ".join(re.findall(r"[a-z0-9]+", "".join(
        c for c in value if not unicodedata.combining(c)
    )))


def classify(name, category):
    # Roles arrange meals. They are inferred from names, never used as allergen evidence.
    if re.match(r"^(canh|sup)\b", name):
        return "SOUP"
    if re.match(r"^(com (te|trang|gao|nam|lut)|xoi (trang|lac|do|dau|ngo|san|gac|dua|xeo)|bun tuoi|mien luoc|khoai (lang|mon|tay) (luoc|hap)|san luoc|ngo (luoc|hap|nuong)|banh (my|mi) khong)\b", name):
        return "MAIN_STARCH"
    if re.match(r"^(com|pho|bun|mien|chao|xoi|mi|my|hu tieu|banh canh|banh da (cua|bo|cuon)|banh mi|banh my|banh cuon|banh xeo|lau|sushi|burger|hamburger|pizza|hoanh thanh|sui cao|banh bao|banh gio)\b", name):
        return "COMPOSITE_DISH"
    if re.match(r"^(rau|ngon su su|salad|nom rau|goi (rau|ngo sen|xoai)|dua chuot|cu (dau|cai)|ca chua|su hao|bap cai|cai|bi|bau|muop|nam|dau (que|cove|co ve|bap|dua)|kho qua|mung toi|gia do|hoa thien ly|ngong toi|ot do xao|khoai tay xao)\b", name):
        return "VEGGIE_DISH"
    if re.match(r"^(ca (ngu|trich|nuc|thu|chep|loc|ro|com|hoi|qua|trung|ba sa|bong|chay|diec|tre|tam bot|troi|vien)|thit|bo|be|ga|vit|ngan|lon|heo|suon|trung|dau phu|dau hu|tom|cua|muc|luon|ech|long|tim|gan|cha|nem|oc|ngao|so|hau|hen|tep|chim|tiet|mam|gio|chan ga|dui ga|xuc xich|nom (bo|tai|hoa chuoi)|set canh|gio|gia be|pha lau|doi sun|tai lon|trach)\b", name):
        return "PROTEIN_DISH"
    if re.match(r"^(khoai (tay|lang|mon) chien|ngo (chien|cay)|bap xao|lac chien|hat de|quay|sui din|qua|bong ngo|banh bong)\b", name):
        return "SNACK"
    if category in {"cac loai trai cay", "cac mon trung sua va che pham", "cac loai banh",
                    "cac mon banh keo", "cac mon xoi che", "che caramen kem",
                    "che cac loai giai khat", "giai khat"}:
        return "SNACK"
    if category in {"cac mon che bien san", "ngao oc", "mon xao"}:
        return "PROTEIN_DISH"
    if category == "mon canh":
        return "SOUP"
    if re.search(r"\b(bun|pho|mien|chao|xoi|com|lau|pizza|burger)\b", category):
        return "COMPOSITE_DISH"
    return None


def number(text, maximum):
    if not text:
        return None
    value = Decimal(text)
    return float(value) if value.is_finite() and 0 <= value <= maximum else None


def main():
    reviews = json.loads(Path(__file__).with_name("nin_portion_review.json").read_text("utf8"))
    portion_codes = set(Path(__file__).with_name("type2_portion_codes.txt").read_text("utf8").splitlines())
    with Path(__file__).with_name("nin_gi_references.json").open(encoding="utf-8") as file:
        references = {code: {key: value for key, value in evidence.items() if key != "codes"}
                      for evidence in json.load(file) for code in evidence["codes"]}
    with Path(__file__).with_name("nin_allergen_evidence.json").open(encoding="utf-8") as file:
        allergen_review = json.load(file)
    source_title_tags = defaultdict(list)
    for tag, codes in allergen_review["sourceTitle"].items():
        for code in codes:
            source_title_tags[code].append(tag)
    image_registry = (ROOT / "frontend/src/data/ninImages.ts").read_text(encoding="utf-8")
    catalog_images = {
        f"{area}-{index}": (f"{prefix}_{area}_{index}", url)
        for prefix, area, index, url in re.findall(
            r'"(NIN_(?:BULK|REAL))_([A-Z]+)_(\d+)"\s*:\s*\{\s*"originalApiImageUrl":\s*"([^"]+)"',
            image_registry,
        )
    }
    nutrient_rows = defaultdict(lambda: defaultdict(set))
    for nutrient in read_csv("nutrients_long.csv"):
        if nutrient["dish_code"] not in catalog_images or not nutrient["value"]:
            continue
        nutrient_rows[nutrient["dish_code"]][nutrient["nutrient_key"], nutrient["unit"]].add(nutrient["value"])

    dishes = []
    for row in read_csv("dishes_core.csv"):
        code = row["dish_code"]
        if code not in catalog_images:
            continue
        if int(row["dish_components_count"]) != 0:
            raise ValueError(f"{code} requires review before conversion")

        def nutrient(*keys, unit="g", maximum=100):
            values = {Decimal(value) for key in keys for value in nutrient_rows[code][key, unit]}
            return number(str(next(iter(values))), maximum) if len(values) == 1 else None

        name = row["name_vi"].strip()
        normalized = normalize(name)
        role = classify(normalized, normalize(row["category_vi"]))
        # Source images show the values belong to the pictured serving or shared plate.
        # The legacy CSV's uniform "100 g" label cannot establish edible mass.
        energy = number(row["energy_kcal"], 99999)
        protein = number(row["protein_g"], 999)
        fat = number(row["fat_g"], 999) if row["fat_g"] else nutrient("lipid", maximum=999)
        carb = number(row["carbohydrate_g"], 999) if row["carbohydrate_g"] else nutrient("carbglucid", maximum=999)
        app_code, image_url = catalog_images[code]
        review = reviews.get(app_code)
        if review:
            macros = dict(energyKcal=energy, proteinG=protein, fatG=fat, carbohydrateG=carb)
            if any(macros[k] != v for k, v in review['old'].items()):
                raise ValueError(f"Recheck {app_code} against the updated NIN source")
            macros.update(review['values'])
            energy, protein, fat, carb = macros.values()
        if app_code == "NIN_BULK_HAN_122029":
            role = "MAIN_STARCH"
        if app_code == "NIN_BULK_VPF_000047":
            role = "PROTEIN_DISH"
        complete = None not in (energy, protein, fat, carb) and energy > 0
        consistent = complete and abs(4 * protein + 9 * fat + 4 * carb - energy) <= max(60, 0.25 * energy)
        raw_animal_dish = re.match(r"^(ca .* song|thit .* song|tiet canh|de tai chanh|goi ca)\b", normalized)
        if not consistent or raw_animal_dish:
            role = None
        # Preserve source values. Treat different units and ambiguous aliases as missing.
        reference = references.get(app_code) or reviewed_reference(app_code)
        # Side dishes low in Carbs contribute their recorded amount to each meal.
        # They have no assigned GI or GL and cannot replace the documented starch/fruit.
        type2_candidate = (
            app_code in portion_codes or
            (role in {"MAIN_STARCH", "SNACK"} and reference is not None)
            or (role in {"PROTEIN_DISH", "VEGGIE_DISH", "SOUP"} and carb <= 10)
        )
        dishes.append({
            "code": app_code,
            "imageUrl": image_url,
            "sourceRecordId": row["source_record_id"],
            "nameVi": name,
            "role": role,
            "energyKcal": energy,
            "proteinG": protein,
            "fatG": fat,
            "carbohydrateG": carb,
            "fiberG": nutrient("xo", "chat-xo"),
            "sodiumMg": number(row["sodium_mg"], 99999),
            "cholesterolMg": nutrient("cholesterol", unit="mg", maximum=99999),
            "priority": 110 if normalize(row["category_vi"]) == "cac loai trai cay" else 100,
            "type2ReferenceEligible": type2_candidate,
            "giReference": reference,
            **({"portionReview": review} if review else {}),
            "allergenTitleTags": source_title_tags.get(app_code, []),
            "allergenImageNotes": allergen_review["sourceIngredientImage"].get(app_code, {}),
        })
        if type2_candidate:
            extra = nin_supplement(dishes[-1])
            if extra:
                dishes[-1]["supplement"] = extra
    if len({dish["code"] for dish in dishes}) != len(dishes) or len(dishes) != len(catalog_images):
        raise ValueError("The source export and catalog IDs do not match")
    if references.keys() - {dish["code"] for dish in dishes}:
        raise ValueError("A GI reference points to a missing catalog row")
    reviewed = source_title_tags.keys() | allergen_review["sourceIngredientImage"].keys()
    if reviewed - {dish["code"] for dish in dishes if dish["type2ReferenceEligible"]}:
        raise ValueError("An allergen review points outside the type 2 candidate pool")
    dishes.sort(key=lambda dish: dish["code"])
    lines = [json.dumps(dish, ensure_ascii=False, separators=(",", ":")) for dish in dishes]
    OUTPUT.write_text("[\n" + ",\n".join(lines) + "\n]\n", encoding="utf-8", newline="\n")
    print(f"{len(dishes)} source dishes. Planning roles: {dict(Counter(d['role'] for d in dishes))}")
    print(f"{sum(d['type2ReferenceEligible'] for d in dishes)} type 2 reference candidates; "
          f"{sum(bool(d['giReference']) for d in dishes)} GI references")
    print(f"{len(reviewed)} candidates with evidence of at least one listed allergen")


if __name__ == "__main__":
    main()
