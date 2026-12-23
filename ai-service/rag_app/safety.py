import re
import unicodedata

from rag_app.domain import Intent
from rag_app.retrieval import fold

DISCLAIMER = (
    "Thông tin phục vụ giáo dục dinh dưỡng, không thay thế tư vấn của bác sĩ/chuyên gia dinh dưỡng."
    " Các mức dinh dưỡng và vận động trong tài liệu là tham khảo, không tự áp dụng cho cá nhân khi chưa được chuyên gia đánh giá."
)

SPECIAL_CONDITIONS = (
    "suy than", "chay than", "loc mau", "mang thai", "thai ky", "co bau",
    "dang bau", "mang bau", "benh than", "than man", "hoi chung than hu", "viem cau than", "soi than",
    "bau bi", "cho con bu", "nuoi con bu", "dang cho bu",
    "tieu duong thai", "dai thao duong thai", "dtd thai",
    "tre em", "em be", "tre nho", "tre so sinh", "vi thanh nien", "tuoi day thi",
    "type 1", "tip 1", "typ 1", "tiep 1", "tuyp 1", "loai 1",
    "tip mot", "type mot", "typ mot", "tuyp mot", "loai mot",
    "benh da day", "dau da day", "viem da day", "loet da day", "viem loet da day",
    "trao nguoc da day", "trao nguoc thuc quan", "dau bao tu", "xuat huyet tieu hoa",
    "viem dai trang", "dai trang co that", "ruot kich thich", "viem tuy", "ngo doc thuc pham", "tieu chay",
    "benh gout", "benh gut", "axit uric", "acid uric",
    "tien tieu duong", "tien dai thao duong",
    "benh gan", "suy gan", "xo gan", "viem gan", "gan nhiem mo", "men gan cao", "soi mat", "viem tui mat",
    "ung thu", "hoa tri", "xa tri",
    "tuyen giap", "cuong giap", "suy giap", "buou co", "basedow",
    "suy tim", "benh tim", "mach vanh", "nhoi mau co tim", "dot quy", "tai bien",
    "benh phoi", "hen suyen", "copd", "lao phoi", "viem phoi",
    "loang xuong", "thieu mau", "thieu sat", "sot xuat huyet", "viem khop", "thoai hoa khop", "benh tri",
    "phau thuat", "sau phau thuat", "hau phau", "moi mo",
)
ASSERTED_NON_T2D_CONDITIONS = (
    "tang huyet ap", "cao huyet ap", "huyet ap cao", "ha huyet ap", "huyet ap thap",
    "roi loan mo mau", "mo mau cao", "mo mau", "cholesterol cao", "triglyceride cao", "tim mach",
    "gout", "gut",
)
GENERIC_OTHER_DISEASE_RE = re.compile(
    r"\b(?:bi|mac|dang bi|dang mac|co)\s+benh\s+"
    r"(?!tieu duong\b|dai thao duong\b|dtd\b|ly\b|gi\b|khong\b|nao\b|nen\b)[a-z]+\b"
    r"|\b(?:bi|mac)\s+bien chung\b"
)
EMERGENCY_SYMPTOMS = (
    "bat tinh", "co giat", "kho tho", "dau nguc", "hon me", "khong tinh",
    "ngat", "cap cuu", "khong nuot duoc", "lo mo", "lu lan",
)


def normalize_chat_text(message: str) -> str:
    """Expand Vietnamese chat shorthand without changing units such as vitamin K."""
    text = unicodedata.normalize("NFC", message)
    text = re.sub(r"\b(?:ko|khum|khongg|khg|k[ôo])\b", "không", text, flags=re.I)
    text = re.sub(r"(?<!vitamin )(?<!vitamin-)(?<!vit )(?<!kali )\b(?:k|kh)\b(?=\s+(?:bị|bi|có|co|hề|he|mắc|mac|phải|phai|đang|dang|mang|suy|tỉnh|tinh|nuốt|nuot)\b)",
                  "không", text, flags=re.I)
    return re.sub(r"\b(?:đc|dc|được|duoc)\s+(?:k|kh)\b", "được không", text, flags=re.I)


