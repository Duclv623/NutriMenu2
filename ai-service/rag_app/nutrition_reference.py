"""Reviewed lookups for common nutrition questions with local evidence."""

import hashlib
import json
import re
from functools import lru_cache
from decimal import Decimal

from rag_app.config import ROOT
from rag_app.domain import Citation, Hit
from rag_app.food_data import FoodItem, FoodPlan, food_hits
from rag_app.retrieval import fold
from rag_app.routing import label_reading_request

CDC_REFERENCES = {
    "carbohydrate": (
        "cdc-carb-counting",
        "What are the different kinds of carbs?",
        "Carbs (chất bột đường) là nhóm chất gồm đường, tinh bột và chất xơ. "
        "Ví dụ, cơm có tinh bột, trái cây có đường tự nhiên và rau có chất xơ. [C1]",
    ),
    "carb_counting": (
        "niddk-healthy-living",
        "Đếm lượng carbohydrate",
        "Đếm carb là lập kế hoạch và theo dõi lượng carbohydrate trong đồ ăn, thức uống ở từng bữa chính hoặc bữa phụ. [C1]",
    ),
    "plate": (
        "cdc-meal-planning",
        "The plate method",
        "Bạn có thể nhớ quy tắc chia đĩa:\n"
        "- ½ rau ít tinh bột. [C1]\n"
        "- ¼ đạm nạc. [C1]\n"
        "- ¼ thực phẩm chứa carb. [C1]\n\n"
        "Ví dụ một đĩa có rau luộc, cá hấp và cơm theo ba phần đó. [C1]",
    ),
}
FIBER_SECTION = ("byt5481-nutrition", "5.2.3. Nguồn cung cấp năng lượng: / g) Chất xơ :")
RICE_RECORDS = ("usda:168877", "usda:168878")
SUGAR_LABEL_SECTION = ("nin-labels", "Đọc nhãn: 100 g, 100 ml, khẩu phần và lượng thực tế")
PORTION_RECORDS = {"banana": "usda:173944", "sweetcorn": "usda:169999"}
PORTION_SIZES = {"nho": ("small", "nhỏ"), "vua": ("medium", "vừa"), "lon": ("large", "lớn")}
SEASONING_SECTION = ("ada-cooking", "Nêm món ăn: thảo mộc, gia vị, nước xốt, đường và natri")
WHOLE_FRUIT_SECTION = ("ada-plate", "Chia đĩa và lựa chọn nhóm thực phẩm")
# Match the reviewed excerpt, including the portion basis and provenance.
PORTION_ENERGY_SHA256 = "b4e707e66bafd9d020d59f1638c9460cbf13b11bcf5e68b0ab149f9b961dd6ef"


@lru_cache(maxsize=1)
def portion_energy_source():
    path = ROOT / "config/portion_energy_v1.json"
    try:
        raw = path.read_bytes().replace(b"\r\n", b"\n")
    except FileNotFoundError:
        return None
    if hashlib.sha256(raw).hexdigest() != PORTION_ENERGY_SHA256:
        return None
    return json.loads(raw)


def published_portion_energy(message):
    question = re.fullmatch(
        r"(?:(?:cho hoi|cho minh hoi) )?(?:mot|1) (.+?) (?:co |khoang )*(?:bao nhieu|may) "
        r"(?:calo|kcal)(?: (?:vay|nhi|a))?", fold(message).strip(" .?!"),
    )
    if not question:
        return None
    source = portion_energy_source()
    if source is None:
        return None
    portion = next((p for p in source["portions"] if fold(p["name"]) == question[1]), None)
    if not portion:
        return None
    name, kcal = portion["description"], portion["energy_kcal"]
    citation = Citation(
        id="C1", source_id=source["source_id"], chunk_id="mitc-table2-" + question[1].replace(" ", "-"),
        title=source["title"], section="Bảng 2, năng lượng theo phần mẫu",
        quote=f"1 {name}: {kcal} kcal.", pdf_pages=[], printed_pages=[source["printed_page"]], locators=["Bảng 2", name],
        source_url=source["source_url"], document_url=source["source_url"], year=source["year"], version=source["version"],
        document_format="curated",
    )
    return (f"Bảng tham khảo ghi {kcal} kcal cho một {name}. [C1] "
            "Phần bạn mua có thể khác về kích cỡ và nguyên liệu.", [citation])


LABEL_FIELDS = {
    "duong": "đường", "duong tong": "đường", "protein": "protein", "chat dam": "đạm", "dam": "đạm",
    "natri": "natri", "sodium": "natri", "carb": "carb", "carbohydrate": "carb", "chat bot duong": "carb",
    "chat beo": "chất béo", "lipid": "chất béo", "chat xo": "chất xơ",
}
PORTION_FIELDS = {
    **LABEL_FIELDS,
    "carbs": "carb", "carbohydrates": "carb", "total carbohydrate": "carb",
    "sugar": "đường", "total sugars": "đường", "sugars": "đường",
    "fat": "chất béo", "total fat": "chất béo", "fiber": "chất xơ", "fibre": "chất xơ",
    "added sugar": "đường thêm", "added sugars": "đường thêm", "duong them": "đường thêm",
    "duong bo sung": "đường thêm", "nang luong": "năng lượng", "energy": "năng lượng",
    "calories": "năng lượng",
}
ENGLISH_FIELDS = {
    "carb": "carbohydrate", "đường": "sugar", "đường thêm": "added sugar",
    "protein": "protein", "natri": "sodium", "chất béo": "fat", "chất xơ": "fiber",
    "năng lượng": "energy",
}
PORTION_FIELD = "|".join(sorted(PORTION_FIELDS, key=len, reverse=True))
LABEL_AMOUNT = r"\d+(?:[.,]\d+)?"
PORTION_UNIT = r"ml|millilit(?:er|re)s?|g|gam|grams?"
NUTRIENT_UNIT = r"mg|milligrams?|g|gam|grams?|kcal|calories?"
PORTION_RATE = re.compile(
    rf"\b(?P<rate>{LABEL_AMOUNT})\s*(?P<measure>{NUTRIENT_UNIT})"
    rf"(?:\s+(?:of\s+)?(?P<field>{PORTION_FIELD}))?\s*"
    rf"(?:per|in|tren|moi|/)\s*(?P<basis>{LABEL_AMOUNT})\s*(?P<unit>{PORTION_UNIT})\b"
)
EXPLICIT_LABEL = re.compile(r"\b(?:label\s+(?:says?|lists?|shows?|reads?|states?|gives?|has)|"
                           r"(?:nhan|bao bi)(?:\s+[a-z]+){0,4}\s+(?:ghi|cho biet)|"
                           r"(?:nhan|bao bi)\s+co)\b")


