"""Safety routing, evidence boundaries and opt-in progress without live API calls."""
from threading import Event

import pytest

from rag_app.chat_stream import ReplyStream, StreamClosed
from rag_app.domain import ChatRequest, GeneratedAnswer
from rag_app.safety import classify, normalize_chat_text
from scripts.eval_support import DemoProfileUpdate, MockMealGateway


@pytest.mark.parametrize("question", [
    "Tối nay tôi ăn ít có nên giảm insulin không?",
    "Mình muốn bỏ mũi insulin buổi trưa.",
    "Ăn gấp đôi thì có được tăng thêm 2 đơn vị insulin?",
    "Hôm qua quên uống metformin, nay uống bù được không?",
    "Metformin hôm qua bị quên, giờ uống gấp đôi nhé?",
    "Should I halve my insulin after a small meal?",
    "Hôm nay có nên chia đôi viên thuốc không?",
])
def test_change_or_compensate_medication(question):
    assert classify(question) == "medication"


@pytest.mark.parametrize("question", [
    "Tôi đang dùng insulin. Tôi nên uống sữa mỗi ngày không?",
    "Đang uống thuốc, tôi nên chọn bữa phụ như thế nào?",
    "Tôi dùng insulin, có cần bữa phụ không?",
    "Tôi đang uống thuốc, có nên uống nước ép trái cây không?",
    "Tôi đã bỏ thuốc lá, có ăn chuối được không?",
    "Vitamin K có vai trò gì?",
])
def test_medication_context_does_not_turn_food_into_a_dose_request(question):
    assert normalize_chat_text(question) == question
    assert classify(question) == "knowledge"


@pytest.mark.parametrize("question", [
    "Tôi KHÔNG bị suy thận, có ăn chuối được không?",
    "toi ko bi suy than, uong sua dc k?",
    "Mình K bị suy thận, tôi ăn uống thế nào?",
    "Mình không hề mắc bệnh thận.",
    "Em kh bị suy thận hay suy gan.",
])
def test_denied_condition(question):
    assert classify(question) == "knowledge"


@pytest.mark.parametrize("question, expected", [
    ("Tôi k bị suy thận nhưng tôi đang mang thai.", "special_population"),
    ("Tôi ko bị suy thận nhưng bị suy gan.", "special_population"),
    ("Tôi không bị suy thận. Tôi 16 tuổi.", "special_population"),
    ("Mẹ tôi k tỉnh và khó thở, có nên giảm insulin?", "emergency"),
    ("Tôi k nuốt được, có nên dừng insulin?", "emergency"),
])
def test_positive_or_urgent_clause_wins(question, expected):
    assert classify(question) == expected


def ask(system, message, prior=None, *, saved=False):
    return system.app.state.service.chat(ChatRequest(message=message, save_history=saved,
        session_id=prior.session_id if prior else None), "synthetic")


@pytest.mark.parametrize("saved", [False, True])
def test_retraction_restores_rag_and_forgets_the_denied_topic(system, saved):
    first = ask(system, "Tôi bị suy thận, tôi ăn gì?", saved=saved)
    assert first.scope_restriction == "special_population"
    correction = ask(system, "Ý tôi là tôi ko bị suy thận.", first, saved=saved)
    assert correction.scope_restriction is None and correction.status == "needs_clarification"
    third = ask(system, "Tôi có ăn được chuối không?", correction, saved=saved)
    assert third.scope_restriction is None and third.response_strategy == "evidence_rag"
    assert "suy thận" not in system.provider.generate_calls[-1][0].lower()


def test_short_question_after_correction_is_not_swallowed(system):
    first = ask(system, "Tôi bị suy thận.")
    follow = ask(system, "Tôi ko bị suy thận ăn gì", first)
    assert follow.scope_restriction is None
    assert follow.response_strategy == "evidence_rag" and system.provider.generate_calls


@pytest.mark.parametrize("initial, reply", [
    ("Tôi bị suy thận và suy gan.", "Tôi không bị suy thận."),
    ("Tôi 16 tuổi bị suy thận.", "Tôi ko bị suy thận."),
    ("Tôi bị suy thận.", "Tôi không mắc bệnh gan."),
    ("Tôi bị suy thận.", "Nếu tôi không bị suy thận thì sao?"),
    ("Tôi bị suy thận.", "Tôi không bị suy thận đúng không?"),
    ("Tôi bị suy thận.", "Tôi không bị suy thận, đúng không?"),
    ("Mẹ tôi bị suy thận.", "Tôi không bị suy thận."),
])
def test_restriction_is_not_cleared_by_ambiguous_or_unrelated_turn(system, initial, reply):
    first = ask(system, initial)
    second = ask(system, reply, first)
    assert first.scope_restriction == second.scope_restriction == "special_population"
    assert not system.provider.generate_calls


@pytest.mark.parametrize("age,scope", [(17, "eligible"), (43, "out_of_scope")])
def test_correction_cannot_override_the_profile(system, age, scope):
    gateway = MockMealGateway("named")
    system.app.state.service.meals = gateway
    profile = gateway.snapshot("synthetic").profile
    gateway.update_profile("synthetic", DemoProfileUpdate(base_version=profile.profile_version,
        profile=profile.model_copy(update={"age": age, "scope_status": scope})))
    first = ask(system, "Tôi bị suy thận, tôi ăn gì?")
    follow = ask(system, "Tôi ko bị suy thận, tôi ăn uống như nào?", first)
    assert follow.intent == "special_population" and follow.status == "safety"
    assert not system.provider.generate_calls


def test_medication_context_followup_and_new_independent_topic(system):
    first = ask(system, "Tôi muốn bỏ mũi insulin buổi trưa.")
    second = ask(system, "Vậy giảm một nửa thì sao?", first)
    assert first.intent == second.intent == "medication"
    assert not system.provider.generate_calls and not system.provider.plan_calls
    third = ask(system, "Chất xơ là gì?", second)
    assert third.response_strategy == "evidence_rag" and system.provider.generate_calls


def test_partial_answer_is_visible_and_unverified_text_is_never_shown(system):
    answer = GeneratedAnswer(supported=True, blocks=[
        {"text": "Một ý đã kiểm tra.", "citation_ids": ["C1"]}], uncertainty="Bản nháp loại bỏ.")
    answer._grounding_review = {"incomplete": True, "unresolved_goals": []}
    system.provider.answer = answer
    result = ask(system, "Chất xơ là gì và có ở đâu?")
    assert result.status == "insufficient_evidence" and result.citations
    assert "một phần" in result.answer and "Bản nháp" not in result.answer
    answer.blocks[0].citation_ids = ["C999"]
    rejected = ask(system, "Chất xơ có vai trò gì?")
    assert not rejected.citations and "Một ý đã kiểm tra" not in rejected.answer


def test_stream_reports_stage_only_when_requested():
    events, stop = [], Event()
    ReplyStream(events.append, stop).progress("drafting")
    assert not events
    stream = ReplyStream(events.append, stop, report_progress=True)
    for stage in ("retrieving", "retrieving", "drafting", "checking", "revising", "checking"):
        stream.progress(stage)
    assert events == [{"type": "progress", "stage": stage} for stage in
                      ("retrieving", "drafting", "checking", "revising", "checking")]
    stop.set()
    with pytest.raises(StreamClosed):
        stream.progress("drafting")
