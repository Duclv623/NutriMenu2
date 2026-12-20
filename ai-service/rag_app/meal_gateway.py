"""HTTP integration with the meal optimizer and explicit unavailable-service responses."""

import time
from decimal import Decimal

import httpx
from pydantic import ValidationError

from rag_app.config import Settings
from rag_app.meal_models import (
    MealSnapshot,
    NutritionProfile,
    SwapProposal,
)
from rag_app.meal_requests import parse_meal_change

ERRORS = {
    "INTEGRATION_REQUIRED": (503, "Dịch vụ hồ sơ/thực đơn chưa được kết nối."),
    "AUTH_REQUIRED": (401, "Cần đăng nhập qua backend nhóm để đọc hồ sơ/thực đơn thật."),
    "NOT_FOUND": (404, "Không tìm thấy thực đơn hoặc đề xuất thuộc tài khoản này."),
    "STALE_PLAN": (409, "Thực đơn hoặc hồ sơ đã thay đổi. Hãy tải lại và đề xuất đổi món mới."),
    "PROFILE_INCOMPLETE": (422, "Cần xác nhận phạm vi hỗ trợ, dị ứng và danh sách loại trừ trước khi đổi món."),
    "OUT_OF_SCOPE": (422, "Hồ sơ nằm ngoài phạm vi sinh/đổi thực đơn của hệ thống."),
    "DATA_INCOMPLETE": (422, "Chưa đủ dữ liệu hoặc kết quả kiểm tra để chấp nhận phương án này."),
    "NO_FEASIBLE_PLAN": (422, "Chưa có phương án đổi món đáp ứng các điều kiện hiện tại. Thực đơn cũ được giữ nguyên."),
    "REQUEST_MISMATCH": (422, "Phương án chưa đáp ứng đúng yêu cầu đổi món."),
    "SOLVER_UNRESOLVED": (503, "Bộ giải chưa xác định được phương án; chưa thể kết luận không có nghiệm."),
    "MODEL_INVALID": (503, "Dịch vụ tối ưu báo mô hình chưa hợp lệ."),
    "PROPOSAL_EXPIRED": (409, "Đề xuất đã hết hạn hoặc đã áp dụng. Hãy tạo đề xuất mới."),
    "PROPOSAL_CANCELLED": (409, "Phương án này đã dừng trong cuộc trò chuyện. Hãy cập nhật hồ sơ nếu cần rồi tạo phương án mới."),
    "SERVICE_UNAVAILABLE": (503, "Dịch vụ thực đơn chưa phản hồi hợp lệ. Không thay bằng dữ liệu mẫu."),
}


class MealServiceError(Exception):
    def __init__(self, code):
        self.code = code if isinstance(code, str) and code in ERRORS else "SERVICE_UNAVAILABLE"
        self.status_code, self.message = ERRORS[self.code]
        super().__init__(self.message)


def require_editable(snapshot):
    profile, plan = snapshot.profile, snapshot.plan
    if profile.scope_status == "out_of_scope" or profile.age is not None and profile.age < 18:
        raise MealServiceError("OUT_OF_SCOPE")
    if profile.scope_status != "eligible" or profile.allergies is None or profile.restricted_ingredients is None or not profile.restrictions_resolved:
        raise MealServiceError("PROFILE_INCOMPLETE")
    if profile.profile_version != plan.profile_version:
        raise MealServiceError("STALE_PLAN")


