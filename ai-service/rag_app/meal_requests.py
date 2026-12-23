"""Describe and verify changes that can be checked against a saved meal."""

import re
import unicodedata
from dataclasses import dataclass
from decimal import Decimal

from rag_app.retrieval import fold

NUTRIENTS = {
    "energy_kcal": ("Năng lượng", "kcal", r"calo|kcal|calorie[s]?|nang luong"),
    "carbohydrate_g": ("Carbs", "g", r"carb[s]?|carbohydrate[s]?|glucid|tinh bot"),
    "protein_g": ("Chất đạm", "g", r"protein|dam"),
    "fat_g": ("Chất béo", "g", r"lipid|chat beo|(?<=it )beo|(?<=nhieu )beo|fat"),
    "fiber_g": ("Chất xơ", "g", r"chat xo|fiber"),
    "sodium_mg": ("Natri", "mg", r"natri|sodium"),
}
UNAVAILABLE = {
    "đường tổng": r"duong", "muối": r"muoi", "cholesterol": r"cholesterol",
    "kali": r"kali", "canxi": r"canxi", "GI/GL": r"gi|gl|chi so duong huyet",
}
MEAL_NAMES = {
    "sang": "BREAKFAST", "trua": "LUNCH", "toi": "DINNER", "phu": "SNACK",
    "phu sang": "MORNING_SNACK", "phu chieu": "AFTERNOON_SNACK", "phu toi": "EVENING_SNACK",
    "xe": "AFTERNOON_SNACK",
}
MEAL_NAME = r"(?:sang|trua|toi|phu(?: (?:sang|chieu|toi))?|xe)"
MEAL_QUALIFIER = rf"(?:bua|mon|buoi) {MEAL_NAME}"
AMOUNT_PATTERN = r"\b(?:con|xuong|len|o muc|thanh)\s*(\d+(?:[.,]\d+)?)\s*(mg|g|gam|gram|ml|suat|phan)\b"
RELATIVE_AMOUNT_PATTERN = r"\b(giam|bot|tang)(?: them| di)?\s*(\d+(?:[.,]\d+)?)\s*%"
PORTION_PATTERN = r"\b(?:khau phan|luong (?:an|com)|giam (?:luong|phan)|tang (?:luong|phan)|bot luong|them luong|nua suat|nua phan|an (?:it|nhieu) hon)\b"
DIRECTION_PATTERNS = {
    -1: r"(?:it|thap|giam|bot|nho|giam bot|cat bot|ha)",
    1: r"(?:nhieu|cao|tang|them|lon|bo sung)",
}


def nutrient_fields(text):
    return [field for field, (_, _, pattern) in NUTRIENTS.items() if re.search(rf"\b(?:{pattern})\b", text)]


def missing_nutrients(message):
    text = re.sub(
        r"\b(?:dinh duong|duong huyet|duong mau|tieu duong|dai thao duong|(?:chat )?bot duong|duong ruot)\b",
        " ", fold(message),
    )
    # "gì" (what) and GI collapse to the same string without accents.
    text = re.sub(r"(?<!\w)gi(?!\w)", "gi" if re.search(r"\bGI\b|\bgi cua\b", message) else "", text)
    if re.search(r"\bchi so duong huyet\b", fold(message)):
        text += " gl"
    return [label for label, pattern in UNAVAILABLE.items() if re.search(rf"\b(?:{pattern})\b", text)]


def decimal(text):
    return Decimal(str(text).replace(",", "."))


def plain_name(item):
    return fold(item.name.split("(")[0].strip())


def ingredient_term(value):
    """Keep accents, but remove conversational suffixes and meat prefixes."""
    value = re.split(r"\s+(?:cho|giúp|giup|nhé|nhe|nha|thôi|thoi|thay|đổi|doi)\b|[,;.!?]", value, maxsplit=1, flags=re.I)[0]
    value = re.sub(r"^(?:món|mon)\s+", "", value.strip(), flags=re.I)
    if fold(value).startswith('thit ') and fold(value).split(' ', 1)[1] in {'ga', 'vit', 'bo', 'lon', 'heo'}:
        value = value.split(' ', 1)[1]
    return value.strip()


