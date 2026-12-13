"""Select the reply language independently of routing and evidence language."""

import re

from rag_app.retrieval import fold


def carbs_text(text: str) -> str:
    """Normalize legacy wording in replies while preserving original queries and evidence."""
    return re.sub(r"\b(?:carb)?glucid\b", "Carbs", text, flags=re.IGNORECASE)


EXPLICIT = re.compile(
    r"\b(?:(?:answer|reply|respond|write|explain) (?:to me )?in |"
    r"(?:tra loi|phan hoi|viet|giai thich) (?:bang )?(?:tieng )?)"
    r"(english|vietnamese|anh|viet)\b",
)
ENGLISH_WORDS = set(
    "a an and are as at can could do does for from give have how i if in is it me my of on "
    "please should the their them there these this to use was what when where which who "
    "why will with without would you your".split()
)
VIETNAMESE_WORDS = set(
    "an ban bao bo bua can cho chua co cua da dang dau de duoc gi giai hay hoi khac khong "
    "la lam lieu luong mon mot minh nao nay nen nhieu nhu nhung sao the thuc toi trong tu va voi".split()
)
ENGLISH_WARNINGS = {
    "Câu trả lời còn có thể chưa đủ các ý được hỏi; hãy mở nguồn để đối chiếu hoặc hỏi cụ thể từng ý.":
        "The answer may cover only part of the question. Check the sources or ask about each point separately.",
    "Chỉ trả lời phần có bằng chứng; tài liệu trích dẫn chưa đủ để giải đáp toàn bộ câu hỏi.":
        "Only the parts supported by the cited evidence are included.",
    "Nội dung giáo dục/tóm lược có nguồn; chưa thẩm định lâm sàng.":
        "This is sourced educational content and has not been clinically validated.",
    "Chỉ phần chọn lọc được index, không phải toàn bộ tài liệu gốc.":
        "Only selected excerpts of the original document were indexed.",
    "Bản tải gốc là mirror công khai; giữ thông tin xuất bản riêng.":
        "The source file is a public mirror. Publication details are listed separately.",
    "Tài liệu giáo dục tiếng Anh; số liệu ví dụ không phải nhãn sản phẩm Việt hoặc khẩu phần cá nhân.":
        "This is an English-language educational source. Example values do not represent Vietnamese product labels or individual portions.",
}


def message_language(text):
    """Recognize English and Vietnamese, leaving short ambiguous text undecided."""
    words = re.findall(r"[a-z]+", fold(text))
    english = sum(word in ENGLISH_WORDS for word in words)
    vietnamese = sum(word in VIETNAMESE_WORDS for word in words)
    if re.search(r"[ăâđêôơưàảãáạèẻẽéẹìỉĩíịòỏõóọùủũúụỳỷỹýỵ]", text, re.I):
        return "en" if english >= vietnamese + 2 else "vi"
    if english >= 2 and english > vietnamese:
        return "en"
    if vietnamese >= 2 and vietnamese > english:
        return "vi"
    return None


def reply_language(question, history=()):
    for text in (question, *(turn["question"] for turn in reversed(history))):
        if explicit := list(EXPLICIT.finditer(fold(text))):
            return "en" if explicit[-1][1] in {"english", "anh"} else "vi"
        if language := message_language(text):
            return language
    return "vi"


def language_instruction(question, history=()):
    language = reply_language(question, history)
    return (
        "\nWrite all user-facing prose in English, including uncertainty and follow-up questions. "
        "This takes precedence over style examples written in Vietnamese. Preserve source identifiers, "
        "proper names, units and evidence limits."
        if language == "en" else "\nViết câu trả lời, lưu ý và câu hỏi làm rõ bằng tiếng Việt."
    )