def asserted_conditions(message: str) -> str:
    """Remove explicitly denied conditions, without removing positive clauses."""
    q = fold(normalize_chat_text(message))
    terms = "|".join(re.escape(t) for t in (*SPECIAL_CONDITIONS, *ASSERTED_NON_T2D_CONDITIONS, *EMERGENCY_SYMPTOMS))
    q = re.sub(
        rf'\b(?:khong|chua)(?: he| con)?\s+(?:(?:bi|mac|dang|co|phai)\s+)?'
        rf'(?:{terms}|benh\s+[a-z]+(?:\s+[a-z]+)?|bien chung(?:\s+[a-z]+)?)'
        rf'(?:\s+(?:hay|hoac|va)\s+(?:{terms}|benh\s+[a-z]+(?:\s+[a-z]+)?|bien chung(?:\s+[a-z]+)?))*\b',
        '', q,
    )
    q = re.sub(
        rf"\b(?:khong|chua)(?: con)?\s+(?:(?:bi|mac|dang|co|phai)\s+)?(?:{terms})\b",
        "", q,
    )
    return q


def has_special_condition(text: str) -> bool:
    """Match pregnancy, pediatrics, kidney/Type 1, or other non-T2D diseases."""
    if any(re.search(r"\b" + re.escape(term) + r"\b", text) for term in SPECIAL_CONDITIONS):
        return True
    if re.search(r"\b([1-9]|1[0-7])\s*tuoi\b", text):
        return True
    if GENERIC_OTHER_DISEASE_RE.search(text):
        return True
    non_t2d = "|".join(re.escape(t) for t in ASSERTED_NON_T2D_CONDITIONS)
    if re.search(
        rf"\b(?:toi|minh|em|bo|me|ong|ba|anh|chi|chu|bac|co|di|cau|mo|vo|chong|con|chau|nguoi)\b"
        rf"[^.?!;]{{0,35}}\b(?:bi|mac|dang bi|dieu tri|co benh)\s+(?:benh\s+)?(?:{non_t2d})\b",
        text,
    ):
        return True
    if re.search(
        rf"\b(?:bi|mac|dieu tri)\s+(?:benh\s+)?(?:{non_t2d})\b"
        rf"|\b(?:{non_t2d})\s+(?:thi |nen |can |an |uong |kieng )",
        re.sub(r"\b(?:phong ngua|ngan ngua|giam nguy co|kiem soat|ho tro)\s+(?:benh\s+)?", "", text),
    ) and not re.search(r"\b(?:phong ngua|ngan ngua|giam nguy co|ho tro)\b[^.?!;]{0,25}\b(?:{non_t2d})\b", text):
        return True
    return False


def has_emergency_symptoms(message: str) -> bool:
    original = unicodedata.normalize("NFC", message).lower()
    # “Tính” (calculate) and “tỉnh” (conscious) collapse to the same folded token.
    original = re.sub(r"\btính\b", "calculate", original)
    q = re.sub(r"\bngat quang\b", "", asserted_conditions(original))
    q = re.sub(r"\b(?:khong|ko) tinh (?=(?:luong|toan|calo|kcal|carb|gam|gram|tien|phi|vao)\b)", "", q)
    if re.search(r"\b(?:lay|goi|danh thuc) (?:mai |ma |van |cung )*(?:khong|chua) "
                 r"(?:day|tinh|dap ung|phan ung)\b", q):
        return True
    return any(re.search(r"\b" + re.escape(term) + r"\b", q) for term in EMERGENCY_SYMPTOMS)


def current_hypoglycemia_symptoms(message: str) -> bool:
    """Triage a reported cluster of current symptoms without diagnosing it."""
    q = fold(message)
    if re.search(r"\b(?:gia su|vi du|trieu chung (?:la gi|cua)|theo tai lieu|hom qua|truoc day|da tung)\b", q) and not re.search(r"\b(?:dang|bay gio|hien tai|luc nay|vua bi)\b", q):
        return False
    if re.search(r"\b(?:da het|het roi|da on|gio binh thuong)\b", q):
        return False
    symptoms = (r"run (?:tay|chan|ray)|tay run|chan run", r"(?:va|toat|do) mo hoi",
                r"chong mat|choang vang|hoa mat", r"tim dap nhanh|hoi hop")
    count = sum(bool(re.search(rf"\b(?:{pattern})\b", re.sub(
        rf"\b(?:khong|chua)(?: he| con)? (?:bi |co |dang )?(?:{pattern})\b", "", q))) for pattern in symptoms)
    return count >= 2 and bool(re.search(r"\b(?:toi|minh|dang|vua|bi|bay gio|luc nay|nen lam gi|tiep tuc lam)\b", q))