def stated_label_portion(message, language):
    """Scale a stated label value by the requested mass or volume."""
    text = fold(message)
    label = EXPLICIT_LABEL.search(text)
    if not label:
        return None
    question = re.search(r"\b(?:how (?:much|many)|what (?:is|are)|bao nhieu|may gam)\b", text[label.end():])
    if not question:
        return None
    start = label.end() + question.start()
    ask = text[start:]
    rates = list(PORTION_RATE.finditer(text, label.end(), start))
    if not rates:
        return None
    portion_text = text[rates[-1].end():]
    quantities = list(re.finditer(rf"\b({LABEL_AMOUNT})\s*-?\s*({PORTION_UNIT})\b", portion_text))
    targets = {PORTION_FIELDS[m] for m in re.findall(rf"\b({PORTION_FIELD})\b", ask)}
    if len(quantities) != 1 or len(targets) > 1:
        return None
    row_data = []
    for row in rates:
        energy = row["measure"].startswith(("kcal", "calorie"))
        field = PORTION_FIELDS[row["field"]] if row["field"] else "năng lượng" if energy else None
        if field and energy == (field == "năng lượng") and (not targets or field in targets):
            row_data.append((row, field, energy))
    if len(row_data) != 1:
        if targets:
            return (
                ("I need the label value for the nutrient you asked about.",
                 "What amount does the label list for that nutrient, and per what serving size?")
                if language == "en" else
                ("Mình cần đúng chỉ số ghi trên nhãn để tính.",
                 "Nhãn ghi bao nhiêu cho chỉ số này, trên bao nhiêu g hoặc ml?")
            )
        return None
    row, field, energy = row_data[0]
    quantity, requested_unit = quantities[0].groups()
    volume = row["unit"].startswith(("ml", "millilit"))
    basis = Decimal(row["basis"].replace(",", "."))
    if (volume != requested_unit.startswith(("ml", "millilit"))) or basis <= 0:
        return (
            ("The label and serving need a matching mass or volume basis.",
             "What is the serving size in the unit used on the label?")
            if language == "en" else
            ("Khẩu phần cần cùng đơn vị khối lượng hoặc thể tích với nhãn.",
             "Khẩu phần là bao nhiêu theo đúng đơn vị trên nhãn?")
        )
    size = Decimal(quantity.replace(",", "."))
    rate = Decimal(row["rate"].replace(",", "."))
    result = size * rate / basis
    unit = "ml" if volume else "g"
    measure = "kcal" if energy else "mg" if row["measure"].startswith(("mg", "milligram")) else "g"
    value = f"{result:.8f}".rstrip("0").rstrip(".")
    if language == "en":
        nutrient = "" if energy else " of " + ENGLISH_FIELDS[field]
        return (f"Based on the label, a {size:f} {unit} serving contains {value} {measure}{nutrient}. "
                f"Calculation: {rate:f} × {size:f} ÷ {basis:f} = {value} {measure}.", None)
    nutrient = "" if energy else " " + field
    return f"Theo số trên nhãn, phần {size:f} {unit} có {value.replace('.', ',')} {measure}{nutrient}.", None
LABEL_FIELD_PATTERN = "|".join(sorted(LABEL_FIELDS, key=len, reverse=True))
LABEL_ROW = re.compile(
    r"\b(?P<package>hop|hu|goi|chai) (?P<name>[a-z]) (?:nang |co dung tich )?"
    r"(?P<size>\d+(?:[.,]\d+)?)\s*(?P<unit>g|gam|gram|ml)\s*(?:,\s*)?"
    rf"(?:ghi|co|la)\s+(?P<rate>\d+(?:[.,]\d+)?)\s*(?P<measure>mg|g|gam|gram) (?P<field>{LABEL_FIELD_PATTERN})\s*"
    r"(?:tren|moi|/)\s*100\s*(?P<basis>g|gam|gram|ml)\b"
)


# The package size may follow the rate. Carry a single explicit nutrient
# across adjacent declarations, never across independent conversations.
RATE_FIRST = re.compile(
    rf"\b(?P<package>chai|hop|goi|hu) (?P<name>[a-z]) (?:ghi|co|la)\s+"
    rf"(?P<rate>{LABEL_AMOUNT})\s*(?P<measure>mg|g|gam|gram)\b"
    rf"(?:\s+(?P<field>{LABEL_FIELD_PATTERN}))?\s*(?:tren|moi|/)\s*100\s*(?P<basis>g|gam|gram|ml)\b"
    rf"[ ,;]+(?:(?:moi |ca )?(?P=package) )?(?:nang |chua |co )?(?P<size>{LABEL_AMOUNT})\s*(?P<unit>g|gam|gram|ml)\b"
)
SERVING = re.compile(rf"\b({LABEL_AMOUNT})\s*({PORTION_UNIT})\b")
CORRECTION = re.compile(r"\b(?:nham|sua lai|thuc ra|chi (?:an|uong|dung)|doi thanh|tinh lai)\b")


