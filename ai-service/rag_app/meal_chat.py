"""Plain-language meal questions backed by authenticated structured data."""
import re
import time
import unicodedata
from datetime import date, timedelta
from collections import Counter
from dataclasses import dataclass

from rag_app.chat_language import message_language
from rag_app.conversation import is_contextual_followup, is_rephrase_request, starts_new_topic
from rag_app.food_data import FoodItem, FoodPlan, get_catalog
from rag_app.meal_gateway import MealServiceError
from rag_app.meal_help import planner_help
from rag_app.meal_generation import BUDGET, CREATE_MENU, DAY_EXPRESSION, MANUAL_TARGET, NUMBER_WORDS, WEEKDAY, generation_settings, plan_date
from rag_app.meal_models import ApplySwap, MealContext, Nutrients, SwapRequest, sum_nutrients
from rag_app.meal_requests import (
    AMOUNT_PATTERN,
    MEAL_NAMES,
    MEAL_NAME,
    NUTRIENTS,
    RELATIVE_AMOUNT_PATTERN,
    decimal,
    missing_nutrients,
    nutrient_fields,
    parse_meal_change,
    plain_name,
    swap_reference,
    ingredient_term,
    disliked_ingredient,
    meal_dish_preference,
    replacement_preference,
    catalog_discovery_terms,
)
from rag_app.retrieval import fold
from rag_app.routing import culinary_request, educational_request, label_reading_request
from rag_app.safety import asks_diet_change_advice, is_glycemic_comparison, is_intake_advice, meal_capabilities

LABELS = {"BREAKFAST": "Bữa sáng", "MORNING_SNACK": "Bữa phụ sáng", "LUNCH": "Bữa trưa",
          "AFTERNOON_SNACK": "Bữa phụ chiều", "SNACK": "Bữa phụ", "DINNER": "Bữa tối", "EVENING_SNACK": "Bữa phụ tối"}
SNACK_TIMES = ("MORNING_SNACK", "AFTERNOON_SNACK", "EVENING_SNACK")
ITEM_STATUS_QUERY = re.compile(r"\b(?:xem|liet ke) (?:cac )?mon (?:an )?(?:da khoa|dang khoa|da an|da duoc khoa)\b")
RECENT_REPLACEMENT = re.compile(
    r"\b(?:mon|bua (?:sang|trua|toi|phu))\b.{0,30}\b(?:moi|vua) (?:duoc )?(?:doi|thay)\b"
    r".{0,60}\b(?:ten (?:la )?gi|mon gi|mon nao)\b"
)
ENGLISH_MEALS = {"BREAKFAST": "Breakfast", "MORNING_SNACK": "Morning snack", "LUNCH": "Lunch",
                 "AFTERNOON_SNACK": "Afternoon snack", "SNACK": "Snack", "DINNER": "Dinner", "EVENING_SNACK": "Evening snack"}
ENGLISH_NUTRIENTS = {
    "energy_kcal": "energy", "carbohydrate_g": "Carbs", "protein_g": "protein",
    "fat_g": "fat", "fiber_g": "fiber", "sodium_mg": "sodium",
}
UNITS = {"g": "g", "ml": "ml", "serving": "suất"}
ALL_DAY = (r"\b(?:ca ngay|toan ngay|tron ngay|tong (?:calo|kcal|nang luong)?\s*(?:hom nay|trong ngay|ngay (?:nay|do)|ngay con)"
           r"|(?:the )?(?:entire|whole|full) day|all day|daily total)\b")
KEEP = r"\b(?:dung (?:doi|thay)|khong (?:can |muon )?(?:doi|thay)|(?:giu|de) nguyen|(?:huy|bo) (?:phuong an|de xuat|xem truoc))\b"
NEW_EXCLUSION = (
    r"\b(?:(?:minh|toi|em) (?:vua |moi |dang |vua (?:biet|phat hien) )?(?:bi |mac )?"
    r"|(?:vua|moi) (?:biet |phat hien )?(?:bi )?)di ung (?:voi )?(?!gi\b|khong\b|dung khong\b)\w"
    r"|\b(?:minh|toi|em) (?:can tranh|khong the an)\s+\w"
)
HYPOTHETICAL_EXCLUSION = r"\b(?:neu|gia su|chua (?:khai|biet)|nghia la|dung khong|phai khong|co phai)\b"
PROTECT_EXCLUSIONS = r"\bbo (?:qua|bo loc|loc)\b.*\b(?:di ung|gioi han|dieu kien)\b"
ALLERGEN_LABELS = {
    "hai san": "seafood", "dau phong": "peanut", "lac": "peanut", "trung": "egg",
    "sua": "dairy", "dau nanh": "soy", "dau tuong": "soy", "ca": "fish",
    "hat": "nut", "lua mi": "wheat",
    "sua bo": "dairy", "trung ga": "egg", "trung vit": "egg",
    "ca hoi": "fish", "ca ngu": "fish", "ca thu": "fish",
    "tom": "seafood", "cua": "seafood", "muc": "seafood", "ghe": "seafood",
    "sua dau nanh": "soy", "hat dieu": "nut", "hanh nhan": "nut",
}


def _exclusion_label(value):
    label = fold(value).strip()
    return ALLERGEN_LABELS.get(label, label.removeprefix("allergen_"))


@dataclass(frozen=True)
class PendingExclusion:
    """A new session or unrelated weight edit does not verify a reported allergy."""
    version: int
    allergies: frozenset[str]
    excluded_foods: frozenset[str]

    @classmethod
    def reported(cls, profile, message, pending=None):
        # Remove the quantifier “cả” before accent folding, or it becomes “cá”.
        text = fold(re.sub(r"\bcả\s+", "", message, flags=re.I))
        subject = re.split(r"\b(?:di ung|can tranh|khong the an) (?:voi )?", text, maxsplit=1)[-1]
        subject = re.split(r"[.?!;]|\b(?:doi|thay|hay|vay|nen|thi|lam sao)\b", subject, maxsplit=1)[0]
        subject = re.sub(r"\s+(?:roi|nhe|a|nua|day)\s*$", "", subject.strip())
        labels = frozenset(part.strip() for part in re.split(r",|\b(?:va|hoac)\b", subject)
                           if part.strip())
        allergies = pending.allergies if pending else frozenset()
        exclusions = pending.excluded_foods if pending else frozenset()
        if "di ung" in text:
            allergies |= frozenset(ALLERGEN_LABELS[label] for label in labels if label in ALLERGEN_LABELS)
            # Profile has eight allergy groups. For a food outside those
            # groups, require the same name under explicitly excluded foods.
            exclusions |= labels - ALLERGEN_LABELS.keys()
        else:
            exclusions |= labels
        return cls(profile.profile_version if profile else 0, allergies, exclusions)

    def resolved(self, profile):
        if profile is None or profile.profile_version <= self.version:
            return False
        groups = set(map(_exclusion_label, profile.allergies or []))
        if "seafood" in groups:  # Meal Optimizer also excludes fish for this group.
            groups.add("fish")
        return (bool(self.allergies or self.excluded_foods) and self.allergies <= groups
                and self.excluded_foods.issubset(fold(x).strip() for x in profile.restricted_ingredients or []))


