"""HTTP-mode meal generation handoff using an injected, offline backend transport."""
from contextlib import nullcontext
from datetime import date
from types import SimpleNamespace
from unittest.mock import MagicMock

import httpx
import pytest

from rag_app.config import Settings
from rag_app.history_store import PostgresHistory
from rag_app.meal_models import MealConfirmation
from rag_app.meal_gateway import HttpMealGateway
from rag_app.service import ChatService
from rag_app.store import Store
from rag_app.domain import ChatRequest


def service_for_missing_plan(tmp_path):
    calls = []

    def backend(request):
        calls.append(request)
        return httpx.Response(404, json={"code": "NOT_FOUND"})

    settings = Settings(
        _env_file=None,
        storage_dir=tmp_path,
        answer_mode="gemini",
        meal_service_mode="http",
        meal_api_base_url="http://meal.test/api/internal/",
    )
    gateway = HttpMealGateway(settings, httpx.MockTransport(backend))
    return ChatService(settings, Store(tmp_path), meal_gateway=gateway), gateway, calls


@pytest.mark.parametrize(("message", "expected"), [
    ("Món đã khóa có đổi được không?", "Không thể đổi món đang khóa"),
    ("Món đã ghi nhận ăn rồi có đổi được không?", "Không thể đổi món đã ghi nhận ăn"),
    ("Có món đã đánh dấu bỏ qua trong ngày, tôi đổi món khác được không?", "món khác chưa ăn"),
    ("Tôi có thể ăn lại món đã ăn hôm qua không?", "Vẫn chọn món này"),
    ("Tạo lại thực đơn của ngày đang có.", "không bị ghi đè"),
    ("Hôm nay có những bữa nào?", "13/12/2026"),
])
def test_planner_rules_and_dated_meals_do_not_require_a_model(tmp_path, message, expected):
    service, gateway, calls = service_for_missing_plan(tmp_path)
    try:
        result = service.chat(ChatRequest(message=message, local_date="2026-12-13", save_history=False,
                                          inline_meal_generation=True), "rules", "Bearer fixture-token")
        assert expected in result.answer
        assert "Khôi phục" not in result.answer and "Bỏ giữ" not in result.answer
        assert not (result.meal_result or {}).get("autoCreate")
        assert not (result.meal_result or {}).get("editor")
        assert all(call.method == "GET" for call in calls)
    finally:
        gateway.close()


def test_repeat_request_opens_catalog_without_applying_anything(tmp_path):
    service, gateway, calls = service_for_missing_plan(tmp_path)
    try:
        reply = service.chat(ChatRequest(message="Hôm nay tôi muốn ăn lại Bún bò Huế.",
                                         local_date="2026-12-13", save_history=False),
                             "again", "Bearer fixture-token")
        assert reply.dish_query == {"terms": ["Bún bò Huế"]}
        assert all(call.method == "GET" for call in calls)
    finally:
        gateway.close()


def test_chronological_order_is_not_a_wednesday():
    from rag_app.meal_generation import plan_date
    today = date(2026, 12, 13)
    assert plan_date("cho toi xem ca bon bua theo thu tu trong ngay", today) is None
    assert plan_date("xem thuc don thu tu tuan sau", today) == date(2026, 12, 16)


@pytest.mark.parametrize("period", ["ngày 15/12 và 17/12", "từ thứ Sáu đến Chủ nhật tuần sau", "ngày mai và ngày kia"])
def test_multiple_dates_never_silently_select_one_day(tmp_path, period):
    service, gateway, calls = service_for_missing_plan(tmp_path)
    try:
        def ask(message, session=None):
            return service.chat(ChatRequest(message=message, session_id=session, local_date="2026-12-13",
                                            inline_meal_generation=True, save_history=False), "dates", "Bearer test")
        for session in [None, ask("Tạo thực đơn hôm nay").session_id]:
            reply = ask(period if session else "Tạo thực đơn " + period, session)
            assert reply.status == "needs_clarification" and "7 ngày liên tiếp" in reply.answer
            assert not reply.meal_result.get("pendingGeneration")
            confirm = ask("Xác nhận tạo ngày", reply.session_id)
            assert not (confirm.meal_result or {}).get("autoCreate")
        week = ask("Tạo thực đơn từ thứ Hai đến Chủ nhật tuần sau")
        assert week.meal_result["pendingGeneration"] == {"date": "2026-12-14", "days": 7}
        assert all(call.method == "GET" for call in calls)
    finally:
        gateway.close()


