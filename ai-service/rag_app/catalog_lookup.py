"""Read the same authenticated, currently visible dish catalog as the web."""

import re
import unicodedata
from dataclasses import asdict, dataclass
from decimal import ROUND_HALF_UP, Decimal

import httpx
from pydantic import BaseModel, Field, ValidationError

from rag_app.retrieval import fold

FIELDS = {
    "energyKcal": (r"calo|kcal|nang luong", "năng lượng", "kcal"),
    "totalCarbG": (r"carbs? tong|tong carbs?|carbohydrate tong|tong carbohydrate", "Carbs tổng", "g"),
    "netCarbG": (r"carbs?|carbohydrate|glucid|chat bot duong|carbs? thuan", "Carbs thuần", "g"),
    "proteinG": (r"protein|chat dam|dam", "chất đạm", "g"),
    "fatG": (r"chat beo|lipid|beo", "chất béo", "g"),
    "fiberG": (r"chat xo|fiber", "chất xơ", "g"),
    "sodiumMg": (r"natri|sodium", "natri", "mg"),
    "cholesterolMg": (r"cholesterol", "cholesterol", "mg"),
    "estimatedGi": (r"gi|chi so duong huyet", "GI", ""),
    "glycemicLoad": (r"gl|tai luong duong huyet", "GL", ""),
}
SCOPE = re.compile(
    r"\b(?:(?:trong|tu|theo) (?:danh muc|thu vien)(?: mon an)?"
    r"(?: cua)?(?: nutri\s*guide| he thong| tren web)?"
    r"|(?:tren|trong|cua|theo|o) (?:web(?:site)?(?: nutri\s*guide)?|ung dung(?: nutri\s*guide)?|app(?: nutri\s*guide)?|nutri\s*guide|he thong(?: nutri\s*guide)?))\b"
)
AMOUNT = re.compile(r"\b(\d+(?:[.,]\d+)?|mot|hai|ba|nua)\s*"
                    r"(kg|gram|gam|g|ml|suat|khau phan|phan|to|bat|dia|chen|coc|qua|mieng|cai)\b")
GENERAL_NUTRITION = r"\b(?:dinh duong|thanh phan dinh duong|cac chat)\b"
ADVICE = r"\b(?:nen an|co nen|phu hop|an toan|di ung|kieng|an duoc khong|co duoc an|an bao nhieu|giam can|tang can)\b"
QUANTITY_QUESTION = re.compile(r"\b(?:bao nhieu|may)\b")
FIELD_TERM = r"\b(?:" + "|".join(pattern for pattern, _, _ in FIELDS.values()) + r")\b"
FIELD_LIST = rf"{FIELD_TERM}(?:(?:\s*[,/]\s*|\s+(?:va|voi|hay)\s+){FIELD_TERM})*"
LEADING_FIELDS = re.compile(rf"^(?P<fields>{FIELD_LIST})")
TRAILING_FIELDS = re.compile(rf"(?P<fields>{FIELD_LIST})(?:\s+(?:la|khong))?$")
EXPLICIT_TRAILING_FIELDS = re.compile(rf"\b(?:co|chua|la)\s+(?P<fields>{FIELD_LIST})(?:\s+(?:la|khong))?$")
GENERAL_FIELDS = r"\b(?:(?:nhung|cac)\s+)?(?:chat\s+)?(?:(?:gia tri|thanh phan)\s+)?dinh duong\b|\b(?:nhung|cac) chat\b"
GENERAL_TRAILING = re.compile(rf"(?:{GENERAL_FIELDS})(?:\s+(?:gi|nao|the nao))?$")
GENERAL_LEADING = re.compile(rf"^(?:{GENERAL_FIELDS})")


@dataclass
class CatalogQuestion:
    keyword: str
    fields: list[str]
    amount: str = "1"
    unit: str = "suat"
    selected_id: int | None = None


def _fields(text, original):
    found = []
    for key, (pattern, _, _) in FIELDS.items():
        if key == "estimatedGi" and not (re.search(r"\bGI\b", original) or "chi so duong huyet" in text):
            continue
        if re.search(r"\b(?:" + pattern + r")\b", text):
            found.append(key)
            if key == "totalCarbG":
                text = re.sub(r"\b(?:" + pattern + r")\b", "", text)
    return found


