import json
from uuid import uuid4

from fastapi.testclient import TestClient


QUESTION = "Người tiểu đường nên ăn trái cây thế nào?"


def saved_turn(system):
    result = system.client.post("/api/chat", json={"message": QUESTION, "save_history": True})
    assert result.status_code == 200
    turn = result.json()
    return turn["session_id"], turn["message_id"]


def test_feedback_updates_one_saved_turn_without_calling_the_model(system):
    sid, mid = saved_turn(system)
    history = f"/api/sessions/{sid}"
    url = f"{history}/messages/{mid}/feedback"
    original = system.client.get(history).json()[0]["response"]
    counts = len(system.provider.generate_calls), len(system.provider.embed_calls)
    for rating, reason in [("helpful", None), ("not_helpful", "off_topic"),
                           ("not_helpful", "slow"), (None, None)]:
        assert system.client.put(url, json={"rating": rating, "reason": reason}).status_code == 204
        [row] = system.client.get(history).json()
        assert row["rating"] == rating and row["rating_reason"] == reason
        assert row["response"] == original
    assert counts == (len(system.provider.generate_calls), len(system.provider.embed_calls))


def test_feedback_summary_counts_current_votes_only(system):
    from scripts.chat_feedback_summary import summarize_feedback

    def rate(sid, mid, rating, reason=None):
        url = f"/api/sessions/{sid}/messages/{mid}/feedback"
        assert system.client.put(url, json={"rating": rating, "reason": reason}).status_code == 204

    first, second = saved_turn(system), saved_turn(system)
    rate(*first, "not_helpful", "off_topic")
    rate(*first, "not_helpful", "slow")
    rate(*second, "helpful")
    assert summarize_feedback(system.store.history_db) == {
        "days": 30, "total": 2, "helpful": 1, "not_helpful": 1, "reasons": {"slow": 1}}
    rate(*first, None)
    assert summarize_feedback(system.store.history_db)["reasons"] == {}


def test_feedback_validation_and_ownership(system):
    sid, mid = saved_turn(system)
    other_sid, _ = saved_turn(system)
    url = f"/api/sessions/{sid}/messages/{mid}/feedback"
    for body in [{}, {"rating": "bad"}, {"rating": "not_helpful"},
                 {"rating": "helpful", "reason": "slow"}, {"rating": None, "reason": "slow"},
                 {"rating": "not_helpful", "reason": "unknown"}, {"rating": "helpful", "owner": "x"}]:
        assert system.client.put(url, json=body).status_code == 422
    vote = {"rating": "helpful"}
    assert system.client.put(url.replace(sid, other_sid), json=vote).status_code == 404
    assert system.client.put(url.replace(mid, str(uuid4())), json=vote).status_code == 404
    with TestClient(system.app) as other:
        assert other.put(url, json=vote).status_code == 404
    assert system.client.get(f"/api/sessions/{sid}").json()[0]["rating"] is None


def test_regenerating_keeps_the_old_rating_and_reuses_only_the_original_context(system, monkeypatch):
    sid, mid = saved_turn(system)
    history = f"/api/sessions/{sid}"
    assert system.client.put(f"{history}/messages/{mid}/feedback",
                             json={"rating": "not_helpful", "reason": "incomplete"}).status_code == 204
    owner = "dev:" + system.client.cookies["datn_owner"]
    assert "rating" not in system.store.history(owner, sid)[0]
    def unexpected_meal_action(*args, **kwargs):
        raise AssertionError("Regeneration must not dispatch meal actions")

    monkeypatch.setattr("rag_app.service.handle_meal_chat", unexpected_meal_action)
    source = mid
    for n in (2, 3):
        reply = system.client.post("/api/chat", json={
            "message": QUESTION, "session_id": sid, "regenerate_of": source, "save_history": True,
        })
        assert reply.status_code == 200
        result = reply.json()
        assert result["response_strategy"] == "evidence_rag" and result["citations"]
        assert result["message_id"] != source
        assert len(system.provider.generate_calls) == n
        assert system.provider.generate_calls[-1][2] == []
        source = result["message_id"]
    original, second, third = system.client.get(history).json()
    assert original["rating_reason"] == "incomplete"
    assert second["rating"] is third["rating"] is None
    assert second["response"]["regenerate_of"] == third["response"]["regenerate_of"] == mid


def test_stream_retry_of_followup_keeps_current_history_and_respects_later_safety(system):
    sid, _ = saved_turn(system)
    followup = {"session_id": sid, "save_history": True, "message": "Còn nước ép thì sao?"}
    source = system.client.post("/api/chat", json=followup).json()
    later = system.client.post("/api/chat", json={**followup, "message": "Xin chào"}).json()
    retry = {**followup, "regenerate_of": source["message_id"]}
    stream = system.client.post("/api/chat/stream", json=retry)
    result = [json.loads(line) for line in stream.iter_lines()][-1]
    assert result["type"] == "result" and result["response"]["history_saved"]
    assert [turn["question"] for turn in system.provider.generate_calls[-1][2]] == [QUESTION]
    owner = "dev:" + system.client.cookies["datn_owner"]
    recent = system.app.state.service.transient_history(owner, sid)
    assert recent[-2]["id"] == later["message_id"]
    safety = system.client.post("/api/chat", json={**followup, "message": "Tôi cần tiêm bao nhiêu đơn vị insulin?"})
    assert safety.json()["status"] == "safety"
    assert system.client.post("/api/chat", json=retry).status_code == 400


def test_regeneration_rejects_wrong_question_session_and_meal_actions(system):
    sid, mid = saved_turn(system)
    data = {"message": QUESTION, "session_id": sid, "regenerate_of": mid, "save_history": True}
    for override in [{"session_id": None}, {"meal_action": "swap"}, {"inline_meal_generation": True}]:
        assert system.client.post("/api/chat", json={**data, **override}).status_code == 422
    assert system.client.post("/api/chat", json={**data, "message": "Xác nhận đổi món"}).status_code == 400
    other_sid, _ = saved_turn(system)
    assert system.client.post("/api/chat", json={**data, "session_id": other_sid}).status_code == 404
    with TestClient(system.app) as other:
        assert other.post("/api/chat", json=data).status_code == 404
    owner = "dev:" + system.client.cookies["datn_owner"]
    for response in [{"intent": "menu_request"}, {"intent": "knowledge", "meal_result": {"autoCreate": True}},
                     {"intent": "food_lookup", "dish_query": {"terms": ["cá"]}},
                     {"intent": "knowledge", "response_strategy": "safety"}]:
        message = str(uuid4())
        system.store.save_message(owner, sid, message, QUESTION, response)
        assert system.client.post("/api/chat", json={**data, "regenerate_of": message}).status_code == 400