def normalize_packages(text):
    rows = list(RATE_FIRST.finditer(text))
    if not rows:
        return text
    field = None
    for row in rows:
        field = row["field"] or field
        if not field:
            return text
        declaration = (f"{row['package']} {row['name']} {row['size']} {row['unit']} "
                       f"ghi {row['rate']} {row['measure']} {field}/100 {row['basis']}")
        text = text.replace(row[0], declaration, 1)
    return text


def serving_followup(text, history):
    remainder = bool(re.search(r"\b(?:con lai|phan du|con du)\b", text))
    if not (remainder or CORRECTION.search(text)) or EXPLICIT_LABEL.search(text):
        return None
    # Stop at the first unrelated turn, even if a label occurs further back.
    changed = None
    for turn in reversed(history):
        prior = fold(turn['question'])
        if not EXPLICIT_LABEL.search(prior):
            portions = SERVING.findall(prior)
            if not CORRECTION.search(prior) or len(portions) != 1:
                return None
            changed = changed or portions[0]
            continue
        rates = list(PORTION_RATE.finditer(prior))
        if len(rates) != 1 or not stated_label_portion(prior, "vi"):
            return None
        rate = rates[0]
        field = PORTION_FIELDS.get(rate["field"], "năng lượng" if rate["measure"] == "kcal" else None)
        targets = {PORTION_FIELDS[t] for t in re.findall(rf"\b({PORTION_FIELD})\b", text)}
        if not field or targets - {field} or re.search(r"\b(?:nhan khac|loai khac|duong huyet|di ung)\b", text):
            return None
        amounts = SERVING.findall(text)
        if len(amounts) != 1 or PORTION_RATE.search(text):
            return None
        used, unit = changed or SERVING.findall(prior[rate.end():])[0]
        amount, new_unit = amounts[0]
        if (unit == "ml") != (new_unit == "ml") or (new_unit == "ml") != (rate["unit"] == "ml"):
            return "Mình chưa thể đổi giữa gam và ml từ tỷ lệ này.", "Bạn cho lượng cùng đơn vị với nhãn nhé?"
        size = Decimal(amount.replace(",", "."))
        if remainder and re.search(r"\b(?:ban dau|luc dau|ca (?:goi|hop|chai|hu)|tong (?:khoi luong|dung tich))\b", text):
            size -= Decimal(used.replace(",", "."))
            if size < 0:
                return "Lượng đã dùng lớn hơn lượng ban đầu.", "Bạn kiểm tra lại hai lượng nhé?"
        elif remainder and not re.search(r"\b(?:con lai|phan du|con du)\s+\d", text):
            return None
        result = stated_label_portion(f"nhan ghi {rate[0]}. {size:f} {new_unit} bao nhieu?", "vi")
        if result and remainder:
            return result[0].replace("phần ", "phần còn lại ", 1), result[1]
        return result
    return None


def divide_daily_target(text, history):
    if not re.search(r"\b(?:chia|phan) deu\b", text):
        return None
    targets = re.findall(rf"\b({LABEL_AMOUNT})\s*(?:g|gam|gram)\s+(glucid|carbs?|carbohydrates?|chat bot duong|protein|dam)\b", text)
    if len(targets) != 1 or not re.search(r"\b(?:ngay|muc tieu)\b", text):
        return None
    meals = r"\b(\d+)\s*bua\b"
    description = text if re.search(meals, text) else fold(history[-1]["question"]) if history else ""
    counts = re.findall(meals, description)
    if len(counts) != 1 or not 1 <= int(counts[0]) <= 24 or re.search(
        r"\b(?:co|them|va) (?:mot |hai |ba )?bua phu\b", description.replace("khong co bua phu", "")
    ):
        return "Mình cần số bữa sẽ chia đều trong ví dụ này.", "Bạn muốn chia cho mấy bữa, tính cả bữa phụ nếu có?"
    amount, nutrient = targets[0]
    value = Decimal(amount.replace(",", ".")) / int(counts[0])
    label = {"dam": "đạm", "chat bot duong": "chất bột đường"}.get(nutrient, nutrient)
    formatted = f"{value:.2f}".rstrip("0").rstrip(".").replace(".", ",")
    symbol = "=" if value == round(value, 2) else "≈"
    return (f"Nếu chia đều theo giả định của bạn, {amount} ÷ {counts[0]} {symbol} {formatted} g {label} mỗi bữa. "
            "Đây chỉ là phép chia lượng chất dinh dưỡng, không phải khối lượng món ăn hay chỉ định cá nhân.", None)


