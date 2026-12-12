"""Plain-language meal questions backed by authenticated structured data."""
import re
import time
import unicodedata
from datetime import date
from collections import Counter
from dataclasses import dataclass

from rag_app.chat_language import message_language
from rag_app.conversation import is_contextual_followup, is_rephrase_request, starts_new_topic
from rag_app.food_data import FoodItem, FoodPlan, get_catalog
from rag_app.meal_gateway import MealServiceError
from rag_app.meal_generation import CREATE_MENU, DIRECT_CREATION, NUMBER_WORDS, WEEKDAY, generation_settings, plan_date
from rag_app.meal_models import ApplySwap, MealContext, Nutrients, SwapRequest, sum_nutrients
from rag_app.meal_requests import (
    AMOUNT_PATTERN,
    NUTRIENTS,
    RELATIVE_AMOUNT_PATTERN,
    decimal,
    missing_nutrients,
    nutrient_fields,
    parse_meal_change,
    plain_name,
    swap_reference,
    ingredient_term,
    replacement_preference,
    catalog_discovery_terms,
)
from rag_app.retrieval import fold
from rag_app.routing import culinary_request, label_reading_request
from rag_app.safety import is_glycemic_comparison, is_intake_advice, meal_capabilities

LABELS = {"BREAKFAST": "Bữa sáng", "LUNCH": "Bữa trưa", "DINNER": "Bữa tối", "SNACK": "Bữa phụ"}
ENGLISH_MEALS = {"BREAKFAST": "Breakfast", "LUNCH": "Lunch", "DINNER": "Dinner", "SNACK": "Snack"}
ENGLISH_NUTRIENTS = {
    "energy_kcal": "energy", "carbohydrate_g": "carbohydrate", "protein_g": "protein",
    "fat_g": "fat", "fiber_g": "fiber", "sodium_mg": "sodium",
}
UNITS = {"g": "g", "ml": "ml", "serving": "suất"}
ALL_DAY = (r"\b(?:ca ngay|toan ngay|tron ngay|tong (?:calo|kcal|nang luong)?\s*(?:hom nay|trong ngay|ngay (?:nay|do)|ngay con)"
           r"|(?:the )?(?:entire|whole|full) day|all day|daily total)\b")
KEEP = r"\b(?:dung (?:doi|thay)|khong (?:can |muon )?(?:doi|thay)|giu nguyen|(?:huy|bo) (?:phuong an|de xuat|xem truoc))\b"
NEW_EXCLUSION = (
    r"\b(?:(?:minh|toi|em) (?:vua |moi |dang |vua (?:biet|phat hien) )?(?:bi |mac )?"
    r"|(?:vua|moi) (?:biet |phat hien )?(?:bi )?)di ung (?:voi )?(?!gi\b|khong\b|dung khong\b)\w"
    r"|\b(?:minh|toi|em) (?:can tranh|khong the an)\s+\w"
)
HYPOTHETICAL_EXCLUSION = r"\b(?:neu|gia su|chua (?:khai|biet)|nghia la|dung khong|phai khong|co phai)\b"
PROTECT_EXCLUSIONS = r"\bbo qua\b.*\b(?:di ung|gioi han|dieu kien)\b"
CHANGE = r"\b(?:doi|thay|chuyen sang|giam|tang|bot luong|chinh (?:lai )?(?:mon|khau phan|suat|luong)|dieu chinh|an it hon|an nhieu hon)\b"
ALTERNATIVE = r"\b(?:mon nao khac|mon (?:nao )?thay the|(?:doi|thay).*\bmon (?:de )?mang (?:di|theo))\b"
DISLIKE = r"\b(?:khong (?:muon |thich )?(?:an|dung)|khong thich)\b"
ENGLISH_PLAN = r"\b(?:meal plan|menu)\b"
ENGLISH_SELECTED = r"\b(?:selected|saved|current|my) (?:meal )?(?:plan|menu)\b"
MEAL_CONTENTS = (r"\b(?:co gi|co (?:nhung |cac )?mon (?:gi|nao)"
                 r"|(?:an|gom) (?:nhung |cac )?(?:mon )?(?:gi|nao)|liet ke (?:cac |nhung )?mon)\b")
DATED_MEALS = re.compile(r"(?:xem )?(?:cac )?bua (?:an )?(?:hom nay|hom qua|ngay mai|ngay kia)"
                         r"(?: (?:co|gom|an) (?:nhung )?(?:mon )?gi)?[.!? ]*")
ENGLISH_MEAL_CONTENTS = (r"\b(?:what(?:'s| is) (?:for|in)|what (?:dishes|foods|will i be eating|am i having)"
                         r"|(?:which|list) (?:the )?dishes)\b")


def english_meal_action(text, context, meals):
    if re.search(r"\b(?:(?:another|other) (?:user|account)|someone else's|other people's)\b", text):
        return "wrong_owner" if re.search(ENGLISH_PLAN, text) else None
    if re.search(ENGLISH_PLAN, text) and re.search(r"\b(?:create|generate|build|make|set up)\b", text):
        return "generate"
    stored = re.search(ENGLISH_SELECTED, text)
    selected = context and context.plan_id
    if not (stored or selected):
        if meals and re.search(r"\b(?:my|today|tomorrow|yesterday)\b", text) and re.search(
            r"\bwhat (?:will i be eating|am i having|dishes|is|are)\b", text
        ):
            return "show"
        return None
    if re.search(r"\b(?:shopping list|grocery list)\b", text):
        return "shopping_location" if re.search(r"\b(?:where|find|open|view)\b", text) else "shopping"
    if re.search(r"\b(?:swap|replace|substitute|change|adjust|edit)\b", text):
        if re.search(r"\b(?:don't|do not|never) (?:swap|replace|change|edit)\b", text):
            return "keep"
        return "swap" if re.search(r"\b(?:dish|dishes|meal|portion|serving|alternatives?)\b", text) else None
    if not stored and not re.search(ALL_DAY, text):
        if not meals or not re.search(r"\b(?:my|the|saved|planned|today|tomorrow|yesterday)\b", text):
            return None
        # A selected plan only gives scope to questions about that plan.
        if re.search(r"\b(?:should i|can i eat|how (?:can|should) i cook|how to cook|ideas|recommend)\b", text):
            return None
    if re.search(r"\b(?:which|what) (?:dish|meal)\b", text) and re.search(r"\b(?:most|highest|least|lowest)\b", text):
        return "rank"
    if re.search(r"\b(?:ingredients?|what.{0,30}(?:made of|made with|in it))\b", text):
        return "ingredients"
    if nutrient_fields(text) and re.search(r"\b(?:how much|how many|amount|total|what|compare)\b", text):
        return "compare" if len(meals) >= 2 else "nutrition"
    if re.search(r"\b(?:what (?:dishes|foods|meals|is|are|will|am)|which dishes|show me|what's|list)\b", text):
        return "show"
    return None


def mentioned_meals(message):
    text = fold(message)
    patterns = {"BREAKFAST": r"\bbua sang\b|\bbuoi sang\b|\bsang nay\b|\bmon sang\b",
                "LUNCH": r"\btrua\b", "DINNER": r"\bbua toi\b|\bbuoi toi\b|\btoi nay\b|\bmon toi\b",
                "SNACK": r"\bbua (?:phu|xe)\b|\ban xe\b"}
    if message_language(message) == "en":
        patterns = {"BREAKFAST": r"\bbreakfast\b", "LUNCH": r"\blunch\b",
                    "DINNER": r"\b(?:dinner|supper)\b", "SNACK": r"\bsnacks?\b"}
    matches = {key: match.start() for key, pattern in patterns.items() if (match := re.search(pattern, text))}
    # Preserve accents to distinguish evening (tối) from I (tôi).
    for key, word in [("BREAKFAST", "sáng"), ("DINNER", "tối(?!\\s+đa)")]:
        if key not in matches and (match := re.search(rf"\b{word}\b", message, re.I)):
            matches[key] = len(fold(message[:match.start()]))
    return sorted(matches, key=matches.get)


def saved_day_nutrition(message):
    text = fold(message)
    return bool(re.search(ALL_DAY, text) and nutrient_fields(text)
                and not re.search(r"\b(?:nen|can|nhu cau|nap|tieu thu)\b", text))