def check_plan(plan, profile, *, mock=False):
    """Additional contract checks, not a replacement for TV2's full validator."""
    errors = []
    if not mock and 'energy_kcal' not in plan.target.bounds:
        errors.append('missing_target_bounds')
    if plan.solver_status in {"INFEASIBLE", "UNKNOWN", "MODEL_INVALID"}:
        return [plan.solver_status]
    if not mock and plan.solver_status not in {"OPTIMAL", "FEASIBLE"}:
        errors.append("solver_status")
    if not plan.validation_passed:
        errors.append("backend_validation")
    if not {"BREAKFAST", "LUNCH", "DINNER"}.issubset({item.meal_type for item in plan.items}):
        errors.append("main_meals")
    excluded = set(profile.excluded_ingredient_ids)
    for item in plan.items:
        if not item.ingredients_complete:
            errors.append("ingredients_incomplete")
        if excluded.intersection(i.id for i in item.ingredients):
            errors.append("excluded_ingredient")
        if not mock and (item.nutrition_basis != "as_consumed" or item.state == "unknown"):
            errors.append("nutrition_basis")
        if any(getattr(item.nutrients, key) is None for key in ("energy_kcal", "carbohydrate_g", "protein_g", "fat_g")):
            errors.append("core_nutrients")
    for key, bounds in plan.target.bounds.items():
        value = getattr(plan.totals, key)
        if value is None or not in_range(Decimal(str(value)), bounds):
            errors.append(key)
    energy = plan.totals.energy_kcal
    for key, bounds in plan.target.energy_percent.items():
        value = getattr(plan.totals, key)
        if energy is None or energy <= 0 or value is None:
            errors.append(key + "_percent")
        else:
            percent = Decimal(str(value)) * (9 if key == "fat_g" else 4) * 100 / Decimal(str(energy))
            if not in_range(percent, bounds):
                errors.append(key + "_percent")
    return list(dict.fromkeys(errors))


def in_range(value, bounds):
    return (bounds.minimum is None or value >= Decimal(str(bounds.minimum))) and (
        bounds.maximum is None or value <= Decimal(str(bounds.maximum)))


def validate_proposal(snapshot, request, proposal):
    require_editable(snapshot)
    before, after = snapshot.plan, proposal.plan
    if (request.plan_id != before.id or request.base_version != before.version
            or proposal.plan_id != before.id or proposal.base_version != before.version
            or proposal.profile_version != snapshot.profile.profile_version
            or proposal.changed_item_id != request.item_id or after.id != before.id
            or after.version != before.version + 1 or after.profile_version != before.profile_version
            or after.date != before.date or after.catalog_version != before.catalog_version
            or after.target != before.target or proposal.expires_at <= time.time()
            or proposal.data_mode != snapshot.data_mode):
        raise MealServiceError("STALE_PLAN")
    old = {item.id: item for item in before.items}
    new = {item.id: item for item in after.items}
    if request.item_id not in old or old.keys() != new.keys():
        raise MealServiceError("DATA_INCOMPLETE")
    if old[request.item_id].meal_type != new[request.item_id].meal_type or any(
            old[key] != new[key] for key in old if key != request.item_id):
        raise MealServiceError("DATA_INCOMPLETE")
    original, replacement = old[request.item_id], new[request.item_id]
    if original == replacement or not parse_meal_change(request.instruction).matches(original, replacement, before, after):
        raise MealServiceError("REQUEST_MISMATCH")
    if check_plan(after, snapshot.profile, mock=snapshot.data_mode == "mock"):
        raise MealServiceError("DATA_INCOMPLETE")


class DisabledMealGateway:
    mode = "disabled"

    def status(self):
        return {"mode": self.mode, "configured": False, "connected": False}

    def snapshot(self, owner, authorization=None, plan_id=None):
        raise MealServiceError("INTEGRATION_REQUIRED")

    def preview(self, owner, request, authorization=None):
        raise MealServiceError("INTEGRATION_REQUIRED")

    def apply(self, owner, request, authorization=None):
        raise MealServiceError("INTEGRATION_REQUIRED")

    def close(self):
        pass