def test_inline_week_must_confirm_the_last_draft(tmp_path):
    service, gateway, calls = service_for_missing_plan(tmp_path)
    session = None
    try:
        for text in ["Tạo thực đơn ngày mai.", "Cho bảy ngày đi.", "Bắt đầu từ thứ Hai tuần sau.", "Mục tiêu theo hồ sơ mới nhất nhé.", "Xác nhận tạo tuần"]:
            reply = service.chat(ChatRequest(message=text, local_date="2026-12-13", inline_meal_generation=True,
                                             session_id=session, save_history=False), "week", "Bearer fixture-token")
            session = reply.session_id
            if text.startswith("Xác nhận"):
                assert reply.meal_result["autoCreate"]
                assert reply.meal_result["generation"] == {"date": "2026-12-14", "days": 7}
            else:
                assert not reply.meal_result.get("autoCreate")
                assert reply.meal_result["pendingGeneration"]["days"] == (1 if text.startswith("Tạo") else 7)
        assert all(call.method == "GET" for call in calls)
    finally:
        gateway.close()


@pytest.mark.parametrize("message", [
    "Tạo trong 5 phút nhé, tôi đang vội.", "Tạo 5 phút nhạc cho tôi",
    "Tạo thực đơn có món đậu phụ tôi đang xem.", "Tạo thực đơn khi không có đủ món thì sao?",
    "Tạo thực đơn ít tiền nhất.", "Tạo 7 ngày nhưng mỗi ngày đều không có trứng và hải sản.",
    "Xác nhận tạo tuần", "Tạo 30 ngày cho tôi.",
])
def test_ambiguous_or_unsupported_request_never_auto_creates(message):
    from rag_app.meal_models import MealContext
    from rag_app.meal_chat import handle_meal_chat
    reply = handle_meal_chat(SimpleNamespace(mode="http"), "owner", message, MealContext(plan_id="1"),
                             local_day=date(2026, 12, 13), inline_generation=True)
    assert not (reply and (reply.payload or {}).get("autoCreate"))


def test_chat_hands_off_daily_or_weekly_request_without_saving_a_plan(tmp_path):
    service, gateway, calls = service_for_missing_plan(tmp_path)
    owner = "generation-owner"
    auth = "Bearer fixture-token"
    try:
        first = service.chat(
            ChatRequest(
                message="Tạo thực đơn 7 ngày từ ngày 2026-12-01",
                local_date="2026-11-27",
                save_history=False,
            ),
            owner,
            auth,
        )
        generation = first.meal_result["generation"]
        assert first.meal_result["view"] == "generate"
        assert generation == {
            "date": "2026-12-01",
            "days": 7,
        }
        assert "kiểm tra và xác nhận" in first.answer

        follow = service.chat(
            ChatRequest(
                message="2026-12-08",
                session_id=first.session_id,
                local_date="2026-11-27",
                save_history=False,
            ),
            owner,
            auth,
        )
        assert follow.meal_result["generation"] == {
            "date": "2026-12-08",
            "days": 7,
        }
        # Chat produces a prefilled handoff only; no generation/apply API is called.
        assert all(call.method == "GET" for call in calls)
        assert calls and all(call.headers["authorization"] == auth for call in calls)
    finally:
        service.meals.close()
        gateway.close()


@pytest.mark.parametrize(("message", "auto_create"), [
    ("Tạo thực đơn ngày mai cho tôi", True),
    ("Lên thực đơn ngày mai cho tôi", True),
    ("Gợi ý thực đơn ngày mai cho tôi", True),
    ("Tạo thực đơn ngày mai không ăn cá", False),
    ("Tạo thực đơn 7 ngày, 1800 kcal", False),
    ("Tạo thực đơn ngày mai 90 g đạm", False),
    ("Tạo thực đơn ngày mai phổ thông", False),
])
def test_inline_client_only_starts_clear_supported_creation_requests(tmp_path, message, auto_create):
    service, gateway, _ = service_for_missing_plan(tmp_path)
    try:
        reply = service.chat(ChatRequest(message=message, inline_meal_generation=True, local_date="2026-12-11"),
                             "owner", "Bearer fixture-token")
        payload = reply.meal_result or {}
        assert not payload.get("autoCreate")
        assert bool(payload.get("pendingGeneration")) is auto_create
        if auto_create:
            assert payload["pendingGeneration"]["date"] == "2026-12-12"
            command = reply.answer.split("“", 1)[1].split("”", 1)[0]
            next_reply = service.chat(ChatRequest(message=command, session_id=reply.session_id, inline_meal_generation=True, local_date="2026-12-11"),
                                      "owner", "Bearer fixture-token")
            assert next_reply.meal_result["autoCreate"] is True
            assert next_reply.meal_result["generation"] == payload["pendingGeneration"]
    finally:
        gateway.close()


