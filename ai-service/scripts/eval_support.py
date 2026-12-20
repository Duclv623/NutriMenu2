"""Deterministic meal fixtures shared by tests and offline thesis evaluation."""

import json
import threading
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Annotated
from uuid import uuid4

from pydantic import Field

from rag_app.food_data import FoodItem, FoodPlan, get_catalog
from rag_app.meal_gateway import (
    DisabledMealGateway, MealServiceError, check_plan, require_editable, validate_proposal,
)
from rag_app.meal_models import (
    MealModel, MealPlan, MealSnapshot, Nutrients, NutritionProfile, PlanItem,
    SwapProposal, SwapRequest, sum_nutrients,
)
from rag_app.meal_requests import decimal, parse_meal_change

FIXTURES = Path(__file__).resolve().parent / "fixtures"


class DemoProfileUpdate(MealModel):
    base_version: Annotated[int, Field(ge=1)]
    profile: NutritionProfile


def named_demo_fixture():
    fixture = json.loads((FIXTURES / 'meal_named_demo.json').read_text(encoding='utf-8'))
    catalog = get_catalog()
    items = []
    fields = {'energy_kcal': ('energy', 'kcal'), 'carbohydrate_g': ('carbohydrate', 'g'),
              'protein_g': ('protein', 'g'), 'fat_g': ('fat', 'g'),
              'fiber_g': ('fiber', 'g'), 'sodium_mg': ('sodium', 'mg')}
    for row in fixture['items']:
        result = catalog.execute(FoodPlan(operation='lookup', items=[
            FoodItem(name=row['foodId'], amount=row['amount'], unit='g')]))
        if result['unresolved'] or len(result['items']) != 1:
            raise ValueError('Named demo requires an exact, available food record')
        record = result['items'][0]
        if (record['id'] != row['foodId'] or record.get('review_status') != 'verified'
                or not record['calculation_available']):
            raise ValueError('Named demo food basis is not verified')
        nutrients = {}
        for field, (key, unit) in fields.items():
            values = [n['amount_value'] for n in record['nutrients']
                      if n['key'] == key and n['unit'].lower() == unit]
            nutrients[field] = values[0] if len(values) == 1 else None
        refs = [record['source']['title'] + ': ' + record['id'], record['source']['url'],
                record['basis_note']]
        if record.get('limitations'):
            refs.append(record['limitations'])
        items.append(PlanItem(
            id=row['id'], recipe_id=record['id'], recipe_version='catalog-snapshot-v1',
            name=record['name'], meal_type=row['mealType'], portion_id='DEMO_GRAMS',
            amount=row['amount'], unit='g', state=row.get('state', 'cooked'),
            nutrition_basis='as_consumed', nutrients=nutrients,
            # Food tables do not establish a complete ingredient/allergen list.
            ingredients=[{'id': record['id'], 'name': record['name']}],
            ingredients_complete=False, source_refs=refs))
    energy = sum_nutrients(items).energy_kcal
    if energy is None:
        raise ValueError('Named demo requires complete energy data')
    return {**fixture, 'items': [item.model_dump(mode='json') for item in items],
            'alternatives': [],
            'target': {'version': 'demo-total-only', 'sourceRefs': ['Tổng mẫu, không phải nhu cầu cá nhân'],
                       'bounds': {'energy_kcal': {'minimum': energy, 'maximum': energy}}}}