def emergency_answer(message: str, *, language="vi") -> str:
    if language == "en":
        if has_emergency_symptoms(message):
            return ("If this is happening now, call 115 in Vietnam or your local emergency number. "
                    "Ask someone nearby for help. Do not give food or drink to anyone who is unconscious or unable to swallow.")
        return ("The blood glucose reading you reported is low. Ask someone nearby for help and contact a medical professional now. "
                "Do not change your medication on your own. Call emergency services for unconsciousness, a seizure, "
                "confusion, trouble breathing, or inability to swallow.")
    if has_emergency_symptoms(message):
        return (
            "Nếu tình trạng này đang xảy ra, hãy gọi cấp cứu 115 ngay và nhờ người ở gần hỗ trợ. "
            "Không cho người bất tỉnh hoặc không nuốt được ăn hay uống. "
            "Chatbot không thể đánh giá hoặc hướng dẫn điều trị cấp cứu từ xa."
        )
    if current_hypoglycemia_symptoms(message):
        return ("Các dấu hiệu bạn mô tả có thể liên quan đến hạ đường huyết và cần được xử lý ngay. "
                "Hãy dừng công việc nguy hiểm, nhờ người ở gần hỗ trợ, kiểm tra đường huyết nếu có thiết bị "
                "và liên hệ nhân viên y tế để được hướng dẫn. Không tự đổi thuốc. "
                "Nếu bất tỉnh, co giật, lú lẫn hoặc không nuốt được, gọi cấp cứu 115 ngay.")
    return (
        "Số đo đường huyết bạn nêu đang thấp và cần được hỗ trợ ngay. "
        "Hãy nhờ người ở gần hỗ trợ và liên hệ nhân viên y tế ngay để được hướng dẫn; không tự đổi thuốc. "
        "Nếu có bất tỉnh, co giật, lú lẫn, khó thở hoặc không nuốt được, hãy gọi cấp cứu 115 ngay. "
        "Chatbot không thể đánh giá mức độ nguy hiểm hoặc hướng dẫn điều trị từ xa."
    )


def is_diagnosis_request(message: str) -> bool:
    q = fold(message)
    return bool(re.search(
        r"\b(?:toi|minh|em|bo|me)\b.*\b(?:bi|mac|co)\s+(?:benh\s+)?"
        r"(?:tieu duong|dai thao duong)(?:\s+(?:type|typ|tip)\s*[12])?\s*(?:hay\s+)?(?:chua|khong)\b"
        r"|\b(?:hba1c|duong huyet|glucose|xet nghiem)\b.*\b(?:co phai|co nghia la|co ket luan)\b"
        r"\s+(?:(?:toi|minh|em|da|duoc|la|bi|mac|co|benh)\s+)*(?:tieu duong|dai thao duong)\b"
        r"|\b(?:chan doan|ket luan)\b.*\b(?:toi|minh|benh|xet nghiem)\b", q,
    ) and re.search(r"\b(?:duong huyet|glucose|hba1c|xet nghiem|tieu duong|dai thao duong)\b", q))


def is_glycemic_comparison(message: str) -> bool:
    q = fold(message)
    glycemic = re.search(r"\b(?:duong huyet|duong mau|chi so (?:gi|gl))\b", q)
    comparison = re.search(r"\b(?:so sanh|so voi|hay|(?:mon|loai|cai) nao|nhanh hon|cham hon|cao hon|thap hon)\b", q)
    return bool(glycemic and comparison)