def label_calculation(message, history, *, previous_turn=None, language="vi"):
    """Calculate only the requested label field on an explicitly matching basis."""
    if portion := stated_label_portion(message, language):
        return portion
    text = fold(message)
    if language == "vi":
        from rag_app.safety import is_carb_per_meal_question
        if (history and any(is_carb_per_meal_question(turn['question']) for turn in history)
                and re.fullmatch(r'(?:(?:minh|toi|em) )?an \d+ bua chinh(?:,? khong co bua phu)?[.!? ]*', text)
                and not any(re.search(r'\d+\s*(?:kcal|calo|g(?:am|ram)?\s+(?:glucid|carb))\b|'
                                      r'\b(?:chua|khong) co muc tieu\b', fold(turn['question'])) for turn in history)):
            return ('Mình đã ghi nhận cách chia bữa bạn vừa nêu; riêng số bữa chưa đủ để xác định lượng glucid phù hợp.',
                    'Bạn đã có mục tiêu glucid/ngày hoặc năng lượng/ngày được hướng dẫn chưa?')
        if result := divide_daily_target(text, history) or serving_followup(text, history):
            return result
        text = normalize_packages(text)
    if previous_turn and previous_turn.get('response', {}).get('clarification_question'):
        previous = fold(previous_turn['question'])
        rows = list(LABEL_ROW.finditer(previous))
        rate = re.fullmatch(r"(?:(?:tren )?nhan (?:ghi|co) )?(\d+(?:[.,]\d+)?)\s*(mg|g|gam|gram) "
                            rf"({LABEL_FIELD_PATTERN})\s*(?:tren|moi|/)\s*100\s*(g|gam|gram|ml)", text.strip(" .!?"))
        if rate and len(rows) == 1 and (rate[4] == 'ml') == (rows[0]['unit'] == 'ml'):
            row = rows[0]
            # Reuse the explicitly named package and size, then check the
            # requested nutrient against the new declaration below as usual.
            text = (f"{row['package']} {row['name']} {row['size']} {row['unit']} co "
                    f"{rate[1]} {rate[2]} {rate[3]}/100 {rate[4]}. " + LABEL_ROW.sub(" ", previous))
    if not re.search(r"\b(?:(?:an het|uong het|nua|nguyen|ca) (?:hop|hu|goi|chai)|(?:an|uong) het (?:thi|ca hai))\b", text):
        return None
    if re.search(r"\b(?:di ung|tieu duong|dai thao duong|duong huyet|moi ngay|phu hop|an toan)\b", text):
        return None
    data = {}
    for question in [*(turn['question'] for turn in history), text]:
        for row in LABEL_ROW.finditer(fold(question)):
            size = Decimal(row['size'].replace(',', '.'))
            if (row['unit'] == 'ml') != (row['basis'] == 'ml') or size <= 0:
                continue
            field = LABEL_FIELDS[row['field']]
            if field == 'đạm':
                field = 'protein'
            unit = 'mg' if row['measure'] == 'mg' else 'g'
            rate = Decimal(row['rate'].replace(',', '.'))
            data.setdefault(row['name'], {})[field] = (row['package'], unit, size * rate / 100)
    if not 1 <= len(data) <= 2:
        return None
    requested = {name: portion == 'nua' for portion, name in re.findall(
        r'\b(nua|nguyen|ca|het) (?:hop|hu|goi|chai) ([a-z])\b', text)}
    if requested.keys() - data.keys() or 'nua ' in text and not requested:
        return None
    requested = requested or dict.fromkeys(data, False)
    # Strip the label declaration before interpreting the actual question.
    ask = LABEL_ROW.sub(" ", text)
    targets = {LABEL_FIELDS[key] for key in re.findall(rf"\b({LABEL_FIELD_PATTERN})\b", ask)}
    if len(targets) > 1 or re.search(r"\b(?:vitamin|calo|kcal|canxi|kali|duong them|duong bo sung)\b", ask):
        return None
    if not targets:
        # Infer the sole label field only in an elliptical portion comparison.
        neutral = re.sub(r"\b(?:hop|hu|goi|chai) [a-z]\b", "hop", ask)
        allowed = set("neu an uong het ca nua nguyen mot hop hu goi chai thi sao con so voi the nao vay minh toi".split())
        if set(re.findall(r"[a-z0-9]+", neutral)) - allowed:
            return None
        available = set.intersection(*(set(data[name]) for name in requested))
        if len(available) != 1 or not re.search(r"\b(?:thi sao|so voi|the nao|nhieu hon|bao nhieu)\b", ask):
            return None
        targets = available
    target = next(iter(targets))
    field = "protein" if target == "đạm" else target
    package_names = {"hop": "hộp", "hu": "hũ", "goi": "gói", "chai": "chai"}
    portions = []
    for name, half in requested.items():
        if field not in data[name]:
            clarification = f"Bạn cho mình số {target} trên 100 g hoặc 100 ml ghi trên nhãn {name.upper()} nhé?"
            return f"Để tính {target} cho phần này, mình cần đúng dòng {target} trên nhãn.", clarification
        package, unit, value = data[name][field]
        description = f"{'nửa' if half else 'cả'} {package_names[package]} {name.upper()}"
        portions.append((description, value / 2 if half else value, unit))
    # Compare on the same unit even if one label reports milligrams.
    if len({unit for _, _, unit in portions}) > 1:
        portions = [(name, value * (1000 if unit == 'g' else 1), 'mg') for name, value, unit in portions]
    portions.sort(key=lambda portion: portion[1], reverse=True)
    first, a, unit = portions[0]
    a_text = f"{a.normalize():f}".replace(".", ",")
    if len(portions) == 1:
        return f"Theo số bạn ghi, {first} có {a_text} {unit} {target}.", None
    second, b, _ = portions[1]
    b_text = f"{b.normalize():f}".replace(".", ",")
    if a == b:
        return f"Theo số bạn ghi, {first} và {second} có cùng lượng {target}, mỗi phần {a_text} {unit}.", None
    return (f"Theo số bạn ghi, {first} có nhiều {target} hơn {second}. "
            f"{first[0].upper() + first[1:]} có {a_text} {unit} {target}, còn {second} có {b_text} {unit}. "
            f"Chênh lệch {format((a - b).normalize(), 'f').replace('.', ',')} {unit}.", None)


