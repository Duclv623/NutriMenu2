"""Resolve conversational scope and follow-ups from user turns."""
import re

from rag_app.retrieval import fold
from rag_app.safety import (
    ASSERTED_NON_T2D_CONDITIONS,
    SPECIAL_CONDITIONS,
    asserted_conditions,
    normalize_chat_text,
    has_special_condition,
    is_carb_per_meal_question,
    is_elliptical_intake_followup,
)


_OWN_DENIAL = re.compile(
    r"\b(?:toi|minh|em) (?:khong|chua)(?: he)? (?:bi |mac |co )?("
    + "|".join(map(re.escape, sorted((*SPECIAL_CONDITIONS, *ASSERTED_NON_T2D_CONDITIONS), key=len, reverse=True)))
    + r")\b"
)


def is_correction_only(message):
    text = re.sub(r'^(?:y toi la |dinh chinh[,:]? |toi noi nham[,:]? )', '', fold(message))
    return bool(_OWN_DENIAL.fullmatch(text.strip(' .!')))


def corrects_own_condition(message, history):
    """Only retract an explicit first-person statement of the same condition.

    A profile restriction, minor, mixed history or unknown history cannot be
    cleared just by saying "no" or changing the subject.
    """
    text = fold(normalize_chat_text(message))
    correction = _OWN_DENIAL.search(text)
    if not correction or has_special_condition(asserted_conditions(message)):
        return False
    condition = correction[1]
    if re.search(r"\b(?:neu|gia su|vi du|khong chac|chua ro|lieu|co phai|hoi ho|me toi|bo toi|con toi|vo toi|chong toi)\b", text):
        return False
    if re.search(r"^[,\s]*(?:dung khong|phai khong|hay khong|dung chu|nhi\b|a\?|\?)", text[correction.end():]):
        return False
    # Trace the restriction back to its start, including intervening greetings.
    start = len(history)
    while start and history[start-1]['response'].get('scope_restriction') == 'special_population':
        start -= 1
    if start == len(history) or (start == 0 and len(history) >= 6):
        return False
    for i, turn in enumerate(history[start:]):
        original = fold(normalize_chat_text(turn['question']))
        if turn['response'].get('restriction_for_relative'):
            return False
        if not i and not re.search(rf"\b(?:toi|minh|em) (?:dang |khong |chua |bi |mac |co |he )*{condition}\b", original):
            return False
        remaining = re.sub(rf"\b{condition}\b", "", asserted_conditions(original))
        if has_special_condition(remaining):
            return False
    return True


def switches_to_self(message):
    return bool(re.search(
        r"\b(?:(?:chuyen sang|quay lai|bay gio|gio) (?:hoi |noi )?(?:ve |cho )?(?:ban than )?(?:toi|minh)"
        r"|con ban than (?:toi|minh)|con (?:toi|minh) thi"
        r"|cau (?:nay|sau) (?:la )?(?:hoi )?cho (?:toi|minh))\b", fold(message)))


def independent_nutrition_question(message):
    """An explicit educational subject can end a short-term emergency/medicine thread."""
    text = fold(message).strip(" .?!")
    if re.search(r"\b(?:thuoc|lieu|insulin|duong huyet|cap cuu|trieu chung|hien gio|bay gio)\b", text):
        return False
    return bool(re.fullmatch(
        r"(?:cach )?(?:doc|xem) nhan(?: dinh duong| thuc pham)?(?: (?:nhu )?the nao)?"
        r"|(?:(?:giai thich|cho (?:toi|minh) biet) )?"
        r"(?:(?:vai tro|tac dung|loi ich) (?:cua )?)?"
        r"(?:chat [a-z ]+|fiber|carbs?|carbohydrates?|glucid|protein|lipid|natri|"
        r"vitamin [a-z]\d*|nang luong|khau phan|ngu coc|rau xanh|trai cay|dinh duong) "
        r"(?:la gi|nghia la gi|co (?:tac dung|vai tro|loi ich) gi)(?: (?:vay|nhe))?", text))


def describes_relative_condition(message):
    # Require the relative to be the subject of the declared condition.
    conditions = "|".join((*SPECIAL_CONDITIONS, *ASSERTED_NON_T2D_CONDITIONS))
    relative = r"(?:em gai|chi gai|anh trai|em trai|bo|ba|me|vo|chong|con|chau|ong|ba ngoai|chi|em|ban|nguoi nha) (?:cua )?(?:toi|minh|em)"
    text = fold(message)
    match = re.search(
        rf"\b{relative} (?:hien |dang |moi |vua |duoc |chan doan |bi |mac |co benh )*"
        rf"(?:{conditions}|(?:[1-9]|1[0-7]) tuoi|bi benh (?!tieu duong\b|dai thao duong\b|dtd\b)[a-z]+)\b",
        text,
    )
    return bool(match and not has_special_condition(text[:match.start()] + " " + text[match.end():]))