def _amount(text):
    match = AMOUNT.search(text)
    if not match:
        return "1", "suat"
    value, unit = match.groups()
    return {"mot": "1", "hai": "2", "ba": "3", "nua": "0.5"}.get(value, value.replace(",", ".")), unit


def _strip_spans(text, pattern):
    """Remove Vietnamese text via spans in its accent-folded representation."""
    for match in reversed(list(pattern.finditer(fold(text)))):
        text = text[:match.start()] + " " + text[match.end():]
    return text


def _name_key(text):
    return " ".join(unicodedata.normalize("NFC", text).casefold().split())


def _without_scope_amount(text):
    return " ".join(_strip_spans(_strip_spans(text, SCOPE), AMOUNT).strip(" ,.!?:").split())


def _without_question_verb(text):
    # Folding accents conflates the ingredients "cà chua", "hành lá" with
    # question verbs "chứa", "là". Only remove an unaccented ambiguous verb
    # when it follows the explicit catalog marker rather than a dish name.
    text = text.rstrip()
    verb = re.search(r"\s+(?:có|co|chứa|chua|là|la)$", text, re.I)
    if not verb:
        return text
    before = text[:verb.start()]
    if verb.group().strip().casefold() in {"chua", "la"}:
        scopes = list(SCOPE.finditer(fold(before)))
        if not scopes or before[scopes[-1].end():].strip():
            return text
    return before


def _catalog_name(text):
    name = _without_scope_amount(text)
    prefix = re.match(r"^(?:(?:cho (?:toi|minh) biet|tra cuu|xem|tinh|hoi|trong|cua|mon(?: an)?)\s+)+", fold(name))
    if prefix:
        name = name[prefix.end():]
    return name.strip(" ,.!?:")


def _matched_fields(text, match):
    phrase = text[match.start("fields"):match.end("fields")]
    return _fields(fold(phrase), phrase)


def _catalog_parts(text):
    # Extract nutrient clauses separately from the dish name. In particular,
    # "ít béo" inside a dish name must not request fat in a calorie question.
    marker = QUANTITY_QUESTION.search(fold(text))
    if marker:
        before = text[:marker.start()].strip()
        after = _without_scope_amount(text[marker.end():])
        name = _catalog_name(_without_question_verb(before))
        if not name:
            # "Bao nhiêu calo trong món ...?"
            leading = LEADING_FIELDS.match(fold(after))
            if leading and (fields := _matched_fields(after, leading)):
                return _catalog_name(after[leading.end():]), fields
            return None

        after_fields = _fields(fold(after), after)
        before_clean = _without_scope_amount(before)
        # "Món ... có năng lượng là bao nhiêu?" or "... Carbs bao nhiêu?"
        # With an explicit nutrient suffix, accept only an explicit clause in
        # the prefix, so a name ending in "ít béo" stays intact.
        trailing = EXPLICIT_TRAILING_FIELDS.search(fold(before_clean))
        if not trailing and not after_fields:
            trailing = TRAILING_FIELDS.search(fold(before_clean))
        if trailing and (fields := _matched_fields(before_clean, trailing)):
            return (_catalog_name(_without_question_verb(before_clean[:trailing.start("fields")])),
                    list(dict.fromkeys([*fields, *after_fields])))
        if after_fields:
            return name, after_fields
        if re.search(GENERAL_NUTRITION, fold(after)):
            return name, []
        return None

    body = _without_scope_amount(text)
    folded = fold(body)
    if (leading := LEADING_FIELDS.match(folded)) and (fields := _matched_fields(body, leading)):
        # "Calo của món ..."
        return _catalog_name(body[leading.end():]), fields
    if general := GENERAL_TRAILING.search(folded):
        return _catalog_name(_without_question_verb(body[:general.start()])), []
    if general := GENERAL_LEADING.match(folded):
        return _catalog_name(body[general.end():]), []
    # "Món ... có calo không?" or "Món ... kcal?"
    trailing = EXPLICIT_TRAILING_FIELDS.search(folded) or TRAILING_FIELDS.search(folded)
    if trailing and (fields := _matched_fields(body, trailing)):
        return _catalog_name(_without_question_verb(body[:trailing.start("fields")])), fields
    return None