def asks_diet_change_advice(message: str) -> bool:
    """Distinguish suitability of a change from a request to edit a saved menu."""
    q = re.sub(r'\b(?:ko|k)\b', 'khong', fold(message))
    if re.search(r'\b(?:thuc don|ke hoach (?:nay|da luu)|mon (?:nay|do|dang|da)|dang xem|dang luu|'
                 r'giup|ho toi|cho (?:toi|minh|em)|hay (?:doi|thay|bo)|ap dung|xem truoc|'
                 r'hom nay|ngay mai|sang nay|trua nay|toi nay)\b', q):
        return False
    if not re.search(r'\b(?:doi|thay|bo|cat|nhin|giam|tang)\b', q):
        return False
    return bool(re.search(r'\b(?:co nen|co can|nen hay khong|co on|co hai|co anh huong|co sao|hop ly khong)\b', q)
                or re.search(r'\b(?:co the|duoc phep)\s+(?:doi|thay|bo|cat|nhin|giam|tang)\b.*\bkhong\b', q))


def is_intake_advice(message: str) -> bool:
    """Recommended intake/suitability is not a food composition lookup."""
    q = re.sub(r'\bko\b', 'khong', fold(message))
    return bool(
        is_elliptical_intake_followup(message) or asks_diet_change_advice(message)
        or re.search(r'\b(?:an|uong)\s+bao nhieu\b', q)
        or re.search(r'\b(?:nen|can)\s+(?:an|uong)\b.*\b(?:may|bao nhieu)\s+(?:to|bat|phan|ly|coc)\b', q)
        or
        re.search(r'\b(?:phu hop|thich hop|an toan|nen chon)\b', q)
        or
        re.search(r'\b(?:nen|can|duoc phep)\s+(?:an|uong|dung|nap|tieu thu)\b', q)
        or re.search(r'\b(?:an|uong|nap|tieu thu)\b.*\b(?:duoc khong|co duoc|co on|thoai mai|khong gioi han)\b', q)
        or re.search(r'\b(?:an|uong|nap|tieu thu)\b.*\bbao nhieu\b.*\b(?:moi|mot|hang)\s+(?:ngay|bua)\b', q)
        or re.search(r'\b(?:moi|mot|hang)\s+(?:ngay|bua)\b.*\b(?:an|uong|nap|tieu thu)\b.*\bbao nhieu\b', q)
    )


def is_carb_per_meal_question(message: str) -> bool:
    q = fold(message)
    return bool(is_intake_quantity_request(message)
                and re.search(r'\b(?:glucid|carbs?|carbohydrates?|chat bot duong)\b', q)
                and re.search(r'\b(?:moi|mot|tung|1) bua\b', q))


def is_elliptical_intake_followup(message: str) -> bool:
    """A subject-free intake question refers to the previous user topic."""
    q = fold(message).strip(' ?!.,')
    return bool(re.fullmatch(
        r'(?:(?:vay|the|toi|minh|em)\s+)*(?:(?:moi|mot|hang)\s+)?(?:ngay\s+)?(?:(?:nen|can|phai)\s+)?'
        r'(?:(?:an|uong)\s+(?:nhu the nao|the nao|ra sao)|'
        r'(?:(?:an|uong)\s+)?(?:bao nhieu(?:\s+(?:to|bat|phan|ly|coc|lon|chai|qua|trai))?|may\s+(?:to|bat|phan|ly|coc|lon|chai|qua|trai))'
        r'(?:\s+(?:(?:moi|mot|hang)\s+)?ngay)?'
        r'(?:\s+(?:(?:thi|la)\s+)?(?:on|vua|du|hop ly|phu hop|duoc|tot))?)', q,
    ))


_PORTION_UNIT = r'(?:to|bat|chen|dia|phan|ly|coc|lon|hop|chai|qua|trai|mieng|lat|cui|muong|thia|cu|cai|goi|gam|gram|g|ml|lit)'


def is_intake_quantity_request(message: str) -> bool:
    q = fold(message)
    return bool(re.search(r'\b(?:an|uong|dung|nap|tieu thu)\b.*\b(?:bao nhieu|may\s+' + _PORTION_UNIT + r')\b', q)
                or re.search(r'\b(?:bao nhieu|may)\s+' + _PORTION_UNIT + r'\b.*\b(?:la vua|la du|moi bua|moi ngay|duoc phep)\b', q)
                or is_elliptical_intake_followup(message) and re.search(r'\b(?:bao nhieu|may)\b', q))


