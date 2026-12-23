"""Nutrition intent recognition and arithmetic using verified food records or labels."""

import hashlib
import json
import re
from functools import lru_cache
from decimal import Decimal

from rag_app.config import ROOT
from rag_app.domain import Citation
from rag_app.food_data import FoodItem, FoodPlan, food_hits
from rag_app.retrieval import fold
from rag_app.routing import culinary_request, has_work_hours, label_reading_request

RICE_RECORDS = ("usda:168877", "usda:168878")
PORTION_RECORDS = {"banana": "usda:173944", "sweetcorn": "usda:169999"}
PORTION_SIZES = {"nho": ("small", "nhỏ"), "vua": ("medium", "vừa"), "lon": ("large", "lớn")}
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
                           r"(?:nhan|bao bi)\s+co|(?:mot )?san pham\s+(?:chua|co|ghi))\b")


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
    if re.search(r"\b(?:kiem tra|kiem chung|khang dinh|lap luan|can cu|dung khong|co nen)\b", text):
        return None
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
    # Compare explicit carbohydrate declarations made on different label bases.
    # Both the concentration and the package amount must belong to the same product.
    if language == "vi" and re.search(r"\ban het (?:mot |1 )?hop\b", text) and re.search(r"\b(?:nao|so sanh)\b", text):
        products = list(re.finditer(r"\bsan pham ([a-z])\b([^.?!]*)(?:[.?!]|$)", text))
        values = {}
        for product in products:
            details = product[2]
            rate = re.search(r"(\d+(?:[.,]\d+)?)\s*g\s+(?:carbs?|carbohydrate|glucid)\s+(?:tren|moi|/)\s*100\s*g\b", details)
            size = re.search(r"\bhop (?:nang|co khoi luong)\s*(\d+(?:[.,]\d+)?)\s*g\b", details)
            whole = re.search(r"(\d+(?:[.,]\d+)?)\s*g\s+(?:carbs?|carbohydrate|glucid)\s+(?:trong|tren)\s+(?:mot |1 )?hop\b", details)
            if rate and size:
                values[product[1].upper()] = Decimal(rate[1].replace(',', '.')) * Decimal(size[1].replace(',', '.')) / 100
            elif whole:
                values[product[1].upper()] = Decimal(whole[1].replace(',', '.'))
        if len(products) == len(values) == 2:
            ordered = sorted(values, key=values.get, reverse=True)
            first, second = ordered
            first_value = format(values[first].normalize(), 'f').replace('.', ',')
            second_value = format(values[second].normalize(), 'f').replace('.', ',')
            decision = (f"Sản phẩm {first} cung cấp nhiều carb hơn." if values[first] > values[second]
                        else "Hai sản phẩm cung cấp lượng carb bằng nhau.")
            return (f"Theo thông tin bạn ghi, ăn hết một hộp: sản phẩm {first} có {first_value} g carb, "
                    f"sản phẩm {second} có {second_value} g. {decision}", None)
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
    last = fold(history[-1]["question"]) if history else ""
    if re.search(r"\b(?:muoi|natri)\b", q) and re.search(r"\b(?:nuoc mam|gia vi|nuoc dung)\b", q) and re.search(r"\b(?:tinh vao|cong vao|gom)\b", q):
        return "salt_tracking"
    if re.search(r"\bmuoi\b", q) and re.search(r"\b(?:mot ngay|moi ngay|hang ngay)\b", q) and re.search(r"\b(?:bao nhieu|toi da|gioi han)\b", q) and not re.search(r"\b(?:nuoc mam|dang an|da an|nhan|so sanh)\b", q):
        return "salt_daily_limit"
    if re.search(r"\b(?:gl|tai luong duong huyet)\b", q):
        if re.search(r"\bGI\b", message) or re.search(r"\b(?:chi so gi|glycemic index)\b", q):
            return "gi_gl"
        if re.search(r"\b(?:la gi|dinh nghia|nghia la gi)\b", q):
            return "gl_definition"
    if (re.search(r"\bGI\b", message) or re.search(r"\b(?:chi so gi|glycemic index)\b", q)) and re.search(r"\b(?:khau phan|luong an)\b", q) and re.search(r"\b(?:thap|cao|kiem soat|gioi han)\b", q):
        return "gi_portion"
    if re.search(r"\b(?:kcal|calo|nang luong)\b", q) and re.search(r"\b(?:tang|anh huong|dap ung)\b.{0,30}\bduong huyet\b", q) and re.search(r"\b(?:dong nghia|co nghia|co phai)\b", q):
        return "energy_vs_glycemia"
    if re.search(r"\b(?:tinh bot|chat bot duong)\b", q) and "duong huyet" in q and re.search(r"\b(?:anh huong|doi voi|tang)\b", q) and re.search(r"\b(?:khong an do ngot|khong an duong|khong them duong)\b", q):
        return "starch_effect"
    if re.search(r"\bkhong them duong\b", q) and re.search(r"\b(?:carbohydrate|carbs?|duong tong|tinh bot)\b", q) and re.search(r"\b(?:dong nghia|co nghia|co phai|khong chua)\b", q):
        return "no_added_sugar"
    # Folded Vietnamese "làm cả ngày" and "làm ca ngày" share tokens;
    # only the latter indicates work in a shift.
    shift_topic = re.search(r"\b(?:ca dem|ca lam|tan ca|doi ca)\b", q) or (
        re.search(r"\blam ca\b", q) and not re.search(r"\blàm cả\b", message.lower()))
    if shift_topic:
        if re.search(r"\b(?:duong huyet|duong mau)\b", q) and re.search(r"\bluc doi\b", q) and re.search(r"\b(?:vua an|an luc|da an)\b", q):
            return "shift_fasting"
        if re.search(r"\b(?:ca phe|caffeine)\b", q) and re.search(r"\b(?:ngu|an|uong)\b", q):
            return "shift_drink"
        if re.search(r"\b(?:mang theo|mang di|chuan bi do an)\b", q) and re.search(r"\b(?:doi|an)\b", q):
            return "shift_food"
        if re.search(r"\b(?:bat|to|bua)\b.{0,45}\b(?:lon|nhieu)\b", q) and re.search(r"\bngu\b", q):
            return "shift_large_meal"
        if (has_work_hours(message) or re.search(r"\bdoi ca\b", q)) and re.search(r"\b(?:bua|lich an|gio an|an uong)\b", q) and re.search(r"\b(?:sap xep|bo tri|chia|giu|on dinh|doi ca|an the nao)\b", q):
            return "shift_meal_schedule"
    if re.search(r"\b(?:vitamin|vi chat)\b", q) and re.search(r"\b(?:bo sung|uong vien)\b", q) and not re.search(r"\bvitamin [a-z]\d?\b", q):
        return "micronutrients"
    # General advice with reviewed, reusable sources. Numerical lookups,
    # named-source questions and individual clinical requests continue to RAG.
    general = not re.search(r"\b(?:theo (?:bo y te|ada|cdc|niddk|vien|benh vien)|bao nhieu|gam|gram|kcal|calo|lieu thuoc|thuoc|di ung|benh than)\b", q)
    if general:
        # Only a standalone question about skipping a main meal. Leave changes
        # to saved menus, work shifts, medication and compound questions alone.
        skip = re.fullmatch(
            r"(?:(?:cho (?:toi|minh) hoi|cho hoi) )?"
            r"(?:(?:(?:nguoi (?:benh )?|toi (?:bi |mac )?|minh (?:bi |mac )?)?"
            r"(?:tieu duong|dai thao duong)(?: (?:tip|type|tuyp) 2)?|toi|minh) )?"
            r"(?:(?:co )?nen |co the |co )?(?:bo(?: qua)?|nhin) (?:bua |an )"
            r"(sang|trua|toi|chinh)(?: (?:co )?(?:nen |duoc |on |sao )?khong)?(?: vay| a)?",
            re.sub(r"[^\w]+", " ", q).strip(),
        )
        if skip and re.search(r"\b(?:nen|co the|khong)\b", q):
            return ("skip_main_meal", {"sang": "sáng", "trua": "trưa", "toi": "tối", "chinh": "chính"}[skip[1]], False)
        # Explain the relationship between label fields from both definitions.
        # Leave quantities, individual foods and comparisons to their own routes.
        if (re.search(r"\bchat xo\b", q)
                and re.search(r"\b(?:tong (?:luong )?(?:carbs?|carbohydrates?|glucid|chat bot duong)|(?:carbs?|carbohydrates?|glucid) tong)\b", q)
                and re.search(r"\b(?:vi sao|tai sao|ly do|tinh vao|bao gom|nam trong|co phai)\b", q)
                and not re.search(r"\d|\b(?:thuan|net|kha dung|tru di|so sanh|thuc don|nen an|cho toi|"
                                  r"loai nao|mon nao|san pham|thuc pham nao|tong ngay|moi ngay|bo sung|"
                                  r"hat|trai cay|rau|sua|banh|com|gao|bun|pho|khoai|dau|yen mach)\b", q)):
            return "fiber_in_total_carbs"
        if re.search(r"\b(?:tieu duong|dai thao duong)\b", q) and re.search(r"\b(?:an uong|che do an)\b", q) and re.search(r"\b(?:nen|the nao|nguyen tac)\b", q) and not re.search(r"\b(?:toi bi|minh bi|ca dem|gio ngu)\b", q):
            return "balanced_diet"
        if re.search(r"\b(?:gao lut|ngu coc nguyen hat)\b", q) and re.search(r"\b(?:nen|duoc khong|co the|lua chon)\b", q):
            return "wholegrain_choices"
        if re.search(r"\ban com trang\b", q) and re.search(r"\b(?:duoc khong|co nen|co duoc|kieng|bo han)\b", q) and not re.search(r"\b(?:hay|so sanh|thay)\b", q):
            return "rice_portions"
        if re.search(r"\b(?:com|gao)\b", q) and re.search(r"\b(?:khoai lang|khoai tay|ngo|bap)\b", q):
            if re.search(r"\b(?:nhieu|khac nhau|cung)\s+nhom\b|\bnhom thuc pham\b", q):
                return "starch_groups"
            if re.search(r"\bthay com\b", q) and re.search(r"\bkhau phan\b", q):
                return "starch_groups"
        if re.search(r"\ban chay\b", q) and re.search(r"\b(?:dam|protein)\b", q) and re.search(r"\b(?:nguon|lay|thuc pham nao|chon)\b", q) and not re.search(r"\b(?:thay|anh huong|so sanh)\b", q):
            return "vegetarian_protein"
        if re.search(r"\ban chuoi\b", q) and re.search(r"\b(?:duoc khong|co the|co duoc|nen)\b", q) and not re.search(r"\bsau bua\b", q):
            return "banana_choices"
        if re.search(r"\b(?:trai cay|hoa qua)\b", q) and re.search(r"\b(?:kieng|bo het|bo hoan toan)\b", q):
            return "fruit_choices"
        if (re.search(r"\ban trung\b", q) and re.search(r"\b(?:co the|co duoc|duoc khong|co nen)\b", q)
                and not culinary_request(message)
                and not re.search(r"\b(?:khong an|tranh|kieng|co nguoi|lam chung|nau chung)\b", q)):
            return "egg_choices"
        if re.search(r"\b(?:chat beo|lipid)\b", q) and re.search(r"\b(?:chon|lua chon|nen dung|nen an)\b", q):
            return "fat_choices"
        if re.search(r"\buong sua\b", q) and re.search(r"\b(?:moi ngay|hang ngay|thuong xuyen|duoc khong)\b", q) and not re.search(r"\b(?:ca phe|tra sua|loai nao)\b", q):
            return "daily_milk"
        if re.search(r"\bthuc pham che bien san\b", q) and re.search(r"\b(?:vi sao|tai sao|han che)\b", q):
            return "processed_food"
        if re.search(r"\bbanh mi\b", q) and re.search(r"\b(?:chon nhan|nhan gi|kep gi)\b", q):
            return "bread_filling"
        if re.search(r"\b(?:com hop|hop com|do an mang di lam|chuan bi do an mang di)\b", q) and re.search(r"\b(?:chon|chu y|nen|thuc pham)\b", q):
            return "pack_meals"
        if re.search(r"\bca phe sua\b", q) and re.search(r"\b(?:dieu chinh|giam|nen|thay doi)\b", q):
            return "coffee_sugar"
        if re.search(r"\b(?:mi an lien|mi tom|mi goi)\b", q) and re.search(r"\b(?:an|nau|thay doi|giam)\b", q) and not re.search(r"\b(?:ngoai quan|goi quan)\b", q):
            return "instant_noodles"
        if re.search(r"\ban lau\b", q) and re.search(r"\b(?:chon|nguyen lieu|nen)\b", q):
            return "hotpot_choices"
        if re.search(r"\b(?:trai cay|hoa qua|chuoi)\b", q) and re.search(r"\bsau bua chinh\b", q):
            return "fruit_after_meal"
        if re.search(r"\b(?:chien|ran)\b", q) and re.search(r"\b(?:giam|han che|thay|chon cach che bien)\b", q) and re.search(r"\b(?:che bien|nau|cach)\b", q):
            return "cooking_methods"
        if re.search(r"\b(?:uong bia|uong ruou)\b", q) and re.search(r"\b(?:co the|duoc khong|nen|co duoc)\b", q):
            return "alcohol"
        if re.search(r"\bbua phu\b", q) and re.search(r"\b(?:doi|chieu|truoc khi ngu)\b", q) and re.search(r"\b(?:an|chon|nen)\b", q) and not re.search(r"\b(?:ca dem|lam ca)\b", q):
            return "snack_options"
        if re.search(r"\ban toi muon\b", q) and re.search(r"\b(?:lich|cong viec|sap xep|gio)\b", q):
            return "late_meal"
        if re.search(r"\b(?:ngu qua gio|ngu day muon)\b", q) and re.search(r"\bbo bua sang\b", q) and re.search(r"\b(?:bua|an)\b.{0,40}\b(?:lon|nhieu)\b", q):
            return "sleep_missed_meal"
    if (re.search(r"\b(?:luoc|hap)\b", q) and re.search(r"\b(?:chien|ran)\b", q)
            and re.search(r"\b(?:chon|nen|so sanh|cach nao)\b", q)
            and not re.search(r"\b(?:kcal|calo|bao nhieu|gam|gram)\b", q)):
        return "cooking_methods"
    if (re.search(r"\b(?:khoi luong|can)\b", q) and re.search(r"\b(?:song|truoc khi nau)\b", q)
            and re.search(r"\b(?:chin|sau khi (?:nau|luoc))\b", q)
            and re.search(r"\b(?:tra cuu|tinh|ghi|su dung)\b", q)):
        return "cooking_weight"
    if (re.search(r"\b(?:muoi|natri)\b", q) and re.search(r"\b(?:tieu thu|nap|an) qua nhieu\b", q)
            and re.search(r"\b(?:lam sao|the nao|cach)\b", q)):
        return "salt_tracking"
    if (re.search(r"\ban chay\b", q) and re.search(r"\b(?:thay|thay the)\b", q)
            and re.search(r"\b(?:carbs?|carbohydrate|glucid)\b", q)
            and re.search(r"\b(?:dam|protein)\b", q)):
        return "vegetarian_substitution"
    if (re.search(r"\bgi\b", q) and re.search(r"\b(?:tai lieu|nghien cuu|tham chieu)\b", q)
            and re.search(r"\b(?:khac nhau|khac biet|chenh lech)\b", q)):
        return "gi_variation"
    if (re.search(r"\bgi\b", q) and re.search(r"\b(?:chinh xac|xac dinh)\b", q)
            and re.search(r"\b(?:tu san xuat|tu lam|khong ghi gi|khong co chi so gi)\b", q)):
        return "gi_measurement_limit"
    if has_work_hours(message) and re.search(r"\b(?:bua an|cac bua|bua phu|lich an)\b", q) and re.search(r"\b(?:sap xep|chia|an the nao)\b", q):
        return "shift_meal_schedule"
    if ((re.search(r"\bbuffet\b", q) and re.search(r"\b(?:khau phan|chia dia|can doi|chon mon|lua chon mon)\b", q))
            or (re.search(r"\b(?:an cuoi|tiec cuoi)\b", q) and re.search(r"\bkhau phan\b", q))):
        return "buffet_portions"
    if (re.search(r"\bGI\b", message) or re.search(r"\b(?:chi so gi|glycemic index|chi so duong huyet cua (?:mon|thuc pham))\b", q)) and re.search(
            r"\b(?:phep thu|phuong phap do|do (?:nhu )?the nao|xac dinh bang|cach (?:do|xac dinh))\b", q):
        return "gi_method"
    if re.search(r"\bGI\b", message) and "gap doi" in q and "khau phan" in q:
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
    # A vessel's volume and the mass of its contents are different measures.
    # Questions about the conversion principle need evidence, not a product.
    if (re.search(r"\b(?:bat|coc|chen|ca|ly|dung cu) (?:de )?dong\b", q)
            and re.search(r"\d+\s*(?:ml|mililit)\b", q)
            and re.search(r"\d+\s*(?:g|gram|gam)\b", q)
            and re.search(r"\b(?:ghi|doi|quy|co the|tuong duong|bang)\b", q)):
        return "volume_to_mass"
    juice = r"\b(?:nuoc ep|nuoc) (tao|cam|buoi|oi|dua hau|trai cay|hoa qua)\b"
    followup = bool(re.search(r"\b(?:dau co|khong) (?:cho |bo )?them duong\b", q)
                    and not re.search(r"\b(?:nhan|sua|banh|ca phe|tra|bao nhieu)\b", q))
    match = re.search(juice, last if followup and "nuoc ep" not in q else q)
    if match and (followup or re.search(r"\b(?:luu y|chu y|nen uong the nao|co nen|co phu hop|nguyen qua|nguyen mieng|chon loai nao)\b", q)):
        fruits = {"tao": "táo", "cam": "cam", "buoi": "bưởi", "oi": "ổi", "dua hau": "dưa hấu",
                  "trai cay": "trái cây", "hoa qua": "hoa quả"}
        return ("fruit_juice", fruits[match[1]], followup)
    zero = r"\b(?:nuoc ngot|soda|cola|nuoc co ga)\b.*\bzero\b"
    if (re.search(zero, q) and re.search(r"\b(?:thoai mai|khong gioi han|may lon|bao nhieu lon)\b", q)
            or re.search(zero, last) and re.search(r"\b(?:may|bao nhieu) (?:lon|chai|ly)\b", q)
            and not re.search(r"\b(?:bia|sua|ca phe|tra|nuoc ep)\b", q)):
        return "drink_limit"
    return None