def replacement_preference(message):
    message = re.sub(r"^(?:không|khong),\s*", "", message, flags=re.I)
    match = re.fullmatch(
        r"(?:(?:tôi|minh|mình|toi|em)\s+)?(?:muốn ăn|muon an|muốn đổi sang|muon doi sang|đổi sang|doi sang|chọn|chon|muốn|muon)\s+(.+?)[.!?\s]*",
        message.strip(), re.I,
    )
    return ingredient_term(match[1]) if match else None


def disliked_ingredient(message):
    dislike = re.search(r"(?:không\s+(?:(?:muốn|thích)\s+)?(?:ăn|dùng)|không\s+thích|khong\s+(?:(?:muon|thich)\s+)?(?:an|dung)|khong\s+thich)\s+(.+)", message, re.I)
    if dislike:
        return ingredient_term(re.split(r"\s+(?:vào|buổi|bữa|hôm|nữa|trong|vao|buoi|bua|hom|nua|trong)\b", dislike[1], maxsplit=1, flags=re.I)[0])
    return None


def meal_dish_preference(message):
    """Return the ingredient and meal of an affirmative request, in either word order."""
    message = " ".join(unicodedata.normalize("NFC", message).split())
    text = fold(message)
    meal = rf"(?:(?:bua|buoi) (?P<slot>{MEAL_NAME})(?: nay)?|(?P<today>sang|trua|toi) nay)"
    want = (r"(?:(?:(?:toi|minh|em) )?(?:muon|thich|them) (?:an|dung)(?: lai)?(?: mon)?"
            r"|(?:goi y|de xuat)(?: (?:cho|giup) (?:toi|minh|em))? (?:vai )?mon) ")
    dish = r"(?P<dish>[\w -]{1,80}?)"
    end = r"(?: (?:nhe|nha|a))?[.!?]*"
    match = (re.fullmatch(want + dish + r" (?:(?:cho|vao|trong|o) )?" + meal + end, text)
             or re.fullmatch(r"(?:(?:cho|vao|trong) )?" + meal + r",? " + want + dish + end, text))
    if not match or re.search(r"\b(?:khong|nen|duoc|doi|thay|bua|bao nhieu|di ung|tranh|cach nau|de nau|nau nhanh|it dau|nao|gi)\b", match['dish']):
        return None
    start, stop = match.span("dish")
    name = re.sub(r"^(?:(?:món|mon) )?(?:(?:làm|lam|nấu|nau) )?(?:từ|tu) ", "", message[start:stop], flags=re.I)
    term = ingredient_term(name)
    # Unaccented meat names still identify a specific ingredient (bò vs. bơ).
    meats = {"thit " + fold(meat): meat for meat in ("bò", "gà", "vịt", "lợn", "heo")}
    term = meats.get(fold(name), term)
    slot = match["slot"] or match["today"]
    return (term, MEAL_NAMES[slot]) if term else None


def dish_search_terms(message):
    """Search hints only. Dish IDs and nutrition come from the live app catalog."""
    message = re.sub(r"\s+", " ", unicodedata.normalize('NFC', message)).strip()
    if re.search(r"\b(?:tu lanh co|nha (?:con|co)|cho ca nha|lam chung|nau chung|trong \d+ phut)\b", fold(message)):
        return []
    match = re.search(
        r"(?:món|mon)\s+(?:(?:ăn|an)\s+)?(?:nào|nao|gì|gi)\s+(?:(?:được|duoc)\s+)?(?:làm từ|lam tu|nấu từ|nau tu|chế biến từ|che bien tu|từ|tu|có|co)\s+(.+)",
        message, re.I,
    )
    if not match:
        match = re.search(
            r"(?:gợi ý|goi y|đề xuất|de xuat|tìm|tim|liệt kê|liet ke)\s+"
            r"(?:(?:cho|giúp|giup)\s+(?:tôi|toi|mình|minh|em)\s+)?"
            r"(?:(?:vài|vai|các|cac|những|nhung)\s+)?(?:món|mon)\s+(?:(?:ăn|an)\s+)?(.+)",
            message, re.I,
        )
    if not match:
        match = re.search(r"^(.+?)\s+(?:làm|lam|nấu|nau)\s+(?:được\s+)?(?:món|mon)\s+(?:gì|gi|nào|nao)", message, re.I)
    value = match[1] if match else replacement_preference(message)
    if value:
        # Recommendation wording can capture "làm từ thịt gà" instead of
        # just the ingredient. Remove the connector before normalizing meat.
        value = re.sub(r"^(?:(?:được|duoc)\s+)?(?:làm từ|lam tu|nấu từ|nau tu|làm bằng|lam bang|chế biến từ|che bien tu|có nguyên liệu|co nguyen lieu|sử dụng|su dung|từ|tu|có|co)\s+", "", value, flags=re.I)
    term = ingredient_term(value) if value else None
    if term:
        term = ingredient_term(re.sub(r"\s+(?:không|khong|được không|duoc khong|trong hệ thống|trong he thong)\s*$", "", term, flags=re.I).strip())
        # A nutrient comparison or dietary goal is not a catalog ingredient.
        # Keep Vietnamese "gì" distinct from the abbreviation GI.
        if (re.search(r"\bGI\b", term) or re.search(
                r"\b(?:gl|chi so duong huyet|tai luong duong huyet|chat xo|giam can|tang can)\b",
                fold(term))):
            return []
    return [term] if term and len(term) <= 80 else []