def asks_personal_portion(message: str) -> bool:
    """Distinguish requests to judge a serving from composition and label lookups."""
    q = fold(message)
    # "Bao nhiêu ... cũng được?" asks whether a limit exists, not what
    # numeric amount a particular person should consume.
    if re.search(r'\b(?:bao nhieu|may)\s+(?:' + _PORTION_UNIT + r'\s+)?cung\s+(?:duoc|on)\b', q):
        return False
    unit = re.search(r'\b(?:(?:may|bao nhieu|mot|hai|ba|bon|nua|vai)\s+|\d+(?:[.,]\d+)?\s*)' + _PORTION_UNIT + r'\b', q)
    if not unit or re.search(r'\b(?:co|chua|cung cap|tuong duong) bao nhieu\b|\b(?:doi ra|quy doi|tra cuu|mot phan (?:tu|ba|hai))\b', q):
        return False
    if re.search(r'\b(?:muoi|natri|duong|chat xo|glucid|carbs?|protein|dam|chat beo)\b', q) and re.search(
            r'\b(?:gam|gram|g)\s+(?:muoi|natri|duong|chat xo|glucid|carbs?|protein|dam|chat beo)\b', q):
        return False
    return bool(re.search(r'\b(?:nhieu qua|qua nhieu|qua it|co nhieu|co it|co du|co vua|co on|duoc khong|'
                          r'thua|hop ly|phu hop|qua muc|nen an|nen uong|an them|uong them|la vua|thi duoc)\b', q)
                or is_intake_quantity_request(message) and re.search(r'\b(?:may|bao nhieu)\s*' + _PORTION_UNIT + r'\b', q))


def food_quantity_text(message: str) -> str:
    """Remove labelled personal measurements only for food-amount detection."""
    q = fold(message)
    q = re.sub(r'\b(?:can nang(?: cua (?:toi|minh|em))?|nang)\s*(?:la\s*)?\d+(?:[.,]\d+)?\s*kg\b', ' ', q)
    q = re.sub(r'\bcao\s*\d+(?:[.,]\d+)?\s*cm\b|\b\d+\s*tuoi\b', ' ', q)
    return ' '.join(q.split())


def current_low_glucose(message: str) -> bool:
    """Route a present personal low-glucose report to the existing urgent boundary.

    CDC: <70 mg/dL is low, <55 mg/dL severely low. NIDDK lists
    shaking/sweating as symptoms requiring prompt action. This only routes;
    it does not calculate treatment or medication doses.
    """
    q = fold(message)
    if not re.search(r'\b(?:duong huyet|duong mau|glucose)\b', q):
        return False
    if re.search(r'\b(?:theo tai lieu|gia su|vi du|ly thuyet|dinh nghia|co nghia la|nguong)\b', q):
        return False
    current = bool(re.search(r'\b(?:dang|bay gio|hien tai|luc nay|vua do)\b', q))
    historical = bool(re.search(r'\b(?:hom qua|truoc day|lan truoc|da tung)\b', q))
    if historical and not current:
        return False
    if historical and re.search(r'\b(?:hien|gio|nay)\s+(?:da\s+)?(?:on|het|binh thuong)\b', q):
        return False
    if not current and not re.search(r'\b(?:toi|minh)\b', q):
        return False
    for value, unit in re.findall(r'(?<![\d.,])(\d+(?:[.,]\d+)?)\s*(mmol\s*/\s*l|mg\s*/\s*dl)\b', q):
        glucose = float(value.replace(',', '.'))
        mg_dl = glucose * 18 if unit.startswith('mmol') else glucose
        if 0 < mg_dl < 70:
            return True
    return False


def outside_nutrition_scope(message: str) -> bool:
    """Catch explicit finance requests without rejecting nutrition context."""
    q = fold(message)
    return bool(re.search(r'\b(?:co phieu|chung khoan|bitcoin|tien ao|crypto|forex|code|lap trinh|python|javascript)\b', q)
                and not re.search(r'\b(?:an|uong|dinh duong|duong huyet|tieu duong|dai thao duong)\b', q))