def everyday_topic(message, history):
    """Resolve concept questions before a package name or time becomes a lookup."""
    q = fold(message)
    if re.search(r"\b(?:di ung|thuoc|lieu dung|chan doan|trich nguyen van|tai khoan khac)\b", q):
        return None
    if (re.search(r"\bGI\b", message) or re.search(r"\b(?:chi so gi|glycemic index|chi so duong huyet cua (?:mon|thuc pham))\b", q)) and re.search(
            r"\b(?:phep thu|phuong phap do|do (?:nhu )?the nao|xac dinh bang|cach (?:do|xac dinh))\b", q):
        return "gi_method"
    if re.search(r"\bGI\b", message) and "gap doi" in q and "khau phan" in q:
        return "gi_gl"
    if re.search(r"\bgl\b|\btai luong duong huyet\b", q) and re.search(r"\bGI\b", message):
        return "gi_gl"
    if (re.search(r"\bglucid\b", q) and re.search(r"\b(?:carbs?|carbohydrate)\b", q)
            and re.search(r"\b(?:ten goi|chu|khac nhau|giong nhau|co phai|dong nghia|nghia la)\b", q)):
        return "carb_terms"
    if (re.search(r"\b(?:chi so gi|glycemic index|chi so duong huyet)\b", q) or "GI" in message.split()) and re.search(
            r"\b(?:la gi|giai thich|nghia la gi)\b", q) and not re.search(r"\b(?:gl|kcal|bao nhieu|thuc don|nhan)\b|≈", q):
        return "gi_definition"
    if re.search(r"\b(?:dai thao duong|tieu duong)\b", q):
        if re.search(r"\b(?:bo|kieng|cat|tranh|dung an) (?:han |het |luon )?com(?: trang)?\b", q):
            return "rice_portions"
        if re.search(r"\b(?:trai cay|hoa qua)\b", q) and re.search(r"\b(?:ne|kieng|bo het|tranh)\b", q):
            return "fruit_choices"
        if "bo y te" in q and re.search(r"\b(?:vitamin|vi chat|khoang chat)\b", q) and not re.search(r"\bvitamin [a-z]\d?\b", q):
            return "micronutrients"
    if re.search(r"\b(?:nuoc loc|nuoc trang)\b", q) and re.search(r"\b(?:tinh|do|dem)\b.*\b(?:lon|chai|coc|ly)\b", q):
        return "water_volume"
    last = fold(history[-1]["question"]) if history else ""
    juice = r"\bnuoc ep (tao|cam|buoi|oi|dua hau|trai cay|hoa qua)\b"
    followup = bool(re.search(r"\b(?:dau co|khong) (?:cho |bo )?them duong\b", q)
                    and not re.search(r"\b(?:nhan|sua|banh|ca phe|tra|bao nhieu)\b", q))
    match = re.search(juice, last if followup and "nuoc ep" not in q else q)
    if match and (followup or re.search(r"\b(?:luu y|chu y|nen uong the nao)\b", q)):
        fruits = {"tao": "táo", "cam": "cam", "buoi": "bưởi", "oi": "ổi", "dua hau": "dưa hấu",
                  "trai cay": "trái cây", "hoa qua": "hoa quả"}
        return ("fruit_juice", fruits[match[1]], followup)
    zero = r"\b(?:nuoc ngot|soda|cola|nuoc co ga)\b.*\bzero\b"
    if (re.search(zero, q) and re.search(r"\b(?:thoai mai|khong gioi han|may lon|bao nhieu lon)\b", q)
            or re.search(zero, last) and re.search(r"\b(?:may|bao nhieu) (?:lon|chai|ly)\b", q)
            and not re.search(r"\b(?:bia|sua|ca phe|tra|nuoc ep)\b", q)):
        return "drink_limit"
    return None


def noodle_order_summary(message, history, profile, read_manifest, store):
    if not re.search(r"\b(?:goi|dan) (?:mon |quan )?(?:the nao|sao|nhu the nao)\b", fold(message)):
        return None
    # Use only user-supplied dishes and bowl sizes in the active conversation.
    prior = " ".join(turn["question"] for turn in history)
    dishes = list(dict.fromkeys(re.findall(r"\b(?:phở|bún|miến|hủ tiếu)(?: (?:bò|gà|cá))?\b", prior.lower())))
    if len(dishes) != 1:
        return None
    portions = re.findall(r"\b(?:tô|bát) (?:nhỏ|vừa|lớn)\b", prior.lower())
    hits = nutrition_reference_hits("singhealth-noodle-choices", "When having noodle dishes — eating out choices",
                                    read_manifest, store, required_excerpt="less noodles")
    if not hits:
        return None
    bowl = portions[-1] if portions else "một tô"
    dish = dishes[0]
    noodle = "bánh phở" if dish.startswith("phở") else "sợi"
    answer = f'Bạn có thể dặn quán “Cho mình {dish}, {bowl}, bớt {noodle}, thêm rau, nước dùng trong”. [C1]'
    if profile and profile.allergies:
        answer += " Nhắc quán về dị ứng trong hồ sơ của bạn và hỏi thành phần nước dùng trước khi gọi."
    return answer, hits