class MockMealGateway(DisabledMealGateway):
    """Per-owner volatile fixtures. This does NOT run CP-SAT or model cooking."""
    mode = "mock"

    def __init__(self, dataset="mathematical"):
        self.named_demo = dataset == "named"
        if self.named_demo:
            self.fixture = named_demo_fixture()
        else:
            self.fixture = json.loads((FIXTURES / "meal_demo.json").read_text(encoding="utf-8"))
        self.states = {}
        self.proposals = {}
        self.lock = threading.RLock()

    def status(self):
        return {"mode": self.mode, "configured": True, "connected": False}

    def _prune(self):
        now = time.time()
        self.states = {key: value for key, value in self.states.items() if now - value[0] < 1800}
        self.proposals = {key: value for key, value in self.proposals.items() if value[1].expires_at > now}

    def snapshot(self, owner, authorization=None, plan_id=None):
        with self.lock:
            self._prune()
            if owner not in self.states:
                if plan_id:
                    raise MealServiceError("NOT_FOUND")
                if len(self.states) >= 200:
                    del self.states[min(self.states, key=lambda key: self.states[key][0])]
                profile = NutritionProfile.model_validate(self.fixture["profile"])
                items = [PlanItem.model_validate(row) for row in self.fixture["items"]]
                plan = MealPlan(
                    id=str(uuid4()), version=1, profile_version=profile.profile_version,
                    catalog_version="named-demo-v1" if self.named_demo else "fictional-v1", date=datetime.now(timezone(timedelta(hours=7))).date(),
                    solver_status="NOT_RUN", validation_passed=not self.named_demo,
                    checked_constraints=["Cộng số dinh dưỡng của các phần ăn mẫu; chưa kiểm tra phù hợp cá nhân" if self.named_demo else "Kiểm số học dữ liệu mẫu; không chạy CP-SAT"],
                    limitations=[self.fixture["notice"]] if self.named_demo else [self.fixture["notice"], "Chưa có dữ liệu xơ, natri và cơ sở sống/chín thực tế."],
                    target=self.fixture["target"], items=items, totals=sum_nutrients(items),
                )
                self.states[owner] = (time.time(), MealSnapshot(data_mode="mock", profile=profile, plan=plan))
            value = self.states[owner][1]
            if plan_id and value.plan.id != plan_id:
                raise MealServiceError("NOT_FOUND")
            return value.model_copy(deep=True)

    def update_profile(self, owner, body):
        with self.lock:
            snapshot = self.snapshot(owner)
            if body.base_version != snapshot.profile.profile_version:
                raise MealServiceError("STALE_PLAN")
            values = body.profile.model_dump(by_alias=False)
            # Client cannot assert backend eligibility or resolve arbitrary real allergies.
            values.update(profile_version=snapshot.profile.profile_version + 1,
                          scope_status="out_of_scope" if body.profile.age is not None and body.profile.age < 18 else body.profile.scope_status if body.profile.age else "unknown",
                          restrictions_resolved=body.profile.allergies == [] and body.profile.restricted_ingredients == [],
                          excluded_ingredient_ids=[])
            profile = NutritionProfile.model_validate(values)
            value = snapshot.model_copy(update={"profile": profile})
            if self.named_demo:
                # This fixed illustrative menu is not recalculated or prescribed for the profile.
                value = value.model_copy(update={"plan": snapshot.plan.model_copy(update={
                    "profile_version": profile.profile_version, "version": snapshot.plan.version + 1})})
            self.states[owner] = (time.time(), value)
            self.proposals = {key: row for key, row in self.proposals.items() if row[0] != owner}
            return value.model_copy(deep=True)

    def refresh_demo_plan(self, owner):
        with self.lock:
            snapshot = self.snapshot(owner)
            profile = snapshot.profile
            if profile.scope_status != "eligible":
                raise MealServiceError("OUT_OF_SCOPE")
            if not profile.restrictions_resolved:
                raise MealServiceError("PROFILE_INCOMPLETE")
            if check_plan(snapshot.plan, profile, mock=True):
                raise MealServiceError("DATA_INCOMPLETE")
            plan = snapshot.plan.model_copy(update={"profile_version": profile.profile_version, "version": snapshot.plan.version + 1})
            value = snapshot.model_copy(update={"plan": plan})
            self.states[owner] = (time.time(), value)
            return value.model_copy(deep=True)

    def preview(self, owner, request, authorization=None):
        with self.lock:
            snapshot = self.snapshot(owner, plan_id=request.plan_id)
            require_editable(snapshot)
            if request.base_version != snapshot.plan.version:
                raise MealServiceError("STALE_PLAN")
            original = next((item for item in snapshot.plan.items if item.id == request.item_id), None)
            if original is None:
                raise MealServiceError("NOT_FOUND")
            change = parse_meal_change(request.instruction)
            alternatives = [PlanItem.model_validate(row) for row in self.fixture["alternatives"]]
            amount = change.requested_amount(original)
            current_amount = decimal(original.amount)
            requested_amounts = [amount] if amount is not None else []
            if not requested_amounts and change.amount is None and change.amount_direction:
                # Try small changes to the fictional serving when the user asked
                # for a direction without specifying a quantity.
                requested_amounts = [current_amount * (1 + decimal(percent * change.amount_direction) / 100) for percent in (2, 1)]
            portion_options = []
            for amount in requested_amounts if change.keep_recipe and not self.named_demo else []:
                if not 0 < amount != current_amount:
                    continue
                # The mathematical fixture defines an additive, fictional portion.
                # Scaling it does not assert a real-food portion conversion.
                ratio = amount / current_amount
                nutrients = Nutrients(**{
                    key: None if value is None else float(decimal(value) * ratio)
                    for key, value in original.nutrients.model_dump(by_alias=False).items()
                })
                portion_options.append(original.model_copy(update={"amount": float(amount), "nutrients": nutrients}))
            for replacement in portion_options + alternatives:
                if replacement.meal_type != original.meal_type:
                    continue
                replacement = replacement.model_copy(update={"id": original.id})
                if replacement == original:
                    continue
                items = [replacement if item.id == original.id else item for item in snapshot.plan.items]
                values = snapshot.plan.model_dump(by_alias=False)
                values.update(version=snapshot.plan.version + 1, items=items, totals=sum_nutrients(items))
                plan = MealPlan.model_validate(values)
                if not change.matches(original, replacement, snapshot.plan, plan) or check_plan(plan, snapshot.profile, mock=True):
                    continue
                proposal = SwapProposal(
                    id=uuid4(), plan_id=plan.id, base_version=request.base_version,
                    profile_version=snapshot.profile.profile_version, changed_item_id=original.id,
                    expires_at=time.time() + 300, data_mode="mock", plan=plan,
                )
                validate_proposal(snapshot, request, proposal)
                if len(self.proposals) >= 500:
                    del self.proposals[min(self.proposals, key=lambda key: self.proposals[key][1].expires_at)]
                self.proposals[str(proposal.id)] = (owner, proposal.model_copy(deep=True))
                return proposal
            raise MealServiceError("NO_FEASIBLE_PLAN")

    def apply(self, owner, request, authorization=None):
        with self.lock:
            entry = self.proposals.get(str(request.proposal_id))
            if entry is None or entry[0] != owner:
                raise MealServiceError("NOT_FOUND")
            proposal = entry[1]
            if proposal.expires_at <= time.time():
                raise MealServiceError("PROPOSAL_EXPIRED")
            if request.plan_id != proposal.plan_id or request.base_version != proposal.base_version:
                raise MealServiceError("STALE_PLAN")
            snapshot = self.snapshot(owner, plan_id=request.plan_id)
            validate_proposal(snapshot, SwapRequest(
                plan_id=request.plan_id, base_version=request.base_version,
                item_id=proposal.changed_item_id, instruction="Apply previously reviewed proposal"), proposal)
            value = snapshot.model_copy(update={"plan": proposal.plan.model_copy(deep=True)})
            self.states[owner] = (time.time(), value)
            del self.proposals[str(request.proposal_id)]
            return value.model_copy(deep=True)