def catalog_question(message, previous=None, *, contextual=False):
    """Only explicit catalog questions or unambiguous follow-ups use this route."""
    text = unicodedata.normalize("NFC", message).strip()
    folded = fold(text)
    if re.search(ADVICE, folded) or re.search(r"\b(?:thuc don|bua (?:sang|trua|toi|phu))\b", folded):
        return None
    fields = _fields(folded, text)
    if SCOPE.search(folded) and (fields or re.search(GENERAL_NUTRITION, folded)):
        parts = _catalog_parts(text)
        name, fields = parts if parts is not None else ("", fields)
        amount, unit = _amount(folded)
        if fold(name) in {"nao", "gi", "nhung nao"} or re.search(r"\b(?:so sanh|hay|voi)\b", fold(name)) or len(AMOUNT.findall(folded)) > 1:
            name = ""
        return CatalogQuestion(name, fields or list(FIELDS)[:8], amount, unit)
    if not previous:
        return None
    prior = previous.get("request") or {}
    if not prior.get("keyword"):
        return None
    choices = previous.get("candidates", [])
    selected = [choice for choice in choices if _name_key(text) == _name_key(choice["name"])]
    if not selected:
        selected = [choice for choice in choices if _name_key(text) == _name_key(choice["dish_name"])]
    if len(selected) == 1:
        choice = selected[0]
        return CatalogQuestion(choice["dish_name"], prior["fields"], prior.get("amount", "1"),
                               prior.get("unit", "suat"), choice["id"])
    # A stored selection resolves only short references, never a new named food.
    residual = AMOUNT.sub(" ", folded)
    for key in fields:
        residual = re.sub(r"\b(?:" + FIELDS[key][0] + r")\b", " ", residual)
    residual = re.sub(r"\b(?:mon nay|mon do|bao nhieu|the nao|vay|con|the|thi|sao|co|chua|la|va)\b",
                      " ", residual).strip(" ,?!.")
    if (previous.get("selected_id") and not residual and (fields or AMOUNT.search(folded))
            and (contextual or re.search(r"\b(?:mon nay|mon do|vay|con|the)\b", folded))):
        amount, unit = _amount(folded) if AMOUNT.search(folded) else (prior.get("amount", "1"), prior.get("unit", "suat"))
        return CatalogQuestion(prior["keyword"], fields or prior["fields"], amount, unit, previous["selected_id"])
    return None


class CatalogUnavailable(Exception):
    pass


class Dish(BaseModel):
    id: int = Field(gt=0)
    code: str
    nameVi: str
    catalogUse: str
    source: str | None = None
    householdUnitLabel: str | None = None
    standardServingCookedG: Decimal | None = Field(default=None, ge=0)
    energyKcal: Decimal | None = Field(default=None, ge=0)
    netCarbG: Decimal | None = Field(default=None, ge=0)
    totalCarbG: Decimal | None = Field(default=None, ge=0)
    proteinG: Decimal | None = Field(default=None, ge=0)
    fatG: Decimal | None = Field(default=None, ge=0)
    fiberG: Decimal | None = Field(default=None, ge=0)
    sodiumMg: Decimal | None = Field(default=None, ge=0)
    cholesterolMg: Decimal | None = Field(default=None, ge=0)
    estimatedGi: Decimal | None = Field(default=None, ge=0)
    glycemicLoad: Decimal | None = Field(default=None, ge=0)


class CatalogGateway:
    def __init__(self, settings, transport=None):
        self.base_url = settings.catalog_api_base_url
        self.timeout = settings.meal_api_timeout
        self.transport = transport

    def search(self, keyword, authorization):
        if not self.base_url or not authorization or not authorization.startswith("Bearer ") or not authorization[7:].strip() or re.search(r"[\r\n]", authorization):
            raise CatalogUnavailable()
        try:
            with httpx.Client(base_url=self.base_url, timeout=self.timeout,
                              follow_redirects=False, trust_env=False, transport=self.transport) as client:
                response = client.get("foods/search", params={"keyword": keyword, "page": 0, "size": 30},
                                      headers={"Authorization": authorization})
                response.raise_for_status()
                data = response.json()
                return [Dish.model_validate(row) for row in data["content"]]
        except (httpx.HTTPError, ValidationError, ValueError, KeyError, TypeError):
            raise CatalogUnavailable() from None