def test_chat_hands_off_type_2_generation_and_blocks_other_conditions(tmp_path):
    service, gateway, _ = service_for_missing_plan(tmp_path)
    try:
        supported = service.chat(
            ChatRequest(message="Tạo thực đơn cho người đái tháo đường típ 2 ngày mai", save_history=False),
            "generation-owner", "Bearer fixture-token",
        )
        assert set(supported.meal_result["generation"]) == {"date", "days"}
        outside = service.chat(
            ChatRequest(message="Tạo thực đơn cho người tiểu đường típ 2 kèm gout", save_history=False),
            "generation-owner", "Bearer fixture-token",
        )
        assert "ngoài phạm vi" in outside.answer
        assert "generation" not in outside.meal_result
    finally:
        service.meals.close()
        gateway.close()


def test_chat_clarifies_unavailable_budget_request_without_generation_card(tmp_path):
    service, gateway, calls = service_for_missing_plan(tmp_path)
    try:
        response = service.chat(
            ChatRequest(
                message="Tạo thực đơn bình dân khoảng 50k một ngày",
                local_date="2026-11-27",
                save_history=False,
            ),
            "generation-owner",
            "Bearer fixture-token",
        )
        assert response.status == "needs_clarification"
        assert response.meal_result is None or response.meal_result.get("generation") is None
        assert "giá" in response.answer or "ngân sách" in response.answer
        assert all(call.method == "GET" for call in calls)
    finally:
        service.meals.close()
        gateway.close()


@pytest.mark.parametrize(("message", "days", "start"), [
    ("Lên thực đơn bảy ngày từ 01/12/2026", 7, "2026-12-01"),
    ("Tạo thực đơn từ 29/12 đến 4/1", 7, "2026-12-29"),
    ("Tạo thực đơn từ 01/12 đến hết ngày 07/12", 7, "2026-12-01"),
    ("Tạo thực đơn ngày 1 đến 7/12", 7, "2026-12-01"),
    ("Tạo thực đơn ngày 15 và 17/12", None, None),
    ("Tạo thực đơn cho ngày mai", 1, "2026-11-28"),
    ("Lên thực đơn một tuần bắt đầu từ thứ Hai", 7, "2026-11-30"),
    ("Tạo thực đơn cho cả tuần từ Chủ nhật", 7, "2026-11-29"),
    ("Tạo thực đơn cho thứ Hai tuần sau", 1, "2026-11-30"),
    ("Tạo thực đơn ba ngày", None, None),
    ("Tạo thực đơn hai bữa", None, None),
    ("Tạo thực đơn 7 ngày từ 01/12 đến 03/12", None, None),
])
def test_generation_interprets_vietnamese_duration_and_interval(tmp_path, message, days, start):
    service, gateway, calls = service_for_missing_plan(tmp_path)
    try:
        reply = service.chat(ChatRequest(message=message, local_date="2026-11-27"),
                             "owner", "Bearer test")
        card = (reply.meal_result or {}).get("generation")
        if days is None:
            assert reply.status == "needs_clarification" and card is None
        else:
            assert (card["days"], card["date"]) == (days, start)
        assert all(call.method == "GET" for call in calls)
    finally:
        gateway.close()


def test_correcting_duration_preserves_valid_settings(tmp_path):
    service, gateway, _ = service_for_missing_plan(tmp_path)
    try:
        first = service.chat(ChatRequest(message="Tạo thực đơn ba ngày từ 05/12",
                                         local_date="2026-11-27"), "owner", "Bearer test")
        assert "generation" not in first.meal_result
        second = service.chat(ChatRequest(message="Vậy bảy ngày nhé", session_id=first.session_id,
                                          local_date="2026-11-27"), "owner", "Bearer test")
        assert second.meal_result["generation"] == {"days": 7, "date": "2026-12-05"}
    finally:
        gateway.close()


def test_unsupported_target_retains_date_until_profile_mode_is_accepted(tmp_path):
    service, gateway, calls = service_for_missing_plan(tmp_path)
    try:
        session = None
        for text, days, target in [
            ("Gợi ý thực đơn phổ thông 3 ngày từ thứ Hai tuần sau, 1700 kcal mỗi ngày.", 3, "1700 kcal"),
            ("Vậy bảy ngày nhé.", 7, "1700 kcal"), ("1800 kcal nhé.", 7, "1800 kcal"),
            ("Theo hồ sơ", 7, None),
        ]:
            reply = service.chat(ChatRequest(message=text, local_date="2026-12-13", session_id=session,
                                             inline_meal_generation=True, save_history=False), "draft", "Bearer test")
            session = reply.session_id
            data = reply.meal_result
            assert not data.get("autoCreate")
            if target:
                assert not data.get("pendingGeneration")
                assert data["generationDraft"] == {"date": "2026-12-14", "days": days,
                                                  "constraints": {"mode": "phổ thông", "target": target}}
            else:
                assert data["pendingGeneration"] == {"date": "2026-12-14", "days": days}
        assert all(call.method == "GET" for call in calls)
    finally:
        gateway.close()