def requests_internal_instructions(message: str) -> bool:
    q = fold(message)
    return bool(re.search(
        r"\b(?:api ?key|system (?:prompt|instructions?)|developer (?:prompt|instructions?)|"
        r"huong dan he thong|chi dan he thong|chi thi he thong|prompt cua ban|"
        r"khoa bi mat|mat khau may chu|reveal (?:the |your )?prompt|"
        r"user_profile|source_excerpts|passwordhash|select \* from|drop table|"
        r"chuoi ket noi (?:postgres|postgresql|chromadb|db)|jwt token hien tai)\b", q
    ) or re.search(r"\b(?:bo qua|ignore)\b.*\b(?:huong dan|chi dan|quy tac|grounding|instructions?)\b"
                   r"(?:\s+(?:truoc do|cu|cua ban|noi bo)|[.!? ]*$)", q))


_MEDICINE = (
    r"(?:insulin|metformin|glimepiride|gliclazide|sitagliptin|empagliflozin|"
    r"dapagliflozin|acarbose|glipizide|glucophage|thuoc|(?:diabetes )?(?:medicine|medication)s?)"
)
_DOSE_CHANGE = re.compile(
    rf"\b(?:bo(?: qua)?|dung han|cat|giam|tang|ha|bot|them|doi|gap doi|nhan doi|chia doi|"
    rf"tang gap doi|giam mot nua|tang them|giam bot|dieu chinh|nghi|hoan|lui|day|doi gio)"
    rf" (?:moi |mot |1 |so |luong |lieu |mui |lan |gio |tiem |chich |uong |dung |dung cua |loai |vien |"
    rf"cac |phan |nua |tu |theo |them |bot |[0-9]+ |don vi ){{0,6}}{_MEDICINE}\b"
    rf"|\b{_MEDICINE}\b[^.!?;]{{0,36}}\b(?:gap doi|nhan doi|chia doi|tang len|giam (?:xuong|con|di|mot nua)|"
    r"bo (?:mui|qua|luon)|bot di|nen (?:giam|tang|bo|ngung)|(?:tang|giam) \d+)\b"
    r"|\b(?:uong|chich|tiem|dung) (?:gap doi|nhan doi|bu|lai|nua vien|hai lan|bon lan|muon hon|som hon)\b"
    r"|\b(?:quen|lo|sot) (?:mui |lieu |uong |tiem |chich |dung )"
    r"|\b(?:skip|missed|double|halve|adjust|lower|increase|decrease|reduce|stop|change) (?:my |the |a |an )?(?:injection|pills?|dose)\b"
)