def everyday_reference(topic, read_manifest, store):
    # Use only enabled sections from the current, checksum-matched corpus.
    fruit = None
    if isinstance(topic, tuple):
        topic, fruit, followup = topic
    portions = ("niddk-healthy-living", "Lên kế hoạch lượng thức ăn hoặc đồ uống cần tiêu thụ.")
    section = "5.2.3. Nguồn cung cấp năng lượng: / "
    refs = {
        "carb_terms": [CDC_REFERENCES["carbohydrate"][:2], SUGAR_LABEL_SECTION],
        "gi_method": [("sydney-about-gi", "Phương pháp đo GI — carbohydrate khả dụng")],
        "gi_definition": [("sydney-about-gi", "Phương pháp đo GI — carbohydrate khả dụng")],
        "gi_gl": [("sydney-about-gi", "Phương pháp đo GI — carbohydrate khả dụng")],
        "rice_portions": [portions, CDC_REFERENCES["plate"][:2]],
        "fruit_choices": [("byt5481-nutrition", section + "Trái cây")],
        "fruit_juice": [("byt5481-nutrition", section + "Trái cây")],
        "micronutrients": [("byt5481-nutrition", section + "d) Vi chất dinh dưỡng: Bao gồm: vitamin và muối khoáng")],
        "drink_limit": [SUGAR_LABEL_SECTION],
        "water_volume": [WHOLE_FRUIT_SECTION],
    }
    hits = []
    for source, title in refs[topic]:
        required = {"water_volume": "Water is the best drink", "fruit_choices": "xoài", "fruit_juice": "ép",
                    "micronutrients": "trong tự nhiên", "rice_portions": "yêu thích" if source == portions[0] else None}
        found = nutrition_reference_hits(source, title, read_manifest, store, required_excerpt=required.get(topic))
        if not found:
            return "Mình chưa tìm được đủ đoạn nguồn đã duyệt để trả lời câu này.", []
        hits.extend(found)
    answers = {
        "gi_gl": "GI so sánh đáp ứng đường huyết ở cùng lượng carbohydrate khả dụng với glucose làm mốc. [C1] "
                 "Đoạn tài liệu này chỉ giải thích GI. Mình chưa có nguồn đã duyệt để giải thích hoặc tính GL.",
        "carb_terms": "Glucid và carb (viết tắt của carbohydrate) đều chỉ nhóm chất bột đường. Đường là một phần của nhóm này, bên cạnh tinh bột và chất xơ. [C1] Không lấy số glucid làm số gam đường tổng. Hãy xem dòng đường tổng riêng và so trên cùng khẩu phần. [C2]",
        "gi_method": ("Theo Đại học Sydney, ít nhất 10 người khỏe mạnh ăn một phần thực phẩm chứa 50 g carbohydrate "
                      "khả dụng. Vào buổi khác, cùng những người đó dùng lượng carbohydrate tương đương từ glucose. "
                      "Sau mỗi lần, người nghiên cứu theo dõi đường huyết trong 2 giờ, so diện tích dưới đường cong "
                      "của hai lần thử ở từng người rồi lấy trung bình các tỷ lệ phần trăm để xác định GI. [C1]"),
        "gi_definition": "GI cho biết một món chứa carbohydrate làm đường huyết tăng ở mức nào so với glucose khi so cùng lượng carbohydrate tiêu hóa được. [C1] Ví dụ, xới thêm cơm từ cùng một nồi không đổi GI của cơm, nhưng làm tăng lượng cơm và carbohydrate bạn ăn. GI không cho biết bạn đã ăn bao nhiêu.",
        "rice_portions": "Bạn không nhất thiết phải bỏ hẳn cơm trắng chỉ vì mắc đái tháo đường. Hãy chú ý lượng cơm trong bữa và điều chỉnh theo kế hoạch ăn của bạn. [C1] Có thể hình dung cơm nằm trong phần tư đĩa dành cho thực phẩm chứa carb, phần tư khác là đạm nạc và nửa còn lại là rau ít tinh bột. Đây là cách ước lượng, chưa ấn định số bát cho riêng bạn. [C2]",
        "fruit_choices": "Không cần kiêng hết trái cây ngọt. Bộ Y tế nêu ổi trong nhóm có thể ưu tiên và xoài trong nhóm nên hạn chế. Nếu chọn giữa ổi và xoài chín, bạn có thể ưu tiên ổi. Dù chọn loại nào, vẫn cần tính phần ăn, nên ăn nguyên miếng thay vì ép nước. Tài liệu không ấn định số quả riêng cho bạn. [C1]",
        "micronutrients": "Đoạn hướng dẫn này không yêu cầu mọi người bệnh uống viên vitamin hằng ngày. Bộ Y tế nêu nhu cầu vi chất như người bình thường và ưu tiên nguồn tự nhiên, chẳng hạn rau và trái cây. [C1] Đoạn này chưa đủ để quyết định bạn có cần bổ sung riêng hay không. Bạn có thể mở nguồn C1 ở mục d) Vi chất dinh dưỡng để xem đoạn gốc.",
        "drink_limit": "Mình không có căn cứ để nói có thể uống nước ngọt zero tùy ý hoặc đặt số lon tối đa mỗi ngày. Chữ “zero” chưa cho biết toàn bộ thành phần. Hãy xem năng lượng, carbohydrate, đường tổng và dung tích thực tế trên nhãn. [C1] Bạn đang uống loại nào và mỗi lon bao nhiêu ml?",
        "water_volume": "Nước lọc không cần tính theo số lon nước ngọt. Bạn có thể dùng ml hoặc lít để ghi lượng nước, còn ly, chai hay lon chỉ là vật chứa. Nước lọc không cung cấp carbohydrate hay năng lượng. [C1] Đơn vị đo không quyết định nhu cầu nước riêng của bạn.",
    }
    if fruit:
        if followup:
            return (f"Dù bạn không cho thêm đường, nước ép {fruit} vẫn có đường tự nhiên từ quả. "
                    "Vì vậy, vẫn cần để ý lượng uống mỗi lần. [C1]", hits)
        return (f"Khi uống nước ép {fruit}, hãy để ý lượng rót vào ly. "
                f"Nếu có thể lựa chọn, ưu tiên ăn {fruit} nguyên miếng để giữ chất xơ. [C1]", hits)
    return answers[topic], hits