def nutrition_reference_topic(message):
    text = re.sub(r"[^\w]+", " ", fold(message)).strip()
    if re.search(r"\b(?:phuong phap (?:chia )?dia(?: thuc an| an)?|chia dia)\b", text):
        if (re.search(r"\bcom\b", text) and re.search(r"\bca\b", text) and re.search(r"\brau\b", text)
                and (starch := re.search(r"\b(?:khoai lang|khoai tay|ngo|bap)\b", text))
                and not re.search(r"\b(?:gam|gram|di ung|chay|so sanh)\b", text)):
            return ("mixed_plate", starch[0])
        if re.fullmatch(r"(?:the nao la |giai thich )?phuong phap (?:chia )?dia(?: thuc an| an)?(?: la gi| nghia la gi)?", text):
            return "plate"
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
            and (re.search(r"\b(?:nem|uop)\b", text) or re.search(r"\bgiam (?:luong )?muoi\b", text))
            and re.search(r"\b(?:bot man|it man|giam do man|giam (?:luong )?muoi)\b", text)
            and not re.search(r"\b(?:lo tay|qua man|bi man|da man|cach cuu|di ung|theo)\b", text)):
        return "less_salty_stew"
    if ((label_reading_request(message) or re.search(r"\b(?:so sanh|thong tin nao)\b.*\bnhan\b", text))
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
        r"(?: co (?:(?:luong )?(?:dinh duong|calo|kcal|nang luong) )?(?:giong nhau|nhu nhau|bang nhau) khong| khac nhau the nao)?",
        text,
    ):
        return "rice"
    return None


def measured_food_reply(topic, foods):
    """Only serve explicit numeric lookups here. Advice goes through retrieval."""
    if isinstance(topic, tuple) and topic[0] in PORTION_RECORDS:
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
            "Theo dữ liệu gạo trắng hạt dài của USDA:\n\n"
            f"- 100 g gạo sống có {raw['energy']:g} kcal và {raw_carb} g carbohydrate. [C1]\n"
            f"- 100 g cơm chín có {cooked['energy']:g} kcal và {cooked_carb} g carbohydrate. [C2]"
        )
        return answer, food_hits(result)
    return None