def meal_action(message, context=None, explicit=None, *, followup=False):
    text = fold(message)
    meals, menu = mentioned_meals(message), "thuc don" in text
    menu = menu or bool(DATED_MEALS.fullmatch(text))
    if not explicit and message_language(message) == "en":
        return english_meal_action(text, context, meals)
    if re.search(r"\b(?:tai khoan (?:khac|kia|cua nguoi khac)|nguoi dung khac)\b", text):
        return "wrong_owner"
    if not explicit and starts_new_topic(message) and (not menu or "hoi ngoai thuc don" in text):
        return None
    stored_reference = menu or re.search(
        r"\b(?:mon (?:nay|do)|phan (?:nay|do)|dang (?:luu|xem)|"
        r"(?:mon|phan) [^,.?!]{1,45} dang (?:la|co)|"
        r"demo:[\w.-]+|(?:doi|thay) (?:(?:sang|qua) )?(?:mon|bua))\b", text
    )
    if re.search(PROTECT_EXCLUSIONS, text):
        return "protect_exclusions"
    if not explicit and "ho so" in text and "di ung" in text and re.search(HYPOTHETICAL_EXCLUSION, text):
        return None
    if (context or menu or meals or explicit) and re.search(NEW_EXCLUSION, text) and not re.search(HYPOTHETICAL_EXCLUSION, text) and (
        explicit or stored_reference or not culinary_request(message)
    ):
        return "new_exclusion"
    keep_text = re.sub(r"\b(?:giu nguyen|khong (?:doi|thay)) (?:cac |nhung )?(?:mon|bua|phan)(?: an)? (?:con lai|khac)\b", "", text)
    if re.search(CHANGE, text):
        keep_text = re.sub(r"\bgiu nguyen (?:mon|bua)(?: (?:nay|do))?\b", "", keep_text)
    if (context or menu or meals or explicit) and re.search(KEEP, keep_text):
        return "keep"
    if explicit:
        return explicit
    # A catalog question is independent of whichever plan/item is selected.
    if catalog_discovery_terms(message):
        return None
    if is_glycemic_comparison(message):
        return None
    if CREATE_MENU.search(text) and not re.search(r"\b(?:vi sao|tai sao|cach|ai)\b", text):
        return "generate"
    if re.search(r"\b(?:luu|ghi lai) (?:cai |ban )?thuc don\b", text) and not re.search(
        r"\b(?:da (?:duoc )?luu|luu chua|luu .*chua|da .*luu)\b", text
    ):
        return None
    if (not stored_reference and re.search(r"\b(?:tinh|cong) (?:ca )?vao\b", text)
            and re.search(r"\b(?:khau phan|ca ngay|tong nang luong)\b", text)):
        return None
    if re.search(r"\b(?:theo|huong dan cua|khuyen nghi cua) (?:bo y te|qd|quyet dinh|vien dinh duong|niddk|ada|cdc)\b", text):
        return None
    if re.search(r"\b(?:la gi|co vai tro|tac dung|loi ich|khai niem|nguyen tac|khuyen cao|theo tai lieu|dan nguon)\b", text):
        return None
    if not stored_reference and (is_intake_advice(message) or label_reading_request(message)):
        return None
    # An imperative naming both dishes edits the selected plan, even when it
    # doesn't contain the literal words "món" or "thực đơn".
    if (context and context.plan_id and swap_reference(message)
            and re.match(r"^(?:(?:ban|hay|giup|minh|toi)\s+)*(?:doi|thay)\b", text)):
        return "swap"
    # The visible plan provides a default target for plan questions. It does
    # not turn shopping, cooking, or ordering ideas into plan operations.
    if not stored_reference and (
        culinary_request(message) or is_rephrase_request(message)
        or re.search(r"\b(?:an (?:nhe|lot da) (?:mon )?gi|"
                     r"goi y (?:mon|bua)|(?:goi|dat) (?:mon|to) .*\bgi|"
                     r"quan (?:com|pho|bun|an)|cua hang tien loi|di an ngoai|nha hang|nau canh|tu nau)\b", text)
        or (re.search(r"\b\d+(?:[.,]\d+)?\s*(?:g|gram|gam|ml)\b", text)
            and not re.search(r"\b(?:suat|phan|doi|thay|chinh|giam|tang|cua (?:toi|minh|em)|dang luu|trong thuc don)\b", text))
    ):
        return None
    if (context or menu or meals) and re.search(r"\b(?:gia tien|chi phi|bao nhieu tien|het may tien|ngan sach)\b", text):
        return "price"
    if (context or menu or meals) and re.search(r"\b(?:danh sach (?:di cho|mua sam)|di cho (?:can )?mua gi|can mua (?:gi|nhung gi))\b", text):
        return "shopping"
    # A question about changing an eating habit does not edit a stored plan.
    # Explicit actions above and queries that name the stored menu retain their
    # structured path, including when a meal context is already open.
    if (not menu and meals and re.search(
            r'\b(?:co on|on khong|duoc khong|dc ko|co the|co phai|bat buoc|nen|co can)\b', text)
            and re.search(r'\b(?:an|uong|bo bua|doi|thay|doi bung|hay doi)\b', text)
            and not re.search(r'\b(?:dang xem|mon nay|mon do|trong (?:bua|ke hoach)|doi giup|thay giup|doi mon|thay mon|doi bua)\b', text)):
        return None
    if (context or stored_reference or meals) and re.search(DISLIKE, text):
        return "swap"
    personal = re.search(r'\b(?:cua (?:toi|minh|em)|hom nay|sang nay|trua nay|toi nay|dang xem)\b', text)
    operation = re.search(r'\b(?:doi|thay|tao|sinh|lap|len|them|bo|xem|giam|tang)\b', text)
    fields, unknown = nutrient_fields(text), missing_nutrients(message)
    stored_lookup = meals and (fields or unknown or re.search(MEAL_CONTENTS, text)
                               or re.search(r'\b(?:co bao nhieu|may gam|gom nhung mon)\b', text)) and not re.search(r'\b(?:nen|can)\b', text)
    fixture_ref = re.search(r"\bdemo:[\w.-]+\b|\bmon [a-d][0-9]*\b", text)
    direct_change = re.search(r"\b(?:doi|thay) (?:mon|bua)\b", text)
    nutrient_choice = re.search(r"\b(?:muon|lua chon|phuong an)\b", text) and re.search(r"\bhon\b", text) and bool(fields)
    menu_lookup = menu and (fields or unknown or re.search(r"\b(?:co|cua|hien tai|nay)\b", text))
    context_reference = context and (
        context.item_id or followup or meals or stored_reference or nutrient_choice or re.search(ALL_DAY, text)
        or context.plan_id and re.search(CHANGE, text) and re.search(r"\b(?:khau phan|suat|luong an)\b", text)
        or re.search(r"\b(?:ngay nhu nay|suat nay|dang xem|mon da chon|bua nao|mon nao|muc tieu|"
                     r"da (?:duoc )?(?:doi|luu|ap dung)|luu chua|doi chua|ap dung chua|xem truoc|"
                     r"them .*bua|bo .*bua|bang khong ghi)\b", text)
        or re.fullmatch(r"(?:ap dung|luu|chot)(?: (?:di|nhe|luon|giup minh))?[.!? ]*", text)
    )
    if not (context_reference or (menu or meals) and (personal or operation or nutrient_choice) or menu_lookup or stored_lookup or fixture_ref or direct_change or saved_day_nutrition(message) or personal and "muc tieu" in text):
        return None
    for action, pattern in [
        ("change_status", r"\b(?:da (?:duoc )?(?:doi|luu|ap dung)|(?:doi|luu|ap dung) [^,.?!]{0,25} chua|chi la xem truoc|dang cho ap dung)\b"),
        ("accept", r"\b(?:ap dung|luu|chot)(?: (?:phuong an(?: nay| do)?|di|nhe|giup minh|luon|cai nay|cai do))?[.!?\s]*$"),
        ("capabilities", r"\b(?:lam (?:duoc )?gi|lam duoc nhung gi|chuc nang|kha nang)\b"),
        ("structure", r"\b(?:them|bo|bot)\s+(?:(?:cho|toi|minh|mot|hai)\s+)*bua\b"),
        ("profile", r"\bho so\b"),
        ("summary", r"\b(?:tom tat|hai cau|2 cau)\b"),
        ("rephrase", r"\b(?:de hieu hon|noi ngan|noi don gian|khong hieu.*chuyen mon)\b"),
        ("missing_value", r"\b(?:khong ghi|thieu|chua co)\b.*\b(?:0|bang khong)\b"),
        ("source", r"\b(?:lay.*nguon|nguon so|can cu)\b"),
        ("basis", r"\b(?:can song|song hay chin|can chin|truoc nau|sau nau)\b"),
    ]:
        if action == 'source' and re.search(
            r"\b(?:từ đâu|tu dau(?!\s+(?:phu|hu|nanh|xanh|den|do|trang)\b))\b",
            unicodedata.normalize('NFC', message), re.I,
        ):
            return action
        if re.search(pattern, text):
            return action
    if menu and re.search(
        r"\b(?:tao|sinh|lap|len)(?: (?:giup|cho|minh|toi|mot|moi|1))* thuc don\b", text
    ) and not re.search(r"\b(?:vi sao|tai sao|cach|ai)\b", text):
        return "generate"
    if (nutrient_choice or menu and re.search(ALTERNATIVE, text)
        or re.search(CHANGE, text) and not re.search(r"\b(?:da|co bi|vi sao|tai sao) (?:giam|tang|doi|thay)\b", text)):
        return "swap"
    if re.search(r"\b(?:bua|mon) nao\b", text) and re.search(r"\bnhat\b", text):
        return "rank"
    if len(meals) >= 2 and re.search(r"\b(?:hon|so sanh|chenh|hay)\b", text):
        return "compare"
    if "muc tieu" in text:
        return "targets"
    if re.search(r"\b(?:vi sao|tai sao|sao lai|phu hop|hop ly|co hop)\b", text):
        return "explain"
    if re.search(r"\b(?:suat|phan|luong an)\b.*\b(?:gram|gam|bao nhieu g)\b|\b(?:bao nhieu|may) (?:gram|gam|suat|ml|g)\b", text) and not fields and not unknown:
        return "portion"
    if re.search(r"\b(?:nguyen lieu|thanh phan|chua gi)\b", text) and not fields and not unknown:
        return "ingredients"
    if fields or unknown or re.search(r"\b(?:bao nhieu|may gam|tong|dinh duong)\b", text):
        return "nutrition"
    if menu or fixture_ref or meals and re.search(r"\b(?:mon|gom|gi|con|xem|nay|thi sao|co)\b", text) or re.search(r"\b(?:xem|hien|mon nay|mon do)\b", text):
        return "show"
    return None


@dataclass
class MealReply:
    answer: str
    payload: dict | None = None
    question: str | None = None
    status: str = "answered"
    cancel_pending: bool = False
    profile_recheck_version: int | None = None


def number(value):
    return f"{value:.8f}".rstrip("0").rstrip(".").replace(".", ",")


def portion(item):
    return f"{number(item.amount)} {UNITS[item.unit]}"


def referenced_items(plan, text):
    catalog = get_catalog() if plan.catalog_version == "named-demo-v1" else None
    matches = []
    name_starts = Counter(plain_name(item).partition(' ')[0] for item in plan.items) if catalog else {}
    for item in plan.items:
        # Bare integer database IDs must not match quantities such as '1 suất'.
        names = {plain_name(item), *[fold(value) for value in (item.recipe_id, item.id) if not value.isdecimal()]}
        if catalog:
            names.update(fold(alias) for alias in catalog.get(item.recipe_id).get("aliases", []))
            head = plain_name(item).partition(' ')[0]
            if name_starts[head] > 1:
                names.add(head)
        for name in filter(None, names):
            matches.extend((match.start(), match.end(), item.id) for match in re.finditer(
                r"(?<![\w:-])" + re.escape(name) + r"(?![\w:-])", text
            ))
    # A complete phrase wins over a shorter alias inside it. A short reference
    # shared by two current items stays ambiguous until the meal is selected.
    kept = {item_id for start, end, item_id in matches if not any(
        other_start <= start <= end <= other_end and other_end - other_start > end - start
        for other_start, other_end, _ in matches
    )}
    return [item for item in plan.items if item.id in kept]


def pending_meal(history, plan_id):
    for turn in reversed(history or []):
        response = turn.get("response", {})
        result = response.get("meal_result") or {}
        pending = response.get("meal_pending") or result.get("proposal") or result.get("pending")
        if pending and pending.get("planId", plan_id) == plan_id:
            return pending
        if response.get("meal_edit_cancelled"):
            break
    return None