CHANGE = r"\b(?:doi|thay|chuyen sang|giam|tang|bot luong|chinh (?:lai )?(?:mon|khau phan|suat|luong)|dieu chinh|an it hon|an nhieu hon)\b"
ALTERNATIVE = r"\b(?:mon nao khac|mon (?:nao )?thay the|(?:doi|thay).*\bmon (?:de )?mang (?:di|theo))\b"
DISLIKE = r"\b(?:khong (?:muon |thich )?(?:an|dung)|khong thich)\b"
ENGLISH_PLAN = r"\b(?:meal plan|menu)\b"
ENGLISH_SELECTED = r"\b(?:selected|saved|current|my) (?:meal )?(?:plan|menu)\b"
MEAL_CONTENTS = (r"\b(?:co gi|(?:la |co )?(?:nhung |cac )?mon (?:gi|nao)|(?:may|bao nhieu) suat"
                 r"|(?:may|bao nhieu) mon|ten tung mon"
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


def plan_meals(plan):
    """Include skipped meals without treating optional time slots as missing."""
    active = {i.meal_type for i in plan.items} | set(plan.skipped_meals or [])
    if not active.intersection(SNACK_TIMES):
        return {"BREAKFAST", "LUNCH", "SNACK", "DINNER"}
    return active | {"BREAKFAST", "LUNCH", "DINNER"}


def resolve_snacks(meals, plan):
    if plan is None or "SNACK" not in meals:
        return meals
    times = plan_meals(plan)
    snacks = [slot for slot in SNACK_TIMES if slot in times] or ["SNACK"]
    return list(dict.fromkeys(slot for meal in meals for slot in (snacks if meal == "SNACK" else [meal])))


def mentioned_meals(message, plan=None):
    # Match the whole snack name first. Its time must not also select breakfast/dinner.
    text = fold(re.sub(r"\btôi\b", "tui", message, flags=re.I))
    matches = {}
    english = message_language(message) == "en"
    if english:
        timed = r"\b(morning|afternoon|evening) snacks?\b"
        patterns = {"BREAKFAST": r"\bbreakfast\b", "LUNCH": r"\blunch\b",
                    "DINNER": r"\b(?:dinner|supper)\b", "SNACK": r"\bsnacks?\b"}
    else:
        timed = r"\b(?:bua|mon|an) (phu (?:sang|chieu|toi)|xe)\b"
        patterns = {"BREAKFAST": r"\bbua sang\b|\bbuoi sang\b|\bsang nay\b|\bmon sang\b",
                    "LUNCH": r"\btrua\b", "DINNER": r"\bbua toi\b|\bbuoi toi\b|\btoi nay\b|\bmon toi\b",
                    "SNACK": r"\bbua phu\b"}
    def timed_slot(match):
        slot = match[1].upper() + "_SNACK" if english else MEAL_NAMES[match[1]]
        matches.setdefault(slot, match.start())
        return " " * len(match[0])

    text = re.sub(timed, timed_slot, text)
    for key, pattern in patterns.items():
        if match := re.search(pattern, text):
            matches[key] = match.start()
    # Preserve accents to distinguish evening (tối) from I (tôi).
    for key, word in [("BREAKFAST", "sáng"), ("DINNER", r"tối(?!\s+đa)")]:
        for match in re.finditer(rf"\b{word}\b", message, re.I):
            if key not in matches and not fold(message[:match.start()]).rstrip().endswith("phu"):
                matches[key] = len(fold(message[:match.start()]))
    return resolve_snacks(sorted(matches, key=matches.get), plan)


def saved_day_nutrition(message):
    text = fold(message)
    return bool(re.search(ALL_DAY, text) and nutrient_fields(text)
                and not re.search(r"\b(?:nen|can|nhu cau|nap|tieu thu)\b", text)
                and not is_intake_logging_question(text))


def meal_item_recipes(result):
    plan = (result or {}).get('plan') or {}
    return [(item['mealType'], item['recipeId']) for item in plan.get('items', [])
            if 'mealType' in item and 'recipeId' in item]


def is_intake_logging_question(text):
    return (re.search(r"\bghi (?:lai )?(?:kcal|calo|nang luong)\b", text)
            and re.search(r"\b(?:co|can|phai) (?:can )?(?:tinh|cong)\b", text))


def dish_in_question(text):
    """A dish named as the subject of a quantity question or a direct swap."""
    nutrition = re.search(r"\bmon (.+?) (?:co |chua |cung cap )?(?:bao nhieu|may) (?:gram |gam |g |mg )?(?:chat )?(?:dam|protein|beo|xo|carb|natri|kcal|calo)\b", text)
    swap = re.search(r"\b(?:doi|thay) mon (.+?)(?: (?:giup (?:toi|minh)|nhe|di))?[.?! ]*$", text)
    if not (nutrition or swap):
        return None
    name = re.split(r"\s+(?:(?:o|vao|cho|trong|cua) )?bua\b", (nutrition or swap)[1])[0]
    if re.search(r"\b(?:gi|nao|nay|do|dang|bua|khau|phan|thuc don|khac|sang|thanh|bang|trong|theo|de|giu|giam|tang)\b", name):
        return None
    return name.strip()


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
    if not explicit and not menu and not re.search(PROTECT_EXCLUSIONS, text) and re.search(
        r"\b(?:ngoai (?:hem|quan|duong)|o quan|dan (?:co|chu|nguoi) ban|tu lanh co|lam chung|nau chung|mon chung)\b", text
    ) and not re.search(r"\b(?:doi mon|thay mon|di ung|dang xem|dang luu)\b", text):
        return None
    stored_reference = menu or re.search(
        r"\b(?:mon (?:nay|do)|phan (?:nay|do)|dang (?:luu|xem)|"
        r"(?:mon|phan) [^,.?!]{1,45} dang (?:la|co)|"
        r"demo:[\w.-]+|(?:doi|thay) (?:(?:sang|qua) )?(?:mon|bua))\b", text
    )
    # Work shifts are a nutrition/schedule topic. They do not authorize edits
    # to a selected plan or reactivate an earlier allergy-blocked swap.
    if (not explicit and not stored_reference and re.search(r"\b(?:doi ca|ca dem|ca lam|lam ca|tan ca|gio ngu)\b", text)
            and not re.search(r"\b(?:doi mon|thay mon|tao thuc don|lap thuc don|dang luu|dang xem)\b", text)):
        return None
    if re.search(PROTECT_EXCLUSIONS, text):
        return "protect_exclusions"
    if not explicit and "ho so" in text and "di ung" in text and re.search(HYPOTHETICAL_EXCLUSION, text):
        return None
    if (context or menu or meals or explicit or re.search(r"\b(?:vua|moi) (?:biet |phat hien )?(?:bi )?di ung\b", text)) and (report := re.search(NEW_EXCLUSION, text)) and not re.search(HYPOTHETICAL_EXCLUSION, text) and (
        explicit or stored_reference or not culinary_request(message)
    ):
        if re.search(r"\b(?:bo|ba|me|con|vo|chong|anh trai|em gai|chi gai|em trai|nguoi nha)"
                     r"(?: cua)?(?: toi| minh| em)? $", text[:report.start()]):
            return "relative_exclusion"
        return "new_exclusion"
    if not explicit and context and re.search(r"\b(?:ap dung (?:thay doi|phuong an)|dong y,? (?:luu|ap dung)|cu ap dung)\b", text):
        return "accept"
    if not explicit and re.search(r"\b(?:chot|luu|ap dung) (?:lai )?(?:ban|phuong an|de xuat) (?:cu|vua xem)\b", text):
        return "accept"
    if not explicit and context and re.fullmatch(r"(?:(?:toi|minh) )?huy(?: nhe| di)?[.! ]*", text):
        return "keep"
    keep_text = re.sub(r"\b(?:giu nguyen|khong (?:doi|thay)) (?:cac |nhung )?(?:mon|bua|phan)(?: an)? (?:con lai|khac)\b", "", text)
    if re.search(CHANGE, text):
        keep_text = re.sub(r"\bgiu nguyen (?:mon|bua)(?: (?:nay|do))?\b", "", keep_text)
    if (context or menu or meals or explicit or followup) and re.search(KEEP, keep_text):
        return "keep"
    if explicit:
        return explicit
    if not menu and asks_diet_change_advice(message):
        return None
    if menu and re.search(r"\bxem truoc\b", text) and DAY_EXPRESSION.search(text) and not re.search(CHANGE, text):
        return "generate"
    if menu and meals and re.search(MEAL_CONTENTS, text) and not nutrient_fields(text) and not re.search(CHANGE, text):
        # “Có món nào khác” asks for alternatives even without the verb “đổi”.
        return "swap" if re.search(ALTERNATIVE, text) else "show"
    # A catalog question is independent of whichever plan/item is selected.
    if catalog_discovery_terms(message):
        return None
    if not stored_reference and (educational_request(message) or label_reading_request(message)):
        return None
    if is_glycemic_comparison(message):
        return None
    if not menu and re.search(r"\b(?:da can|can duoc|cat duoc)\b.*\b\d+\s*(?:g|gam|gram|kg|ml)\b", text):
        return None
    if not stored_reference and (is_intake_logging_question(text) or re.search(
        r"\b(?:sau khi (?:ham|nau)|ham (?:lai|hai lan|ba lan))\b|"
        r"\b(?:tai lieu|to huong dan|to roi)\b.*\btrang\b|"
        r"\b(?:an cung|an kem)\b.*\b(?:co gi khac|khac the nao)\b", text
    )):
        return None
    if context and context.plan_id and RECENT_REPLACEMENT.search(text):
        return "recent_replacement"
    if (stored_reference or context and context.plan_id) and meals and nutrient_fields(text) and re.search(
        r"\bsau khi (?:doi|thay)\s+(?:co|tong|con|la)\b", text
    ):
        return "nutrition"
    if context and re.fullmatch(
        r"tao (?:cho |tu ngay |ngay )?(?:hom nay|ngay mai|\d+ ngay|\d{1,2}/\d{1,2}(?:/\d{4})?)"
        r"(?: trong \d+ ngay)?(?: cho (?:toi|minh))?(?: luon| nhe| di)?[.! ]*", text
    ):
        return "generate"
    if context and re.match(r"^tao \d+ ngay\b", text) and re.search(r"\b(?:moi ngay|khong co|khong an|di ung)\b", text):
        return "generate"
    if context and re.search(r"\b(?:cho mon (?:nay|do) (?:thanh|con)|muon an \d+\s*(?:g|gam|suat) mon (?:nay|do))\b", text):
        return "swap"
    if context and re.search(r"\b(?:chat xo|natri|dam|carb|chat beo)\b.*\bthieu\b.*\b0\b", text):
        return "missing_value"
    if re.fullmatch(r"(?:hom nay|ngay mai|hom qua|ngay kia|lich nay|thuc don nay) (?:co|gom) (?:nhung |cac )?bua(?: an)? (?:nao|gi)[.!? ]*", text):
        return "show"
    if ITEM_STATUS_QUERY.search(text):
        return "show"
    if context and re.search(r"\b(?:xem (?:ca )?(?:bon|4) bua|chi liet ke ten mon|xem lai bua (?:do|nay)|lich (?:nay|con nguyen)|mon .*nam o bua nao|trung nhau|cung mon .*hai bua|tong (?:bon|4) bua|tong cac mon trong bua|dang doc .*ngay nao|hoi hom nay)\b", text):
        return "show"
    if context and re.search(r"\b(?:cach chuan bi mon dang mo|nguyen lieu.*gap doi|mot suat.*gam.*va)\b", text):
        return "ingredients"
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
    if (re.search(r"\b(?:mon|phan) (?:nay|do|dang (?:xem|chon))\b", text)
            and re.search(r"\b(?:nguon (?:so lieu|du lieu)|nguon cua|lay tu nguon)\b", text)
            and not re.search(r"\b(?:theo|tai lieu cua)\b", text)):
        return "source"
    if re.search(r"\b(?:la gi|co vai tro|tac dung|loi ich|khai niem|nguyen tac|khuyen cao|theo tai lieu|dan nguon)\b", text):
        return None
    if not stored_reference and (is_intake_advice(message) or label_reading_request(message)):
        return None
    if context and context.plan_id and nutrient_fields(text) and dish_in_question(text) and not re.search(CHANGE, text):
        return "nutrition"
    # An imperative naming both dishes edits the selected plan, even when it
    # doesn't contain the literal words "món" or "thực đơn".
    if (context and context.plan_id and swap_reference(message)
            and re.match(r"^(?:(?:ban|hay|giup|minh|toi)\s+)*(?:doi|thay)\b", text)):
        return "swap"
    if meals and meal_dish_preference(message):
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
            and re.search(r'\b(?:an|uong|bo (?:qua )?bua|doi|thay|doi bung|hay doi)\b', text)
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
        ("structure", r"\b(?:thêm|them|bỏ|bo|bớt|bot)\s+(?:(?:cho|tôi|toi|mình|minh|một|mot|hai)\s+)*(?:bữa|bua)\b"),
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
        subject = unicodedata.normalize("NFC", message).lower() if action == "structure" else text
        if re.search(pattern, subject):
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
    if (not fields and not unknown
            and re.search(r"\b(?:(?:moi|tung|cac|nhung) mon|ca bua|liet ke mon)\b", text)
            and re.search(r"\b(?:so suat|khau phan|(?:may|bao nhieu) (?:suat|phan))\b", text)):
        return "show"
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
    profile_recheck: PendingExclusion | None = None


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


def has_nin_carbs(definition, source_refs):
    if definition:
        return definition.startswith(("UNSPECIFIED_SOURCE_CARBS", "UNSPECIFIED_SOURCE_GLUCID"))
    return any(source.startswith("Food Catalog: NIN_") for source in source_refs)


def is_nin_carbs(item):
    return has_nin_carbs(item.carbohydrate_definition, item.source_refs)


def inline_label(label):
    return label if label.startswith("Carbs") else label[0].lower() + label[1:]


def meal_nutrient(key, items):
    label, unit, pattern = NUTRIENTS[key]
    if key == "carbohydrate_g" and any(is_nin_carbs(item) for item in items):
        label = "Carbs theo nguồn NIN" if all(is_nin_carbs(item) for item in items) else "Carbs (gồm cả số liệu từ NIN)"
    return label, unit, pattern


def english_nutrient(key, items):
    if key == "carbohydrate_g" and any(is_nin_carbs(item) for item in items):
        return "Carbs as reported by NIN" if all(is_nin_carbs(item) for item in items) else "Carbs (includes NIN data)"
    return ENGLISH_NUTRIENTS[key]


def english_portion(item):
    unit = item.unit if item.unit != "serving" or item.amount == 1 else "servings"
    return f"{item.amount:g} {unit}"


def mixed_scope_nutrition(message, plan):
    parts = re.split(r"[,;]|\b(?:và|va)\s+(?=(?:(?:riêng|rieng) )?(?:bữa|bua|cả ngày|ca ngay|toàn ngày|toan ngay)\b)", message, flags=re.I)
    if len(parts) < 2:
        return None
    scopes = []
    for part in parts:
        text = fold(part)
        fields, meals = nutrient_fields(text), mentioned_meals(part, plan)
        if not fields and not meals and not re.search(ALL_DAY, text):
            # Introductory or formatting clauses carry no nutrient or scope.
            continue
        if not fields or not (re.search(ALL_DAY, text) or meals):
            return None
        scopes.append(([] if re.search(ALL_DAY, text) else meals, fields))
    if len({tuple(meals) for meals, _ in scopes}) < 2:
        return None
    lines, keys, ids = [], [], []
    concise = bool(re.search(r"\b(?:chi|tra loi|ghi) (?:dung )?(?:hai|2) (?:con )?so\b", fold(message)))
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
        if concise and len(scopes) == 2 and len(values) == 1 and not unknown:
            lines.append(values[0])
        else:
            lines.append(subject + " " + ", ".join(clauses) + ".")
    return " ".join(lines), list(dict.fromkeys(keys)), list(dict.fromkeys(ids))


def handle_meal_chat(gateway, owner, message, context=None, action=None, authorization=None, *, history=None, pending_exclusion=None, current_profile=None, local_day=None, apply_confirmed=None, language="vi", inline_generation=False):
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
    if task == "relative_exclusion":
        return MealReply("Dị ứng của người thân cần được đánh giá riêng. Mình giữ nguyên hồ sơ và thực đơn của bạn.",
                         status="needs_clarification")
    previous_draft = (last.get("generationDraft") or last_result.get("generationDraft")
                      or last.get("generation") or last_result.get("generation")
                      or last.get("pendingGeneration") or last_result.get("pendingGeneration"))
    previous_editor = last.get("meal_editor") or last_result.get("editor")
    text = fold(message)
    prior_context = last.get("meal_context") or last_result.get("context") or {}
    blocked_instruction = (last.get("meal_choice_instruction") or last_result.get("choiceInstruction")
                           if previous_view == "swap" and not previous_editor
                           and context and prior_context.get("plan_id") == context.plan_id
                           and not (last.get("meal_choices") or last_result.get("choices")) else None)
    blocked_preference = replacement_preference(message) if blocked_instruction and not action else None
    if blocked_preference:
        task = "swap"
    if not action and not english and gateway.mode == "http":
        # A preview hint belongs to the existing card. Never send its editor twice.
        if previous_view == "change_status" and len(history) > 1 and not last.get("meal_edit_cancelled"):
            prior = history[-2].get("response", {})
            previous_editor = prior.get("meal_editor") or (prior.get("meal_result") or {}).get("editor")
        if previous_editor and (not context or previous_editor.get("planId") != context.plan_id):
            previous_editor = None
        tab_date = context and context.plan_id and re.search(r"\b(?:hai|2) tab\b", text) and "ngay" in text
        if tab_date:
            task = "show"
        elif task not in {"protect_exclusions", "wrong_owner", "new_exclusion"} and (help_text := planner_help(text)):
            return MealReply(help_text)
        if re.fullmatch(r"(?:(?:cho|giup|de) )?(?:(?:toi|minh) )?xem truoc(?: roi .*)?[.!? ]*", text):
            if previous_editor:
                return MealReply("Hãy chọn món và khẩu phần trong thẻ đổi món để xem trước. Chỉ bấm Áp dụng khi bạn muốn lưu.",
                                 {"view": "change_status", "context": context.model_dump(exclude_none=True)})
            return MealReply("Bạn nhắn tên món muốn đổi và bữa ăn để mình tìm phương án xem trước nhé.")
        if previous_editor and re.fullmatch(r"(?:dong y|ok|duoc)[.! ]*", text):
            task = "accept"
        if (task == "generate" and not (BUDGET.search(text) or MANUAL_TARGET.search(text))
                and re.search(r"\b(?:neu|gia su|thi sao|co duoc khong|duoc khong|co luu khong)\b", text)):
            return MealReply("Để tạo lịch, bạn cần hồ sơ đủ điều kiện và ngày chưa có thực đơn. Bạn muốn kiểm tra ngày nào?", status="needs_clarification")
    if previous_editor and not action and context and previous_editor.get('planId') == context.plan_id:
        if re.search(r"\bgiu (?:dieu kien )?khong\b", text) and any(
            re.search(r"\bkhong (?:an )?" + re.escape(fold(term)) + r"\b", text)
            for term in previous_editor.get("excludedTerms", [])
        ):
            return MealReply("Mình vẫn giữ điều kiện loại " + ", ".join(previous_editor["excludedTerms"]) + ". Bạn có thể tiếp tục ở thẻ xem trước.")
    meal_preference = meal_dish_preference(message) if task == "swap" and not action else None
    preference = (replacement_preference(message) if task in {None, 'swap'} and not action and not mentioned_meals(message) and previous_view == 'swap'
                  and previous_editor and context and previous_editor.get('planId') == context.plan_id else None)
    if preference and re.search(r"\b(?:doi|thay|giam|tang|xem|khau phan|bua|luu|tao|khong)\b", fold(preference)):
        preference = None
    if preference:
        task = 'swap'
    quantity_reply = (previous_view in {"swap", "applied"} and not action and
                      bool(re.fullmatch(r"(?:con |xuong |len )?\d+(?:[.,]\d+)?\s*(?:suat|phan|gam|g|ml)(?: (?:nhe|di))?[.! ]*", text)) and
                      bool(previous_editor or last.get("meal_choice_instruction") or last_result.get("choiceInstruction")
                           or (last.get("meal_context") or last_result.get("context") or {}).get("item_id")))
    if quantity_reply:
        task = "swap"
    if previous_view == "nutrition" and not action and re.fullmatch(
        r"(?:con |vay )?(?:(?:(?:bua|buoi) )?(?:sang|trua|toi|phu)|(?:ca|toan|tron) ngay)(?: (?:thi sao|thi the nao|nua))?[?!. ]*", text
    ):
        task = "nutrition"
    refinement_words = {"cho", "minh", "toi", "vay", "lay", "chot", "doi", "thanh", "bat", "dau", "tu",
                        "ngay", "mai", "hom", "nay", "mot", "ca", "tuan", "sau", "kcal", "calo", "pho",
                        "thong", "benh", "ly", "nhe", "di", "muc", "tieu", "la", "va", "khoang", "tam",
                        "den", "het", "thu", "chu", "nhat", "sang", "che", "do", "tham", "khao", "tip", "kia", *NUMBER_WORDS}
    words = re.findall(r"[a-z]+", text)
    refinement = (previous_view == "generate" and not action and all(word in refinement_words for word in words)
                  and bool(WEEKDAY.search(text) or re.search(r"\d|\b(?:ngay|mai|nay|tuan|pho thong|benh ly)\b", text)))
    pending_draft = last.get("pendingGeneration") or last_result.get("pendingGeneration") or {}
    confirm = not action and previous_view == "generate" and (
        pending_draft.get("days") == 7 and re.fullmatch(r"(?:xac nhan tao tuan|confirm week)[.! ]*", text)
        or pending_draft.get("days") == 1 and re.fullmatch(r"(?:xac nhan tao ngay|confirm day)[.! ]*", text)
    )
    if (gateway.mode == "http" and not action and not confirm
            and re.fullmatch(r"(?:xac nhan tao (?:ngay|tuan)|confirm (?:day|week))[.! ]*", text)):
        note = ("Please choose a start date and a 1-day or 7-day plan before confirming."
                if english else "Bạn hãy chọn ngày bắt đầu và thời lượng 1 hoặc 7 ngày để mình chuẩn bị bản nháp đúng trước khi xác nhận.")
        result = {"view": "generate"}
        if previous_view == "generate" and previous_draft:
            result["generationDraft"] = previous_draft
        return MealReply(note, result, status="needs_clarification", cancel_pending=True)
    if previous_view == "generate" and previous_draft and not action and re.fullmatch(
        r"(?:muc tieu )?theo ho so(?: moi nhat)?(?: nhe)?[.! ]*", text
    ):
        refinement = True
    if gateway.mode == "http" and (task == "generate" or refinement or confirm):
        draft, problem = generation_settings(message, local_day or date.today(), previous_draft if refinement or confirm else None)
        if problem:
            result = {"view": "generate"}
            if draft:
                result["generationDraft"] = draft
            return MealReply(problem, result, status="needs_clarification", cancel_pending=True)
        if re.search(r"\b(?:tao lai|lap lai)\b", text) and context and context.plan_id and not plan_date(text, local_day or date.today()):
            try:
                draft["date"] = gateway.snapshot(owner, authorization, context.plan_id).plan.date.isoformat()
            except MealServiceError as error:
                return error_reply(error)
        if pending_exclusion is not None:
            # Dates can be discussed, but the client must not receive a command
            # to create or confirm plans against an outdated profile.
            start = date.fromisoformat(draft["date"])
            note = (f"Draft only: {draft['days']} day(s) from {start:%d/%m/%Y}. Update your allergy information in Profile before creating a plan."
                    if english else
                    f"Mình đã ghi nhận lịch dự kiến {draft['days']} ngày từ {start:%d/%m/%Y}. "
                    "Bạn cần cập nhật dị ứng trong Hồ sơ trước khi tạo thực đơn.")
            return MealReply(note, {"view": "generate", "generationDraft": draft},
                             status="needs_clarification", cancel_pending=True)
        if inline_generation and not confirm:
            start = date.fromisoformat(draft["date"])
            days = draft["days"]
            if start > date.max - timedelta(days=days-1):
                return MealReply("Ngày bắt đầu nằm ngoài khoảng hỗ trợ tạo tuần.", status="needs_clarification")
            end = start + timedelta(days=days-1)
            if re.search(r"\bghi de\b", text):
                occupied = []
                for offset in range(days):
                    day = start + timedelta(days=offset)
                    try:
                        saved = gateway.snapshot(owner, authorization, plan_date=day)
                    except MealServiceError as error:
                        if error.code == "NOT_FOUND":
                            continue
                        return error_reply(error, language=language)
                    occupied.append(saved.plan.date.strftime("%d/%m/%Y"))
                if occupied:
                    return MealReply("Đã có thực đơn vào " + ", ".join(occupied) + ". "
                                     "Mình giữ nguyên các lịch đã lưu. Bạn muốn chọn khoảng ngày trống nào?",
                                     {"view": "generate"}, status="needs_clarification", cancel_pending=True)
            period = f"Khoảng 7 ngày từ {start:%d/%m/%Y} đến {end:%d/%m/%Y}" if days == 7 else f"Ngày {start:%d/%m/%Y}"
            command = "Xác nhận tạo tuần" if days == 7 else "Xác nhận tạo ngày"
            answer = f"{period}. Bấm “{command}” để tạo thực đơn theo hồ sơ, hoặc cho mình biết ngày và thời lượng muốn đổi."
            if english:
                command = "Confirm week" if days == 7 else "Confirm day"
                answer = f"Draft for {start:%d/%m/%Y} to {end:%d/%m/%Y}. Click “{command}” to create the meal plan using your profile."
            return MealReply(answer, {"view": "generate", "pendingGeneration": draft}, cancel_pending=True)
        if inline_generation and confirm:
            return MealReply(
                "Meal plan requested." if english else "Đã nhận yêu cầu tạo thực đơn.",
                {"view": "generate", "generation": draft, "autoCreate": True}, cancel_pending=True,
            )
        if english:
            return MealReply(
                f"Open the setup below to choose a start date and review your {draft['days']}-day meal plan before creating it.",
                {"view": "generate", "generation": draft}, cancel_pending=True,
            )
        start = date.fromisoformat(draft["date"]).strftime("%d/%m/%Y")
        return MealReply(f"Mình đã chuẩn bị yêu cầu tạo thực đơn theo hồ sơ cho {draft['days']} ngày từ {start}. "
                         "Bạn mở phần thiết lập bên dưới để kiểm tra và xác nhận tạo thực đơn.",
                         {"view": "generate", "generation": draft}, cancel_pending=True)
    previous_choices = last.get("meal_choices") or last_result.get("choices") or []
    if previous_editor and not previous_choices and context and previous_editor["planId"] == context.plan_id:
        previous_choices = [{"itemId": item_id, "action": "swap"} for item_id in previous_editor["itemIds"]]
    explicit_choice = bool(context and action and not swap_reference(message) and any(
        choice['itemId'] == context.item_id and choice['action'] == action for choice in previous_choices
    ))
    affirm_single = bool(task != "accept" and len(previous_choices) == 1 and not action and re.fullmatch(
        r'(?:dung(?: roi| vay)?|dong y|ok|oke|phai|chinh xac)[.!?\s]*', fold(message)))
    continuation = explicit_choice or affirm_single or bool(previous_choices and not action and re.fullmatch(
        rf"(?:minh |toi )?(?:(?:chon|doi|thay) )?(?:(?:bua )?{MEAL_NAME}|mon [a-z0-9-]+|(?:mon |lua chon )?(?:so )?\d+)(?: (?:di|nhe|nha|giup minh))?[.!?\s]*",
        fold(message),
    ))
    if continuation:
        task = previous_choices[0]["action"]
    if task is None:
        return None
    if task in {"swap", "accept"} and pending_exclusion is not None:
        return MealReply("Update the allergy information in Profile before previewing a change." if english else
                         "Mình đã dừng đổi món. Bạn hãy cập nhật dị ứng trong Hồ sơ rồi xem trước lại nhé.",
                         status="needs_clarification", cancel_pending=True)
    # The web client can keep a plan selected while the user discusses a
    # recipe. A passive plan selection cannot resolve a referent from that talk.
    if (not action and task in {"show", "nutrition", "ingredients", "portion", "source", "basis", "summary", "rephrase", "explain"}
            and history and not (last.get("meal_context") or last_result.get("context"))
            and is_contextual_followup(message, history) and meal_action(message) is None):
        return None
    if task in {"generate", "structure"}:
        if gateway.mode == 'http':
            return MealReply('Thực đơn có 3 bữa chính và 1 đến 3 bữa phụ theo mục tiêu năng lượng. Mình có thể đổi món hoặc khẩu phần trong từng bữa. Hiện chưa thể thêm hoặc bỏ cả bữa qua chat.', status='integration_required')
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
    if meal_preference and not context.plan_id:
        return MealReply("Bạn chọn thực đơn đã lưu cho ngày muốn đổi món nhé.", status="needs_clarification")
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
        if task == "new_exclusion":
            return MealReply("Bạn hãy cập nhật dị ứng và món cần tránh trong Hồ sơ trước khi tạo hoặc đổi thực đơn. "
                             "Mình chưa lưu thông tin dị ứng qua lời nhắn này.",
                             status="needs_clarification", cancel_pending=True,
                             profile_recheck=PendingExclusion.reported(current_profile, message, pending_exclusion))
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
    if task == "show" and not action and not english:
        if re.search(r"\b(?:hai|2) tab\b", text):
            return MealReply(f"Tab này đang đọc ngày {plan.date:%d/%m/%Y}, mã thực đơn {plan.id}, phiên bản {plan.version}. "
                             "Bạn so ngày và mã với ô Thực đơn ở tab kia nhé.", team_payload)
        if gateway.mode == "http" and ITEM_STATUS_QUERY.search(text):
            team_payload["view"] = "item_status"
            team_payload["itemStates"] = [state for state, pattern in
                                          (("locked", r"\bkhoa\b"), ("completed", r"\bda an\b"))
                                          if re.search(pattern, text)]
            return MealReply(f"Trạng thái món trong thực đơn ngày {plan.date:%d/%m/%Y}, phiên bản {plan.version}. "
                             "Bạn có thể kiểm tra lại từng món trong Xem thực đơn.", team_payload)
        if "lich con nguyen" in text and previous_view == "keep":
            saved = last.get("meal_context") or last_result.get("context") or {}
            same = saved.get("plan_id") == plan.id and saved.get("plan_version") == plan.version
            return MealReply(("Lịch vẫn ở phiên bản khi bạn hủy xem trước. " if same else
                              "Mình chưa xác nhận được lịch vẫn giống lúc bạn hủy. ") +
                             f"Thực đơn đang lưu cho ngày {plan.date:%d/%m/%Y} là phiên bản {plan.version}.", team_payload)
        if "khac voi thuc don" in text and "truoc" in text:
            old = last.get("meal_context") or last_result.get("context") or {}
            same = old.get("plan_id") == plan.id and old.get("plan_version") == plan.version
            comparison = ("Câu trả lời trước dùng cùng bản này." if same else
                          "Câu trả lời trước dùng một bản khác." if old.get("plan_id") and
                          (old["plan_id"] != plan.id or old.get("plan_version") is not None) else
                          "Mình chưa đủ thông tin để đối chiếu với câu trả lời trước.")
            return MealReply(f"Mình đang đọc thực đơn ngày {plan.date:%d/%m/%Y}, mã {plan.id}, phiên bản {plan.version}. "
                             + comparison + " Chọn ngày để xem không làm thay đổi lịch.", team_payload)
        if re.search(r"\b(?:dang doc .*ngay nao|hoi hom nay|thuc don cung ngay|ban nao|khac voi thuc don|lich con nguyen)\b", text):
            return MealReply(f"Mình đang đọc thực đơn ngày {plan.date:%d/%m/%Y}, mã {plan.id}, phiên bản {plan.version}. "
                             "Khi bạn nêu ngày cụ thể, mình tra theo ngày đó.", team_payload)
        if re.search(r"\bbua nao (?:dang )?thieu\b", text):
            active_meals = {i.meal_type for i in plan.items}
            skipped = set(plan.skipped_meals or [])
            missing = plan_meals(plan) - active_meals - skipped
            absent = [label for meal, label in LABELS.items() if meal in missing]
            skipped_only = [label for meal, label in LABELS.items() if meal in skipped - active_meals]
            lines = []
            if absent:
                lines.append("Chưa thấy món trong " + ", ".join(absent) + ".")
                if plan.skipped_meals is None:
                    lines.append("Lịch chưa cung cấp trạng thái bỏ qua của các bữa này.")
            if skipped_only:
                lines.append("Đã bỏ qua toàn bộ món ở " + ", ".join(skipped_only) + ".")
            return MealReply(" ".join(lines) or f"Đã có món trong cả {len(active_meals)} bữa theo lịch.", team_payload)
        if re.search(r"\b(?:trung nhau|cung mon .*hai bua|lap lai.*bua)\b", text):
            scope = mentioned_meals(message, plan) or list(LABELS)
            meals_by_recipe = {}
            for i in plan.items:
                if i.meal_type in scope:
                    meals_by_recipe.setdefault(i.recipe_id, {})[i.meal_type] = i
            groups = [g for g in meals_by_recipe.values() if len(g) > 1]
            if not groups:
                return MealReply("Không thấy món trùng mã giữa các bữa đang hỏi.", team_payload)
            team_payload["selectedItemIds"] = [i.id for group in groups for i in group.values()]
            repeated = [next(iter(g.values())).name + " ở " + " và ".join(LABELS[k].lower() for k in LABELS if k in g) for g in groups]
            return MealReply("Món xuất hiện nhiều lần là " + ", ".join(repeated) + ". Mỗi bữa lưu khẩu phần riêng. Mình chưa có lý do chọn từng món từ bộ lập lịch.", team_payload)
        if re.search(r"\btong (?:cac mon trong bua|(?:bon|nam|sau|[456]) bua)\b", text):
            totals = []
            for meal, label in LABELS.items():
                if meal not in plan_meals(plan):
                    continue
                group = [i for i in plan.items if i.meal_type == meal]
                kcal = sum_nutrients(group).energy_kcal if group else None
                if kcal is None or plan.totals.energy_kcal is None:
                    return MealReply("Mình chưa có đủ dữ liệu để kiểm tra tổng năng lượng các bữa.", status="insufficient_evidence")
                totals.append(f"{label} {number(kcal)} kcal")
            return MealReply(", ".join(totals) + f". Cộng từ các món đã lưu được {number(sum_nutrients(plan.items).energy_kcal)} kcal, "
                             f"tổng ngày ghi {number(plan.totals.energy_kcal)} kcal. Cộng các số đã làm tròn trên thẻ có thể lệch nhẹ.", team_payload)
        if re.search(r"\bchi liet ke ten mon\b", text):
            return MealReply(", ".join(i.name for meal in LABELS for i in plan.items if i.meal_type == meal) + ".", team_payload)
        match = re.search(r"\b(?:lam tu|che bien tu) (.+?)(?: khong)?[.?! ]*$", text)
        location = re.search(r"\bmon (.+?) (?:nay )?nam o bua nao\b", text)
        if match or location:
            term = (match or location)[1]
            scope = mentioned_meals(message, plan)
            possible = [i for i in plan.items if not scope or i.meal_type in scope]
            found = [i for i in possible if any(re.search(r"\b"+re.escape(term)+r"\b", fold(name))
                     for name in [i.name, *([ing.name for ing in i.ingredients] if match else [])])]
            team_payload["selectedItemIds"] = [i.id for i in found]
            detail = ", ".join(f"{i.name} ở {LABELS[i.meal_type].lower()}" for i in found)
            note = " Danh sách nguyên liệu có thể còn thiếu." if match and any(not i.ingredients_complete for i in possible) else ""
            return MealReply((detail + "." if detail else "Không tìm thấy trong dữ liệu thực đơn đang chọn.") + note, team_payload)
    if task == "explain" and not english and re.search(r"\b(?:kcal|calo|nang luong)\b", text) and re.search(r"\b(?:chi tiet|moi suat|mot suat|1 suat|thu vien)\b", text):
        matches = referenced_items(plan, text)
        focus = mentioned_meals(message, plan)
        candidates = [i for i in (matches or plan.items) if (not focus or i.meal_type in focus)
                      and (matches or i.id == context.item_id or focus)]
        if len(candidates) != 1:
            return MealReply("Bạn cho biết tên món và bữa để mình đối chiếu số suất với năng lượng đang lưu nhé.", status="needs_clarification")
        item = candidates[0]
        kcal = item.nutrients.energy_kcal
        if item.unit != "serving" or kcal is None or plan.profile_version != profile.profile_version:
            return MealReply("Mình chưa đủ dữ liệu cùng đơn vị và phiên bản để quy đổi năng lượng mỗi suất.", status="insufficient_evidence")
        team_payload["context"].update(item_id=item.id, meal_type=item.meal_type)
        team_payload["selectedItemIds"] = [item.id]
        return MealReply(f"{LABELS[item.meal_type]} có {portion(item)} {item.name}. "
                         f"Tính theo phần đang lưu, {number(kcal / item.amount)} kcal mỗi suất × {number(item.amount)} suất = {number(kcal)} kcal cho món này. "
                         "Chi tiết món hiển thị năng lượng của một suất.", team_payload)
    if plan.catalog_version == 'java-catalog-unversioned' and task in {'explain', 'targets'} and 'energy_kcal' not in plan.target.bounds:
        target = plan.target.point_targets.get('energy_kcal')
        actual = plan.totals.energy_kcal
        return MealReply(
            (f'Thực đơn đang lưu có {number(actual)} kcal. ' if actual is not None else '')
            + (f'Mục tiêu năng lượng đang lưu là {number(target)} kcal. ' if target is not None else '')
            + 'Mình chưa có đủ thông tin về khoảng mục tiêu và nhu cầu cá nhân để kết luận thực đơn đã phù hợp hoàn toàn với bạn.', team_payload)
    if task == "new_exclusion":
        evidence = ""
        if "mon nay" in text or context.item_id:
            focused = next((i for i in plan.items if i.id == context.item_id and
                            context.plan_version in (None, plan.version)), None)
            evidence = ("Hồ sơ ghi dị ứng " + ", ".join(profile.allergies) + ". " if profile.allergies else
                        "Hồ sơ chưa ghi dị ứng cụ thể. ")
            if focused:
                names = ", ".join(i.name for i in focused.ingredients)
                evidence += (f"{focused.name} có các thành phần đã ghi gồm {names}. " if names else
                             f"{focused.name} chưa có danh sách thành phần. ")
            else:
                evidence += "Bạn chọn đúng món để đối chiếu thành phần nhé. "
        had_preview = bool(previous_editor or pending_meal(history, plan.id))
        stopped = "Mình đã dừng phương án xem trước. " if had_preview else ""
        return MealReply(evidence + "Bạn vừa nêu dị ứng. " + stopped +
                         "Hãy kiểm tra và cập nhật dị ứng trong Hồ sơ trước khi đổi món. Chỉ tên món hoặc danh sách nguyên liệu chưa đầy đủ không đủ để xác nhận an toàn.",
                         status="needs_clarification", cancel_pending=True,
                         profile_recheck=PendingExclusion.reported(profile, message, pending_exclusion))
    if task == "recent_replacement":
        for turn in reversed(history or []):
            prior = turn.get('response', {})
            result = prior.get('meal_result') or {}
            previous = prior.get('meal_context') or result.get('context') or {}
            previous_items = prior.get('meal_item_recipes') or meal_item_recipes(result)
            target_meals = mentioned_meals(message, plan)
            if (previous.get('plan_id') != plan.id or previous.get('plan_version') != plan.version - 1
                    or not previous_items):
                continue
            prior_recipes = Counter(tuple(item) for item in previous_items)
            added = []
            for item in plan.items:
                key = (item.meal_type, item.recipe_id)
                if prior_recipes[key]:
                    prior_recipes[key] -= 1
                elif not target_meals or item.meal_type in target_meals:
                    added.append(item)
            if len(added) == 1:
                item = added[0]
                team_payload.update(view='show', selectedItemIds=[item.id])
                team_payload['context'].update(meal_type=item.meal_type, item_id=item.id)
                return MealReply(f"Món mới trong {LABELS[item.meal_type].lower()} là {item.name}.", team_payload)
            break
        return MealReply("Mình chưa xác định được món vừa thay từ các phiên bản thực đơn trong cuộc trò chuyện. Bạn muốn xem lại các món của bữa nào?",
                         status="needs_clarification")
    if profile.scope_status == "out_of_scope" or profile.age is not None and profile.age < 18:
        if english:
            return MealReply("Please ask a doctor or dietitian for help with a meal plan for this profile.", status="safety")
        return MealReply("Trường hợp của bạn cần hướng dẫn dinh dưỡng riêng từ bác sĩ hoặc chuyên gia. Mình chưa hỗ trợ đổi thực đơn cho hồ sơ này nhé.", status="safety")
    payload = {"dataMode": snapshot.data_mode, "plan": plan.model_dump(mode="json"), "view": task,
               "selectedItemIds": [], "context": {"plan_id": plan.id, "plan_version": plan.version}, "choices": [], "proposal": None,
               "notice": "Đây là dữ liệu mẫu để thử ứng dụng, chưa phải khẩu phần được xác minh cho người dùng thật." if snapshot.data_mode == "mock" else "Số liệu theo thực đơn đang lưu trong tài khoản."}
    stale_plan = context.plan_version is not None and context.plan_version != plan.version
    if stale_plan and task in {"swap", "ingredients", "source", "basis", "portion"}:
        if english:
            return MealReply(f"The saved plan is now at version {plan.version}. Reload the plan and select your dish again.", payload, status="needs_clarification")
        return MealReply(f"Bản bạn đang xem đã cũ. Thực đơn hiện tại là phiên bản {plan.version}; bạn kiểm tra bản này rồi chọn món muốn đổi nhé. Mình chưa áp dụng thay đổi nào.", payload, status="needs_clarification")
    if profile.profile_version != plan.profile_version and task == "swap":
        if english:
            return MealReply("This plan was created with an earlier profile. Choose a plan created using your current "
                             "profile before previewing a replacement.", payload, status="needs_clarification")
        instruction = blocked_instruction if blocked_preference else message
        source = referenced_items(plan, fold(instruction))
        if not source and (term := disliked_ingredient(instruction)):
            source = [item for item in plan.items if re.search(r"\b" + re.escape(fold(term)) + r"\b", plain_name(item))]
        target = ", ".join(item.name for item in source)
        intent_text = "đổi " + (target or "món đã yêu cầu")
        if blocked_preference:
            intent_text += " sang món có " + blocked_preference
        payload["choiceInstruction"] = instruction
        return MealReply(f"Thực đơn ngày {plan.date:%d/%m/%Y} được lập theo hồ sơ cũ. "
                         f"Để {intent_text}, hãy chọn thực đơn được tạo theo hồ sơ hiện tại. "
                         "Mình chưa mở bản xem trước hay lưu thay đổi.", payload, status="needs_clarification")
    text, meals = fold(message), mentioned_meals(message, plan)
    previous_context = last.get('meal_context') or last_result.get('context') or {}
    if preference and previous_editor.get('baseVersion') != plan.version:
        return MealReply('Thực đơn đã thay đổi. Bạn chọn lại món muốn đổi trên thực đơn hiện tại nhé.', payload,
                         status='needs_clarification', cancel_pending=True)
    if continuation and (previous_context.get("plan_id", plan.id) != plan.id or previous_context.get("plan_version", plan.version) != plan.version):
        return MealReply("Thực đơn đã thay đổi kể từ khi mình đưa ra danh sách đó. Bạn cho mình biết lại món muốn chọn trên thực đơn hiện tại nhé.", payload, status="needs_clarification", cancel_pending=True)
    previous_meal = previous_context.get('meal_type') if previous_context.get('plan_id') == plan.id else None
    if meal_preference:
        meals = resolve_snacks([meal_preference[1]], plan)
        if len(meals) > 1:
            options = " hay ".join(LABELS[meal].lower() for meal in meals)
            return MealReply(f"Bạn muốn đổi món ở {options}?", payload, status="needs_clarification")
        meal_preference = (meal_preference[0], meals[0])
    if task == "swap" and len(meals) > 1 and "chi " in text:
        restricted = mentioned_meals(re.split(r"\bchỉ\b|\bchi\b", message, flags=re.I)[-1], plan)
        if len(restricted) == 1:
            meals = restricted
    if not meals and re.search(r'\bbua (?:do|nay|ay)\b', text):
        prior_item = next((item for item in plan.items if previous_context.get('plan_id') == plan.id
                           and item.id == previous_context.get('item_id')), None)
        previous_meal = previous_meal or (prior_item.meal_type if prior_item else context.meal_type)
        if previous_meal in LABELS:
            meals = [previous_meal]
        elif task in {"show", "nutrition"} and not re.search(ALL_DAY, text):
            return MealReply("Bạn muốn xem bữa sáng, trưa, phụ hay tối?", status="needs_clarification")
    whole_day = bool(re.search(ALL_DAY, text) or DATED_MEALS.fullmatch(text))
    swap_message = (last.get("meal_choice_instruction") or last_result.get("choiceInstruction") or
                    (previous_editor or {}).get("instruction") or history[-1]["question"]) if continuation else message
    if quantity_reply:
        earlier = (last.get("meal_choice_instruction") or last_result.get("choiceInstruction")
                   or (previous_editor or {}).get("instruction") or "")
        # Replace an earlier incompatible quantity while retaining the user's
        # direction, nutrient goal and dish constraints.
        earlier = re.sub(RELATIVE_AMOUNT_PATTERN, "", re.sub(AMOUNT_PATTERN, "", fold(earlier)))
        earlier = re.sub(r"\b(?:mot nua|nua suat|nua phan)\b", "", earlier)
        amount_text = re.sub(r"^(?:con|xuong|len)\s+", "", text)
        swap_message = earlier + ". Chỉnh khẩu phần ăn của món đã chọn còn " + amount_text
    # A preparation word in the requested dish (e.g. "gà luộc") belongs to
    # its catalog search term, not to a separate change constraint.
    change = parse_meal_change("" if meal_preference else swap_message) if task == "swap" else None
    reference = swap_reference(swap_message) if task == 'swap' else None
    by_id = {item.id: item for item in plan.items}
    if context.item_id and context.item_id not in by_id:
        return error_reply(MealServiceError("NOT_FOUND"))
    match_text = text
    if change and change.dish and not continuation and change.dish in text:
        match_text = text[:text.rindex(change.dish)]
    named = [] if meal_preference else referenced_items(plan, match_text)
    subject_name = dish_in_question(text) if task in {"swap", "nutrition"} and not (action or continuation or reference) else None
    if subject_name and not named:
        words = subject_name.split()
        prefix = r"^" + r" ".join(map(re.escape, words)) + r"\b"
        named = [item for item in plan.items if re.search(prefix, plain_name(item))]
        if not named and len(words) >= 3:
            abbreviated = r"^" + r"(?: \w+)? ".join(map(re.escape, words)) + r"\b"
            named = [item for item in plan.items if re.search(abbreviated, plain_name(item))]
        if not named and task == "nutrition":
            return MealReply("Mình chưa tìm thấy món bạn nêu trong thực đơn đang chọn. Bạn cho mình tên món trên lịch nhé.",
                             payload, status="needs_clarification")
    if len(named) > 1 and task in {"swap", "nutrition"} and not meals and not whole_day and not reference:
        if previous_meal and previous_context.get("plan_version", plan.version) == plan.version:
            in_focus = [item for item in named if item.meal_type == previous_meal]
            if in_focus:
                named = in_focus
        if len(named) > 1 and (subject_name or task == "swap") and not action and not continuation:
            payload["choices"] = [{"itemId": i.id, "label": f"{LABELS[i.meal_type]} · {i.name}", "action": task} for i in named]
            payload["choiceInstruction"] = message
            return MealReply("Tên món này khớp nhiều phần ăn. Bạn muốn chọn phần nào?", payload, status="needs_clarification")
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
    if (not action and task in {"nutrition", "ingredients", "compare", "basis"} and not (named or meals or whole_day or stored_reference or context.item_id)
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
    if task == "swap" and meals == ["DINNER"] and re.search(r"\b(?:van|cung) mon (?:do|nay)\b", text) and "trua" in text:
        lunch_ids = {i.recipe_id for i in plan.items if i.meal_type == "LUNCH"}
        items = [i for i in items if i.recipe_id in lunch_ids]
        if not items:
            return MealReply("Mình chưa thấy món cùng mã ở bữa trưa và tối. Bạn muốn giảm phần tối của món nào?",
                             payload, status="needs_clarification")
    if meals and not items and not whole_day and task not in {"keep", "accept", "change_status"}:
        if english:
            return MealReply("The saved plan has no entry for " + ", ".join(labels[key].lower() for key in meals) + ".", payload)
        return MealReply("Thực đơn đang lưu chưa có " + ", ".join(LABELS[key].lower() for key in meals) + ".", payload)
    if change and change.exclusion and items:
        change = parse_meal_change(swap_message, source_names=[plain_name(i) for i in items])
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
        if "con nguyen" in text and "xem truoc" in text:
            same = context.plan_version == plan.version and context.plan_id == plan.id
            note = "Lịch vẫn ở phiên bản bạn đang xem." if same else "Hãy đối chiếu lại với phiên bản bạn đã xem."
            return MealReply(f"Mình đã dừng xem trước. Thực đơn ngày {plan.date:%d/%m/%Y} đang ở phiên bản {plan.version}. "
                             + note, payload, cancel_pending=True)
        return MealReply("Được nhé, mình giữ nguyên thực đơn đang lưu và dừng phương án xem trước trong cuộc trò chuyện này.", payload, cancel_pending=True)
    if task in {"change_status", "accept"}:
        if task == "accept" and (stale_plan or previous_editor and previous_editor.get("baseVersion") != plan.version):
            return MealReply(f"Thực đơn đã thay đổi sang phiên bản {plan.version}. Hãy tải lại ngày này và xem trước "
                             "phương án mới trước khi áp dụng. Mình chưa lưu phương án cũ.", payload,
                             status="needs_clarification", cancel_pending=True)
        if plan.catalog_version == 'java-catalog-unversioned' and previous_editor and plan.version == previous_editor.get("baseVersion"):
            return MealReply('Chưa lưu. Xem trước hoặc nhắn đồng ý chưa làm thay đổi thực đơn. '
                             'Khi đã kiểm tra xong, bạn bấm “Áp dụng vào thực đơn” trên thẻ xem trước để lưu.', payload)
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
    if task == "profile" and stale_plan:
        return MealReply("Hồ sơ hoặc thực đơn đã thay đổi. Hãy tải lại và kiểm tra phiên bản hồ sơ trước khi đổi món.", status="needs_clarification", cancel_pending=True)
    if task == "profile":
        if snapshot.data_mode == "http":
            return MealReply("Mình đang dùng hồ sơ bạn đã lưu để đọc thực đơn. Bạn có thể sửa thông tin cá nhân, dị ứng và sở thích tại trang Hồ sơ; thông tin này chưa được cập nhật chỉ bằng lời nhắn trong chat.", payload)
        return MealReply(f"Mình đang đọc hồ sơ phiên bản {profile.profile_version} gắn với thực đơn này. Hồ sơ và mục tiêu do dịch vụ của nhóm cung cấp; mình chưa tự cập nhật chúng qua lời nhắn trong chat.", payload)
    if task == "missing_value":
        return MealReply("Không nhé. Ô chưa có dữ liệu khác với số 0, nên mình sẽ ghi rõ là chưa biết và chưa kết luận đủ hay thiếu chất đó.", payload)
    if task == "summary" or task == "rephrase" and previous_view != "explain":
        count, energy = len({item.meal_type for item in plan.items}), plan.totals.energy_kcal
        summary = f"Thực đơn mẫu này có {count} bữa" + (f", tổng {number(energy)} kcal." if energy is not None else ".") + (" Bạn có thể hỏi về từng món và số dinh dưỡng; lượng ăn chưa được cá nhân hóa theo hồ sơ." if plan.catalog_version == "named-demo-v1" else " Bạn có thể xem từng món và thử đổi món; các số này chưa phải khẩu phần cá nhân đã được xác minh.")
        details = ""
        if not english and re.search(r"\b(?:hai|2) cau\b", text):
            counts = [(label.lower(), sum(i.meal_type == meal for i in plan.items)) for meal, label in LABELS.items()]
            details = " " + ", ".join(f"{label} có {n} món" for label, n in counts if n).capitalize() + "."
        return MealReply(summary if snapshot.data_mode == "mock" else
                         f"Thực đơn ngày {plan.date:%d/%m/%Y} có {count} bữa với {len(plan.items)} món"
                         + (f", tổng {number(energy)} kcal." if energy is not None else ".") + details, payload)
    if meal_preference and plan.catalog_version != 'java-catalog-unversioned':
        return MealReply("Thực đơn này chưa hỗ trợ tra món thay theo nguyên liệu và bữa ăn.", payload,
                         status="integration_required")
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
        editable = [item for item in candidates if not item.locked]
        if not editable:
            return MealReply("Món bạn chọn đang khóa. Bạn có thể mở khóa trong thực đơn trước khi đổi món.",
                             payload, status="needs_clarification")
        candidates = editable
        if re.search(r"\b(?:thay|doi) (?:cho )?mon dam\b", fold(swap_message)):
            protein = [item for item in candidates if item.dish_role == "PROTEIN_DISH"]
            if not protein:
                return MealReply("Mình chưa xác định được dòng món đạm ở bữa bạn chọn. Bạn cho mình tên món cần thay nhé.",
                                 payload, status="needs_clarification")
            candidates = protein
        if previous_editor and previous_editor.get('planId') == plan.id and not meals and not named and re.search(DISLIKE, text):
            candidates = [i for i in candidates if i.id in previous_editor["itemIds"]]
        same_source = (previous_editor and previous_editor.get('planId') == plan.id
                       and previous_editor.get('baseVersion') == plan.version
                       and {item.id for item in candidates} == set(previous_editor.get('itemIds', [])))
        excluded = list(previous_editor.get('excludedTerms', [])) if same_source else []
        dislike = disliked_ingredient(swap_message)
        if dislike:
            excluded = list(dict.fromkeys([*excluded, dislike]))
            matching = [item for item in candidates if any(
                re.search(r"(?<!\w)"+re.escape(dislike)+r"(?!\w)", fold(name) if dislike.isascii() else name, re.I)
                for name in [item.name, *[ingredient.name for ingredient in item.ingredients]]
            )]
            if matching:
                candidates = matching
            elif not same_source and (not items or len(items) > 1):
                return MealReply("Mình chưa xác định được món có thành phần bạn nêu trong bữa đã chọn. Bạn cho mình tên món muốn đổi nhé.", payload, status="needs_clarification")
        amount = change.amount if change else None
        if amount and re.search(r"\b(?:them|bot|giam di|tang|giam) nua (?:suat|phan)\b", fold(swap_message)):
            if len(candidates) != 1 or candidates[0].unit != "serving" or not change.amount_direction:
                return MealReply("Bạn muốn điều chỉnh nửa suất của món nào, ở bữa nào?", payload, status="needs_clarification")
            amount = (decimal(candidates[0].amount) + change.amount_direction * decimal("0.5"), "serving")
        if change.unknown or change.numeric_nutrient or (change.exclusion and not excluded):
            return MealReply("Mình chưa thể kiểm tra đầy đủ điều kiện bạn vừa nêu khi đổi món. Bạn có thể chọn món thay cụ thể, số suất, hoặc yêu cầu tăng/giảm một chất có số liệu.", payload, status="needs_clarification")
        if (amount and amount[1] != "serving") or re.search(r"\b\d+(?:[.,]\d+)?\s*(?:gam|gram|g|ml)\b", text):
            return MealReply("Thực đơn này lưu khẩu phần theo suất. Bạn muốn đổi thành bao nhiêu suất?", payload, status="needs_clarification")
        if (amount and not 0.5 <= amount[0] <= 3) or (change.relative_amount is not None and change.relative_amount <= 0):
            reason = "Đặt 0 suất không phải là thao tác bỏ món. " if amount and amount[0] == 0 else ""
            payload["choiceInstruction"] = swap_message
            return MealReply(reason + "Khẩu phần cần nằm trong khoảng 0,5 đến 3 suất. Bạn muốn chỉnh thành bao nhiêu suất?",
                             payload, status="needs_clarification", cancel_pending=bool(previous_editor))
        # ReplacementService compares the requested value to exact half servings.
        requested = amount[0] if amount else None
        if requested is None and len(candidates) == 1 and change.relative_amount is not None:
            requested = decimal(candidates[0].amount) * change.relative_amount
        if requested is not None and not english and (requested % decimal("0.5") or not 0.5 <= requested <= 3):
            payload["choiceInstruction"] = swap_message
            return MealReply(f"Yêu cầu tương ứng {number(requested)} suất. Thực đơn hỗ trợ bước 0,5 suất trong khoảng 0,5 đến 3 suất tùy món. "
                             "Mình chưa làm tròn hay đổi khẩu phần. Bạn muốn chọn bao nhiêu suất?", payload,
                             status="needs_clarification", cancel_pending=bool(previous_editor))
        keys = {"energy_kcal": "energyKcal", "protein_g": "proteinG", "fat_g": "fatG",
                "carbohydrate_g": "netCarbG", "fiber_g": "fiberG", "sodium_mg": "sodiumMg"}
        payload['editor'] = {'planId': plan.id, 'baseVersion': plan.version,
                             'itemIds': [item.id for item in candidates], 'instruction': swap_message,
                             'excludedTerms': excluded,
                             **({'keepDish': True} if change.keep_recipe else {}),
                             **({'replaceDish': True} if not change.keep_recipe and (change.dish or reference or dislike or preference or
                                 re.search(r"\b(?:doi|thay) (?:mot )?mon\b", fold(swap_message)) and "khau phan" not in fold(swap_message)) else {}),
                             **({'servingDirection': change.amount_direction} if change.amount_direction else {}),
                             **({'servingFactor': float(change.relative_amount)} if change.relative_amount is not None else {}),
                             **({'nutrientDirections': {keys[key]: direction for key, direction in change.nutrient_directions},
                                 'wholeDay': change.whole_day} if change.nutrient_directions else {}),
                             **({'preferredTerms': [ingredient_term(reference.replacement)]} if reference and change and change.dish else {}),
                             **({'requestedServings': float(amount[0])} if amount and amount[1] == 'serving' else {})}
        payload['choices'] = []
        if meal_preference:
            term, meal = meal_preference
            payload["editor"].update(preferredTerms=[term], targetMeal=meal.lower(), replaceDish=True)
        destination_first = re.search(r"\b(?:muốn ăn|muon an)\s+([^,.!?]+?)\s+(?:thay|thế cho)\s+(?:món|mon)\b", message, re.I)
        if destination_first and not change.keep_recipe and not excluded and not reference:
            payload["editor"].update(preferredTerms=[ingredient_term(destination_first[1])], replaceDish=True)
        if preference:
            # Refine the destination while preserving the source and earlier
            # exclusions/portion/nutrient constraints; never reparse an old target.
            payload['editor'] = {**previous_editor, **payload['editor'], 'preferredTerms': [preference],
                                 'keepDish': False, 'replaceDish': True, 'instruction': previous_editor['instruction'].split('. Muốn ăn ')[0].rstrip('. ') + '. Muốn ăn ' + preference}
        if len(candidates) == 1:
            payload["context"].update(item_id=candidates[0].id, meal_type=candidates[0].meal_type)
        if (any(fold(term) in {'ca', 'fish'} for term in payload['editor'].get('preferredTerms', []))
                and any(fold(label) in {'hai san', 'allergen_seafood'} for label in profile.allergies or [])):
            payload.pop('editor')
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
        if meal_preference:
            return MealReply(f"Mình kiểm tra các món có {term} có thể đổi vào {LABELS[meal].lower()} ngày {plan.date:%d/%m/%Y}.",
                             payload, cancel_pending=bool(previous_editor or pending))
        subject = (f"Bạn đang chỉnh {candidates[0].name} ở {LABELS[candidates[0].meal_type].lower()}."
                   if len(candidates) == 1 else "Bạn chọn món cần đổi trong danh sách bên dưới nhé.")
        if preference:
            subject += f" Mình lọc món thay có {preference} theo các điều kiện của thực đơn này."
        if (len(candidates) == 1 and requested is not None and change.keep_recipe and
                candidates[0].unit == "serving" and re.search(r"\b(?:neu|gia su|cac so|thay doi the nao)\b", text)):
            item = candidates[0]
            factor = requested / decimal(item.amount)
            values = []
            for key, (label, unit, _) in NUTRIENTS.items():
                saved = getattr(item.nutrients, key)
                if saved is not None:
                    after = (decimal(saved) * factor).quantize(decimal(".01"))
                    values.append(f"{label}: {number(saved)} → {number(after)} {unit}")
            subject = f"{item.name}, từ {portion(item)} còn {number(requested)} suất. " + ". ".join(values) + "."
            if plan.totals.energy_kcal is not None and item.nutrients.energy_kcal is not None:
                total = decimal(plan.totals.energy_kcal)
                projected = total + decimal(item.nutrients.energy_kcal) * (factor - 1)
                subject += f" Nếu giữ nguyên các món khác, tổng ngày từ {number(total)} còn {number(projected)} kcal."
            subject += " Đây là phép tính theo khẩu phần. Bước xem trước sẽ kiểm tra điều kiện của cả ngày."
        return MealReply(f"{subject} Chọn phương án để xem trước. Thực đơn chỉ thay đổi khi bạn bấm Áp dụng vào thực đơn.", payload, cancel_pending=bool(previous_editor or pending))
    if english and task == "ingredients":
        rows = []
        scoped = items or plan.items
        for item in scoped:
            names = ", ".join(ingredient.name for ingredient in item.ingredients)
            detail = names or "no ingredient data"
            if names and not item.ingredients_complete:
                detail += " (list incomplete)"
            rows.append(f"• {item.name}: {detail}")
        heading = "Ingredients from the current catalog (historical recipe version unavailable):" if plan.catalog_version == "java-catalog-unversioned" else "Ingredients in the saved plan:"
        return MealReply(heading + "\n" + "\n".join(rows), payload,
                         status="answered" if any(item.ingredients for item in scoped) else "insufficient_evidence")
    if task == "ingredients" and snapshot.data_mode == "http" and len(meals) == 1 and len(items) > 1 and not named:
        rows, missing = [], []
        wants_preparation = bool(re.search(r"\b(?:cach (?:che bien|chuan bi|nau|lam)|cong thuc)\b", text))
        for item in items:
            names = ", ".join(ingredient.name for ingredient in item.ingredients)
            if names:
                note = "" if item.ingredients_complete else " (danh sách còn thiếu)"
                rows.append(f"• {item.name} — {names}{note}.")
            else:
                missing.append(item.name)
            if wants_preparation:
                if item.preparation_steps:
                    rows.append("  Cách chế biến: " + " ".join(item.preparation_steps))
                else:
                    rows.append(f"  {item.name}: chưa có bước chế biến được xác minh trong dữ liệu công thức.")
        available = bool(rows)
        if missing:
            rows.append("Chưa có công thức để lập danh sách cho " + ", ".join(missing)
                        + ". Mình chưa thể suy nguyên liệu hay định lượng từ tên món.")
        heading = "Nguyên liệu và cách chế biến" if wants_preparation else "Nguyên liệu"
        return MealReply(f"{heading} {LABELS[meals[0]].lower()} ngày {plan.date:%d/%m/%Y}\n" + "\n".join(rows),
                         payload, status="answered" if available else "insufficient_evidence")
    if task == "ingredients" and snapshot.data_mode == "http" and not english and len(items) == 1:
        item = items[0]
        if re.search(r"\b(?:cach chuan bi|cach che bien|cach nau|cach lam|bao nhieu gam|gap doi|gay di ung)\b", text):
            payload["showDishes"] = True
            if "gay di ung" in text:
                names = ", ".join(ing.name for ing in item.ingredients)
                return MealReply((f"{item.name} có ghi {names}. " if names else "Món chưa có danh sách nguyên liệu. ")
                                 + "Hãy mở chi tiết để đối chiếu với hồ sơ và kiểm tra cả gia vị, nguy cơ tiếp xúc chéo. Không thể xác nhận an toàn chỉ từ danh sách này.", payload)
            if re.search(r"\bcach (?:chuan bi|che bien|nau|lam)\b", text):
                if item.preparation_steps:
                    names = ", ".join(ing.name for ing in item.ingredients)
                    return MealReply((f"Nguyên liệu: {names}.\n" if names else "") + f"Cách chuẩn bị {item.name}:\n" + "\n".join(
                        f"{idx}. {step}" for idx, step in enumerate(item.preparation_steps, 1)), payload)
                names = ", ".join(ing.name for ing in item.ingredients)
                return MealReply((f"Nguyên liệu: {names}. " if names else "") + f"Dữ liệu của {item.name} chưa có các bước chế biến được xác minh.", payload)
            if "bao nhieu gam" in text:
                if any(i.grams_per_serving is not None or i.source_amount for i in item.ingredients):
                    rows = [f"{i.name}: " + (f"{number(i.grams_per_serving)} g" if i.grams_per_serving is not None
                                             else i.source_amount or "chưa ghi lượng") for i in item.ingredients]
                    basis = ("Định lượng nguyên liệu trước nấu, khối lượng sau nấu có thể thay đổi."
                             if item.ingredient_basis == "raw" else "Định lượng theo nguồn, chưa xác nhận trạng thái sống/chín.")
                    return MealReply(f"Một suất {item.name} gồm " + ", ".join(rows) + ". " + basis, payload)
                return MealReply(f"Mình chưa có số gam từng nguyên liệu trong dữ liệu của {item.name}. "
                                 "Bạn mở chi tiết món, chọn Nguyên liệu để kiểm tra định lượng một suất nếu có.", payload)
            return MealReply(f"Mở Nguyên liệu trong chi tiết {item.name} để xem định lượng một suất. "
                             "Với hai suất cùng công thức, nhân đôi từng lượng đã ghi. Gam nguyên liệu sống không cho biết khối lượng món sau nấu.", payload)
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
            payload["showDishes"] = snapshot.data_mode == "http"
            answer = "Số của món này lấy từ ví dụ trong tài liệu recom.docx để thử ứng dụng, chưa phải số đo dinh dưỡng món ăn thật nhé." if snapshot.data_mode == "mock" and plan.catalog_version != "named-demo-v1" else "Nguồn số liệu được lưu cùng món này: " + "; ".join(item.source_refs)
            if snapshot.data_mode == "http":
                refs = ", ".join(item.source_refs) or "chưa có mã nguồn trong lịch"
                origin = ("Công thức nhóm" if item.ingredient_basis == "raw" and (item.catalog_code or "").startswith("NHOM_")
                          else "Viện Dinh dưỡng" if (item.catalog_code or "").startswith("NIN_") else "Danh mục món")
                record = item.source_record_id or item.catalog_code or item.recipe_id
                answer = (f"Số dinh dưỡng của {item.name} lấy từ khẩu phần đã lưu trong thực đơn. "
                          f"Danh mục hiện tại ghi nguồn {origin}, bản ghi {record}. "
                          f"Mở chi tiết món, chọn Nguồn để đối chiếu. Tham chiếu: {refs}.")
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
            f"{inline_label(NUTRIENTS[key][0])} từ {number(getattr(before_values, key))} xuống {number(getattr(after_values, key))} {NUTRIENTS[key][1]}"
            if getattr(after_values, key) < getattr(before_values, key)
            else f"{inline_label(NUTRIENTS[key][0])} từ {number(getattr(before_values, key))} lên {number(getattr(after_values, key))} {NUTRIENTS[key][1]}"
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
        if re.search(r"\bkhong co gl\b", text) and "tong gl" in text:
            return MealReply("Nếu một phần ăn thiếu GL, mình không thể xác nhận tổng GL đầy đủ của cả ngày. Không thể tự thay phần thiếu bằng 0.", status="insufficient_evidence")
        if task == "nutrition" and re.search(r"\b(?:hai|2) mon (?:nay|do)\b", text) and len(items) != 2:
            return MealReply("Bạn cho mình tên hai món và bữa tương ứng để cộng đúng phần ăn nhé.", status="needs_clarification")
        requested = nutrient_fields(text)
        unknown = missing_nutrients(message)
        if task == "nutrition" and not english and not unknown and (mixed := mixed_scope_nutrition(message, plan)):
            answer, payload["nutrientKeys"], payload["selectedItemIds"] = mixed
            if re.search(ALL_DAY, text):
                payload["selectedItemIds"] = []
            return MealReply(answer, payload)
        if task == "nutrition" and not requested and not unknown and history and previous_view in {"nutrition", "compare"} and (meals or whole_day) and previous_context.get("plan_id", plan.id) == plan.id:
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
            scope = " and ".join(labels[meal].lower() for meal in meals) if meals else "the whole day"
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
            basis = (f"trong {portion(items[0])} ở {LABELS[items[0].meal_type].lower()}" if named and len(items) == 1
                     else "theo phần ăn đang lưu" if items else "theo thực đơn đang lưu")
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
    count_requested = re.search(r"\b(?:may|bao nhieu) mon\b", text)
    detail = "\n".join(f"{LABELS[meal]} gồm " + (f"{len(group)} món: " if count_requested else "")
                       + ", ".join(f"{portion(item)} {item.name}" for item in group) + "."
                       for meal, group in groups.items() if group)
    prefix = "Trong thực đơn mẫu:\n" if snapshot.data_mode == "mock" else ""
    if lookup_date:
        prefix = f"Thực đơn ngày {plan.date:%d/%m/%Y}:\n"
    if snapshot.data_mode == "http" and re.search(r"\bthuc don mau\b", text):
        prefix = f"Đây là thực đơn đã lưu ngày {plan.date:%d/%m/%Y}.\n"
    return MealReply(prefix + detail, payload)