def catalog_discovery_terms(message):
    """Only plain dish discovery skips generative advice, never health questions."""
    text = fold(message)
    if meal_dish_preference(message):
        return []
    # Only a plain, explicit request for today or to eat a dish again.
    # Leave questions, restrictions and changes to a specific meal to their own routes.
    original = " ".join(unicodedata.normalize("NFC", message).split())
    requested = re.fullmatch(
        r"(?:(?P<today>hom nay),? )?(?:toi |minh |em )?muon an (?:(?P<again>lai) )?(?:mon )?"
        r"(?P<dish>[a-z][a-z ]{1,63}?)(?: (?P<suffix>hom nay))?(?: (?:nhe|nha|a))?[.!]*",
        fold(original),
    )
    if (requested and (requested["today"] or requested["again"] or requested["suffix"])
            and requested["dish"] not in {"do", "nay", "lai", "mon", "hom nay"}
            and not re.search(
                r"\b(?:khong|di ung|kieng|benh|thuoc|nen|duoc|co the|suc khoe|an toan|duong huyet|"
                r"thuc don|bua|sang|trua|toi nay|hom qua|(?<!pho )mai|thay|doi|kcal|calo|gi|nao|nay|"
                r"va|hoac|bao nhieu|phu hop|cach nau|cong thuc|tang|giam|carbs?|tranh)\b", requested["dish"])):
        return [original[slice(*requested.span("dish"))]]
    from rag_app.routing import culinary_request
    if culinary_request(message) and not re.search(
        r"\b(?:thu vien|danh muc|trong he thong|tim mon|liet ke|mon (?:an )?(?:nao|gi) (?:duoc )?(?:nau|lam|che bien) tu)\b", text
    ):
        return []
    # A saved-plan reference has a different scope from exploring the catalog.
    # Bare replacement preferences are resolved by the pending meal editor.
    if re.search(r"\b(?:thuc don|ke hoach|mon nay|mon do|phan nay|phan do|dang xem|dang chon|trong bua|cua bua)\b", text):
        return []
    if not re.search(r"\bmon (?:nao|gi)\b|\b(?:goi y|de xuat|tim|liet ke)\b.*\bmon\b", text):
        return []
    if re.search(r"\b(?:di ung|benh|nen|an toan|phu hop|vi sao|tai sao|cach|cong thuc|bao nhieu|kcal|calo|carbs?|duong huyet|duoc khong|it|giam|tang)\b|\bkhong\s+\w", text):
        return []
    terms = dish_search_terms(message)
    if any(re.search(r"\b(?:bua|nhanh|de nau|don gian|ngon|re tien|mang|an sang|an trua|an toi|nao|gi)\b", fold(term)) for term in terms):
        return []
    return terms


@dataclass(frozen=True)
class SwapReference:
    source: str
    replacement: str
    ambiguous_connector: bool