def is_rephrase_request(message):
    q = fold(message)
    return bool(re.fullmatch(r'(?:(?:ban|hay)\s+)?(?:giai thich (?:lai|de hieu hon)|'
                             r'noi (?:lai|de hieu hon)|tom tat (?:lai|giup)|rut gon|cho vi du)'
                             r'(?:\s+(?:don gian hon|ngan gon hon|giup toi|nhe))?[.!? ]*', q)
                or re.match(r'^(?:(?:ban|hay) )?(?:tom lai|viet (?:gon|lai)|chot|gom lai|sap xep lai) '
                            r'(?:(?:giup|cho) (?:minh|toi|em)|cac buoc|theo thu tu)\b', q))


def starts_new_topic(message):
    return bool(re.search(r'\b(?:doi|chuyen|sang) (?:sang )?(?:chu de|cau hoi|chuyen) khac\b|'
                          r'\b(?:doi|chuyen) chu de\b|\bhoi (?:chuyen khac|cau khac|ngoai thuc don)\b',
                          fold(message)))


def is_contextual_followup(message, history=None):
    if starts_new_topic(message):
        return False
    if is_rephrase_request(message):
        return True
    if (history and history[-1].get('response', {}).get('clarification_question')
            and re.search(r'\b(?:ca|lam|ngu|thuc|tu|den)\b', fold(message))
            and re.search(r'\b\d{1,2}\s*(?:h\b|gio\b|:\d{2}\b)', fold(message))):
        return True
    q = fold(message)
    if history and history[-1].get('response', {}).get('clarification_question'):
        last = history[-1]
        topic = last.get('topic') or last.get('response', {}).get('context_topic') or last['question']
        if is_carb_per_meal_question(topic) and re.search(
            r'\b(?:muc tieu|chuyen gia|\d+\s*(?:bua|kcal|calo|g\b|gam\b|gram\b))\b', q
        ) and not re.search(r'\b(?:bao nhieu|la gi|the nao|duoc khong)\b', q):
            return True
    if history and re.fullmatch(r'(?:vay )?(?:nau|lam|che bien) (?:kieu gi|sao|(?:nhu )?the nao|ra sao)[.!? ]*', q):
        from rag_app.routing import culinary_request
        last = history[-1]
        previous = last.get("response", {})
        return bool(previous.get("cooking_suggestion") or culinary_request(
            last.get("topic") or previous.get("context_topic") or last["question"]
        ))
    return is_elliptical_intake_followup(message) or is_portion_description(message) or bool(re.search(
        r'^(?:(?:a|u|the thi)[, ]+)?(?:(?:the|vay|no|nhung)\b|'
        r'con\b.*\b(?:thi sao|bao nhieu|duoc khong|the nao)\b)'
        r'|\b(?:cai|mon|loai|lo|hop|phan|bua|thu|nao|cach|viec|ly|to|bat|nang luong|luong calo) (?:do|nay|ay|kia|vua noi)\b'
        r'|\b(?:van lam chung|van dung cach|them vao luc nao|cho vao luc nao|cho vao buoc nao)\b'
        r'|\b(?:co them|con san|khong an|khong co)\b.*\b(?:thi sao|thi lam sao|van lam|vao luc nao|nen xep)\b'
        r'|\b(?:nha con san|nha da co|minh da co)\b.*\b(?:chi mua them|mua mot loai|mua them)\b'
        r'|^tu lanh (?:chat|het cho|khong du cho)\b.*\b(?:uu tien|cat|bao quan)\b'
        r'|^(?:quan bao|gia quan bao|hop [a-z] \d+)\b', q))


def is_portion_description(message):
    return bool(re.fullmatch(
        r'(?:(?:toi|minh|em)\s+)?(?:(?:thuong|hay)\s+)?(?:(?:an|uong)\s+)?'
        r'(?:(?:mot|hai|nua|\d+(?:[.,]\d+)?)\s+)?(?:to|bat|coc|ly|hop|lon|chai)'
        r'(?:\s+(?:nho|lon|vua))?(?:[, ]+(?:an\s+)?(?:het|mot nua|nua|chi mot phan))?',
        fold(message).strip(' ?!.,')))


def topic_for_turn(message, history):
    if is_contextual_followup(message, history):
        for turn in reversed(history):
            stored = turn.get('topic') or turn.get('response', {}).get('context_topic')
            if stored:
                return stored[:1000]
            if not is_contextual_followup(turn['question']):
                return turn['question'][:1000]
    return message[:1000]


def active_topic_history(history):
    """Keep only the contiguous turns belonging to the current user topic."""
    active = []
    active_topic = None
    for turn in reversed(history):
        topic = turn.get('topic') or turn.get('response', {}).get('context_topic')
        if active_topic and topic and topic != active_topic:
            break
        active_topic = active_topic or topic
        active.append(turn)
        if not topic and not is_contextual_followup(turn['question']):
            break
    return active[::-1]