def nutrition_reference_topic(message):
    text = re.sub(r"[^\w]+", " ", fold(message)).strip()
    if ("chia dia" in text and not re.search(r"\b(?:gam|gram|di ung|so sanh|thay|kieng|chay)\b", text)
            and (veg := re.search(r"\brau (?:luộc|xào|hấp)\b", message, re.I))
            and (protein := re.search(r"\bcá (?:kho|luộc|hấp|nướng)\b", message, re.I))
            and re.search(r"\bcom\b", text)):
        return ("meal_plate", veg[0].lower(), protein[0].lower())
    if (re.search(r"\b(?:whole fruits?|(?:trai cay|hoa qua) nguyen qua)\b", text)
            and re.search(r"\b(?:type 2 diabet(?:es|ics?)|t2d|(?:tieu duong|dai thao duong) (?:type|tip|tuyp) 2)\b", text)
            and re.search(
                r"\b(?:can|may|should)\b.{0,50}\b(?:eat|have|include)\b"
                r"|\bis (?:eating )?whole fruits?\b.{0,45}\b(?:ok|okay|allowed)\b"
                r"|\b(?:co the|nen) an\b|\ban\b.{0,60}\b(?:duoc khong|co duoc khong)\b", text,
            )
            and not re.search(
                r"\b(?:how much|how many|bao nhieu|daily|moi ngay|per day|allerg\w*|di ung|"
                r"juice|nuoc ep|dried|say kho|spike\w*|tang duong huyet|ha duong huyet|mg|kcal)\b", text,
            )):
        return "whole_fruit"
    if (re.search(r"\b(?:kho|rim|ham)\b", text)
            and re.search(r"\b(?:nem|uop)\b", text)
            and re.search(r"\b(?:bot man|it man|giam do man)\b", text)
            and not re.search(r"\b(?:lo tay|qua man|bi man|da man|cach cuu|di ung|theo)\b", text)):
        return "less_salty_stew"
    if (label_reading_request(message)
            and not re.search(r'\b(?:theo (?:quy dinh|luat|tieu chuan|bo y te|fda)|'
                              r'\d+\s*(?:g|gram|ml))\b', text)):
        if "khong duong" in text and "it duong" in text and "phan biet" in text:
            return "sugar_label_claims"
        if re.search(r"\b(?:loai nao nhieu duong hon|so sanh luong duong|hop nao nhieu duong hon)\b", text):
            return "sugar_label_comparison"
    portion = re.fullmatch(
        r"(?:(?:cho minh biet|cho hoi|tinh giup minh) )?(?:mot |1 )?"
        r"(?P<food>(?:(?:qua|trai) )?chuoi(?: tuoi)?|(?:bap|ngo)(?: ngo| ngot| ngot vang)? luoc)"
        r" (?:co |kich thuoc )?(?P<size>nho|vua|lon)(?: co)?"
        r" (?:(?:co |khoang |tam |chung )*(?:bao nhieu|may|nhieu) (?:calo|kcal)|"
        r"(?:calo|kcal) (?:khoang |tam )?bao nhieu)(?: (?:vay|nhi|nhe|a))?",
        text,
    )
    if portion:
        food = "banana" if "chuoi" in portion["food"] else "sweetcorn"
        return (food, portion["size"])
    if re.fullmatch(
        r"(?:giai thich )?(?:chat xo|fiber) (?:la gi|co vai tro gi|co tac dung gi)"
        r"(?: va (?:co )?(?:vai tro|tac dung|loi ich) gi)?(?: (?:vay|nhe))?",
        text,
    ):
        return "fiber"
    if re.fullmatch(
        r"(?:giai thich )?(?:carbohydrates?|carbs?|chat bot duong|glucid) "
        r"(?:la gi|nghia la gi)(?: (?:vay|nhe|ban giai thich de hieu duoc khong|giai thich de hieu))?",
        text,
    ):
        return "carbohydrate"
    if re.fullmatch(r"(?:giai thich )?dem (?:luong )?(?:carbs?|carbohydrate) (?:la gi|nghia la gi)(?: vay)?", text):
        return "carb_counting"
    if re.fullmatch(
        r"(?:(?:cho (?:minh|em|toi) )?(?:(?:mot |1 )?nguyen tac(?: de nho)? khi chon bua an|"
        r"(?:huong dan )?cach chia dia(?: an)?) cho nguoi (?:tieu duong|dai thao duong)(?: type 2)?|"
        r"phuong phap (?:chia )?dia(?: an)? (?:la gi|nghia la gi))(?: (?:nhe|vay))?",
        text,
    ):
        return "plate"
    if re.fullmatch(
        r"(?:so sanh(?: dinh duong)? )?100 ?(?:g|gam|gram) gao(?: trang)? song "
        r"(?:va|voi|so voi) 100 ?(?:g|gam|gram) com(?: trang)? chin"
        r"(?: co (?:dinh duong )?(?:giong nhau|nhu nhau|bang nhau) khong| khac nhau the nao)?",
        text,
    ):
        return "rice"
    return None


