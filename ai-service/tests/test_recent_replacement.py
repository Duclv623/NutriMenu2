import pytest

from rag_app.meal_chat import LABELS, handle_meal_chat, meal_action
from scripts.eval_support import MockMealGateway
from rag_app.meal_help import planner_help
from rag_app.meal_models import ApplySwap, MealContext, SwapRequest
from rag_app.retrieval import fold


@pytest.mark.parametrize(
    "question",
    [
        "Bữa trưa vừa đổi sang món nào?",
        "Bữa trưa vừa được thay bằng món gì?",
        "Bữa tối vừa đổi sang món nào vậy?",
        "Món vừa đổi ở bữa trưa là món nào?",
        "Món mới đổi ở bữa trưa tên là gì?",
    ],
)
def test_recent_replacement_routing_positive(question):
    context = MealContext(plan_id="p1", plan_version=2)
    assert meal_action(question, context) == "recent_replacement"
    assert planner_help(fold(question)) is None


@pytest.mark.parametrize(
    ("question", "expected"),
    [
        ("Đổi món ở bữa trưa sang món khác cho tôi", "swap"),
        ("Bữa trưa có những món gì?", "show"),
    ],
)
def test_recent_replacement_routing_negative(question, expected):
    context = MealContext(plan_id="p1", plan_version=2)
    assert meal_action(question, context) == expected


def test_recent_replacement_handler_reads_changed_meal_from_previous_version():
    meals = MockMealGateway()
    before = meals.snapshot("a")
    plan = before.plan
    history = [
        {
            "id": "t1",
            "question": "Bữa sáng có những món gì?",
            "response": {
                "meal_context": {"plan_id": plan.id, "plan_version": plan.version},
                "meal_item_recipes": [(item.meal_type, item.recipe_id) for item in plan.items],
            },
        }
    ]
    proposal = meals.preview(
        "a",
        SwapRequest(
            plan_id=plan.id,
            base_version=plan.version,
            item_id="breakfast-1",
            instruction="Đổi món sáng",
        ),
    )
    after = meals.apply(
        "a",
        ApplySwap(plan_id=plan.id, proposal_id=proposal.id, base_version=plan.version),
    )
    old_recipes = {(item.meal_type, item.recipe_id) for item in plan.items}
    new_items = [item for item in after.plan.items if (item.meal_type, item.recipe_id) not in old_recipes]
    assert len(new_items) == 1
    changed = new_items[0]

    reply = handle_meal_chat(
        meals,
        "a",
        f"{LABELS[changed.meal_type]} vừa đổi sang món nào?",
        MealContext(plan_id=after.plan.id, plan_version=after.plan.version),
        history=history,
    )
    assert reply.answer.startswith("Món mới trong")
    assert changed.name in reply.answer