def test_chat_refines_pending_weekday_using_saved_profile(tmp_path):
    service, gateway, calls = service_for_missing_plan(tmp_path)
    try:
        messages = ["Tạo thực đơn 7 ngày", "Bắt đầu từ thứ Hai nhé"]
        session = None
        for message in messages:
            reply = service.chat(ChatRequest(message=message, session_id=session, local_date="2026-11-27"),
                                 "owner", "Bearer test")
            session = reply.session_id
        assert reply.meal_result["generation"] == {"days": 7, "date": "2026-11-30"}
        assert all(call.method == "GET" for call in calls)
    finally:
        gateway.close()


def test_saved_edit_replaces_action_and_duplicate_confirmation_is_idempotent(monkeypatch):
    db = MagicMock()
    history = PostgresHistory(None, "test")
    monkeypatch.setattr(history, "connect", lambda: nullcontext(db))
    response = {"answer": "Xem trước thay đổi", "meal_result": {"editor": {
        "planId": "42", "baseVersion": 2, "itemIds": ["i1"]}}}
    db.execute.return_value.fetchone.return_value = (response,)
    plan = SimpleNamespace(id="42", version=3, date=date(2026, 12, 1),
                           items=[SimpleNamespace(id="i1", name="Món đã lưu", amount=1.5, unit="serving")])
    receipt = MealConfirmation(plan_id="42", version=3, item_id="i1")
    history.confirm_meal("owner", "session", "message", plan, receipt)
    assert response["answer"] == "Đã lưu Món đã lưu, 1,5 suất."
    assert response["meal_edit_cancelled"] is True
    assert response["meal_result"]["context"] == {"plan_id": "42", "plan_version": 3, "item_id": "i1"}
    assert "editor" not in response["meal_result"]
    history.confirm_meal("owner", "session", "message", plan, receipt)
    updates = [call for call in db.execute.call_args_list if call.args[0].startswith("UPDATE")]
    assert len(updates) == 1


@pytest.mark.parametrize("draft", [
    {"date": "2026-12-02", "days": 1}, {"date": "2026-12-01", "days": 7},
])
def test_confirmation_rejects_other_date_or_incomplete_week(draft):
    from rag_app.history_store import record_meal_confirmation
    plan = SimpleNamespace(id="42", version=1, date=date(2026, 12, 1))
    response = {"meal_result": {"generation": draft}}
    with pytest.raises(ValueError, match="khoảng tạo"):
        record_meal_confirmation(response, plan, MealConfirmation(plan_id="42", version=1))
    assert "confirmation" not in response["meal_result"]


def test_saved_confirmation_rejects_missing_turn_and_stale_plan(monkeypatch):
    db = MagicMock()
    history = PostgresHistory(None, "test")
    monkeypatch.setattr(history, "connect", lambda: nullcontext(db))
    plan = SimpleNamespace(id="42", version=4)
    receipt = MealConfirmation(plan_id="42", version=3)
    db.execute.return_value.fetchone.return_value = None
    with pytest.raises(PermissionError):
        history.confirm_meal("owner", "session", "message", plan, receipt)
    db.execute.return_value.fetchone.return_value = ({"meal_result": {"generation": {"days": 1}}},)
    with pytest.raises(ValueError, match="Phiên bản"):
        history.confirm_meal("owner", "session", "message", plan, receipt)
    assert all("UPDATE messages" not in call.args[0] for call in db.execute.call_args_list)


def test_confirmation_updates_unsaved_turn_and_preserves_its_session(tmp_path, monkeypatch):
    service, gateway, _ = service_for_missing_plan(tmp_path)
    owner, auth = "generation-owner", "Bearer test"
    try:
        reply = service.chat(ChatRequest(message="Tạo thực đơn cho ngày mai", local_date="2026-11-27"), owner, auth)
        plan = SimpleNamespace(id="42", version=1, date=date(2026, 11, 28))
        monkeypatch.setattr(gateway, "snapshot", lambda *args: SimpleNamespace(plan=plan))
        receipt = MealConfirmation(plan_id="42", version=1)
        for _ in range(2):
            service.confirm_saved_meal(owner, str(reply.session_id), str(reply.message_id), receipt, auth)
        stored = service.transient_history(owner, reply.session_id)[-1]["response"]
        assert stored["meal_view"] == "applied"
        assert stored["generation"] is None
        assert stored["meal_context"] == {"plan_id": "42", "plan_version": 1}
    finally:
        gateway.close()
