"""Display the current User Service estimate without calculating a second target."""
from dataclasses import dataclass
import re

from rag_app.retrieval import fold


def is_daily_energy_question(message):
    text = fold(message)
    if re.search(
        r'\b(?:bmr|tdee|chuyen hoa co ban|tieu hao|dot|tap luyen|chay bo|thuc don|thuc pham|'
        r'bua phu|tinh vao|co tinh|theo bo y te|theo tai lieu|qd ?5481)\b|\d+\s*(?:g|gram|gam|ml)\b',
        text,
    ):
        return False
    return bool(
        re.search(r'\b(?:calo|kcal|calorie|nang luong)\b', text)
        and re.search(r'\b(?:ngay|daily)\b', text)
        and re.search(r'\b(?:bao nhieu|nhu cau)\b', text)
        and re.search(r'\b(?:bao nhieu|nhu cau|nen|can|an|nap|tieu thu|tam|khoang)\b', text)
    )


@dataclass
class EnergyReferenceReply:
    answer: str
    status: str
    question: str | None = None


def reference_reply(profile, *, mock=False):
    if profile and (profile.scope_status == "out_of_scope" or profile.age is not None and profile.age < 18):
        return EnergyReferenceReply(
            "Hồ sơ ngoài phạm vi hỗ trợ. Bạn cần hướng dẫn chuyên biệt từ bác sĩ hoặc chuyên gia dinh dưỡng.", "safety")
    if not profile or not profile.weight_energy and (profile.height is None or profile.weight is None):
        missing = [label for field, label in (("height", "chiều cao (cm)"), ("weight", "cân nặng (kg)"))
                   if profile is None or getattr(profile, field) is None]
        fields = " và ".join(missing)
        return EnergyReferenceReply(
            f"Hồ sơ đang thiếu {fields} để kiểm tra mức năng lượng của bạn.",
            "needs_clarification", f"Bạn mở Hồ sơ, bổ sung {fields} rồi xác nhận nhé.")
    if profile.scope_status != "eligible" or not profile.age:
        return EnergyReferenceReply(
            "Mình chưa có hồ sơ đã xác nhận của người trưởng thành mắc đái tháo đường típ 2 ổn định, "
            "không có bệnh kèm, không mang thai và không cần chế độ ăn đặc biệt.",
            "needs_clarification", "Bạn hãy kiểm tra và xác nhận tình trạng sức khỏe trong hồ sơ nếu phù hợp nhé.")
    energy = profile.weight_energy
    if not energy or not 1200 <= energy.target_kcal <= 3500:
        return EnergyReferenceReply(
            "Hồ sơ chưa có ước tính năng lượng phù hợp. Bạn hãy kiểm tra số đo, vận động, mục tiêu "
            "cân nặng và các xác nhận sức khỏe trong hồ sơ. Hãy hỏi bác sĩ hoặc chuyên gia dinh dưỡng nếu cần.", "needs_clarification")
    label = "hồ sơ minh họa" if mock else "hồ sơ đã lưu"
    gap = energy.target_kcal - energy.maintenance_kcal
    adjustment = (
        f"Mục tiêu đã {'cộng' if gap > 0 else 'trừ'} {abs(gap)} kcal/ngày so với mức duy trì. "
        "Hãy xem lại tiến trình sau 2–4 tuần. "
        if gap else "Mục tiêu hiện bằng mức duy trì. "
    )
    return EnergyReferenceReply(
        f"Theo {label}, mục tiêu tham khảo của bạn là {energy.target_kcal} kcal/ngày. "
        f"Harris–Benedict ước tính chuyển hóa cơ bản là {energy.bmr_kcal} kcal/ngày. "
        f"Mức duy trì sau khi tính vận động là {energy.maintenance_kcal} kcal/ngày. "
        f"{adjustment}Hãy trao đổi với chuyên gia dinh dưỡng trước khi áp dụng.",
        "answered")