def _number(value):
    return format(value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP), "f").rstrip("0").rstrip(".").replace(".", ",")


def lookup_catalog(gateway, question, authorization):
    context = {"request": asdict(question), "candidates": [], "selected_id": None}
    if not question.keyword or len(question.keyword) > 120:
        return "needs_clarification", "Bạn cho mình tên một món trong danh mục NutriGuide và chất dinh dưỡng muốn xem nhé.", context
    try:
        matches = gateway.search(question.keyword, authorization)
    except CatalogUnavailable:
        return "integration_required", "Mình chưa đọc được danh mục món ăn NutriGuide. Bạn thử lại sau để lấy đúng số liệu trên web nhé.", context
    visible = [dish for dish in matches if dish.catalogUse in {"type2", "lookup", "estimate", "personal"}]
    if question.selected_id is not None:
        exact = [dish for dish in visible if dish.id == question.selected_id]
    else:
        keyword = _name_key(question.keyword)
        exact = [dish for dish in visible if _name_key(dish.nameVi) == keyword]
        if not exact and keyword == fold(keyword):
            exact = [dish for dish in visible if fold(_name_key(dish.nameVi)) == keyword]
    if len(exact) != 1:
        candidates = exact or visible
        context["candidates"] = [{"id": dish.id, "name": f"{dish.nameVi} ({dish.code})", "dish_name": dish.nameVi}
                                 for dish in candidates[:8]]
        if not candidates:
            return "needs_clarification", f"Mình chưa tìm thấy món “{question.keyword}” đang hiển thị trong danh mục NutriGuide. Bạn cho mình tên chính xác nhé.", context
        return "needs_clarification", "Bạn chọn đúng món trong danh mục NutriGuide bên dưới để mình đọc số liệu của món đó.", context
    dish = exact[0]
    context.update(selected_id=dish.id, request={**context["request"], "keyword": dish.nameVi,
                                                  "selected_id": dish.id})
    amount = Decimal(question.amount)
    unit = question.unit
    factor = None
    if 0 < amount <= 100 and unit in {"suat", "phan", "khau phan"}:
        factor = amount
    elif 0 < amount <= 100000 and unit in {"g", "gam", "gram", "kg"} and dish.standardServingCookedG:
        grams = amount * 1000 if unit == "kg" else amount
        factor = grams / dish.standardServingCookedG
    elif 0 < amount <= 100 and dish.householdUnitLabel:
        household = AMOUNT.search(fold(dish.householdUnitLabel))
        if household and household[2] == unit:
            label_amount, _ = _amount(fold(dish.householdUnitLabel))
            if Decimal(label_amount) > 0:
                factor = amount / Decimal(label_amount)
    basis = f"1 suất ({dish.householdUnitLabel})" if dish.householdUnitLabel else "1 suất"
    description = f"{dish.nameVi} trong danh mục NutriGuide"
    # An unknown weight or unit never licenses treating one portion as 100 g.
    if factor is None:
        heading = f"Chưa có quy đổi đáng tin cậy từ {question.amount} {unit} sang suất của {description}. Số liệu dưới đây tính cho {basis}."
        status, factor = "needs_clarification", Decimal(1)
    else:
        quantity = basis if factor == 1 else f"{_number(factor)} suất"
        heading = f"{description}, tính cho {quantity}:"
        status = "answered"
    lines = []
    for key in question.fields:
        value = getattr(dish, key)
        _, label, measure = FIELDS[key]
        scaled = value if key == "estimatedGi" else value * factor if value is not None else None
        lines.append(f"- {label[:1].upper() + label[1:]}: " + (f"{_number(scaled)} {measure}".strip() if scaled is not None else "chưa có dữ liệu."))
    source = f"Nguồn: Food Catalog NutriGuide (mã {dish.code}" + (f", {dish.source}" if dish.source else "") + ")."
    if dish.catalogUse == "estimate":
        source += " Số liệu dinh dưỡng ước tính theo công thức của danh mục."
    context["item"] = dish.model_dump(mode="json")
    return status, "\n".join([heading, *lines, source]), context