class HttpMealGateway(DisabledMealGateway):
    mode = "http"

    def __init__(self, settings, transport=None):
        self.client = httpx.Client(
            base_url=settings.meal_api_base_url.rstrip("/") + "/", timeout=settings.meal_api_timeout,
            follow_redirects=False, trust_env=False, transport=transport,
        )
        self.last_success = 0

    def status(self):
        return {"mode": self.mode, "configured": True, "connected": time.monotonic() - self.last_success < 60 if self.last_success else False}

    @staticmethod
    def _clean_unset_profile_zeros(payload):
        if not isinstance(payload, dict):
            return payload
        profile = payload.get("profile")
        if not isinstance(profile, dict):
            return payload
        cleaned_profile = dict(profile)
        changed = False
        for key in ("age", "height", "weight", "targetWeight"):
            value = cleaned_profile.get(key)
            if isinstance(value, (int, float)) and not isinstance(value, bool) and value == 0:
                cleaned_profile[key] = None
                changed = True
        if not changed:
            return payload
        return {**payload, "profile": cleaned_profile}

    def _request(self, method, path, authorization, model, **kwargs):
        if not authorization or not authorization.startswith("Bearer ") or not authorization[7:].strip() or "\n" in authorization or "\r" in authorization:
            raise MealServiceError("AUTH_REQUIRED")
        try:
            headers = {"Authorization": authorization}
            response = self.client.request(method, path, headers=headers, **kwargs)
            if response.status_code >= 300:
                code = {401: "AUTH_REQUIRED", 403: "NOT_FOUND", 404: "NOT_FOUND", 409: "STALE_PLAN"}.get(response.status_code, "SERVICE_UNAVAILABLE")
                if response.status_code in {409, 422}:
                    try:
                        code = response.json().get("code", code)
                    except (ValueError, AttributeError):
                        pass
                raise MealServiceError(code)
            raw_payload = response.json()
            if model is MealSnapshot:
                raw_payload = self._clean_unset_profile_zeros(raw_payload)
            value = model.model_validate(raw_payload)
            if value.data_mode != "http":
                raise MealServiceError("SERVICE_UNAVAILABLE")
            if isinstance(value, MealSnapshot) and value.plan.solver_status not in {"OPTIMAL", "FEASIBLE"}:
                raise MealServiceError({"INFEASIBLE": "NO_FEASIBLE_PLAN", "UNKNOWN": "SOLVER_UNRESOLVED", "MODEL_INVALID": "MODEL_INVALID"}.get(value.plan.solver_status, "DATA_INCOMPLETE"))
            self.last_success = time.monotonic()
            return value
        except (httpx.HTTPError, ValueError, ValidationError) as error:
            raise MealServiceError("SERVICE_UNAVAILABLE") from error

    def snapshot(self, owner, authorization=None, plan_id=None, *, plan_date=None):
        params = {"planId": plan_id} if plan_id else {}
        if plan_date is not None:
            params["planDate"] = plan_date.isoformat()
        value = self._request("GET", "me/meal-context", authorization, MealSnapshot, params=params)
        if plan_date is not None and value.plan.date != plan_date:
            raise MealServiceError("DATA_INCOMPLETE")
        if plan_date is None and plan_id and value.plan.id != plan_id:
            raise MealServiceError("NOT_FOUND")
        if value.profile.scope_status == "unknown":
            enriched = self._enrich_profile_from_user_service(owner, authorization, value.profile)
            if enriched is not value.profile:
                return value.model_copy(update={"profile": enriched})
        return value

    def _enrich_profile_from_user_service(self, owner, authorization, profile):
        """Infer scopeStatus from User Service when backend meal-context leaves scopeStatus unknown."""
        try:
            user_profile = self.profile_snapshot(owner, authorization)
        except MealServiceError:
            return profile
        if user_profile is None:
            return profile
        merged = {}
        if user_profile.scope_status != "unknown":
            merged["scope_status"] = user_profile.scope_status
        if user_profile.profile_version != profile.profile_version:
            return profile
        merged["weight_energy"] = user_profile.weight_energy
        for field in ("age", "gender", "height", "weight", "target_weight", "activity_level", "goal"):
            if getattr(profile, field) is None and getattr(user_profile, field) is not None:
                merged[field] = getattr(user_profile, field)
        if not profile.preferences and user_profile.preferences:
            merged["preferences"] = list(user_profile.preferences)
        return profile.model_copy(update=merged) if merged else profile

    def profile_snapshot(self, owner, authorization=None):
        """Read authenticated User Service profile when no daily meal plan exists yet."""
        if not authorization or not authorization.startswith("Bearer ") or not authorization[7:].strip() or "\n" in authorization or "\r" in authorization:
            raise MealServiceError("AUTH_REQUIRED")
        base_path = str(self.client.base_url).rstrip("/")
        if base_path.endswith("/api/internal"):
            path = "../me/profile"
        elif base_path.endswith("/api"):
            path = "me/profile"
        else:
            return None
        try:
            response = self.client.request("GET", path, headers={"Authorization": authorization})
            if response.status_code >= 300:
                code = {401: "AUTH_REQUIRED", 403: "NOT_FOUND", 404: "NOT_FOUND"}.get(response.status_code, "SERVICE_UNAVAILABLE")
                raise MealServiceError(code)
            data = response.json()
            version = int(data.get("version") or 0)
            raw_age = data.get("age")
            age = raw_age if isinstance(raw_age, int) and not isinstance(raw_age, bool) and raw_age > 0 else None
            if version == 0 and age is None and not any(data.get(k) for k in ("height", "weight", "confirmed", "pregnant", "specialDiet")):
                return None
            raw_height = data.get("height")
            height = float(raw_height) if isinstance(raw_height, (int, float)) and raw_height > 0 else None
            raw_weight = data.get("weight")
            weight = float(raw_weight) if isinstance(raw_weight, (int, float)) and raw_weight > 0 else None
            raw_target = data.get("targetWeight")
            target_weight = float(raw_target) if isinstance(raw_target, (int, float)) and raw_target > 0 else None
            pregnant = bool(data.get("pregnant"))
            special_diet = bool(data.get("specialDiet"))
            confirmed = data.get("confirmed") is True and data.get("stableType2Only") is True
            scope_status = (
                "out_of_scope" if (pregnant or special_diet or (age is not None and age < 18))
                else "eligible" if (confirmed and age is not None and age >= 18)
                else "unknown"
            )
            prefs_raw = data.get("preferences") or ""
            prefs = [p.strip() for p in prefs_raw.split(",") if p.strip()] if isinstance(prefs_raw, str) else list(prefs_raw)
            allergies = list(data.get("allergies") or []) if confirmed or data.get("allergies") else None
            excluded = list(data.get("excludedFoods") or []) if confirmed or data.get("excludedFoods") else None
            self.last_success = time.monotonic()
            return NutritionProfile.model_validate({
                "profileVersion": max(version, 0) + 1,
                "age": age,
                "gender": data.get("gender") or None,
                "height": height,
                "weight": weight,
                "targetWeight": target_weight,
                "activityLevel": data.get("activityLevel") or None,
                "goal": data.get("goal") or None,
                "allergies": allergies,
                "restrictedIngredients": excluded,
                "preferences": prefs,
                "scopeStatus": scope_status,
                "weightEnergy": data.get("weightEnergy") if scope_status == "eligible" else None,
                "restrictionsResolved": False,
            })
        except MealServiceError:
            raise
        except (httpx.HTTPError, ValueError, TypeError, ValidationError) as error:
            raise MealServiceError("SERVICE_UNAVAILABLE") from error

    def preview(self, owner, request, authorization=None):
        snapshot = self.snapshot(owner, authorization, request.plan_id)
        require_editable(snapshot)
        if snapshot.plan.version != request.base_version:
            raise MealServiceError("STALE_PLAN")
        proposal = self._request("POST", "me/meal-plans/swap-preview", authorization, SwapProposal,
                                 json=request.model_dump(mode="json"))
        validate_proposal(snapshot, request, proposal)
        return proposal

    def apply(self, owner, request, authorization=None):
        # The upstream owns proposals and must atomically revalidate profile,
        # plan version, ownership and expiry before committing (no POST retries).
        before = self.snapshot(owner, authorization, request.plan_id)
        require_editable(before)
        if before.plan.version != request.base_version:
            raise MealServiceError("STALE_PLAN")
        result = self._request("POST", "me/meal-plans/apply-swap", authorization, MealSnapshot,
                               json=request.model_dump(mode="json"))
        if result.plan.id != request.plan_id or result.plan.version != request.base_version + 1 or result.profile.profile_version != before.profile.profile_version or result.plan.profile_version != result.profile.profile_version or check_plan(result.plan, result.profile):
            raise MealServiceError("SERVICE_UNAVAILABLE")
        return result

    def close(self):
        self.client.close()


def create_meal_gateway(settings: Settings):
    if settings.meal_service_mode == "http":
        return HttpMealGateway(settings)
    return DisabledMealGateway()
