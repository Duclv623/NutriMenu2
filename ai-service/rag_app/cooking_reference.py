"""Cooking constraints and safety metadata for current and previous turns."""

import re

from rag_app.retrieval import fold

# Old saved conversations use these identifiers to recognize cooking topics.
# They must never contribute evidence or text to a new response.
COOKING_SOURCE_IDS = {
    "fsa-food-safety", "fda-egg-safety", "udel-food-safety",
    "usda-fsis-food-safety", "cdc-produce-safety", "vce-food-storage",
}


GROUND_MEAT = r"(?:thit(?: (?:bo|heo|lon|ga|vit|gia cam|cuu|be))?|bo|heo|lon|ga|vit|gia cam|cuu|be) (?:bam|xay|nghien)"
COOK_GROUND_MEAT = re.compile(
    rf"\b(?:nau|xao|luoc|hap|rim|om|rang) (?:het |phan )?(?:{GROUND_MEAT}|thit) "
    rf"(?:(?:cho|den|toi)(?: khi)? )?chin\b|\b(?:nau|xao|luoc|hap|rim|om|rang) chin(?: ky)? (?:{GROUND_MEAT}|thit)\b"
    rf"|\b(?:den khi|toi khi|kiem tra|dam bao) (?:{GROUND_MEAT}|thit) (?:da )?chin\b"
    rf"|\b{GROUND_MEAT} (?:can |phai )?chin (?:ky|hoan toan|truoc khi)\b"
)
ONION = r"hanh(?: (?:tay|la|tim|cu|kho|phi))?"
ONION_RESTRICTION = re.compile(rf"\b(?:khong (?:the )?(?:an|dung|bo)(?: duoc)?|tranh|kieng|di ung(?: voi)?) +{ONION}\b")
COLD_TRAVEL = re.compile(r"\b(?:mang|dem|chuan bi)\b.*\b(?:di lam|van phong|bua trua|com hop)\b.*"
                         r"\b(?:khong co lo vi song|khong (?:the )?ham|khong ham lai|an nguoi)\b")


def uses_ground_meat(text):
    q = fold(text)
    return bool(re.search(r"\b(?:nau|xao|luoc|hap|rim|om|rang|cho|tron|them|dung)\b", q)
                and re.search(rf"\b{GROUND_MEAT}\b", re.sub(
                    rf"\b{GROUND_MEAT} (?:da )?(?:(?:nau|xao|hap|luoc) )?chin\b", "", q)))


def cooking_exclusions(question, history):
    ingredients = {'trung': 'trứng', 'hanh': 'hành', 'toi': 'tỏi', 'dau phong': 'đậu phộng',
                   'hai san': 'hải sản', 'tom': 'tôm', 'sua': 'sữa', 'thit ga': 'thịt gà'}
    excluded = []
    for term, label in ingredients.items():
        for message in [question, *(turn['question'] for turn in reversed(history))]:
            q = fold(message)
            if re.search(rf'\b(?:khong (?:an|dung|cho|them)|tranh|bo|loai bo)\s+{term}\b', q):
                excluded.append(label)
                break
            if re.search(rf'\b(?:an|dung) (?:lai )?duoc {term}\b', q):
                break
    return excluded


def direct_cooking_revision(text, question, history):
    q = fold(text)
    user_topic = " ".join(fold(turn) for turn in [question, *(t["question"] for t in history)])
    for ingredient in cooking_exclusions(question, history):
        term = fold(ingredient)
        affirmative = re.sub(rf'\b(?:khong(?: (?:an|dung|cho|them|co))?|tranh|bo|loai bo)\s+{term}\b', '', q)
        if re.search(rf'\b{term}\b', affirmative):
            return f"Bỏ {ingredient} khỏi món chung và mọi bước nấu vì người dùng đã loại nguyên liệu này, kể cả khi tóm tắt gợi ý trước."
    if re.search(r"\bop la\b", q) and re.search(r"\bdanh (?:deu |tan )?trung\b", q):
        return "Sửa tên món và thao tác cho nhất quán. Trứng đánh rồi chiên là trứng chiên."
    if "noi com dien" in user_topic and "thit" in user_topic and re.search(
            r"\b(?:chin cung|cung chin|chin deu cung|chin dong thoi|khi com chin thi thit)\b", q):
        return "Chỉ dùng thịt đã nấu chín kỹ trong món này. Không dự đoán thịt chín khi cơm chín."
    if re.search(r"\b(?:lam chung|nau chung|mon chung)\b", user_topic) and re.search(
            r"\b(?:khong an|tranh|bo) \w+", user_topic) and re.search(r"\b(?:rieng|chia lam hai|tach phan)\b", q):
        return "Làm một món duy nhất cho mọi người. Loại nguyên liệu người ăn cùng từ chối, không làm phần riêng."
    meat = r"\b(?:thit|tom|hai san|xuong|nuoc dung (?:ga|bo|heo)|nuoc mam)\b"
    if re.search(r"\bcanh rau\b", user_topic) and not re.search(meat, user_topic) and re.search(meat, q):
        return "Người dùng hỏi canh rau. Chỉ dùng rau và gia vị, không thêm thịt, hải sản hoặc nước dùng từ thịt."
    if uses_ground_meat(text) and not COOK_GROUND_MEAT.search(q):
        return ("Nếu dùng thịt băm/xay sống, ghi rõ bước nấu chín kỹ thịt trước khi ăn. "
                "Nếu món nhanh hoặc chỉ có nồi cơm điện, ưu tiên nguyên liệu đã chín.")
    if (re.search(r"\b(?:uc ga|thit ga|ga (?:da nau|luoc|ap chao))\b", q)
            and any(COLD_TRAVEL.search(fold(turn)) for turn in [question, *(t['question'] for t in history)])
            and not re.search(r"\b(?:da gel|tui giu nhiet|tui cach nhiet|giu lanh)\b", q)):
        return ("Với phần gà mang đi ăn nguội, thêm cách để nguội rồi cất lạnh, "
                "đóng vào túi cách nhiệt với đá gel đã đông và giữ lạnh đến khi ăn.")
    if re.search(r"\btỏi\b", text, re.IGNORECASE):
        for user_turn in [question, *(turn['question'] for turn in reversed(history))]:
            turn = fold(user_turn)
            if re.search(r"\b(?:van |co the )?(?:an|dung) duoc toi\b", turn) and not re.search(
                r"\bkhong (?:the )?(?:an|dung) duoc toi\b", turn
            ):
                break
            if ONION_RESTRICTION.search(turn):
                return ("Người dùng tránh hành và chưa xác nhận dùng được tỏi. "
                        "Gợi ý rau thơm hoặc gia vị khác, không tự suy là dị ứng.")
    return ""
