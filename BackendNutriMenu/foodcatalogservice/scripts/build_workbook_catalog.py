"""Rebuild the startup JSON from the two NutriMenu workbooks. Requires openpyxl."""
import json
import re
from collections import Counter, defaultdict
from pathlib import Path

from openpyxl import load_workbook

SERVICE = Path(__file__).resolve().parents[1]
BOOKS = SERVICE.parents[1] / "Nguyên liệu"
OUT = SERVICE / "src/main/resources/catalog"


def read_sheet(book, name):
    sheet = book[name]
    values = sheet.iter_rows(min_row=7, min_col=2, values_only=True)
    keys = next(values)
    if not all(keys) or len(keys) != len(set(keys)):
        raise ValueError(f"Invalid column names in {name}")
    return [dict(zip(keys, row)) for row in values if any(v is not None for v in row)]


def index(rows, key):
    result = {r[key]: r for r in rows}
    if None in result or len(result) != len(rows):
        raise ValueError(f"Duplicate or missing {key}")
    return result


def fields(row, *skip):
    names = {"source_carbg": "sourceCarbG", "available_carbg": "availableCarbG",
             "calories_per_100g": "caloriesPer100g"}
    return {names.get(k, re.sub(r"_([a-z0-9])", lambda m: m[1].upper(), k)): v
            for k, v in row.items() if k not in skip and not k.endswith("_scaled_x10")}


def group(book, table, ids, position=None):
    groups = defaultdict(list)
    for row in read_sheet(book, table):
        if row["dish_id"] not in ids:
            raise ValueError(f"Unknown dish in {table}: {row}")
        groups[row["dish_id"]].append(row)
    if position:
        for key, rows in groups.items():
            rows.sort(key=lambda row: row[position])
            if [row[position] for row in rows] != list(range(len(rows))):
                raise ValueError(f"Invalid {position} for dish {key}")
    return groups


def build(ingredients_book, dishes_book):
    ingredients = {}
    for key, row in index(read_sheet(ingredients_book, "ingredients"), "id").items():
        food = fields(row, "id", "name_normalized", "allergenTags")
        food["allergenTags"] = [v.strip() for v in (row["allergenTags"] or "").split(",") if v.strip()]
        ingredients[key] = food
    codes = index(list(ingredients.values()), "vfcCode")
    dishes = index(read_sheet(dishes_book, "dishes"), "id")
    index(list(dishes.values()), "code")
    lines = group(dishes_book, "dish_ingredients", dishes, "recipe_position")
    steps = group(dishes_book, "dish_preparation_steps", dishes, "step_index")
    meals = group(dishes_book, "dish_meal_slots", dishes)
    tags = group(dishes_book, "dish_medical_tags", dishes)
    photos = json.loads((OUT / "dish-photos.json").read_text(encoding="utf8"))
    recipes, guides = [], {}
    for key, row in dishes.items():
        code = row["code"]
        if (row["catalog_use"] not in ("lookup", "estimate") or row["created_by_user_id"] is not None
                or row["nutrition_basis"] != "INGREDIENT_SUM_PER_SERVING"
                or json.loads(row["nutrition_quality_json"])["type2ReferenceEligible"] is not False):
            raise ValueError(f"Expected a public recipe with estimated nutrition: {code}")
        dish = fields(row, "id", "name_normalized", "updated_at")
        if not dish.get("imageUrl") and photos.get(code, {}).get("nameVi") == dish["nameVi"]:
            dish["imageUrl"] = f"/api/food-images/{code}.webp"
        # Make these recipes available for planning without claiming published GI evidence.
        dish["catalogUse"] = "estimate"
        dish["mealSlots"] = [m["meal_slot"] for m in meals[key]]
        dish["medicalTags"] = [t["medical_tag"] for t in tags[key]]
        instructions = [s["instruction"] for s in steps[key]]
        if not dish["mealSlots"] or not instructions or not all(instructions):
            raise ValueError(f"Missing meal or instruction: {code}")
        for field in ("mealSlots", "medicalTags"):
            if len(set(dish[field])) != len(dish[field]):
                raise ValueError(f"Duplicate {field}: {code}")
        guides[code] = {"ingredients": {"basis": "team"}, "steps": instructions}
        items = []
        for line in lines[key]:
            food = ingredients[line["ingredient_id"]]
            if line["raw_weight_g"] <= 0 or not line["source_amount_text"].startswith(food["nameVi"] + " ("):
                raise ValueError(f"Invalid amount or ingredient for {code}: {line}")
            if set(food["allergenTags"]).difference(dish["medicalTags"]):
                raise ValueError(f"Missing ingredient allergen: {code}, {food['nameVi']}")
            item = fields(line, "id", "dish_id", "ingredient_id", "is_main_ingredient")
            items.append(dict(ingredientCode=food["vfcCode"], **item, mainIngredient=line["is_main_ingredient"]))
        index(items, "ingredientCode")
        if sum(item["mainIngredient"] for item in items) != 1:
            raise ValueError(f"Expected one main ingredient: {code}")
        dish["recipeItems"] = items
        recipes.append(dish)

    if not recipes or not ingredients:
        raise ValueError("Empty catalog")
    # Yield rules belong to the personal recipe calculator, outside the workbooks.
    previous = json.loads((OUT / "food-catalog-vi-qa.json").read_text(encoding="utf8"))
    factors = previous["yieldRetentionFactors"]
    for factor in factors:
        if factor["ingredientCode"] and factor["ingredientCode"] not in codes:
            raise ValueError(f"Unknown yield ingredient: {factor}")
    sources = [dict(key=name + ".xlsx", description=book[name]["B5"].value, url=None)
               for name, book in (("ingredients", ingredients_book), ("dishes", dishes_book))]
    sources.extend(x for x in previous["metadata"]["sources"] if x["key"] == "YIELD")
    seed = dict(metadata=dict(datasetId="nutrimenu-excel-v3", schemaVersion=2, sources=sources),
                ingredients=list(ingredients.values()), yieldRetentionFactors=factors,
                dishes=recipes, userFoodPreferences=[])
    print(len(ingredients), "ingredients,", len(recipes), "dishes,", sum(map(len, lines.values())), "links")
    print(Counter(d["dishRole"] for d in recipes))
    return {"food-catalog-vi-qa.json": seed, "cooking-guides.json": guides,
            "approved-dishes.json": dict(type2=[], lookup=[], estimate=list(guides))}


if __name__ == "__main__":
    from contextlib import closing
    with closing(load_workbook(BOOKS / "ingredients.xlsx", data_only=True, read_only=True)) as ingredients, \
            closing(load_workbook(BOOKS / "dishes.xlsx", data_only=True, read_only=True)) as dishes:
        catalog = build(ingredients, dishes)
    outputs = {name: json.dumps(data, ensure_ascii=False, allow_nan=False, indent=2) + "\n"
               for name, data in catalog.items()}
    for name, text in outputs.items():
        (OUT / name).write_text(text, encoding="utf8", newline="\n")