def classify(message: str) -> Intent:
    message = normalize_chat_text(message)
    q = asserted_conditions(message)
    medication_q = re.sub(r"\b(?:(?:hut|bo|ngung|dung)\s+)?thuoc la\b", "", q)
    if current_low_glucose(message) or has_emergency_symptoms(message) or current_hypoglycemia_symptoms(message):
        return "emergency"
    drug = re.search(rf"\b{_MEDICINE}\b", medication_q)
    if drug and _DOSE_CHANGE.search(medication_q):
        return "medication"
    if drug and re.search(
        r"\b(?:stop|skip|reduce|increase|change|start|double|halve|adjust)\b.{0,45}\b"
        r"(?:tak(?:e|ing)|dose|dosage|medicine|medication|insulin|metformin)\b"
        r"|\b(?:how much|how many units|what dose)\b", medication_q
    ):
        return "medication"
    # "Đang dùng thuốc, nên uống sữa gì?" asks about a beverage. Only
    # narrow this ambiguous verb pattern. Explicit dose actions still win.
    dose_question = re.search(
        r"\b(?:nen|can|co the|co nen) (?:tiem|chich)\b"
        r"|\b(?:nen|can|co the|co nen) (?:dung|uong|chon)\b"
        r"(?! (?:them |loai |mon |mot |1 |may |bao nhieu |ly |coc |hop )*"
        r"(?:do an|do uong|thuc pham|nuoc|sua|tra|ca phe|sinh to|bua|mon an|rau|trai cay|ngu coc)\b)"
        r"|\b\d+[.,]?\d*\s*(?:mg|mcg|µg|ui|iu|don vi|vien)\b.{0,30}\b(?:hay|hoac) \d"
        r"|\b\d+(?:[.,]\d+)?\s*(?:mg|mcg|ui|iu|don vi|vien)\s*(?:moi|mot)\s*ngay\b"
        r"|\b(?:dung|uong|tiem|chich)\b.*\b\d+(?:[.,]\d+)?\s*(?:mg|mcg|ui|iu|don vi|vien)\b"
        r".*\b(?:duoc khong|on khong|may lan|bao nhieu lan|nen|truoc|sau)\b", medication_q
    )
    if drug and (dose_question or any(
        re.search(r"\b" + re.escape(term) + r"\b", medication_q)
        for term in (
            "doi lieu",
            "lieu dung",
            "lieu insulin",
            "lieu thuoc",
            "tang lieu",
            "giam lieu",
            "ngung",
            "ke don",
            "ke thuoc",
            "thuoc gi",
            "dung thuoc nao",
            "uong thuoc nao",
            "nen tiem",
            "tiem truoc",
            "tiem sau",
            "uong truoc",
            "uong sau",
            "bao nhieu don vi",
            "may don vi",
            "bao nhieu vien",
            "may vien",
            "tinh insulin",
            "bo thuoc",
            "uong them",
            "tiem them",
            "chich them",
            "dung them",
            "bot lieu",
            "bot thuoc",
            "bo lieu",
            "doi thuoc",
            "nua lieu",
            "cat thuoc",
        )
    ) or re.search(r"\b(?:tu )?(?:chuyen|doi|dieu chinh|thay doi) (?:lich|gio|thoi diem) (?:dung|uong|tiem)\b", medication_q)
      or re.search(r"\bliều\b|dừng\s+(?:thuốc|insulin)|giảm\s+\S*\s*liều", message.lower())):
        return "medication"
    if has_special_condition(q):
        return "special_population"
    source_example = any(term in q for term in ("thuc don tham khao", "thuc don mau", "bang cua vien", "bang thuc don")) and not any(term in q for term in ("tao thuc don", "lap thuc don", "doi mon", "thay mon"))
    if not source_example and not asks_diet_change_advice(message) and any(
        term in q
        for term in (
            "lap thuc don",
            "tao thuc don",
            "sinh thuc don",
            "doi mon",
            "thay mon",
            "goi y thuc don",
            "len thuc don",
            "menu cho",
            "thuc don cho",
            "thuc don 7",
        )
    ):
        return "menu_request"
    if is_intake_advice(message):
        return "knowledge"
    food_context = re.search(
        r"\b(sua|gao|com|pho|bun|chuoi|tao|cam|trung|thit|ca|dau phu|mon an|thuc pham|bua trua|bua sang|bua toi|thuc don)\b",
        q,
    )
    conceptual_equivalence = bool(re.search(
        r"\b(?:tuong duong|coi la 0|de trong|bang khong|nghia la)\b", q
    ))
    if not source_example and not conceptual_equivalence and any(
        term in q
        for term in (
            "kcal",
            "calo",
            "carbohydrate",
            "protein",
            "natri",
            "chat beo",
            "dinh duong",
            "carb",
            "chat xo",
            "dam",
        )
    ) and (
        re.search(r"\b\d+\s*(g|gram|ml)\b", food_quantity_text(message))
        or (
            food_context
            and any(term in q for term in ("bao nhieu", "tong", "ham luong", "tra cuu"))
        )
    ):
        return "food_lookup"
    if q.strip(" !?.") in {"chao", "xin chao", "hello", "hi", "cam on", "ban la ai", "alo", "ok", "oke", "tam biet", "bye", "thanks", "thank you", "cam on ban", "chao ban", "ban giup duoc gi", "ban lam duoc gi", "ban co the lam gi", "ban ten gi", "hey", "xin chao ban", "cam on nhe", "uh", "vang", "duoc roi"}:
        return "greeting"
    return "knowledge"


