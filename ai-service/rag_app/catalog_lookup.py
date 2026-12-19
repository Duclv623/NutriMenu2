"""Read the same authenticated, currently visible dish catalog as the web."""

import re
import unicodedata
from dataclasses import asdict, dataclass
from decimal import Decimal, ROUND_HALF_UP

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


def catalog_question(message, previous=None, *, contextual=False):
    """Only explicit catalog questions or unambiguous follow-ups use this route."""
    text = unicodedata.normalize("NFC", message).strip()
    folded = fold(text)
    if re.search(ADVICE, folded) or re.search(r"\b(?:thuc don|bua (?:sang|trua|toi|phu))\b", folded):
        return None
    fields = _fields(folded, text)
    if SCOPE.search(folded) and (fields or re.search(GENERAL_NUTRITION, folded)):
        # Separate the source marker and the measured nutrient from the dish name.
        name = _strip_spans(_strip_spans(text, SCOPE), AMOUNT)
        question_words = re.compile(
            r"\b(?:co|chua|la)?\s*(?:bao nhieu|may)\b"
            r"|\b(?:(?:co|chua) (?:nhung|cac)?\s*(?:chat )?|(?:gia tri|thanh phan) )dinh duong\b"
        )
        marker = question_words.search(fold(name))
        field_words = re.compile(r"\b(?:" + "|".join(FIELDS[key][0] for key in fields) + r")\b") if fields else None
        if marker:
            if not name[:marker.start()].strip(" ,:") and field_words:
                # "Bao nhiêu calo trong món ...?"
                name = name[marker.end():].strip()
                prefix_field = field_words.match(fold(name))
                if prefix_field:
                    name = name[prefix_field.end():].strip()
            else:
                name = name[:marker.start()]
                # "Món ... có năng lượng là bao nhiêu?"
                if field_words:
                    trailing_field = field_words.search(fold(name))
                    if trailing_field and not fold(name[trailing_field.end():]).strip(" ,:"):
                        name = name[:trailing_field.start()]
        else:
            # Also accept "calo của món ..." and "món ... có calo không?".
            match = field_words.search(fold(name)) if field_words else None
            if match:
                if not fold(name[:match.start()]).strip(" ,:"):
                    name = name[match.end():]
                else:
                    name = name[:match.start()]
        name = name.strip(" ,.!?:")
        prefix = re.match(r"^(?:(?:cho (?:toi|minh) biet|tra cuu|xem|tinh|hoi|trong|cua|mon(?: an)?)\s+)+", fold(name))
        if prefix:
            name = name[prefix.end():]
        name = " ".join(re.sub(r"\s+(?:có|co|chứa|chua|là|la)\s*$", "", name, flags=re.I).strip(" ,.!?:").split())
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