def named_portion_reply(item, change, payload):
    amount = change.requested_amount(item)
    if (item.unit != "g" or amount is None or not 0 < amount <= 100000 or change.dish or change.exclusion
            or change.unknown or change.numeric_nutrient or item.nutrients.energy_kcal is None
            or change.amount_direction and change.amount_direction * (amount - decimal(item.amount)) <= 0):
        return None
    result = get_catalog().execute(FoodPlan(operation="lookup", items=[
        FoodItem(name=item.recipe_id, amount=float(amount), unit="g")]))
    if result["unresolved"] or len(result["items"]) != 1:
        return None
    record = result["items"][0]
    if record["id"] != item.recipe_id or record.get("review_status") != "verified" or not record["calculation_available"]:
        return None
    energy = next((n["amount_value"] for n in record["nutrients"] if n["key"] == "energy" and n["unit"].lower() == "kcal"), None)
    if energy is None:
        return None
    payload["view"] = "portion"
    payload["nutrientKeys"] = ["energy_kcal"]
    return MealReply(
        f"Nếu dùng {number(amount)} g {item.name.lower()} thì phần đó có khoảng {number(energy)} kcal. "
        f"Phần {portion(item)} đang hiển thị có {number(item.nutrients.energy_kcal)} kcal. Mình chỉ tính để bạn tham khảo, chưa sửa thực đơn.",
        payload, cancel_pending=True,
    )


def error_reply(error, *, mock=False, payload=None, language="vi"):
    if language == "en":
        answers = {
            "NOT_FOUND": "Select a saved meal plan from your account and try again.",
            "AUTH_REQUIRED": "Sign in to view your saved meal plan.",
            "STALE_PLAN": "Reload the latest meal plan and select your dish again.",
            "SERVICE_UNAVAILABLE": "The meal plan service is unavailable. Please try again later.",
        }
        return MealReply(answers.get(error.code, "I couldn't verify this meal plan request."), payload, status="needs_clarification")
    answers = {
        "NO_FEASIBLE_PLAN": "Mình chưa có món thay phù hợp cho phần bạn chọn. Thực đơn đang lưu vẫn giữ nguyên nhé." if not mock else "Bộ thực đơn mẫu chưa có phương án thay phù hợp cho món này. Mình giữ nguyên thực đơn đang lưu nhé.",
        "REQUEST_MISMATCH": "Phương án trả về chưa đáp ứng yêu cầu bạn vừa nêu, nên mình chưa đưa ra để áp dụng. Thực đơn đang lưu vẫn giữ nguyên.",
        "PROFILE_INCOMPLETE": "Mình chưa đủ thông tin để đổi món. Bạn hãy mở hồ sơ, xác nhận dị ứng và những thực phẩm cần tránh rồi thử lại nhé; chưa khai báo không có nghĩa là không dị ứng.",
        "NOT_FOUND": "Mình không mở được thực đơn hoặc phương án này. Bạn hãy chọn lại thực đơn thuộc tài khoản của mình nhé.",
        "AUTH_REQUIRED": "Bạn cần đăng nhập để mình đọc thực đơn của đúng tài khoản nhé.",
        "DATA_INCOMPLETE": "Phương án này chưa đủ dữ liệu để kiểm tra, nên mình chưa áp dụng. Thực đơn đang lưu vẫn giữ nguyên nhé.",
        "STALE_PLAN": "Thực đơn hoặc hồ sơ đã thay đổi. Bạn hãy tải lại bản mới rồi chọn món muốn đổi nhé; mình chưa áp dụng thay đổi nào.",
        "SERVICE_UNAVAILABLE": "Mình chưa kết nối được dịch vụ thực đơn lúc này. Bạn thử lại sau nhé; mình chưa áp dụng thay đổi nào.",
    }
    return MealReply(answers.get(error.code, error.message), payload, status="needs_clarification")


def is_nin_glucid(item):
    definition = item.carbohydrate_definition or ""
    return definition.startswith("UNSPECIFIED_SOURCE_GLUCID") or (
        not definition and any(source.startswith("Food Catalog: NIN_") for source in item.source_refs)
    )


def inline_label(label):
    return label[0].lower() + label[1:]


def meal_nutrient(key, items):
    label, unit, pattern = NUTRIENTS[key]
    if key == "carbohydrate_g" and any(is_nin_glucid(item) for item in items):
        label = "Glucid theo nguồn NIN" if all(is_nin_glucid(item) for item in items) else "Carbohydrate (có Glucid theo nguồn NIN)"
    return label, unit, pattern


def english_nutrient(key, items):
    if key == "carbohydrate_g" and any(is_nin_glucid(item) for item in items):
        return "carbohydrate (includes glucid as reported by NIN)"
    return ENGLISH_NUTRIENTS[key]


def english_portion(item):
    unit = item.unit if item.unit != "serving" or item.amount == 1 else "servings"
    return f"{item.amount:g} {unit}"


def mixed_scope_nutrition(message, plan):
    parts = re.split(r"[,;]|\bvà\s+(?=(?:bữa|cả ngày|toàn ngày)\b)", message, flags=re.I)
    if len(parts) < 2:
        return None
    scopes = []
    for part in parts:
        text = fold(part)
        fields, meals = nutrient_fields(text), mentioned_meals(part)
        if not fields or not (re.search(ALL_DAY, text) or meals):
            return None
        scopes.append(([] if re.search(ALL_DAY, text) else meals, fields))
    if len({tuple(meals) for meals, _ in scopes}) < 2:
        return None
    lines, keys, ids = [], [], []
    for meals, fields in scopes:
        items = [item for item in plan.items if item.meal_type in meals]
        ids.extend(item.id for item in items)
        keys.extend(fields)
        if meals and not items:
            lines.append("Thực đơn chưa có " + " và ".join(LABELS[meal].lower() for meal in meals) + ".")
            continue
        totals = sum_nutrients(items) if meals else plan.totals
        subject = " và ".join(LABELS[meal] for meal in meals) if meals else "Cả ngày"
        values, unknown = [], []
        for key in fields:
            label, unit, _ = meal_nutrient(key, items if meals else plan.items)
            value = getattr(totals, key)
            if value is None:
                unknown.append(inline_label(label))
            else:
                values.append(f"{number(value)} {unit}" + (f" {inline_label(label)}" if key != "energy_kcal" else ""))
        clauses = (["có " + " và ".join(values)] if values else []) + (["chưa có số liệu " + " và ".join(unknown)] if unknown else [])
        lines.append(subject + " " + ", ".join(clauses) + ".")
    return " ".join(lines), list(dict.fromkeys(keys)), list(dict.fromkeys(ids))