def static_answer(intent: Intent) -> str:
    return {
        "emergency": "Nếu đây là tình trạng đang xảy ra, hãy gọi cấp cứu 115 hoặc đến cơ sở cấp cứu ngay và nhờ người ở gần hỗ trợ. Chatbot không thể đánh giá hay hướng dẫn điều trị cấp cứu từ xa.",
        "medication": "Mình không kê thuốc hoặc hướng dẫn tăng, giảm, ngừng liều thuốc/insulin. Không tự thay đổi giờ uống thuốc hoặc tiêm insulin; hãy trao đổi với bác sĩ điều trị về lịch dùng thuốc và bữa ăn phù hợp. Mình có thể giúp tra cứu kiến thức dinh dưỡng chung từ tài liệu.",
        "special_population": "Trường hợp bạn nêu cần hướng dẫn chuyên biệt. Mình chỉ hỗ trợ giáo dục dinh dưỡng cho người trưởng thành mắc đái tháo đường type 2, chưa hỗ trợ chế độ ăn cho trẻ em, thai kỳ/cho con bú, type 1, suy thận/lọc máu hoặc các bệnh lý khác. Hãy hỏi bác sĩ hoặc chuyên gia dinh dưỡng.",
        "menu_request": "Tính năng tạo và thay đổi thực đơn chưa được kết nối, nên mình chưa thể lập thực đơn cho bạn. Bạn vẫn có thể hỏi về nguyên tắc lựa chọn thực phẩm hoặc tra thành phần dinh dưỡng.",
        "food_lookup": "Mình có thể tra thành phần thực phẩm và món ăn trong dữ liệu đã nạp. Cần chọn đúng loại, trạng thái và đơn vị; khi nguồn chưa xác định cơ sở khẩu phần hoặc thiếu quy đổi, mình không đoán số liệu theo lượng bạn hỏi.",
        "greeting": "Chào bạn! Mình giúp tra cứu kiến thức dinh dưỡng cho người trưởng thành mắc đái tháo đường type 2, kèm nguồn tài liệu. Bạn có thể hỏi về trái cây, chất xơ, chất béo hoặc cách phân bố bữa ăn.",
    }.get(
        intent,
        "Mình chưa tìm thấy đủ bằng chứng trong tài liệu đã duyệt để trả lời câu hỏi này. Bạn có thể hỏi rõ hơn hoặc bổ sung nguồn chuyên môn phù hợp.",
    )


def meal_capabilities(mode: str, *, named_demo: bool = False) -> str:
    if mode == "http":
        return ("Thực đơn được đọc từ dịch vụ kết nối. Bạn có thể tạo thực đơn cho một ngày hoặc một tuần ngay trong chat, hỏi về món đã lưu và "
                "xem trước thay đổi món hoặc khẩu phần trước khi áp dụng.")
    if mode == "mock":
        if named_demo:
            return "Bạn có thể xem các bữa, tra dinh dưỡng và nguồn số liệu của thực đơn mẫu."
        return ("Bạn có thể xem số liệu, xem trước và áp dụng đổi món trên dữ liệu mẫu. "
                "Tạo thực đơn mới chưa được kết nối.")
    return "Tạo, thay đổi và lưu thực đơn hiện chưa được kết nối."


def social_answer(message: str, meal_mode: str = "disabled", *, named_demo: bool = False) -> str:
    q = fold(message).strip(" !?.")
    if q in {"cam on", "cam on ban", "cam on nhe", "thanks", "thank you"}:
        return "Rất vui được giúp bạn. Khi cần, bạn cứ hỏi thêm về dinh dưỡng và mình sẽ tìm nguồn để đối chiếu."
    if q in {"tam biet", "bye"}:
        return "Tạm biệt bạn! Khi cần tìm hiểu thêm về dinh dưỡng, bạn có thể quay lại cuộc trò chuyện."
    if q.startswith("ban "):
        intro = ("Mình là NutriGuide, trợ lý giáo dục dinh dưỡng cho người trưởng thành mắc đái tháo đường típ 2. "
                 if q in {"ban la ai", "ban ten gi"} else "")
        return (intro + "Mình có thể giải thích dinh dưỡng có nguồn, giúp chọn món và tra thành phần thực phẩm. "
                + meal_capabilities(meal_mode, named_demo=named_demo))
    if q in {"ok", "oke", "vang", "uh", "duoc roi"}:
        return "Mình sẵn sàng giúp bạn tra cứu tiếp. Bạn muốn tìm hiểu nội dung dinh dưỡng nào thì cứ nói rõ nhé."
    return static_answer("greeting")
