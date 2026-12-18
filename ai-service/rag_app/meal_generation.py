"""Extract only the dates of a profile-based plan."""
import re
from datetime import date, timedelta

from rag_app.retrieval import fold


CREATE_MENU = re.compile(
    r"\b(?:tao|sinh|lap|len|xay dung|goi y|soan)(?: (?:lai|giup|cho|minh|toi|em|mot|moi|1|cai))* "
    r"(?:thuc don|menu|ke hoach (?:bua an|an uong))\b"
)
DIRECT_CREATION = re.compile(
    r"^(?:(?:hay|ban hay|nho ban|ban|lam on|please) )?"
    r"(?:tao|sinh|lap|len|xay dung|soan|create|generate|build)\b"
)
WEEKDAY = re.compile(r"\bthu (hai|ba|tu|nam|sau|bay|[2-7])\b|\bchu nhat\b")
WEEK_DURATION = re.compile(r"\b(?:mot|ca|1) tuan\b")
TYPE_2 = re.compile(r"\b(tieu duong|dai thao duong|dtd) (?:tip|tuyp|tiep|type|loai) 2\b")
MANUAL_TARGET = re.compile(
    r"\b\d[\d., ]*\s*(?:kcal|calo|calories?|(?:g|gam|mg)\s*(?:carb\w*|dam|protein|beo|lipid|fat|glucid|xo|natri))\b"
    r"|\b(?:gi|gl|carb\w*|dam|protein|beo|lipid|fat|glucid|xo|natri)\s*(?:toi da|toi thieu|duoi|tren|=|:)?\s*\d"
)
UNSUPPORTED_CONDITION = re.compile(
    r"\b(?:(?:tieu duong|dai thao duong|dtd) (?:tip|tuyp|tiep|type|loai) 1|"
    r"tieu duong thai ky|dai thao duong thai ky|tang huyet ap|roi loan mo mau|gout|suy than|benh than man)\b"
)
BUDGET = re.compile(r"\b(?:re|it tien|tiet kiem|ngan sach|gia tien|\d+(?:[.,]\d+)*\s*(?:k|nghin|ngan|dong|vnd))\b")


def profile_plan_draft(message, previous):
    """Keep explicit, unsupported constraints until the user accepts the profile target."""
    text = fold(message)
    constraints = dict((previous or {}).get("constraints", {}))
    if re.fullmatch(r"(?:muc tieu )?theo ho so(?: moi nhat)?(?: nhe)?[.! ]*", text):
        return {}
    if target := MANUAL_TARGET.search(text):
        constraints["target"] = target[0].strip()
    if re.search(r"\b(?:pho thong|tham khao chung)\b", text):
        constraints["mode"] = "phổ thông"
    return constraints


def plan_date(text, today):
    text = re.sub(r"\btheo thu tu\b", "", text)
    match = re.search(r"\b(\d{4})-(\d{1,2})-(\d{1,2})\b", text)
    if match:
        return date(*map(int, match.groups()))
    match = re.search(r"\b(\d{1,2})/(\d{1,2})(?:/(\d{4}))?\b(?!\s*(?:suat|phan|bat|chen)\b)", text)
    if match:
        day, month, year = match.groups()
        return date(int(year or today.year), int(month), int(day))
    weekdays = {"hai": 0, "2": 0, "ba": 1, "3": 1, "tu": 2, "4": 2, "nam": 3, "5": 3, "sau": 4, "6": 4, "bay": 5, "7": 5}
    weekday = WEEKDAY.search(text)
    next_week = re.search(r"\b(?:tuan (?:toi|sau)|next week)\b", text)
    if weekday:
        index = weekdays[weekday[1]] if weekday[1] else 6
        offset = 7 - today.weekday() + index if next_week else (index - today.weekday()) % 7
        return today + timedelta(days=offset)
    if next_week:
        return today + timedelta(days=7 - today.weekday())
    if re.search(r"\b(?:hom qua|yesterday)\b", text):
        return today - timedelta(days=1)
    if re.search(r"\b(?:ngay kia|ngay mot)\b", text):
        return today + timedelta(days=2)
    if re.search(r"\b(?:mai|tomorrow)\b", text):
        return today + timedelta(days=1)
    if re.search(r"\b(?:hom nay|sang nay|trua nay|toi nay|today)\b", text):
        return today
    return None


DATE_TOKEN = r"(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}/\d{1,2}(?:/\d{4})?)"
DAY_EXPRESSION = re.compile(
    rf"\b(?:{DATE_TOKEN}(?!\s*(?:suat|phan|bat|chen)\b)|"
    r"(?:thu (?:hai|ba|tu|nam|sau|bay|[2-7])|chu nhat)(?: tuan (?:sau|toi|nay))?|"
    r"(?:ngay )?mai|ngay kia|ngay mot|(?:hom|sang|trua|toi) nay|hom qua|tomorrow|today|yesterday)\b"
)
RANGE_JOIN = re.compile(r"\s*(?:den(?: het)?|toi|[-–—])\s*(?:ngay\s+)?")
NUMBER_WORDS = {"mot": 1, "hai": 2, "ba": 3, "bon": 4, "tu": 4, "nam": 5,
                "sau": 6, "bay": 7, "tam": 8, "chin": 9, "muoi": 10}