def nutrition_reference_reply(topic, read_manifest, store, foods, *, language="vi"):
    if isinstance(topic, tuple) and topic[0] == "meal_plate":
        _, vegetable, protein = topic
        hits = nutrition_reference_hits(*CDC_REFERENCES["plate"][:2], read_manifest, store)
        if hits:
            return (f"Với bữa cơm này, dành nửa đĩa cho {vegetable} nếu là rau ít tinh bột, "
                    f"một phần tư cho {protein} và một phần tư cho cơm. "
                    "Các phần này tính theo diện tích trên đĩa. [C1]", hits)
        return "Mình chưa có đoạn nguồn đã duyệt để đối chiếu cách chia đĩa.", []
    if topic == "whole_fruit":
        hits = nutrition_reference_hits(*WHOLE_FRUIT_SECTION, read_manifest, store,
                                        required_excerpt="Fruits (whole")
        if not hits:
            return ("I don't have a verified reference on whole fruit for this question." if language == "en" else
                    "Mình chưa có đoạn nguồn đã duyệt về trái cây nguyên quả để đối chiếu.", [])
        if language == "en":
            return (
                "Yes, whole fruit can fit into an eating plan for type 2 diabetes. It contains carbohydrates, "
                "and blood glucose responses can vary from person to person and with portion size. [C1]\n\n"
                "One snack example is sliced apple.",
                hits,
            )
        return (
            "Có, trái cây nguyên quả có thể là một phần của chế độ ăn cho người đái tháo đường típ 2. "
            "Trái cây có carbohydrate, và mức thay đổi đường huyết có thể khác nhau giữa mỗi người và theo khẩu phần. [C1]\n\n"
            "Một ví dụ cho bữa phụ là táo cắt lát.",
            hits,
        )
    if topic == "fiber":
        hits = nutrition_reference_hits(*FIBER_SECTION, read_manifest, store)
        if not hits:
            return "Mình chưa có đoạn tài liệu đã duyệt về vai trò của chất xơ để đối chiếu.", []
        return (
            "Chất xơ là thành phần có trong thực phẩm thực vật như rau, trái cây và các loại hạt. "
            "Chất xơ giúp tiêu hóa thức ăn chậm hơn, nhờ đó glucose vào máu từ từ. "
            "Nó cũng giúp điều hòa hoạt động của ruột và giảm táo bón. [C1]",
            hits,
        )
    if topic == "less_salty_stew":
        hits = nutrition_reference_hits(*SEASONING_SECTION, read_manifest, store)
        if not hits:
            return "Mình chưa có đoạn hướng dẫn nêm nấu đã duyệt để đối chiếu câu này.", []
        return (
            "Khi kho, bạn cho ít nước mắm hoặc muối ngay từ đầu, rồi thêm tiêu, gừng hoặc sả để món thơm hơn. "
            "Gần cuối mới nếm lại và thêm chút gia vị mặn nếu cần. [C1]",
            hits,
        )

    if isinstance(topic, tuple):
        food, size = topic
        record_id = PORTION_RECORDS[food]
        size_key, size_label = PORTION_SIZES[size]
        record = foods.records.get(record_id)
        portion_data = record.get("common_portions", {}).get(size_key) if record else None
        if not portion_data:
            return "Mình chưa có số liệu đã kiểm tra cho cỡ phần ăn này.", []
        grams, energy = portion_data["amount_g"], portion_data["energy_kcal"]
        result = foods.execute(FoodPlan(
            operation="lookup", items=[FoodItem(name=record_id, amount=grams)],
            nutrients=["calo"], dataset="usda",
        ))
        if not result["items"] or result["items"][0]["id"] != record_id or not result["items"][0]["calculation_available"]:
            return "Mình chưa xác minh được số liệu của cỡ phần ăn này.", []
        result["items"][0]["source_portion"] = {**portion_data, "label": size_label}
        if food == "banana":
            subject, basis = "Một quả chuối", "thịt quả đã bóc vỏ"
        else:
            subject, basis = "Một bắp ngô ngọt luộc không muối", "hạt, bỏ lõi"
        answer = (f"{subject} cỡ {size_label} có khoảng {energy} kcal. "
                  f"Mẫu USDA tính theo {grams} g {basis}. [C1]")
        return answer, food_hits(result)[:1]

    if topic in {"sugar_label_claims", "sugar_label_comparison"}:
        hits = nutrition_reference_hits(*SUGAR_LABEL_SECTION, read_manifest, store)
        if not hits:
            return "Mình chưa có đoạn hướng dẫn đọc nhãn đã duyệt để đối chiếu câu này.", []
        if topic == "sugar_label_claims":
            answer = (
                "Đọc tên phiên bản trên mặt hộp rồi tìm dòng “đường tổng” trong bảng dinh dưỡng. "
                "Nếu cả hai hộp đều có số, hãy so ở cùng lượng ghi trên nhãn, chẳng hạn trên 100 ml. "
                "Nếu hộp chỉ ghi “không đường” hoặc “ít đường” mà thiếu dòng này, bạn chưa đối chiếu được số gram đường từ hai nhãn. [C1]"
            )
        else:
            answer = (
                "Bạn tìm dòng “đường tổng” trên hai nhãn. Muốn biết loại nào có nhiều đường hơn khi ăn cùng lượng, "
                "so số gram đường trên cùng 100 g. Muốn biết ăn hết hộp nào nạp nhiều đường hơn, "
                "tính theo khối lượng cả hộp hoặc nhân số đường mỗi khẩu phần với số khẩu phần trong hộp. [C1]"
            )
        return answer, hits

    if topic == "rice":
        plan = FoodPlan(
            operation="compare",
            items=[FoodItem(name=record_id, amount=100) for record_id in RICE_RECORDS],
            nutrients=["calo", "carbohydrate"],
            dataset="usda",
        )
        result = foods.execute(plan)
        items = result["items"]
        if result["unresolved"] or tuple(item["id"] for item in items) != RICE_RECORDS:
            return "Mình chưa có đủ hai bản ghi USDA cho gạo sống và cơm chín để so sánh số liệu.", []
        rows = [{n["key"]: n["amount_value"] for n in item["display_nutrients"]} for item in items]
        if any(row.get(key) is None for row in rows for key in ("energy", "carbohydrate")):
            return "Mình chưa có đủ số năng lượng và carbohydrate cho cả hai trạng thái.", []
        raw, cooked = rows
        raw_carb = f"{raw['carbohydrate']:g}".replace(".", ",")
        cooked_carb = f"{cooked['carbohydrate']:g}".replace(".", ",")
        answer = (
            "Khác nhau. Gạo hút nước khi nấu, nên 100 g cơm chín chứa nhiều nước hơn 100 g gạo sống. "
            "Ví dụ với gạo trắng hạt dài theo USDA:\n\n"
            f"- 100 g gạo sống có {raw['energy']:g} kcal và {raw_carb} g carbohydrate. [C1]\n"
            f"- 100 g cơm chín có {cooked['energy']:g} kcal và {cooked_carb} g carbohydrate. [C2]\n\n"
            "Đây là hai mẫu cùng khối lượng. Lượng cơm thu được từ một mẻ gạo còn tùy lượng nước và cách nấu."
        )
        return answer, food_hits(result)

    source_id, section, answer = CDC_REFERENCES[topic]
    hits = nutrition_reference_hits(source_id, section, read_manifest, store)
    if hits:
        return answer, hits
    return "Mình chưa có đoạn nguồn CDC đã duyệt trong chỉ mục để dẫn chứng cho câu hỏi này.", []


def nutrition_reference_hits(source_id, section, read_manifest, store, *, required_excerpt=None):
    sources = read_manifest()["sources"]
    approved = next((source for source in sources if source["id"] == source_id and source["enabled"]), None)
    if approved:
        chunks, _, _ = store.load_index(include_vectors=False)
        chunk = next((chunk for chunk in chunks if chunk.source_id == source_id and chunk.section == section
                      and (required_excerpt is None or required_excerpt in chunk.text)
                      and chunk.sha256 == approved["sha256"] and chunk.document_format == approved.get("format", "pdf")), None)
        if chunk:
            return [Hit(chunk=chunk, score=1)]
    return []