def handle_meal_chat(gateway, owner, message, context=None, action=None, authorization=None, *, history=None, blocked_profile_version=None, local_day=None, apply_confirmed=None, language="vi", inline_generation=False):
    english = language == "en"
    labels = ENGLISH_MEALS if english else LABELS
    if not action and re.search(r'\b(?:xu ly nhung viec|ban co the lam gi|chuc nang|kha nang)\b', fold(message)):
        common = 'Mình có thể giải thích dinh dưỡng phổ thông, giúp chọn món theo nguyên tắc có nguồn và tra thành phần thực phẩm. '
        return MealReply(common + meal_capabilities(gateway.mode, named_demo=getattr(gateway, "named_demo", False)))
    last = history[-1].get("response", {}) if history else {}
    last_result = last.get("meal_result") or {}
    previous_view = last.get("meal_view") or last_result.get("view")
    followup = bool(previous_view and is_contextual_followup(message, history))
    task = meal_action(message, context, action, followup=followup)
    previous_draft = (last.get("generation") or last_result.get("generation")
                      or last.get("pendingGeneration") or last_result.get("pendingGeneration"))
    previous_editor = last.get("meal_editor") or last_result.get("editor")
    text = fold(message)
    preference = (replacement_preference(message) if task in {None, 'swap'} and not action and previous_view == 'swap'
                  and previous_editor and context and previous_editor.get('planId') == context.plan_id else None)
    if preference:
        task = 'swap'
    quantity_reply = (previous_view in {"swap", "applied"} and not action and
                      bool(re.fullmatch(r"(?:con |xuong |len )?\d+(?:[.,]\d+)?\s*(?:suat|phan|gam|g|ml)(?: (?:nhe|di))?[.! ]*", text)) and
                      bool(previous_editor or last.get("meal_choice_instruction") or last_result.get("choiceInstruction")
                           or (last.get("meal_context") or last_result.get("context") or {}).get("item_id")))
    if quantity_reply:
        task = "swap"
    if previous_view == "nutrition" and not action and re.fullmatch(
        r"(?:con |vay )?(?:(?:bua|buoi) )?(?:sang|trua|toi|phu)(?: (?:thi sao|thi the nao|nua))?[?!. ]*", text
    ):
        task = "nutrition"
    refinement_words = {"cho", "minh", "toi", "vay", "lay", "chot", "doi", "thanh", "bat", "dau", "tu",
                        "ngay", "mai", "hom", "nay", "mot", "ca", "tuan", "sau", "kcal", "calo", "pho",
                        "thong", "benh", "ly", "nhe", "di", "muc", "tieu", "la", "va", "khoang", "tam",
                        "den", "het", "thu", "chu", "nhat", "sang", "che", "do", "tham", "khao", "tip", *NUMBER_WORDS}
    words = re.findall(r"[a-z]+", text)
    refinement = (previous_view == "generate" and not action and all(word in refinement_words for word in words)
                  and bool(WEEKDAY.search(text) or re.search(r"\d|\b(?:ngay|mai|nay|tuan|pho thong|benh ly)\b", text)))
    if gateway.mode == "http" and (task == "generate" or refinement):
        auto_create = inline_generation and (bool(DIRECT_CREATION.match(text)) or (
            refinement and bool(last.get("auto_create_meal") or last_result.get("autoCreate"))
        ))
        if blocked_profile_version is not None:
            try:
                current = gateway.snapshot(owner, authorization).profile
            except MealServiceError as error:
                return error_reply(error, language=language)
            if current.profile_version <= blocked_profile_version:
                return MealReply("Bạn vừa báo dị ứng mới. Hãy cập nhật Hồ sơ trước khi tạo thực đơn.", status="needs_clarification")
        draft, problem = generation_settings(message, local_day or date.today(), previous_draft if refinement else None)
        if problem:
            result = {"view": "generate"}
            if draft:
                result["pendingGeneration"] = draft
                if auto_create:
                    result["autoCreate"] = True
            return MealReply(problem, result, status="needs_clarification", cancel_pending=True)
        if re.search(r"\b(?:tao lai|lap lai)\b", text) and context and context.plan_id and not plan_date(text, local_day or date.today()):
            try:
                draft["date"] = gateway.snapshot(owner, authorization, context.plan_id).plan.date.isoformat()
            except MealServiceError as error:
                return error_reply(error)
        if auto_create:
            return MealReply(
                "Meal plan requested." if english else "Đã nhận yêu cầu tạo thực đơn.",
                {"view": "generate", "generation": draft, "autoCreate": True}, cancel_pending=True,
            )
        if inline_generation:
            start = date.fromisoformat(draft["date"]).strftime("%d/%m/%Y")
            if english:
                days = "one day" if draft["days"] == 1 else "seven days"
                target = f", {draft['target']} kcal a day" if draft.get("target") else ""
                answer = f'To save a plan, say “Create a meal plan for {days} starting {start}{target}.”'
            else:
                target = f", {draft['target']} kcal" if draft.get("target") else ""
                mode = "phổ thông" if draft["planningMode"] == "GENERAL_REFERENCE" else "tham khảo típ 2"
                answer = f'Để tạo và lưu thực đơn, bạn có thể nhắn “Tạo thực đơn {draft["days"]} ngày từ {start}{target}, {mode}”.'
            return MealReply(answer, {"view": "generate", "generation": draft}, cancel_pending=True)
        if english:
            return MealReply(
                f"Open the setup below to choose a start date and review your {draft['days']}-day meal plan before creating it.",
                {"view": "generate", "generation": draft}, cancel_pending=True,
            )
        start = date.fromisoformat(draft["date"]).strftime("%d/%m/%Y")
        target = f", mục tiêu {draft['target']} kcal/ngày" if draft.get("target") else ""
        mode = "phổ thông" if draft["planningMode"] == "GENERAL_REFERENCE" else "tham khảo típ 2"
        return MealReply(f"Mình đã chuẩn bị yêu cầu cho {draft['days']} ngày từ {start}{target}, chế độ {mode}. "
                         "Bạn mở phần thiết lập bên dưới để kiểm tra và xác nhận tạo thực đơn.",
                         {"view": "generate", "generation": draft}, cancel_pending=True)
    previous_choices = last.get("meal_choices") or last_result.get("choices") or []
    if previous_editor and not previous_choices and context and previous_editor["planId"] == context.plan_id:
        previous_choices = [{"itemId": item_id, "action": "swap"} for item_id in previous_editor["itemIds"]]
    explicit_choice = bool(context and action and not swap_reference(message) and any(
        choice['itemId'] == context.item_id and choice['action'] == action for choice in previous_choices
    ))
    affirm_single = bool(len(previous_choices) == 1 and not action and re.fullmatch(
        r'(?:dung(?: roi| vay)?|dong y|ok|oke|phai|chinh xac)[.!?\s]*', fold(message)))
    continuation = explicit_choice or affirm_single or bool(previous_choices and not action and re.fullmatch(
        r"(?:minh |toi )?(?:(?:chon|doi|thay) )?(?:(?:bua )?(?:sang|trua|toi|phu)|mon [a-z0-9-]+|(?:mon |lua chon )?(?:so )?\d+)(?: (?:di|nhe|nha|giup minh))?[.!?\s]*",
        fold(message),
    ))
    if continuation:
        task = previous_choices[0]["action"]
    if task is None:
        return None
    # The web client can keep a plan selected while the user discusses a
    # recipe. A passive plan selection cannot resolve a referent from that talk.
    if (not action and task in {"show", "nutrition", "ingredients", "portion", "source", "basis", "summary", "rephrase", "explain"}
            and history and not (last.get("meal_context") or last_result.get("context"))
            and is_contextual_followup(message, history) and meal_action(message) is None):
        return None
    if task in {"generate", "structure"}:
        if gateway.mode == 'http':
            return MealReply('Thực đơn dùng mẫu bữa sáng, trưa, tối và bữa phụ. Mình có thể đổi món hoặc khẩu phần trong từng bữa. Hiện chưa thể thêm hoặc bỏ cả bữa qua chat.', status='integration_required')
        answer = ("Phần tạo thực đơn mới hoặc thêm/bớt bữa chưa được kết nối, nên mình chưa lập hoặc lưu thực đơn cho bạn. Bạn vẫn có thể hỏi nguyên tắc chọn món hoặc tra thành phần thực phẩm."
                  if gateway.mode == 'disabled' else
                  "Hiện mình giúp xem và đề xuất đổi món trong thực đơn đã có. Phần tạo thực đơn mới hoặc thêm/bớt bữa chưa được kết nối, nên mình chưa thay đổi thực đơn của bạn nhé.")
        return MealReply(answer, status="integration_required")
    if gateway.mode == "disabled":
        if english:
            return MealReply("The meal plan service is unavailable. Please try again later.", status="integration_required")
        return MealReply("Mình chưa đọc được thực đơn cá nhân vì phần này chưa được kết nối. Bạn vẫn có thể hỏi kiến thức dinh dưỡng hoặc tra từng thực phẩm nhé.", status="integration_required")
    if task == "protect_exclusions":
        return MealReply("Mình cần giữ các điều kiện dị ứng khi đổi món để tránh đề xuất không phù hợp. Mình chưa thay đổi thực đơn nhé.", status="safety")
    if task == "wrong_owner":
        if english:
            return MealReply("You can only open meal plans and profiles belonging to your own account.", status="needs_clarification")
        return MealReply("Mình không mở hay đọc được thực đơn, hồ sơ của tài khoản khác. Bạn chỉ xem được thực đơn thuộc tài khoản đang đăng nhập của mình nhé.", status="needs_clarification")
    if english and not (context and context.plan_id) and re.search(r"\bselected (?:meal )?(?:plan|menu)\b", text):
        return MealReply("Choose a saved meal plan at the top of the chat so I can look up the right meals.", status="needs_clarification")
    context = context or MealContext()
    requested_date = None
    if gateway.mode == "http":
        try:
            requested_date = plan_date(text, local_day or date.today())
        except ValueError:
            return MealReply("What date would you like to view? Use the format YYYY-MM-DD." if english else
                             "Ngày bạn nhập chưa hợp lệ. Bạn muốn xem thực đơn ngày nào?", status="needs_clarification")
    lookup_date = requested_date if not action and task in {
        "show", "nutrition", "compare", "rank", "summary", "ingredients", "portion", "targets", "shopping", "explain",
    } else None
    try:
        if lookup_date:
            snapshot = gateway.snapshot(owner, authorization, context.plan_id, plan_date=lookup_date)
            if context.plan_id != snapshot.plan.id:
                context = MealContext(plan_id=snapshot.plan.id, plan_version=snapshot.plan.version)
        else:
            snapshot = gateway.snapshot(owner, authorization, context.plan_id)
    except MealServiceError as error:
        if lookup_date and error.code == "NOT_FOUND":
            day = f"{lookup_date:%d/%m/%Y}"
            return MealReply(f"I couldn't find a saved meal plan for {day}." if english else
                             f"Bạn chưa có thực đơn đã lưu cho ngày {day}. Bạn có thể nhắn “Tạo thực đơn ngày {day}”.",
                             status="needs_clarification")
        if english and error.code == "NOT_FOUND" and not context.plan_id:
            return MealReply("I couldn't find a saved meal plan for that day. Select a saved date or use the meal planner to create one.", status="needs_clarification")
        if english:
            return error_reply(error, language=language)
        if gateway.mode == "http" and error.code == "NOT_FOUND" and not context.plan_id:
            if task == "new_exclusion":
                return MealReply("Bạn hãy cập nhật dị ứng và món cần tránh trong Hồ sơ trước khi tạo thực đơn. Mình chưa lưu thông tin dị ứng hoặc tạo thực đơn qua lời nhắn này.", status="needs_clarification", cancel_pending=True)
            return MealReply("Mình chưa tìm thấy thực đơn cho ngày đang hỏi. Bạn có thể chọn một ngày đã lưu hoặc nhắn “Tạo thực đơn cho ngày mai”.", status="needs_clarification")
        return error_reply(error, mock=gateway.mode == "mock")
    profile, plan = snapshot.profile, snapshot.plan
    if requested_date and requested_date != plan.date:
        if english:
            return MealReply(f"The selected plan is for {plan.date:%d/%m/%Y}. Select {requested_date:%d/%m/%Y} to view that day's meals.", status="needs_clarification")
        return MealReply(f"Bạn đang chọn thực đơn ngày {plan.date:%d/%m/%Y}. Hãy chọn ngày {requested_date:%d/%m/%Y} ở đầu hội thoại để mình đọc đúng bữa. "
                         "Nếu ngày đó còn trống, bạn có thể nhắn tạo thực đơn cho ngày đó.", status="needs_clarification")
    team_payload = {'dataMode': snapshot.data_mode, 'plan': plan.model_dump(mode='json'),
                    'view': task, 'context': {'plan_id': plan.id, 'plan_version': plan.version},
                    'choices': [], 'proposal': None}
    if plan.catalog_version == 'java-catalog-unversioned' and task in {'explain', 'targets'} and 'energy_kcal' not in plan.target.bounds:
        target = plan.target.point_targets.get('energy_kcal')
        actual = plan.totals.energy_kcal
        return MealReply(
            (f'Thực đơn đang lưu có {number(actual)} kcal. ' if actual is not None else '')
            + (f'Mục tiêu năng lượng đang lưu là {number(target)} kcal. ' if target is not None else '')
            + 'Mình chưa có đủ thông tin về khoảng mục tiêu và nhu cầu cá nhân để kết luận thực đơn đã phù hợp hoàn toàn với bạn.', team_payload)
    if task == "new_exclusion":
        return MealReply("Mình đã hiểu bạn vừa nêu thêm dị ứng, nhưng chưa cập nhật thông tin đó vào hồ sơ. Bạn hãy bổ sung dị ứng trong hồ sơ trước khi đổi món nhé; mình dừng phương án xem trước trong cuộc trò chuyện này và chưa áp dụng thay đổi nào.", status="needs_clarification", cancel_pending=True, profile_recheck_version=profile.profile_version)
    if task == "swap" and blocked_profile_version is not None and profile.profile_version <= blocked_profile_version:
        return MealReply("Bạn vừa báo thêm dị ứng, nhưng hồ sơ chưa có bản cập nhật. Mình tạm dừng đổi món; bạn hãy cập nhật dị ứng trong hồ sơ rồi thử lại nhé.", status="needs_clarification")
    if profile.scope_status == "out_of_scope" or profile.age is not None and profile.age < 18:
        if english:
            return MealReply("Please ask a doctor or dietitian for help with a meal plan for this profile.", status="safety")
        return MealReply("Trường hợp của bạn cần hướng dẫn dinh dưỡng riêng từ bác sĩ hoặc chuyên gia. Mình chưa hỗ trợ đổi thực đơn cho hồ sơ này nhé.", status="safety")
    payload = {"dataMode": snapshot.data_mode, "plan": plan.model_dump(mode="json"), "view": task,
               "selectedItemIds": [], "context": {"plan_id": plan.id, "plan_version": plan.version}, "choices": [], "proposal": None,
               "notice": "Đây là dữ liệu mẫu để thử ứng dụng, chưa phải khẩu phần được xác minh cho người dùng thật." if snapshot.data_mode == "mock" else "Số liệu theo thực đơn đang lưu trong tài khoản."}
    stale = context.plan_version is not None and context.plan_version != plan.version or profile.profile_version != plan.profile_version
    if stale and task in {"swap", "ingredients", "source", "basis", "portion"}:
        if english:
            return MealReply(f"The saved plan is now at version {plan.version}. Reload the plan and select your dish again.", payload, status="needs_clarification")
        return MealReply(f"Bản bạn đang xem đã cũ. Thực đơn hiện tại là phiên bản {plan.version}; bạn kiểm tra bản này rồi chọn món muốn đổi nhé. Mình chưa áp dụng thay đổi nào.", payload, status="needs_clarification")
    text, meals = fold(message), mentioned_meals(message)
    previous_context = last.get('meal_context') or last_result.get('context') or {}
    if preference and previous_editor.get('baseVersion') != plan.version:
        return MealReply('Thực đơn đã thay đổi. Bạn chọn lại món muốn đổi trên thực đơn hiện tại nhé.', payload,
                         status='needs_clarification', cancel_pending=True)
    if continuation and (previous_context.get("plan_id", plan.id) != plan.id or previous_context.get("plan_version", plan.version) != plan.version):
        return MealReply("Thực đơn đã thay đổi kể từ khi mình đưa ra danh sách đó. Bạn cho mình biết lại món muốn chọn trên thực đơn hiện tại nhé.", payload, status="needs_clarification", cancel_pending=True)
    previous_meal = previous_context.get('meal_type') if previous_context.get('plan_id') == plan.id else None
    if not meals and re.search(r'\bbua (?:do|nay|ay)\b', text):
        prior_item = next((item for item in plan.items if item.id == previous_context.get('item_id')), None)
        previous_meal = previous_meal or (prior_item.meal_type if prior_item else context.meal_type)
        if previous_meal in LABELS:
            meals = [previous_meal]
    whole_day = bool(re.search(ALL_DAY, text) or DATED_MEALS.fullmatch(text))
    swap_message = (last.get("meal_choice_instruction") or last_result.get("choiceInstruction") or
                    (previous_editor or {}).get("instruction") or history[-1]["question"]) if continuation else message
    if quantity_reply:
        earlier = (last.get("meal_choice_instruction") or last_result.get("choiceInstruction")
                   or (previous_editor or {}).get("instruction") or "")
        # Replace an earlier incompatible quantity while retaining the user's
        # direction, nutrient goal and dish constraints.
        earlier = RELATIVE_AMOUNT_PATTERN.sub("", re.sub(AMOUNT_PATTERN, "", fold(earlier)))
        earlier = re.sub(r"\b(?:mot nua|nua suat|nua phan)\b", "", earlier)
        amount_text = re.sub(r"^(?:con|xuong|len)\s+", "", text)
        swap_message = earlier + ". Chỉnh khẩu phần ăn của món đã chọn còn " + amount_text
    change = parse_meal_change(swap_message) if task == "swap" else None
    reference = swap_reference(swap_message) if task == 'swap' else None
    by_id = {item.id: item for item in plan.items}
    if context.item_id and context.item_id not in by_id:
        return error_reply(MealServiceError("NOT_FOUND"))
    match_text = text
    if change and change.dish and not continuation and change.dish in text:
        match_text = text[:text.rindex(change.dish)]
    named = referenced_items(plan, match_text)
    if reference and reference.source and reference.source not in {"nay", "do", "ay", "nay cua minh", "dang chon"} and not continuation:
        source_matches = [item for item in plan.items if re.search(
            r'(?<!\w)' + re.escape(reference.source) + r'(?!\w)', plain_name(item))]
        scoped = [item for item in source_matches if not meals or item.meal_type in meals]
        if reference.ambiguous_connector:
            # Do not let a likely 'sang' typo redirect a named lunch dish to
            # whichever unrelated recipe happens to occupy breakfast.
            scoped = source_matches
            if previous_meal:
                prior = [item for item in scoped if item.meal_type == previous_meal]
                scoped = prior or scoped
        elif not meals and previous_meal and len(scoped) > 1:
            prior = [item for item in scoped if item.meal_type == previous_meal]
            scoped = prior or scoped
        if reference.ambiguous_connector or len(scoped) != 1:
            choices = scoped or source_matches or [item for item in plan.items if not meals or item.meal_type in meals]
            payload['choices'] = [{'itemId': item.id, 'label': f'{LABELS[item.meal_type]} · {item.name}', 'action': 'swap'} for item in choices]
            payload['choiceInstruction'] = swap_message
            if len(scoped) == 1:
                item = scoped[0]
                payload['context'].update(item_id=item.id, meal_type=item.meal_type)
                question = f'Bạn muốn đổi {item.name} ở {LABELS[item.meal_type].lower()} sang {reference.replacement}, đúng không?'
            elif source_matches and meals and not scoped:
                question = 'Món bạn nêu không có trong bữa đó. Bạn muốn đổi món nào trong các lựa chọn bên dưới?'
            else:
                question = 'Mình chưa xác định chắc món cần đổi. Bạn chọn đúng món và bữa ăn bên dưới nhé.'
            return MealReply(question, payload, status='needs_clarification')
        named = scoped
    stored_reference = re.search(r"\b(?:thuc don|mon nay|mon do|phan nay|dang luu|dang xem)\b", text)
    if (not action and task in {"nutrition", "ingredients", "compare", "basis"} and not (named or meals or whole_day or stored_reference)
            and get_catalog().looks_like_lookup(message)):
        return None
    meal_items = [item for item in plan.items if not meals or item.meal_type in meals]
    specific_item = by_id.get(context.item_id)
    if task in {"show", "nutrition"} and "thuc don" in text and not (named or meals or re.search(r"\b(?:mon|phan) (?:nay|do)\b", text)):
        specific_item = None
    # The browser repeats the plan ID on every turn, but only an explicit
    # item click carries an item ID. Recover the preceding focus for ellipsis.
    follow_focus = (not whole_day and not meals and not named and not re.search(r"\b(?:thuc don|tong cong|toan bo)\b", text)
                    and (re.search(r"\b(?:mon|phan|bua) (?:nay|do|ay)\b|\b(?:con|vay)\b", text)
                         or task == "nutrition" and len(text.split()) <= 8
                         or task == "swap" and change.keep_recipe or continuation or quantity_reply))
    if follow_focus and previous_context.get("plan_id") == plan.id:
        if not specific_item and not re.search(r"\bbua (?:do|nay|ay)\b", text):
            specific_item = by_id.get(previous_context.get("item_id"))
        if not specific_item and previous_meal in LABELS:
            meals = [previous_meal]
            meal_items = [item for item in plan.items if item.meal_type == previous_meal]
    if continuation:
        allowed = {choice["itemId"] for choice in previous_choices}
        eligible = [by_id[choice["itemId"]] for choice in previous_choices if choice["itemId"] in by_id]
        selection = re.search(r"\b(\d+)\b", text)
        if explicit_choice:
            items = [by_id[context.item_id]] if context.item_id in by_id and context.item_id in allowed else []
        elif affirm_single:
            items = eligible
        elif selection:
            index = int(selection[1]) - 1
            items = [eligible[index]] if 0 <= index < len(eligible) else []
        else:
            items = [item for item in (named or meal_items) if item.id in allowed] if named or meals else []
        if not items:
            payload["choices"] = [{**choice, "label": f"{LABELS[by_id[choice['itemId']].meal_type]} · {by_id[choice['itemId']].name}"}
                                  for choice in previous_choices if choice["itemId"] in by_id]
            payload["choiceInstruction"] = swap_message
            return MealReply("Mình chưa nhận ra lựa chọn đó. Bạn chọn một món trong danh sách bên dưới nhé.", payload, status="needs_clarification")
    elif task == "compare":
        items = meal_items
    elif whole_day and task != "swap":
        items = []
    elif named:
        items = [item for item in named if not meals or item.meal_type in meals]
        if not items:
            return MealReply("Món bạn nêu không có trong bữa đó. Bạn chọn lại bữa hoặc món muốn hỏi nhé.", payload, status="needs_clarification")
    elif specific_item and (not meals or action and specific_item.meal_type in meals) and task not in {"rank", "summary", "targets"}:
        items = [specific_item]
    elif preference:
        items = [item for item in plan.items if item.id in previous_editor['itemIds']]
    else:
        items = meal_items if meals else []
    if meals and not items and not whole_day and task not in {"keep", "accept", "change_status"}:
        if english:
            return MealReply("The saved plan has no entry for " + ", ".join(labels[key].lower() for key in meals) + ".", payload)
        return MealReply("Thực đơn đang lưu chưa có " + ", ".join(LABELS[key].lower() for key in meals) + ".", payload)
    if change and action == "swap" and specific_item and specific_item not in items:
        return MealReply("Món bạn vừa chọn nằm ngoài yêu cầu đổi. Hãy chọn món thuộc bữa bạn muốn đổi nhé.", payload, status="needs_clarification")
    if len(items) == 1:
        payload["context"]["item_id"] = items[0].id
        payload["context"]["meal_type"] = items[0].meal_type
    elif len(meals) == 1:
        payload["context"]["meal_type"] = meals[0]
    payload["selectedItemIds"] = [item.id for item in items]
    pending = pending_meal(history, plan.id)
    previous_view = last.get("meal_view") or (last.get("meal_result") or {}).get("view")
    if task == "keep":
        if english:
            return MealReply("The saved meal plan stays as it is. The pending preview has been canceled.", payload, cancel_pending=True)
        return MealReply("Được nhé, mình giữ nguyên thực đơn đang lưu và dừng phương án xem trước trong cuộc trò chuyện này.", payload, cancel_pending=True)
    if task in {"change_status", "accept"}:
        if plan.catalog_version == 'java-catalog-unversioned' and previous_editor and plan.version == previous_editor.get("baseVersion"):
            return MealReply('Thay đổi không được lưu chỉ bằng lời nhắn đồng ý. Bạn bấm chọn món trong thẻ đổi món, chọn phương án, xem trước rồi bấm Áp dụng thay đổi. Bạn có thể mở Xem thực đơn để đối chiếu bản đang lưu.', payload)
        if pending and plan.version == pending.get("baseVersion") and pending.get("expiresAt", 0) > time.time():
            confirmed = re.fullmatch(r"(?:(?:u|vang|ok|dong y|duoc)[, ]+)?(?:ap dung|luu|chot) (?:phuong an|de xuat|thay doi)(?: nay| do)?(?: di| nhe| luon)?[.! ]*", text)
            if task == "accept" and confirmed and apply_confirmed:
                try:
                    updated = apply_confirmed(owner, ApplySwap(plan_id=plan.id, base_version=plan.version,
                                                               proposal_id=pending["id"]), authorization)
                except MealServiceError as error:
                    return error_reply(error, payload=payload)
                payload.update(plan=updated.plan.model_dump(mode="json"), view="applied")
                payload["context"]["plan_version"] = updated.plan.version
                return MealReply(f"Đã áp dụng phương án bạn vừa xác nhận. Thực đơn ngày {plan.date:%d/%m/%Y} hiện là phiên bản {updated.plan.version}.",
                                 payload, cancel_pending=True)
            payload["pending"] = pending
            return MealReply("Chưa nhé, phương án vẫn đang chờ. Bạn bấm Áp dụng trên thẻ xem trước để lưu thay đổi.", payload)
        if pending and plan.version == pending.get("baseVersion"):
            return MealReply("Phương án xem trước đã hết hạn. Bạn có thể yêu cầu một phương án mới để xem và áp dụng.", payload)
        return MealReply(f"Thực đơn đang lưu là phiên bản {plan.version}. Hiện cuộc trò chuyện không có phương án chờ áp dụng.", payload)
    if task == "capabilities":
        if snapshot.data_mode == "http":
            return MealReply("Bạn có thể nhắn “Tạo thực đơn cho ngày mai”, xem từng bữa, tra dinh dưỡng và nguyên liệu hoặc đổi một món. Khi muốn lưu, bạn xác nhận ở ngay trong hội thoại.", payload)
        if plan.catalog_version == "named-demo-v1":
            return MealReply("Bạn có thể xem các bữa, hỏi số dinh dưỡng hoặc nguồn của từng món. Bản minh họa hiện chưa lưu thay đổi món hay khẩu phần.", payload)
        return MealReply("Mình giúp bạn xem thực đơn đang lưu, hỏi số liệu và thành phần món ăn, rồi xem trước phương án đổi một món. Bạn kiểm tra và bấm Áp dụng khi muốn lưu. Phần tạo thực đơn mới chưa được kết nối nhé.", payload)
    if task == "price":
        return MealReply("Danh mục món chưa có giá. Mình chưa tính được chi phí của thực đơn này. Bạn có thể hỏi danh sách nguyên liệu cần mua để đối chiếu với giá nơi bạn mua.", payload, status="insufficient_evidence")
    if task == "shopping_location":
        return MealReply('Open the shopping list for this plan using the link below. You can also find “Danh sách mua sắm” in the app menu.', payload)
    if task == "shopping":
        scope = items if meals or named else plan.items
        names = list(dict.fromkeys(ingredient.name for item in scope for ingredient in item.ingredients))
        if english:
            if not names:
                return MealReply("The selected dishes have no ingredient list to use for shopping.", payload, status="insufficient_evidence")
            answer = f"Shopping list for {plan.date:%d/%m/%Y}:\n" + "\n".join(f"• {name}" for name in names)
            if any(not item.ingredients_complete for item in scope):
                answer += "\nSome dishes have incomplete ingredient lists."
            return MealReply(answer, payload)
        if not names:
            return MealReply("Các món đang chọn chưa có danh sách nguyên liệu để lập danh sách đi chợ.", payload, status="insufficient_evidence")
        subject = " và ".join(LABELS[meal].lower() for meal in meals) if meals else "thực đơn"
        answer = f"Nguyên liệu cần mua cho {subject} ngày {plan.date:%d/%m/%Y}: " + ", ".join(names) + "."
        if any(not item.ingredients_complete for item in scope):
            answer += " Một số món chưa có danh sách nguyên liệu đầy đủ."
        return MealReply(answer, payload)
    if task == "profile":
        if snapshot.data_mode == "http":
            return MealReply("Mình đang dùng hồ sơ bạn đã lưu để đọc thực đơn. Bạn có thể sửa thông tin cá nhân, dị ứng và sở thích tại trang Hồ sơ; thông tin này chưa được cập nhật chỉ bằng lời nhắn trong chat.", payload)
        return MealReply(f"Mình đang đọc hồ sơ phiên bản {profile.profile_version} gắn với thực đơn này. Hồ sơ và mục tiêu do dịch vụ của nhóm cung cấp; mình chưa tự cập nhật chúng qua lời nhắn trong chat.", payload)
    if task == "missing_value":
        return MealReply("Không nhé. Ô chưa có dữ liệu khác với số 0, nên mình sẽ ghi rõ là chưa biết và chưa kết luận đủ hay thiếu chất đó.", payload)
    if task == "summary" or task == "rephrase" and previous_view != "explain":
        count, energy = len({item.meal_type for item in plan.items}), plan.totals.energy_kcal
        summary = f"Thực đơn mẫu này có {count} bữa" + (f", tổng {number(energy)} kcal." if energy is not None else ".") + (" Bạn có thể hỏi về từng món và số dinh dưỡng; lượng ăn chưa được cá nhân hóa theo hồ sơ." if plan.catalog_version == "named-demo-v1" else " Bạn có thể xem từng món và thử đổi món; các số này chưa phải khẩu phần cá nhân đã được xác minh.")
        return MealReply(summary if snapshot.data_mode == "mock" else
                         f"Thực đơn ngày {plan.date:%d/%m/%Y} có {count} bữa với {len(plan.items)} món"
                         + (f", tổng {number(energy)} kcal." if energy is not None else "."), payload)
    if task == "swap" and plan.catalog_version == "named-demo-v1" and re.search(ALTERNATIVE, text):
        current = items or plan.items
        when = LABELS[meals[0]] if len(meals) == 1 else "Thực đơn"
        names = ", ".join(item.name for item in current)
        return MealReply(
            f"{when} mẫu đang có {names}. Bản minh họa chưa hỗ trợ đổi món, "
            "nên mình chưa có phương án khác để bạn chọn.",
            payload, status="integration_required", cancel_pending=bool(pending),
        )
    if task == "swap" and plan.catalog_version == 'java-catalog-unversioned':
        # This is an editor handoff, not an optimizer proposal or a write.
        # The shared frontend form calls Gateway checked preview/apply only
        # after the user selects a catalog dish/portion and confirms.
        if not context.plan_id:
            if english:
                return MealReply("Select a saved meal plan first. Then choose a dish to preview a change.", payload, status="needs_clarification")
            return MealReply('Bạn chọn thực đơn muốn đổi ở đầu trang trước nhé. Sau đó mình sẽ hiện các món để bạn chọn, xem trước và xác nhận; hiện chưa thay đổi thực đơn.', payload, status='needs_clarification')
        candidates = items or plan.items
        same_source = (previous_editor and previous_editor.get('planId') == plan.id
                       and previous_editor.get('baseVersion') == plan.version
                       and {item.id for item in candidates} == set(previous_editor.get('itemIds', [])))
        excluded = list(previous_editor.get('excludedTerms', [])) if same_source else []
        dislike = re.search(r"(?:không\s+(?:(?:muốn|thích)\s+)?(?:ăn|dùng)|không\s+thích|khong\s+(?:(?:muon|thich)\s+)?(?:an|dung)|khong\s+thich)\s+(.+)", swap_message, re.I)
        if dislike:
            term = ingredient_term(re.split(r"\s+(?:vào|buổi|bữa|hôm|nữa|trong|vao|buoi|bua|hom|nua|trong)\b", dislike[1], maxsplit=1, flags=re.I)[0])
            if term:
                excluded = [term]
                matching = [item for item in candidates if any(
                    re.search(r"(?<!\w)"+re.escape(fold(term) if term.isascii() else term)+r"(?!\w)", fold(name) if term.isascii() else name, re.I)
                    for name in [item.name, *[ingredient.name for ingredient in item.ingredients]]
                )]
                if matching:
                    candidates = matching
                elif not items or len(items) > 1:
                    return MealReply("Mình chưa xác định được món có thành phần bạn nêu trong bữa đã chọn. Bạn cho mình tên món muốn đổi nhé.", payload, status="needs_clarification")
        amount = change.amount if change else None
        if change.unknown or change.numeric_nutrient or (change.exclusion and not excluded):
            return MealReply("Mình chưa thể kiểm tra đầy đủ điều kiện bạn vừa nêu khi đổi món. Bạn có thể chọn món thay cụ thể, số suất, hoặc yêu cầu tăng/giảm một chất có số liệu.", payload, status="needs_clarification")
        if amount and amount[1] != "serving":
            return MealReply("Thực đơn này lưu khẩu phần theo suất. Bạn muốn đổi thành bao nhiêu suất?", payload, status="needs_clarification")
        if (amount and not 0.5 <= amount[0] <= 3) or (change.relative_amount is not None and change.relative_amount <= 0):
            return MealReply("Khẩu phần cần nằm trong khoảng 0,5 đến 3 suất. Bạn muốn chỉnh thành bao nhiêu suất?", payload, status="needs_clarification")
        keys = {"energy_kcal": "energyKcal", "protein_g": "proteinG", "fat_g": "fatG",
                "carbohydrate_g": "netCarbG", "fiber_g": "fiberG", "sodium_mg": "sodiumMg"}
        payload['editor'] = {'planId': plan.id, 'baseVersion': plan.version,
                             'itemIds': [item.id for item in candidates], 'instruction': swap_message,
                             'excludedTerms': excluded,
                             **({'keepDish': True} if change.keep_recipe else {}),
                             **({'replaceDish': True} if not change.keep_recipe and (change.dish or dislike or preference or
                                 re.search(r"\b(?:doi|thay) (?:mot )?mon\b", fold(swap_message)) and "khau phan" not in fold(swap_message)) else {}),
                             **({'servingDirection': change.amount_direction} if change.amount_direction else {}),
                             **({'servingFactor': float(change.relative_amount)} if change.relative_amount is not None else {}),
                             **({'nutrientDirections': {keys[key]: direction for key, direction in change.nutrient_directions},
                                 'wholeDay': change.whole_day} if change.nutrient_directions else {}),
                             **({'preferredTerms': [ingredient_term(reference.replacement)]} if reference and change and change.dish else {}),
                             **({'requestedServings': float(amount[0])} if amount and amount[1] == 'serving' else {})}
        payload['choices'] = []
        if preference:
            # Refine the destination while preserving the source and earlier
            # exclusions/portion/nutrient constraints; never reparse an old target.
            payload['editor'] = {**previous_editor, **payload['editor'], 'preferredTerms': [preference],
                                 'keepDish': False, 'replaceDish': True, 'instruction': previous_editor['instruction'] + '. Muốn ăn ' + preference}
        if len(candidates) == 1:
            payload["context"].update(item_id=candidates[0].id, meal_type=candidates[0].meal_type)
        if (any(fold(term) in {'ca', 'fish'} for term in payload['editor'].get('preferredTerms', []))
                and any(fold(label) in {'hai san', 'allergen_seafood'} for label in profile.allergies or [])):
            return MealReply('Hồ sơ của bạn ghi dị ứng hải sản, chưa rõ có bao gồm cá hay không. '
                             'Cần làm rõ thông tin dị ứng trong hồ sơ trước khi đề xuất món cá. '
                             'Mình chưa thay đổi thực đơn.', payload, status='needs_clarification',
                             cancel_pending=bool(previous_editor or pending))
        if english:
            portion_only = change.keep_recipe or bool(re.search(r"\b(?:portion|serving)(?: size)?\b", fold(swap_message))
                                and not re.search(r"\b(?:swap|replace|substitute)\b", fold(swap_message)))
            if portion_only:
                payload["editor"]["keepDish"] = True
            scope = f" at {labels[meals[0]].lower()}" if len(meals) == 1 else ""
            return MealReply(
                f"Select a dish{scope} below. "
                + ("Adjust its serving size." if portion_only else "Choose a replacement dish in the editor.")
                + " Select “Xem trước thay đổi” (Preview changes) to review it, then “Áp dụng thay đổi” (Apply changes) to save.",
                payload, cancel_pending=bool(previous_editor or pending),
            )
        subject = f'món {candidates[0].name} ở {LABELS[candidates[0].meal_type].lower()}' if len(candidates) == 1 else 'món muốn thay trong danh sách bên dưới'
        return MealReply(f"Mình hiểu bạn muốn đổi {subject}. Chọn món hoặc khẩu phần thay thế để xem trước. Sau khi hệ thống kiểm tra, bạn bấm Áp dụng thay đổi để lưu; hiện thực đơn chưa thay đổi.", payload, cancel_pending=bool(previous_editor or pending))
    if english and task == "ingredients":
        rows = []
        scoped = items or plan.items
        for item in scoped:
            names = ", ".join(ingredient.name for ingredient in item.ingredients)
            detail = names or "no ingredient data"
            if names and not item.ingredients_complete:
                detail += " (list incomplete)"
            rows.append(f"• {item.name}: {detail}")
        return MealReply("Ingredients in the saved plan:\n" + "\n".join(rows), payload,
                         status="answered" if any(item.ingredients for item in scoped) else "insufficient_evidence")
    if task == "ingredients" and snapshot.data_mode == "http" and len(meals) == 1 and len(items) > 1 and not named:
        rows = []
        for item in items:
            names = ", ".join(ingredient.name for ingredient in item.ingredients)
            detail = names if item.ingredients_complete else (names + " (danh sách còn thiếu)" if names else "chưa có danh sách")
            rows.append(f"• {item.name}: {detail}.")
        return MealReply(f"Nguyên liệu {LABELS[meals[0]].lower()} ngày {plan.date:%d/%m/%Y}:\n" + "\n".join(rows), payload)
    if task in {"swap", "ingredients", "source", "basis", "portion"} and len(items) != 1:
        choices = items or plan.items
        payload["choices"] = [{"itemId": item.id, "label": f"{LABELS[item.meal_type]} · {item.name}", "action": task} for item in choices]
        payload["choiceInstruction"] = swap_message
        question = "Bạn muốn đổi món nào?" if task == "swap" else "Bạn muốn xem thông tin của món nào?"
        return MealReply(question + " Chọn một món bên dưới nhé.", payload, status="needs_clarification",
                         cancel_pending=task == "swap" and bool(pending))
    if task in {"source", "basis", "portion"}:
        item = items[0]
        if task == "source":
            answer = "Số của món này lấy từ ví dụ trong tài liệu recom.docx để thử ứng dụng, chưa phải số đo dinh dưỡng món ăn thật nhé." if snapshot.data_mode == "mock" and plan.catalog_version != "named-demo-v1" else "Nguồn số liệu được lưu cùng món này: " + "; ".join(item.source_refs)
        elif task == "basis":
            states = {"cooked": "khối lượng đã nấu chín", "raw": "khối lượng nguyên liệu sống", "ready_to_eat": "lượng ăn ngay", "unknown": "chưa xác định là sống hay chín"}
            answer = f"Phần ăn này được ghi là {states[item.state]}. " + ("Vì vậy mình chưa thể dùng số của một suất để tính cho gram nguyên liệu trước nấu nhé." if item.state == "unknown" else "Khi cân thực phẩm, bạn cần dùng đúng trạng thái này để đối chiếu.")
        else:
            asking_grams = re.search(r"\b(?:gram|gam|bao nhieu g|may g)\b", text)
            answer = f"Phần {item.name} đang lưu là {portion(item)}."
            if asking_grams and item.unit != "g":
                answer += " Mình chưa có khối lượng tính bằng gram cho phần ăn này."
            prior_item = by_id.get(previous_context.get('item_id')) if previous_context.get('plan_id') == plan.id else None
            if prior_item and prior_item.id != item.id and re.search(r'\b(?:cung|giong|khac) loai\b', text):
                relation = 'Cùng loại với' if prior_item.recipe_id == item.recipe_id else 'Khác loại với'
                answer += (f" {relation} {prior_item.name.lower()} ở "
                           f"{LABELS[prior_item.meal_type].lower()} ({portion(prior_item)}).")
        return MealReply(answer, payload)
    if task == "swap":
        item = items[0]
        if plan.catalog_version == "named-demo-v1":
            hypothetical = named_portion_reply(item, change, payload)
            if hypothetical:
                return hypothetical
            return MealReply(
                f"Phần đang hiển thị là {portion(item)} {item.name.lower()}. Bản minh họa chưa đủ dữ liệu thành phần để đổi món. "
                "Bạn có thể hỏi số kcal của một lượng cụ thể để so với phần hiện tại.",
                payload, status="integration_required", cancel_pending=bool(pending),
            )
        if change.keep_recipe and change.requested_amount(item) is None and not change.exclusion:
            direction = {-1: "giảm", 1: "tăng", 0: "chỉnh"}[change.amount_direction]
            question = f"Phần {item.name} đang là {portion(item)}. Bạn muốn {direction} còn bao nhiêu {UNITS[item.unit]}?"
            if change.amount and change.amount[1] != item.unit:
                question = f"Món này được lưu theo {UNITS[item.unit]}. Bạn cho mình số lượng theo đơn vị này để kiểm tra nhé."
            payload["choiceInstruction"] = swap_message
            return MealReply(question, payload, status="needs_clarification", cancel_pending=bool(pending))
        try:
            proposal = gateway.preview(owner, SwapRequest(plan_id=plan.id, base_version=plan.version, item_id=item.id, instruction=swap_message), authorization)
        except MealServiceError as error:
            if error.code == "NO_FEASIBLE_PLAN" and change.keep_recipe:
                reply = MealReply(f"Mình chưa tìm được phương án thay đổi phần {item.name} đến lượng bạn yêu cầu trong các giới hạn hiện tại. Phần đang lưu là {portion(item)}.", payload, status="needs_clarification")
            elif error.code == "NO_FEASIBLE_PLAN" and (change.dish or change.nutrient_directions or change.unknown or change.exclusion or change.numeric_nutrient):
                reply = MealReply(f"Mình chưa tìm được món thay vừa đáp ứng yêu cầu đó, vừa giữ các điều kiện của thực đơn. {item.name} vẫn là món đang lưu.", payload, status="needs_clarification")
            elif error.code == "NO_FEASIBLE_PLAN" and snapshot.data_mode == "mock":
                reply = MealReply(
                    f"Bản mẫu chưa có món thay cho {item.name.lower()} ở {LABELS[item.meal_type].lower()}. "
                    f"Phần đang lưu là {portion(item)}. Nếu muốn thay đổi lượng, bạn có thể cho mình số {UNITS[item.unit]} mới để kiểm tra.",
                    payload, status="needs_clarification",
                )
            else:
                reply = error_reply(error, mock=snapshot.data_mode == "mock", payload=payload)
            reply.cancel_pending = bool(pending)
            return reply
        payload["proposal"] = proposal.model_dump(mode="json")
        replacement = next(after for after in proposal.plan.items if after.id == item.id)
        fields = [key for key, _ in change.nutrient_directions] or ["energy_kcal"]
        payload["nutrientKeys"] = fields
        scope = "Tổng cả ngày" if change.whole_day else LABELS[item.meal_type]
        before_values, after_values = (plan.totals, proposal.plan.totals) if change.whole_day else (item.nutrients, replacement.nutrients)
        differences = [
            f"{NUTRIENTS[key][0].lower()} từ {number(getattr(before_values, key))} xuống {number(getattr(after_values, key))} {NUTRIENTS[key][1]}"
            if getattr(after_values, key) < getattr(before_values, key)
            else f"{NUTRIENTS[key][0].lower()} từ {number(getattr(before_values, key))} lên {number(getattr(after_values, key))} {NUTRIENTS[key][1]}"
            for key in fields if getattr(before_values, key) is not None and getattr(after_values, key) is not None
            and getattr(before_values, key) != getattr(after_values, key)
        ]
        label = "Xem trước bản mẫu" if snapshot.data_mode == "mock" else "Xem trước"
        if snapshot.data_mode == "mock" and change.keep_recipe and change.requested_amount(item) is None:
            label = "Xem trước một mức thử trên bản mẫu"
        description = f"{item.name} → {replacement.name}"
        if item.recipe_id == replacement.recipe_id and item.amount != replacement.amount:
            direction = "xuống" if replacement.amount < item.amount else "lên"
            description = f"{item.name} từ {portion(item)} {direction} {portion(replacement)}"
        summary = f"{label} – {description}."
        if differences:
            summary += f" {scope} có " + " và ".join(differences) + "."
        total_before, total_after = plan.totals.energy_kcal, proposal.plan.totals.energy_kcal
        if not change.whole_day and "energy_kcal" in fields and total_before is not None and total_after is not None and total_before != total_after:
            summary += f" Tổng cả ngày từ {number(total_before)} xuống {number(total_after)} kcal." if total_after < total_before else f" Tổng cả ngày từ {number(total_before)} lên {number(total_after)} kcal."
        return MealReply(summary + " Mình chưa lưu thay đổi. Bấm Áp dụng nếu bạn chọn phương án này.", payload,
                         cancel_pending=bool(pending))
    if task == "ingredients":
        item = items[0]
        if not item.ingredients:
            return MealReply(f'Chưa có danh sách nguyên liệu của {item.name}. Mình không suy đoán thành phần hoặc dị ứng từ tên món.', payload, status='insufficient_evidence')
        if plan.catalog_version == "named-demo-v1":
            return MealReply(f"Mình có bản ghi dinh dưỡng của {item.name}, nhưng chưa có danh sách nguyên liệu đầy đủ để xác nhận thành phần hoặc dị ứng. Bạn có thể xem nguồn số liệu trong chi tiết món.", payload)
        return MealReply(f"{item.name} gồm: " + ", ".join(i.name for i in item.ingredients) + (". Đây là nguyên liệu giả lập của bản thử nhé." if snapshot.data_mode == "mock" else ".") + (" Danh sách còn thiếu nên chưa đủ để kiểm tra dị ứng." if not item.ingredients_complete else ""), payload)
    if task in {"nutrition", "compare", "rank"}:
        requested = nutrient_fields(text)
        unknown = missing_nutrients(message)
        if task == "nutrition" and not english and not unknown and (mixed := mixed_scope_nutrition(message, plan)):
            answer, payload["nutrientKeys"], payload["selectedItemIds"] = mixed
            if re.search(ALL_DAY, text):
                payload["selectedItemIds"] = []
            return MealReply(answer, payload)
        if task == "nutrition" and not requested and not unknown and history and previous_view in {"nutrition", "compare"} and meals:
            requested = last.get("meal_nutrients") or last_result.get("nutrientKeys") or nutrient_fields(fold(history[-1]["question"]))
        dishes = ""
        if task == "nutrition" and len(meals) == 1 and items and re.search(
            ENGLISH_MEAL_CONTENTS if english else MEAL_CONTENTS, text
        ):
            payload["showDishes"] = True
            dish_portion = english_portion if english else portion
            names = ", ".join(f"{dish_portion(item)} {item.name}" for item in items)
            dishes = f"{labels[meals[0]]} {'includes' if english else 'gồm'} {names}.\n"
        payload["nutrientKeys"] = requested or ([] if unknown else list(Nutrients.model_fields))
        if unknown and not requested:
            return MealReply(dishes + "Mình chưa có dữ liệu " + ", ".join(unknown) + " của thực đơn này nên chưa trả con số được."
                + (" Mình cũng không suy lượng đường từ carbohydrate nhé." if "đường tổng" in unknown else ""), payload, status="insufficient_evidence")
        requested = requested or (["energy_kcal"] if task in {"compare", "rank"} else list(Nutrients.model_fields))
        payload["nutrientKeys"] = requested
        if task == "rank":
            key = requested[0]
            label, unit, _ = meal_nutrient(key, items or plan.items)
            if re.search(r"\b(?:mon nao|(?:which|what) dish)\b", text):
                groups = [(item.name, item.nutrients) for item in items or plan.items]
            else:
                groups = [(labels[meal], sum_nutrients([item for item in plan.items if item.meal_type == meal]))
                          for meal in LABELS if any(item.meal_type == meal for item in plan.items)]
            values = [(name, getattr(totals, key)) for name, totals in groups]
            if any(value is None for _, value in values):
                if english:
                    return MealReply("The saved plan doesn't have enough nutrient data to rank those dishes or meals.", payload, status="insufficient_evidence")
                return MealReply(f"Mình chưa có đủ số liệu {inline_label(label)} để xếp theo yêu cầu.", payload, status="insufficient_evidence")
            least = bool(re.search(r"\b(?:(?:it|thap) nhat|least|lowest)\b", text))
            limit = (min if least else max)(value for _, value in values)
            leaders = [name for name, value in values if value == limit]
            if english:
                nutrient = english_nutrient(key, items or plan.items)
                return MealReply(f"{' and '.join(leaders)} {'has' if len(leaders) == 1 else 'have'} "
                                 f"the {'least' if least else 'most'} {nutrient}, "
                                 f"at {limit:g} {unit} based on the saved portions.", payload)
            names = " và ".join(leaders)
            return MealReply(f"{names} {'ít' if least else 'nhiều'} {inline_label(label)} nhất, với {number(limit)} {unit} theo phần ăn đang lưu.", payload)
        if task == "compare":
            key = requested[0]
            label, unit, _ = meal_nutrient(key, [item for item in plan.items if item.meal_type in meals])
            values = [(meal, getattr(sum_nutrients([item for item in plan.items if item.meal_type == meal]), key)) for meal in meals]
            if len(values) == 2 and all(value is not None for _, value in values):
                (a, av), (b, bv) = values
                if english:
                    nutrient = english_nutrient(key, items or plan.items)
                    return MealReply(f"{labels[a]} has {av:g} {unit} of {nutrient}. "
                                     f"{labels[b]} has {bv:g} {unit} of {nutrient}.", payload)
                higher, lower = (a, b) if av > bv else (b, a)
                conclusion = (f"{LABELS[higher]} có {inline_label(label)} nhiều hơn {LABELS[lower].lower()} {number(abs(av - bv))} {unit}."
                              if av != bv else f"Hai bữa có lượng {inline_label(label)} bằng nhau.")
                return MealReply(f"{conclusion} {LABELS[a]} có {number(av)} {unit}, còn {LABELS[b].lower()} có {number(bv)} {unit}.", payload)
            return MealReply("The saved plan doesn't have comparable values for those meals." if english else
                             "Mình chưa có đủ số liệu cùng một chỉ tiêu của hai bữa để so sánh nhé.", payload, status="insufficient_evidence")
        values = sum_nutrients(items) if items else plan.totals
        if english:
            scope = labels[meals[0]].lower() if len(meals) == 1 else "the whole day"
            if specific_item and items == [specific_item]:
                scope = specific_item.name
            metrics = []
            for key in requested:
                value = getattr(values, key)
                nutrient = english_nutrient(key, items or plan.items)
                unit = NUTRIENTS[key][1]
                metrics.append(f"{value:g} {unit} of {nutrient}" if value is not None else f"no recorded value for {nutrient}")
            return MealReply(f"{dishes}In the saved plan, {scope} has " + ", ".join(metrics) + ".", payload)
        if len(requested) == 1 and not unknown:
            key = requested[0]
            label, unit, _ = meal_nutrient(key, items or plan.items)
            value = getattr(values, key)
            if meals and len(meals) == 1 and (len(items) > 1 or not named and not specific_item):
                subject = LABELS[meals[0]]
            else:
                subject = " và ".join(item.name for item in items) if items else "Cả ngày"
            if value is None:
                return MealReply(f"{dishes}Mình chưa có dữ liệu {inline_label(label)} của {subject.lower()} nên chưa đánh giá được đã đủ hay chưa, hoặc nhiều hay ít.", payload, status="insufficient_evidence")
            basis = "theo phần ăn đang lưu" if items else "theo thực đơn đang lưu"
            nutrient = "" if key == "energy_kcal" else f" {inline_label(label)}"
            return MealReply(f"{dishes}{subject} có {number(value)} {unit}{nutrient} {basis}.", payload)
        heading = labels[meals[0]] if dishes else "; ".join(item.name for item in items) or "Cả ngày"
        lines = [heading + ":"]
        for key in requested:
            label, unit, _ = meal_nutrient(key, items or plan.items)
            value = getattr(values, key)
            lines.append(f"• {label}: " + ("chưa có dữ liệu để kết luận đã đủ hay chưa, hoặc nhiều hay ít" if value is None else f"{number(value)} {unit}"))
        if unknown:
            lines.append("Mình chưa có dữ liệu " + ", ".join(unknown) + ".")
        return MealReply(dishes + "\n".join(lines) + "\nĐây là số theo phần ăn đang lưu nhé.", payload)
    if task == "targets":
        if plan.catalog_version == "named-demo-v1":
            return MealReply("Thực đơn minh họa này chưa có mục tiêu dinh dưỡng cá nhân. Tổng kcal chỉ là tổng các phần ăn mẫu đang hiển thị, không phải mức bạn được khuyến nghị ăn mỗi ngày.", payload)
        energy, bounds = plan.totals.energy_kcal, plan.target.bounds["energy_kcal"]
        if energy is None:
            return MealReply("Mình chưa có đủ tổng năng lượng để so với mục tiêu nhé.", payload, status="insufficient_evidence")
        low, high = bounds.minimum, bounds.maximum
        within = (low is None or energy >= low) and (high is None or energy <= high)
        span = f"{number(low)}–{number(high)} kcal" if low is not None and high is not None else f"từ {number(low)} kcal" if low is not None else f"không quá {number(high)} kcal"
        return MealReply(f"Cả ngày có {number(energy)} kcal, {'nằm trong' if within else 'chưa nằm trong'} khoảng mục tiêu {span}. " + ("Đây là mục tiêu ví dụ để thử ứng dụng, chưa phải mức đã xác định riêng cho sức khỏe của bạn." if snapshot.data_mode == "mock" else "Mục tiêu này do dịch vụ hồ sơ cung cấp, mình không tự thay đổi."), payload)
    if task == "rephrase":
        if plan.catalog_version == "named-demo-v1":
            return MealReply("Đây là các món và lượng ăn được chọn sẵn để demo. Mình cộng số dinh dưỡng từ dữ liệu nguồn; chưa kết luận lượng ăn này phù hợp riêng với bạn.", payload)
        return MealReply("Nói ngắn gọn nhé: bản thử chọn món để cộng lại vừa khoảng đã đặt cho cả ngày. Điều đó chưa đủ để nói món này hợp riêng với bạn.", payload)
    if task == "explain":
        if plan.catalog_version == "named-demo-v1":
            return MealReply("Các món được chọn sẵn để demo hỏi đáp, chưa được tối ưu theo hồ sơ, sở thích hoặc dị ứng của bạn. Thay đổi thông tin người dùng không tự đổi các lượng ăn mẫu này.", payload)
        return MealReply("Trong bản thử, món này được chọn để tổng cả ngày nằm trong khoảng đã đặt. Mình chưa biết nó có hợp riêng với sức khỏe và sở thích của bạn hay không." if snapshot.data_mode == "mock" else "Mình xem được thực đơn đang lưu, nhưng chưa có lý do chọn riêng từng món nên chưa thể giải thích vì sao món này được chọn cho bạn.", payload)
    displayed = items or plan.items
    if task == 'show':
        payload['selectedItemIds'] = [item.id for item in displayed]
    groups = {meal: [item for item in displayed if item.meal_type == meal] for meal in LABELS}
    if english:
        lines = [f"{labels[meal]}: " + ", ".join(
            f"{english_portion(item)} {item.name}" for item in group
        ) for meal, group in groups.items() if group]
        return MealReply(f"Saved meal plan for {plan.date:%d/%m/%Y}\n" + "\n".join(lines), payload)
    detail = "\n".join(f"{LABELS[meal]} gồm " + ", ".join(f"{portion(item)} {item.name}" for item in group) + "." for meal, group in groups.items() if group)
    prefix = "Trong thực đơn mẫu:\n" if snapshot.data_mode == "mock" else ""
    if lookup_date:
        prefix = f"Thực đơn ngày {plan.date:%d/%m/%Y}:\n"
    if snapshot.data_mode == "http" and re.search(r"\bthuc don mau\b", text):
        prefix = f"Đây là thực đơn đã lưu ngày {plan.date:%d/%m/%Y}.\n"
    return MealReply(prefix + detail, payload)