def swap_reference(message):
    """Separate the old dish from the replacement, retaining accented intent.

    'sáng' in the connector position is ambiguous, not a breakfast selection.
    A caller must ask for confirmation instead of silently correcting it.
    """
    match = re.search(
        r"\b(?:đổi|doi|thay)\s+(?P<source>.+)\s+"
        r"(?P<link>sang|sáng|bằng|bang|thành|thanh|qua)\s+(?P<replacement>[^,;.!?]+)",
        unicodedata.normalize('NFC', message), re.I,
    )
    if not match:
        return None
    # A meal qualifier such as 'bữa sáng giúp mình' has no replacement
    # connector. Only consider 'sáng' a possible typo after an actual dish.
    if fold(match['source']).split()[-1] in {'bua', 'buoi', 'mon', 'phu'} and fold(match['link']) == 'sang':
        return None
    source = re.sub(MEAL_QUALIFIER, ' ', fold(match['source']))
    source = re.sub(r'\b(?:sang|trua|toi) (?:nay|mai)\b', ' ', source)
    source = re.sub(r'^(?:(?:giup|cho|minh|toi|em|mon|mot|phan|khau phan)\s+)+', '', source.strip())
    source = re.sub(r'\b(?:o|vao|cho|cua|trong)\s*$', '', source).strip()
    source = re.sub(r'\s+', ' ', source)
    replacement = re.split(r'\s+(?:cho|giúp|giup|với điều kiện|voi dieu kien)\b', match['replacement'], maxsplit=1, flags=re.I)[0]
    replacement = re.sub(r'^(?:món|mon|loại|loai)\s+', '', replacement, flags=re.I)
    replacement = re.sub(r'\s+(?:được không|duoc khong|nhé|nhe|nha|đi|di|với|voi|thôi|thoi)\s*$', '', replacement, flags=re.I).strip()
    if re.match(r"^\d", replacement) and re.search(r"\b(?:suat|phan)\b", fold(message)):
        return None
    return SwapReference(source, replacement, match['link'].casefold() == 'sáng')


@dataclass(frozen=True)
class MealChange:
    dish: str | None
    nutrient_directions: tuple[tuple[str, int], ...]
    whole_day: bool
    keep_recipe: bool
    amount_direction: int
    amount: tuple[Decimal, str] | None
    relative_amount: Decimal | None
    unknown: tuple[str, ...]
    numeric_nutrient: bool
    exclusion: bool

    def matches(self, original, replacement, before, after):
        if self.unknown or self.numeric_nutrient or self.exclusion:
            return False
        if self.dish and self.dish not in {plain_name(replacement), fold(replacement.name), fold(replacement.recipe_id)}:
            return False
        if self.keep_recipe and (original.recipe_id, original.recipe_version, original.unit) != (replacement.recipe_id, replacement.recipe_version, replacement.unit):
            return False
        if self.amount_direction and (original.unit != replacement.unit or self.amount_direction * (decimal(replacement.amount) - decimal(original.amount)) <= 0):
            return False
        if self.amount and (decimal(replacement.amount), replacement.unit) != self.amount:
            return False
        if self.relative_amount is not None and (original.unit != replacement.unit or decimal(replacement.amount) != decimal(original.amount) * self.relative_amount):
            return False
        a, b = (before.totals, after.totals) if self.whole_day else (original.nutrients, replacement.nutrients)
        for field, direction in self.nutrient_directions:
            old, new = getattr(a, field), getattr(b, field)
            if old is None or new is None or direction * (decimal(new) - decimal(old)) <= 0:
                return False
        return True

    def requested_amount(self, item):
        if self.amount and self.amount[1] == item.unit:
            return self.amount[0]
        if self.relative_amount is not None:
            return decimal(item.amount) * self.relative_amount
        return None