def generation_settings(message, today, previous=None):
    text = fold(message)
    text = re.sub(r"\bseven[- ]days?\b", "7 ngay", text)
    text = re.sub(r"\b(\d+)[- ]days?\b", r"\1 ngay", text)
    text = re.sub(r"\b(?:one|a|this) week\b", "mot tuan", text)
    if UNSUPPORTED_CONDITION.search(text):
        return None, "Chức năng tạo thực đơn chỉ hỗ trợ đái tháo đường típ 2. Yêu cầu vừa nêu nằm ngoài phạm vi tạo thực đơn."
    # The 2 in "típ 2 ngày mai" names the condition, not the number of days.
    text = TYPE_2.sub("dai thao duong", text)
    text = re.sub(r"(?<!thu )\b(" + "|".join(NUMBER_WORDS) + r")(?= (?:ngay|bua|phut|nguoi)\b)(?! ngay \d+[/-])",
                  lambda m: str(NUMBER_WORDS[m[1]]), text)
    draft = {key: value for key, value in (previous or {}).items() if key in {"date", "days"}}
    text = text.replace("theo thu tu", "")
    # A shared month is often written only on the last endpoint, e.g. "ngày 15 đến 21/12".
    text = re.sub(r"\bngay (\d{1,2})(\s*(?:va|den|toi|[-–—])\s*(?:ngay )?)(\d{1,2})(/\d{1,2}(?:/\d{4})?)\b",
                  r"ngay \1\4\2\3\4", text)
    dates = list(DAY_EXPRESSION.finditer(text))
    interval = len(dates) == 2 and RANGE_JOIN.fullmatch(text[dates[0].end():dates[1].start()])
    constraints = profile_plan_draft(message, previous)
    if len(dates) > 1 and not interval:
        draft = {"constraints": constraints} if constraints else None
        return draft, "Hệ thống tạo được 1 ngày hoặc 7 ngày liên tiếp. Bạn muốn chọn ngày nào hoặc tuần bắt đầu từ ngày nào?"
    try:
        if interval:
            first, last = (match[0] for match in dates)
            if WEEKDAY.search(first) and "tuan" not in first and "tuan" in last:
                first += " " + last[last.index("tuan"):]
            requested_date = plan_date(first, today)
            relative_to_start = "/" in last or WEEKDAY.search(last) and "tuan" not in last
            end = plan_date(last, requested_date if relative_to_start else today)
            if (end < requested_date and last.count("/") == 1
                    and requested_date.month == 12 and end.month == 1):
                end = end.replace(year=end.year + 1)
            draft["days"] = (end - requested_date).days + 1
        else:
            requested_date = plan_date(text, today)
    except (ValueError, OverflowError):
        return None, "Ngày bạn nhập chưa hợp lệ. Bạn muốn bắt đầu ngày nào (ngày/tháng/năm)?"
    if requested_date:
        draft["date"] = requested_date.isoformat()
    if count := re.search(r"\b(\d+) ngay\b", text):
        if interval and draft["days"] != int(count[1]):
            return None, "Số ngày và khoảng ngày bạn chọn chưa khớp. Bạn muốn tạo cho khoảng nào?"
        draft["days"] = int(count[1])
    elif not interval and (WEEK_DURATION.search(text) or (
        not WEEKDAY.search(text) and re.search(r"\b(?:tuan (?:toi|sau|nay)|next week)\b", text)
    )):
        draft["days"] = 7
    if constraints:
        draft["constraints"] = constraints
        start = date.fromisoformat(draft["date"]).strftime("%d/%m/%Y") if "date" in draft else None
        details = [f"{draft['days']} ngày" if "days" in draft else "", f"từ {start}" if start else "",
                   constraints.get("mode", ""), constraints.get("target", "")]
        reason = "Mình ghi nhận yêu cầu " + ", ".join(filter(None, details)) + ". "
        reason += "Ứng dụng chỉ lập thực đơn típ 2 theo mục tiêu tự tính từ hồ sơ. "
        if draft.get("days", 1) not in (1, 7):
            reason += "Bạn muốn chọn 1 hay 7 ngày? "
        return draft, reason + "Nếu đồng ý dùng mục tiêu của hồ sơ, hãy nhắn “Theo hồ sơ”."
    if draft.get("days", 1) not in (1, 7):
        draft.pop("days", None)
        return draft, "Hệ thống tạo được 1 ngày hoặc 7 ngày liên tiếp. Bạn muốn chọn khoảng nào?"
    if BUDGET.search(text):
        return None, "Danh mục món chưa có dữ liệu giá để bảo đảm tổng tiền cả ngày. Bạn có muốn bỏ điều kiện ngân sách và lập thực đơn theo hồ sơ không?"
    restrictions = re.sub(r"\b(?:tranh|khong) lap mon trong ngay\b", "", text)
    if re.search(r"\b(?:chay|khong (?:an|dung|chua|co (?!lap\b))|khong (?:co |can )?bua phu|bo bua|tranh|di ung|\d+ (?:phut|bua|nguoi)|it muoi|it duong)\b", restrictions):
        return None, ("Hệ thống tự chọn 4, 5 hoặc 6 bữa theo mục tiêu năng lượng trong hồ sơ. Điều kiện loại trừ món và dị ứng lấy từ hồ sơ đã lưu. "
                      "Mình chưa thể áp dụng đầy đủ điều kiện riêng bạn vừa nêu qua chat. Bạn có thể cập nhật hồ sơ hoặc điều chỉnh yêu cầu.")
    draft.setdefault("date", today.isoformat())
    draft.setdefault("days", 1)
    return draft, None