def parse_meal_change(message, *, source_names=()):
    text = fold(message)
    # Only remove complete names found in the current plan. A separate
    # preparation constraint ("không chiên") still needs to be checked.
    for name in sorted(set(source_names), key=len, reverse=True):
        if name:
            text = re.sub(r"(?<!\w)" + re.escape(name) + r"(?!\w)", " mon nay ", text)
    text = re.sub(r"(\d)\s*phan tram\b", r"\1%", text)
    text = re.sub(r"\b(giam|tang|bot) (?:khau phan )?(?:mon|phan) (?:nay|do|dang chon) (?=\d+(?:[.,]\d+)?\s*%)", r"\1 ", text)
    cleaned = re.sub(MEAL_QUALIFIER, "", text)
    named = re.search(r"\b(?:doi|thay)\b.*?\b(?:bang|thanh|sang|qua)\s+([^,;.!?]+)", cleaned)
    dish = None
    if named:
        name = re.split(r"\s+\b(?:cho|minh nhe|giup|voi dieu kien|nhung|va|de)\b", named[1], maxsplit=1)[0]
        name = re.sub(r"\s+\b(?:duoc khong|nhe|nha|di|voi|thoi)\s*$", "", name).strip()
        if re.fullmatch(r"(?:mon|mon an|lua chon|phuong an)\s*(?:khac|moi)?", name):
            name = ""
        qualifier = re.sub(r"^(?:mon an|mon|lua chon|phuong an)\s+", "", name)
        if qualifier and not re.match(r"(?:mot |[0-9]|it |nhieu |cao |thap |loai khac|phan khac|tinh bot khac|dam khac|rau khac)", qualifier):
            dish = name
    direction_text = re.sub(r"\bbao nhieu\b", "", text)
    nutrient_directions = []
    for field, (_, _, metric) in NUTRIENTS.items():
        for direction, action in DIRECTION_PATTERNS.items():
            if re.search(rf"\b{action}\s+(?:hon\s+)?(?:(?:{metric})\b)|\b(?:{metric})\s+{action}(?:\s+hon)?\b", direction_text):
                nutrient_directions.append((field, direction))
    amount_match = re.search(AMOUNT_PATTERN, text)
    amount = None
    if amount_match and amount_match[2] != "mg" and not re.search(rf"\b(?:{'|'.join(value[2] for value in NUTRIENTS.values())})\b", text[:amount_match.start()].split(",")[-1].split(" và ")[-1][-24:]):
        unit = {"gam": "g", "gram": "g", "suat": "serving", "phan": "serving"}.get(amount_match[2], amount_match[2])
        amount = (decimal(amount_match[1]), unit)
    relative = re.search(RELATIVE_AMOUNT_PATTERN, text)
    relative_amount = None
    if re.search(r"\b(?:nua suat|nua phan|mot nua)\b", cleaned) and not re.search(r"\b(?:calo|kcal|carbs?|dam|beo)\s+(?:di\s+)?(?:mot\s+)?nua\b", cleaned):
        amount = (Decimal("0.5"), "serving") if "mot nua" not in cleaned else amount
        relative_amount = Decimal("0.5") if "mot nua" in cleaned else None
    elif relative and (re.search(PORTION_PATTERN, text) or not nutrient_fields(text)):
        delta = decimal(relative[2]) / 100
        relative_amount = 1 + delta if relative[1] == "tang" else 1 - delta
    portion = bool(amount or relative_amount is not None or re.search(PORTION_PATTERN, text)
                   or nutrient_directions and re.search(r"\bgiu (?:nguyen )?mon\b", text))
    amount_direction = -1 if portion and re.search(r"\b(?:giam|bot|nho hon|it hon|xuong)\b", text) else 1 if portion and re.search(r"\b(?:tang|them|lon hon|nhieu hon|len)\b", text) else 0
    whole_day = bool(re.search(r"\b(?:ca ngay|toan ngay|tong (?:calo|kcal|nang luong)?\s*(?:hom nay|trong ngay))\b", text))
    unknown = tuple(missing_nutrients(message))
    # Amounts of nutrients and arbitrary ingredient constraints are not quantities
    # of a serving. Suppress suggestions that would only partially obey them.
    numeric_nutrient = bool(re.search(r"\d+(?:[.,]\d+)?\s*(?:kcal|calo)\b", text) or nutrient_fields(text) and (amount_match and not amount or relative and relative_amount is None))
    constraint_text = text
    reference = swap_reference(message)
    if reference:
        constraint_text = constraint_text.replace(reference.source, '')
    if dish:
        constraint_text = constraint_text.replace(dish, '')
    exclusion = bool(re.search(
        r"\b(?:khong (?:an|co|dung|chua|lay|cay|dau|them)|tranh|loai bo|bo nguyen lieu|"
        r"it dau|giam dau|chay|re hon|de nau|mang (?:di|theo)|luoc|chien|nuong)\b", constraint_text
    ))
    keep_recipe = portion and not dish and not re.search(r"\b(?:doi|thay)\s+(?:mon|bua)\b.*\b(?:khac|moi)\b", text)
    return MealChange(dish, tuple(nutrient_directions), whole_day, keep_recipe, amount_direction, amount,
                      relative_amount, unknown, numeric_nutrient, exclusion)
