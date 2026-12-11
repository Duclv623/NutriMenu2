# Nối API thực đơn và kiểm hợp đồng dữ liệu

[Về tài liệu chính](../HUONG_DAN_BAO_VE_CHATBOT.md)

[`meal_gateway.py`](#module-meal_gateway) · [`meal_models.py`](#module-meal_models)

Cột **Dòng gốc** bám theo file Python. Một hàng có khoảng dòng là một câu lệnh trải trên nhiều dòng. Hàng có dấu ↳ giải thích chi tiết bên trong câu lệnh đó. Cột giữa là đoạn đầu để tìm nhanh. Dòng trống được bỏ qua.

<a id="module-meal_gateway"></a>

## `meal_gateway.py`

File này là cầu nối dịch vụ thực đơn. `DisabledMealGateway` báo chưa kết nối. `MockMealGateway` cung cấp dữ liệu mẫu theo chủ phiên. `HttpMealGateway` chuyển request cùng xác thực và kiểm dữ liệu thật qua hợp đồng `meal_models.py`.

[Mở file gốc](../ai-service/rag_app/meal_gateway.py) · 491 dòng trong bản được đọc.

[`MealServiceError`](#meal_gateway-l44) · [`MealServiceError.__init__`](#meal_gateway-l45) · [`require_editable`](#meal_gateway-l51) · [`check_plan`](#meal_gateway-l61) · [`in_range`](#meal_gateway-l100) · [`validate_proposal`](#meal_gateway-l105) · [`DisabledMealGateway`](#meal_gateway-l131) · [`DisabledMealGateway.status`](#meal_gateway-l134) · [`DisabledMealGateway.snapshot`](#meal_gateway-l137) · [`DisabledMealGateway.preview`](#meal_gateway-l140) · [`DisabledMealGateway.apply`](#meal_gateway-l143) · [`DisabledMealGateway.close`](#meal_gateway-l146) · [`MockMealGateway`](#meal_gateway-l150) · [`MockMealGateway.__init__`](#meal_gateway-l154) · [`MockMealGateway.status`](#meal_gateway-l165) · [`MockMealGateway._prune`](#meal_gateway-l168) · [`MockMealGateway.snapshot`](#meal_gateway-l173) · [`MockMealGateway.update_profile`](#meal_gateway-l197) · [`MockMealGateway.refresh_demo_plan`](#meal_gateway-l218) · [`MockMealGateway.preview`](#meal_gateway-l233) · [`MockMealGateway.apply`](#meal_gateway-l287) · [`HttpMealGateway`](#meal_gateway-l307) · [`HttpMealGateway.__init__`](#meal_gateway-l310) · [`HttpMealGateway.status`](#meal_gateway-l317) · [`HttpMealGateway._clean_unset_profile_zeros`](#meal_gateway-l321) · [`HttpMealGateway._request`](#meal_gateway-l338) · [`HttpMealGateway.snapshot`](#meal_gateway-l365) · [`HttpMealGateway._enrich_profile_from_user_service`](#meal_gateway-l380) · [`HttpMealGateway.profile_snapshot`](#meal_gateway-l398) · [`HttpMealGateway.preview`](#meal_gateway-l459) · [`HttpMealGateway.apply`](#meal_gateway-l469) · [`HttpMealGateway.close`](#meal_gateway-l482) · [`create_meal_gateway`](#meal_gateway-l486)

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [1](../ai-service/rag_app/meal_gateway.py#L1) | `"""Explicit disabled/mock/HTTP meal integration; never falls back to fake meals."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [3](../ai-service/rag_app/meal_gateway.py#L3) | `import json` | Nạp `json` để dùng trong file này. |
| [4](../ai-service/rag_app/meal_gateway.py#L4) | `import threading` | Nạp `threading` để dùng trong file này. |
| [5](../ai-service/rag_app/meal_gateway.py#L5) | `import time` | Nạp `time` để dùng trong file này. |
| [6](../ai-service/rag_app/meal_gateway.py#L6) | `from datetime import datetime, timedelta, timezone` | Lấy `datetime`, `timedelta`, `timezone` từ `datetime` để các đoạn bên dưới gọi trực tiếp. |
| [7](../ai-service/rag_app/meal_gateway.py#L7) | `from decimal import Decimal` | Lấy `Decimal` từ `decimal` để các đoạn bên dưới gọi trực tiếp. |
| [8](../ai-service/rag_app/meal_gateway.py#L8) | `from uuid import uuid4` | Lấy `uuid4` từ `uuid` để các đoạn bên dưới gọi trực tiếp. |
| [10](../ai-service/rag_app/meal_gateway.py#L10) | `import httpx` | Nạp `httpx` để dùng trong file này. |
| [11](../ai-service/rag_app/meal_gateway.py#L11) | `from pydantic import ValidationError` | Lấy `ValidationError` từ `pydantic` để các đoạn bên dưới gọi trực tiếp. |
| [13](../ai-service/rag_app/meal_gateway.py#L13) | `from rag_app.config import ROOT, Settings` | Lấy `ROOT`, `Settings` từ [`config.py`](../ai-service/rag_app/config.py) để các đoạn bên dưới gọi trực tiếp. |
| [14–23](../ai-service/rag_app/meal_gateway.py#L14) | `from rag_app.meal_models import ( MealPlan,` | Lấy `MealPlan`, `MealSnapshot`, `Nutrients`, `NutritionProfile`, `PlanItem`, `SwapProposal`, `SwapRequest`, `sum_nutrients` từ [`meal_models.py`](../ai-service/rag_app/meal_models.py) để các đoạn bên dưới gọi trực tiếp. |
| [24](../ai-service/rag_app/meal_gateway.py#L24) | `from rag_app.meal_requests import decimal, parse_meal_change` | Lấy `decimal`, `parse_meal_change` từ [`meal_requests.py`](../ai-service/rag_app/meal_requests.py) để các đoạn bên dưới gọi trực tiếp. |
| [26–41](../ai-service/rag_app/meal_gateway.py#L26) | `ERRORS = { "INTEGRATION_REQUIRED": (503, "Dịch vụ hồ sơ/thực đơn chưa được kết nối…` | Lưu vào `ERRORS` từ điển gồm 14 mục. Các mục dài có chú giải ngay dưới. |
| [27](../ai-service/rag_app/meal_gateway.py#L27) | `"INTEGRATION_REQUIRED": (503, "Dịch vụ hồ sơ/thực đơn chưa được kết nối."),` | ↳ Trường `'INTEGRATION_REQUIRED'` nhận bộ giá trị `(503, 'Dịch vụ hồ sơ/thực đơn chưa được kết nối.')`. |
| [28](../ai-service/rag_app/meal_gateway.py#L28) | `"AUTH_REQUIRED": (401, "Cần đăng nhập qua backend nhóm để đọc hồ sơ/thực đơn thật.…` | ↳ Trường `'AUTH_REQUIRED'` nhận bộ giá trị `(401, 'Cần đăng nhập qua backend nhóm để đọc hồ sơ/thực đơn thật.')`. |
| [29](../ai-service/rag_app/meal_gateway.py#L29) | `"NOT_FOUND": (404, "Không tìm thấy thực đơn hoặc đề xuất thuộc tài khoản này."),` | ↳ Trường `'NOT_FOUND'` nhận bộ giá trị `(404, 'Không tìm thấy thực đơn hoặc đề xuất thuộc tài khoản này.')`. |
| [30](../ai-service/rag_app/meal_gateway.py#L30) | `"STALE_PLAN": (409, "Thực đơn hoặc hồ sơ đã thay đổi. Hãy tải lại và đề xuất đổi m…` | ↳ Trường `'STALE_PLAN'` nhận bộ giá trị `(409, 'Thực đơn hoặc hồ sơ đã thay đổi. Hãy tải lại và đề xuất đổi món mới.')`. |
| [31](../ai-service/rag_app/meal_gateway.py#L31) | `"PROFILE_INCOMPLETE": (422, "Cần xác nhận phạm vi hỗ trợ, dị ứng và danh sách loại…` | ↳ Trường `'PROFILE_INCOMPLETE'` nhận bộ giá trị `(422, 'Cần xác nhận phạm vi hỗ trợ, dị ứng và danh sách loại trừ trước khi đổi món.')`. |
| [32](../ai-service/rag_app/meal_gateway.py#L32) | `"OUT_OF_SCOPE": (422, "Hồ sơ nằm ngoài phạm vi sinh/đổi thực đơn của hệ thống."),` | ↳ Trường `'OUT_OF_SCOPE'` nhận bộ giá trị `(422, 'Hồ sơ nằm ngoài phạm vi sinh/đổi thực đơn của hệ thống.')`. |
| [33](../ai-service/rag_app/meal_gateway.py#L33) | `"DATA_INCOMPLETE": (422, "Chưa đủ dữ liệu hoặc kết quả kiểm tra để chấp nhận phươn…` | ↳ Trường `'DATA_INCOMPLETE'` nhận bộ giá trị `(422, 'Chưa đủ dữ liệu hoặc kết quả kiểm tra để chấp nhận phương án này.')`. |
| [34](../ai-service/rag_app/meal_gateway.py#L34) | `"NO_FEASIBLE_PLAN": (422, "Chưa có phương án đổi món đáp ứng các điều kiện hiện tạ…` | ↳ Trường `'NO_FEASIBLE_PLAN'` nhận bộ giá trị `(422, 'Chưa có phương án đổi món đáp ứng các điều kiện hiện tại. Thực đơn cũ được giữ nguyên.')`. |
| [35](../ai-service/rag_app/meal_gateway.py#L35) | `"REQUEST_MISMATCH": (422, "Phương án chưa đáp ứng đúng yêu cầu đổi món."),` | ↳ Trường `'REQUEST_MISMATCH'` nhận bộ giá trị `(422, 'Phương án chưa đáp ứng đúng yêu cầu đổi món.')`. |
| [36](../ai-service/rag_app/meal_gateway.py#L36) | `"SOLVER_UNRESOLVED": (503, "Bộ giải chưa xác định được phương án; chưa thể kết luậ…` | ↳ Trường `'SOLVER_UNRESOLVED'` nhận bộ giá trị `(503, 'Bộ giải chưa xác định được phương án; chưa thể kết luận không có nghiệm.')`. |
| [37](../ai-service/rag_app/meal_gateway.py#L37) | `"MODEL_INVALID": (503, "Dịch vụ tối ưu báo mô hình chưa hợp lệ."),` | ↳ Trường `'MODEL_INVALID'` nhận bộ giá trị `(503, 'Dịch vụ tối ưu báo mô hình chưa hợp lệ.')`. |
| [38](../ai-service/rag_app/meal_gateway.py#L38) | `"PROPOSAL_EXPIRED": (409, "Đề xuất đã hết hạn hoặc đã áp dụng. Hãy tạo đề xuất mới…` | ↳ Trường `'PROPOSAL_EXPIRED'` nhận bộ giá trị `(409, 'Đề xuất đã hết hạn hoặc đã áp dụng. Hãy tạo đề xuất mới.')`. |
| [39](../ai-service/rag_app/meal_gateway.py#L39) | `"PROPOSAL_CANCELLED": (409, "Phương án này đã dừng trong cuộc trò chuyện. Hãy cập…` | ↳ Trường `'PROPOSAL_CANCELLED'` nhận bộ giá trị `(409, 'Phương án này đã dừng trong cuộc trò chuyện. Hãy cập nhật hồ sơ nếu cần rồi tạo phương án mới.')`. |
| [40](../ai-service/rag_app/meal_gateway.py#L40) | `"SERVICE_UNAVAILABLE": (503, "Dịch vụ thực đơn chưa phản hồi hợp lệ. Không thay bằ…` | ↳ Trường `'SERVICE_UNAVAILABLE'` nhận bộ giá trị `(503, 'Dịch vụ thực đơn chưa phản hồi hợp lệ. Không thay bằng dữ liệu mẫu.')`. |

<a id="meal_gateway-l44"></a>

### `MealServiceError` ở dòng 44

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [44](../ai-service/rag_app/meal_gateway.py#L44) | `class MealServiceError(Exception):` | Kiểu lỗi mang mã ổn định để các tầng trên hiểu vì sao thao tác thực đơn chưa thực hiện được. Khai báo lớp `MealServiceError` kế thừa `Exception`. |

<a id="meal_gateway-l45"></a>

### `MealServiceError.__init__` ở dòng 45

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [45](../ai-service/rag_app/meal_gateway.py#L45) | `def __init__(self, code):` | Khai báo hàm `__init__()`. Đầu vào gồm `code`. |
| [46](../ai-service/rag_app/meal_gateway.py#L46) | `self.code = code if isinstance(code, str) and code in ERRORS else "SERVICE_UNAVAIL…` | Lưu vào `self.code` `code` khi `isinstance(code, str)` cho kết quả đúng hoặc tìm được dữ liệu và `code` nằm trong `ERRORS`, ngược lại lấy `'SERVICE_UNAVAILABLE'`. |
| [47](../ai-service/rag_app/meal_gateway.py#L47) | `self.status_code, self.message = ERRORS[self.code]` | Lưu vào `(self.status_code, self.message)` phần tử có khóa hoặc chỉ số `self.code` trong `ERRORS`. |
| [48](../ai-service/rag_app/meal_gateway.py#L48) | `super().__init__(self.message)` | Gọi `super().__init__(self.message)`. Đoạn này không gán lại giá trị trả về của lời gọi. |

<a id="meal_gateway-l51"></a>

### `require_editable` ở dòng 51

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [51](../ai-service/rag_app/meal_gateway.py#L51) | `def require_editable(snapshot):` | Kiểm kế hoạch và hồ sơ đủ điều kiện để chỉnh trực tiếp. Cần đọc cùng `check_plan()` và các giới hạn của hợp đồng hiện hành. Khai báo hàm `require_editable()`. Đầu vào gồm `snapshot` là ảnh chụp hồ sơ và thực đơn. |
| [52](../ai-service/rag_app/meal_gateway.py#L52) | `profile, plan = snapshot.profile, snapshot.plan` | Lưu vào `(profile, plan)` bộ giá trị `(snapshot.profile, snapshot.plan)`. |
| [53](../ai-service/rag_app/meal_gateway.py#L53) | `if profile.scope_status == "out_of_scope" or profile.age is not None and profile.a…` | Chạy nhánh thụt vào bên dưới khi `profile.scope_status` bằng `'out_of_scope'` hoặc (`profile.age` khác giá trị `None` và `profile.age` nhỏ hơn `18`). |
| [54](../ai-service/rag_app/meal_gateway.py#L54) | `raise MealServiceError("OUT_OF_SCOPE")` | Dừng đường chạy bình thường và phát lỗi `MealServiceError('OUT_OF_SCOPE')`. |
| [55](../ai-service/rag_app/meal_gateway.py#L55) | `if profile.scope_status != "eligible" or profile.allergies is None or profile.rest…` | Chạy nhánh thụt vào bên dưới khi `profile.scope_status` khác `'eligible'` hoặc `profile.allergies` chính là `None` hoặc `profile.restricted_ingredients` chính là `None` hoặc `profile.restrictions_resolved` rỗng hoặc sai theo cách Python đánh giá. |
| [56](../ai-service/rag_app/meal_gateway.py#L56) | `raise MealServiceError("PROFILE_INCOMPLETE")` | Dừng đường chạy bình thường và phát lỗi `MealServiceError('PROFILE_INCOMPLETE')`. |
| [57](../ai-service/rag_app/meal_gateway.py#L57) | `if profile.profile_version != plan.profile_version:` | Chạy nhánh thụt vào bên dưới khi `profile.profile_version` khác `plan.profile_version`. |
| [58](../ai-service/rag_app/meal_gateway.py#L58) | `raise MealServiceError("STALE_PLAN")` | Dừng đường chạy bình thường và phát lỗi `MealServiceError('STALE_PLAN')`. |

<a id="meal_gateway-l61"></a>

### `check_plan` ở dòng 61

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [61](../ai-service/rag_app/meal_gateway.py#L61) | `def check_plan(plan, profile, *, mock=False):` | Kiểm chất lượng và ràng buộc kế hoạch từ dữ liệu kèm snapshot. Mã dùng các điều kiện nghiêm hơn khi dữ liệu đến từ backend thật. Khai báo hàm `check_plan()`. Đầu vào gồm `plan` là thực đơn hoặc cấu hình cho thao tác hiện tại, `profile` là hồ sơ người dùng, `mock`. |
| [62](../ai-service/rag_app/meal_gateway.py#L62) | `"""Additional contract checks, not a replacement for TV2's full validator."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [63](../ai-service/rag_app/meal_gateway.py#L63) | `errors = []` | Lưu vào `errors` danh sách rỗng. |
| [64](../ai-service/rag_app/meal_gateway.py#L64) | `if not mock and 'energy_kcal' not in plan.target.bounds:` | Chạy nhánh thụt vào bên dưới khi `mock` rỗng hoặc sai theo cách Python đánh giá và `'energy_kcal'` không nằm trong `plan.target.bounds`. |
| [65](../ai-service/rag_app/meal_gateway.py#L65) | `errors.append('missing_target_bounds')` | Thêm một phần tử vào cuối danh sách bằng `errors.append('missing_target_bounds')`. |
| [66](../ai-service/rag_app/meal_gateway.py#L66) | `if plan.solver_status in {"INFEASIBLE", "UNKNOWN", "MODEL_INVALID"}:` | Chạy nhánh thụt vào bên dưới khi `plan.solver_status` nằm trong `{'INFEASIBLE', 'UNKNOWN', 'MODEL_INVALID'}`. |
| [67](../ai-service/rag_app/meal_gateway.py#L67) | `return [plan.solver_status]` | Kết thúc hàm và trả danh sách `[plan.solver_status]`. |
| [68](../ai-service/rag_app/meal_gateway.py#L68) | `if not mock and plan.solver_status not in {"OPTIMAL", "FEASIBLE"}:` | Chạy nhánh thụt vào bên dưới khi `mock` rỗng hoặc sai theo cách Python đánh giá và `plan.solver_status` không nằm trong `{'OPTIMAL', 'FEASIBLE'}`. |
| [69](../ai-service/rag_app/meal_gateway.py#L69) | `errors.append("solver_status")` | Thêm một phần tử vào cuối danh sách bằng `errors.append('solver_status')`. |
| [70](../ai-service/rag_app/meal_gateway.py#L70) | `if not plan.validation_passed:` | Chạy nhánh thụt vào bên dưới khi `plan.validation_passed` rỗng hoặc sai theo cách Python đánh giá. |
| [71](../ai-service/rag_app/meal_gateway.py#L71) | `errors.append("backend_validation")` | Thêm một phần tử vào cuối danh sách bằng `errors.append('backend_validation')`. |
| [72](../ai-service/rag_app/meal_gateway.py#L72) | `if not {"BREAKFAST", "LUNCH", "DINNER"}.issubset({item.meal_type for item in plan.…` | Chạy nhánh thụt vào bên dưới khi `{'BREAKFAST', 'LUNCH', 'DINNER'}.issubset({item.meal_type for item in…` rỗng hoặc sai theo cách Python đánh giá. |
| [73](../ai-service/rag_app/meal_gateway.py#L73) | `errors.append("main_meals")` | Thêm một phần tử vào cuối danh sách bằng `errors.append('main_meals')`. |
| [74](../ai-service/rag_app/meal_gateway.py#L74) | `excluded = set(profile.excluded_ingredient_ids)` | Lưu vào `excluded` kết quả bật tín hiệu hoặc đặt giá trị tùy đối tượng nhận qua `set(profile.excluded_ingredient_ids)`. |
| [75](../ai-service/rag_app/meal_gateway.py#L75) | `for item in plan.items:` | Lần lượt lấy `item` từ `plan.items` và chạy cùng khối lệnh cho mỗi lượt. |
| [76](../ai-service/rag_app/meal_gateway.py#L76) | `if not item.ingredients_complete:` | Chạy nhánh thụt vào bên dưới khi `item.ingredients_complete` rỗng hoặc sai theo cách Python đánh giá. |
| [77](../ai-service/rag_app/meal_gateway.py#L77) | `errors.append("ingredients_incomplete")` | Thêm một phần tử vào cuối danh sách bằng `errors.append('ingredients_incomplete')`. |
| [78](../ai-service/rag_app/meal_gateway.py#L78) | `if excluded.intersection(i.id for i in item.ingredients):` | Chạy nhánh thụt vào bên dưới khi `excluded.intersection((i.id for i in item.ingredients))` cho kết quả đúng hoặc tìm được dữ liệu. |
| [79](../ai-service/rag_app/meal_gateway.py#L79) | `errors.append("excluded_ingredient")` | Thêm một phần tử vào cuối danh sách bằng `errors.append('excluded_ingredient')`. |
| [80](../ai-service/rag_app/meal_gateway.py#L80) | `if not mock and (item.nutrition_basis != "as_consumed" or item.state == "unknown"):` | Chạy nhánh thụt vào bên dưới khi `mock` rỗng hoặc sai theo cách Python đánh giá và (`item.nutrition_basis` khác `'as_consumed'` hoặc `item.state` bằng `'unknown'`). |
| [81](../ai-service/rag_app/meal_gateway.py#L81) | `errors.append("nutrition_basis")` | Thêm một phần tử vào cuối danh sách bằng `errors.append('nutrition_basis')`. |
| [82](../ai-service/rag_app/meal_gateway.py#L82) | `if any(getattr(item.nutrients, key) is None for key in ("energy_kcal", "carbohydra…` | Chạy nhánh thụt vào bên dưới khi `any((getattr(item.nutrients, key) is None for key in ('energy_kcal',…` cho kết quả đúng hoặc tìm được dữ liệu. |
| [83](../ai-service/rag_app/meal_gateway.py#L83) | `errors.append("core_nutrients")` | Thêm một phần tử vào cuối danh sách bằng `errors.append('core_nutrients')`. |
| [84](../ai-service/rag_app/meal_gateway.py#L84) | `for key, bounds in plan.target.bounds.items():` | Lần lượt lấy `(key, bounds)` từ `plan.target.bounds.items()` và chạy cùng khối lệnh cho mỗi lượt. |
| [85](../ai-service/rag_app/meal_gateway.py#L85) | `value = getattr(plan.totals, key)` | Lưu vào `value` kết quả đọc thuộc tính theo tên và có thể trả giá trị mặc định qua `getattr(plan.totals, key)`. |
| [86](../ai-service/rag_app/meal_gateway.py#L86) | `if value is None or not in_range(Decimal(str(value)), bounds):` | Chạy nhánh thụt vào bên dưới khi `value` chính là `None` hoặc `in_range(Decimal(str(value)), bounds)` rỗng hoặc sai theo cách Python đánh giá. |
| [87](../ai-service/rag_app/meal_gateway.py#L87) | `errors.append(key)` | Thêm một phần tử vào cuối danh sách bằng `errors.append(key)`. |
| [88](../ai-service/rag_app/meal_gateway.py#L88) | `energy = plan.totals.energy_kcal` | Gán `energy` bằng `plan.totals.energy_kcal`. |
| [89](../ai-service/rag_app/meal_gateway.py#L89) | `for key, bounds in plan.target.energy_percent.items():` | Lần lượt lấy `(key, bounds)` từ `plan.target.energy_percent.items()` và chạy cùng khối lệnh cho mỗi lượt. |
| [90](../ai-service/rag_app/meal_gateway.py#L90) | `value = getattr(plan.totals, key)` | Lưu vào `value` kết quả đọc thuộc tính theo tên và có thể trả giá trị mặc định qua `getattr(plan.totals, key)`. |
| [91](../ai-service/rag_app/meal_gateway.py#L91) | `if energy is None or energy <= 0 or value is None:` | Chạy nhánh thụt vào bên dưới khi `energy` chính là `None` hoặc `energy` nhỏ hơn hoặc bằng `0` hoặc `value` chính là `None`. |
| [92](../ai-service/rag_app/meal_gateway.py#L92) | `errors.append(key + "_percent")` | Thêm một phần tử vào cuối danh sách bằng `errors.append(key + '_percent')`. |
| [93](../ai-service/rag_app/meal_gateway.py#L93) | `else:` | Chạy nhánh này khi điều kiện hoặc các nhánh ở trên không chọn khối khác. |
| [94](../ai-service/rag_app/meal_gateway.py#L94) | `percent = Decimal(str(value)) * (9 if key == "fat_g" else 4) * 100 / Decimal(str(e…` | Lưu vào `percent` `Decimal(str(value)) * (9 if key == 'fat_g' else 4) * 100` chia cho `Decimal(str(energy))`. |
| [95](../ai-service/rag_app/meal_gateway.py#L95) | `if not in_range(percent, bounds):` | Chạy nhánh thụt vào bên dưới khi `in_range(percent, bounds)` rỗng hoặc sai theo cách Python đánh giá. |
| [96](../ai-service/rag_app/meal_gateway.py#L96) | `errors.append(key + "_percent")` | Thêm một phần tử vào cuối danh sách bằng `errors.append(key + '_percent')`. |
| [97](../ai-service/rag_app/meal_gateway.py#L97) | `return list(dict.fromkeys(errors))` | Kết thúc hàm và trả kết quả của lời gọi `list(dict.fromkeys(errors))`. |

<a id="meal_gateway-l100"></a>

### `in_range` ở dòng 100

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [100](../ai-service/rag_app/meal_gateway.py#L100) | `def in_range(value, bounds):` | Khai báo hàm `in_range()`. Đầu vào gồm `value`, `bounds`. |
| [101–102](../ai-service/rag_app/meal_gateway.py#L101) | `return (bounds.minimum is None or value >= Decimal(str(bounds.minimum))) and (` | Kết thúc hàm và trả kết quả của `bounds.minimum is None or value >= Decimal(str(bounds.minimum))`, `bounds.maximum is None or value <= Decimal(str(bounds.maximum))` theo thứ tự, dừng khi gặp vế rỗng hoặc sai. |

<a id="meal_gateway-l105"></a>

### `validate_proposal` ở dòng 105

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [105](../ai-service/rag_app/meal_gateway.py#L105) | `def validate_proposal(snapshot, request, proposal):` | Kiểm phương án thuộc đúng kế hoạch, phiên bản và món. Sau đó so thay đổi thực tế với yêu cầu đã phân tích. Khai báo hàm `validate_proposal()`. Đầu vào gồm `snapshot` là ảnh chụp hồ sơ và thực đơn, `request` là yêu cầu đang xử lý, `proposal` là đề xuất đang chờ áp dụng. |
| [106](../ai-service/rag_app/meal_gateway.py#L106) | `require_editable(snapshot)` | Gọi `require_editable(snapshot)`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [107](../ai-service/rag_app/meal_gateway.py#L107) | `before, after = snapshot.plan, proposal.plan` | Lưu vào `(before, after)` bộ giá trị `(snapshot.plan, proposal.plan)`. |
| [108–115](../ai-service/rag_app/meal_gateway.py#L108) | `if (request.plan_id != before.id or request.base_version != before.version` | Chạy nhánh thụt vào bên dưới khi `request.plan_id` khác `before.id` hoặc `request.base_version` khác `before.version` hoặc `proposal.plan_id` khác `before.id` hoặc `proposal.base_version` khác `before.version` hoặc `proposal.profile_version` khác `snapshot.profile.profile_version` hoặc `proposal.changed_item_id` khác `request.item_id` hoặc `after.id` khác `before.id` hoặc `after.version` khác `before.version + 1` hoặc `after.profile_version` khác `before.profile_version` hoặc `after.date` khác `before.date` hoặc `after.catalog_version` khác `before.catalog_version` hoặc `after.target` khác `before.target` hoặc `proposal.expires_at` nhỏ hơn hoặc bằng `time.time()` hoặc `proposal.data_mode` khác `snapshot.data_mode`. |
| [116](../ai-service/rag_app/meal_gateway.py#L116) | `raise MealServiceError("STALE_PLAN")` | Dừng đường chạy bình thường và phát lỗi `MealServiceError('STALE_PLAN')`. |
| [117](../ai-service/rag_app/meal_gateway.py#L117) | `old = {item.id: item for item in before.items}` | Lưu vào `old` từ điển tạo từ khóa `item.id` và giá trị `item` khi duyệt `item` trong `before.items`. |
| [118](../ai-service/rag_app/meal_gateway.py#L118) | `new = {item.id: item for item in after.items}` | Lưu vào `new` từ điển tạo từ khóa `item.id` và giá trị `item` khi duyệt `item` trong `after.items`. |
| [119](../ai-service/rag_app/meal_gateway.py#L119) | `if request.item_id not in old or old.keys() != new.keys():` | Chạy nhánh thụt vào bên dưới khi `request.item_id` không nằm trong `old` hoặc `old.keys()` khác `new.keys()`. |
| [120](../ai-service/rag_app/meal_gateway.py#L120) | `raise MealServiceError("DATA_INCOMPLETE")` | Dừng đường chạy bình thường và phát lỗi `MealServiceError('DATA_INCOMPLETE')`. |
| [121–122](../ai-service/rag_app/meal_gateway.py#L121) | `if old[request.item_id].meal_type != new[request.item_id].meal_type or any(` | Chạy nhánh thụt vào bên dưới khi `old[request.item_id].meal_type` khác `new[request.item_id].meal_type` hoặc `any((old[key] != new[key] for key in old if key != request.item_id))` cho kết quả đúng hoặc tìm được dữ liệu. |
| [123](../ai-service/rag_app/meal_gateway.py#L123) | `raise MealServiceError("DATA_INCOMPLETE")` | Dừng đường chạy bình thường và phát lỗi `MealServiceError('DATA_INCOMPLETE')`. |
| [124](../ai-service/rag_app/meal_gateway.py#L124) | `original, replacement = old[request.item_id], new[request.item_id]` | Lưu vào `(original, replacement)` bộ giá trị `(old[request.item_id], new[request.item_id])`. |
| [125](../ai-service/rag_app/meal_gateway.py#L125) | `if original == replacement or not parse_meal_change(request.instruction).matches(o…` | Chạy nhánh thụt vào bên dưới khi `original` bằng `replacement` hoặc `parse_meal_change(request.instruction).matches(original, replacement,…` rỗng hoặc sai theo cách Python đánh giá. |
| [126](../ai-service/rag_app/meal_gateway.py#L126) | `raise MealServiceError("REQUEST_MISMATCH")` | Dừng đường chạy bình thường và phát lỗi `MealServiceError('REQUEST_MISMATCH')`. |
| [127](../ai-service/rag_app/meal_gateway.py#L127) | `if check_plan(after, snapshot.profile, mock=snapshot.data_mode == "mock"):` | Chạy nhánh thụt vào bên dưới khi `check_plan(after, snapshot.profile, mock=snapshot.data_mode == 'mock')` cho kết quả đúng hoặc tìm được dữ liệu. |
| [128](../ai-service/rag_app/meal_gateway.py#L128) | `raise MealServiceError("DATA_INCOMPLETE")` | Dừng đường chạy bình thường và phát lỗi `MealServiceError('DATA_INCOMPLETE')`. |

<a id="meal_gateway-l131"></a>

### `DisabledMealGateway` ở dòng 131

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [131](../ai-service/rag_app/meal_gateway.py#L131) | `class DisabledMealGateway:` | Khai báo lớp `DisabledMealGateway` để nhóm trường dữ liệu hoặc các hàm liên quan. |
| [132](../ai-service/rag_app/meal_gateway.py#L132) | `mode = "disabled"` | Lưu vào `mode` `'disabled'`. |

<a id="meal_gateway-l134"></a>

### `DisabledMealGateway.status` ở dòng 134

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [134](../ai-service/rag_app/meal_gateway.py#L134) | `def status(self):` | Khai báo hàm `status()`. |
| [135](../ai-service/rag_app/meal_gateway.py#L135) | `return {"mode": self.mode, "configured": False, "connected": False}` | Kết thúc hàm và trả từ điển có `'mode'` lấy từ `self.mode`, `'configured'` lấy từ `False`, `'connected'` lấy từ `False`. |

<a id="meal_gateway-l137"></a>

### `DisabledMealGateway.snapshot` ở dòng 137

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [137](../ai-service/rag_app/meal_gateway.py#L137) | `def snapshot(self, owner, authorization=None, plan_id=None):` | Khai báo hàm `snapshot()`. Đầu vào gồm `owner` là chủ tài khoản đã xác minh, `authorization` là thông tin xác thực chuyển tiếp, `plan_id`. |
| [138](../ai-service/rag_app/meal_gateway.py#L138) | `raise MealServiceError("INTEGRATION_REQUIRED")` | Dừng đường chạy bình thường và phát lỗi `MealServiceError('INTEGRATION_REQUIRED')`. |

<a id="meal_gateway-l140"></a>

### `DisabledMealGateway.preview` ở dòng 140

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [140](../ai-service/rag_app/meal_gateway.py#L140) | `def preview(self, owner, request, authorization=None):` | Khai báo hàm `preview()`. Đầu vào gồm `owner` là chủ tài khoản đã xác minh, `request` là yêu cầu đang xử lý, `authorization` là thông tin xác thực chuyển tiếp. |
| [141](../ai-service/rag_app/meal_gateway.py#L141) | `raise MealServiceError("INTEGRATION_REQUIRED")` | Dừng đường chạy bình thường và phát lỗi `MealServiceError('INTEGRATION_REQUIRED')`. |

<a id="meal_gateway-l143"></a>

### `DisabledMealGateway.apply` ở dòng 143

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [143](../ai-service/rag_app/meal_gateway.py#L143) | `def apply(self, owner, request, authorization=None):` | Khai báo hàm `apply()`. Đầu vào gồm `owner` là chủ tài khoản đã xác minh, `request` là yêu cầu đang xử lý, `authorization` là thông tin xác thực chuyển tiếp. |
| [144](../ai-service/rag_app/meal_gateway.py#L144) | `raise MealServiceError("INTEGRATION_REQUIRED")` | Dừng đường chạy bình thường và phát lỗi `MealServiceError('INTEGRATION_REQUIRED')`. |

<a id="meal_gateway-l146"></a>

### `DisabledMealGateway.close` ở dòng 146

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [146](../ai-service/rag_app/meal_gateway.py#L146) | `def close(self):` | Khai báo hàm `close()`. |
| [147](../ai-service/rag_app/meal_gateway.py#L147) | `pass` | Để nguyên khối trống một cách hợp lệ trong Python. |

<a id="meal_gateway-l150"></a>

### `MockMealGateway` ở dòng 150

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [150](../ai-service/rag_app/meal_gateway.py#L150) | `class MockMealGateway(DisabledMealGateway):` | Lớp demo có bộ dữ liệu ở RAM và danh sách đề xuất theo phiên. Nghiệp vụ tạo/chỉnh demo dùng dữ liệu có chủ riêng. Khai báo lớp `MockMealGateway` kế thừa `DisabledMealGateway`. |
| [151](../ai-service/rag_app/meal_gateway.py#L151) | `"""Per-owner volatile fixtures. This does NOT run CP-SAT or model cooking."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [152](../ai-service/rag_app/meal_gateway.py#L152) | `mode = "mock"` | Lưu vào `mode` `'mock'`. |

<a id="meal_gateway-l154"></a>

### `MockMealGateway.__init__` ở dòng 154

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [154](../ai-service/rag_app/meal_gateway.py#L154) | `def __init__(self, dataset="mathematical"):` | Khai báo hàm `__init__()`. Đầu vào gồm `dataset`. |
| [155](../ai-service/rag_app/meal_gateway.py#L155) | `self.named_demo = dataset == "named"` | Lưu vào `self.named_demo` kết quả kiểm `dataset` bằng `'named'`. |
| [156](../ai-service/rag_app/meal_gateway.py#L156) | `if self.named_demo:` | Chạy nhánh thụt vào bên dưới khi `self.named_demo` có giá trị được Python coi là đúng. |
| [157](../ai-service/rag_app/meal_gateway.py#L157) | `from rag_app.demo_menu import named_demo_fixture` | Lấy `named_demo_fixture` từ [`demo_menu.py`](../ai-service/rag_app/demo_menu.py) để các đoạn bên dưới gọi trực tiếp. |
| [158](../ai-service/rag_app/meal_gateway.py#L158) | `self.fixture = named_demo_fixture()` | Lưu vào `self.fixture` kết quả của lời gọi `named_demo_fixture()`. |
| [159](../ai-service/rag_app/meal_gateway.py#L159) | `else:` | Chạy nhánh này khi điều kiện hoặc các nhánh ở trên không chọn khối khác. |
| [160](../ai-service/rag_app/meal_gateway.py#L160) | `self.fixture = json.loads((ROOT / "data/fixtures/meal_demo.json").read_text(encodi…` | Lưu vào `self.fixture` kết quả của lời gọi `json.loads((ROOT / 'data/fixtures/meal_demo.json').read_text(encoding='utf-8'))`. |
| [161](../ai-service/rag_app/meal_gateway.py#L161) | `self.states = {}` | Lưu vào `self.states` từ điển rỗng `{}`. |
| [162](../ai-service/rag_app/meal_gateway.py#L162) | `self.proposals = {}` | Lưu vào `self.proposals` từ điển rỗng `{}`. |
| [163](../ai-service/rag_app/meal_gateway.py#L163) | `self.lock = threading.RLock()` | Lưu vào `self.lock` đối tượng `threading.RLock()`. |

<a id="meal_gateway-l165"></a>

### `MockMealGateway.status` ở dòng 165

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [165](../ai-service/rag_app/meal_gateway.py#L165) | `def status(self):` | Khai báo hàm `status()`. |
| [166](../ai-service/rag_app/meal_gateway.py#L166) | `return {"mode": self.mode, "configured": True, "connected": False}` | Kết thúc hàm và trả từ điển có `'mode'` lấy từ `self.mode`, `'configured'` lấy từ `True`, `'connected'` lấy từ `False`. |

<a id="meal_gateway-l168"></a>

### `MockMealGateway._prune` ở dòng 168

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [168](../ai-service/rag_app/meal_gateway.py#L168) | `def _prune(self):` | Khai báo hàm `_prune()`. |
| [169](../ai-service/rag_app/meal_gateway.py#L169) | `now = time.time()` | Lưu vào `now` kết quả của lời gọi `time.time()`. |
| [170](../ai-service/rag_app/meal_gateway.py#L170) | `self.states = {key: value for key, value in self.states.items() if now - value[0]…` | Lưu vào `self.states` từ điển tạo từ khóa `key` và giá trị `value` khi duyệt `(key, value)` trong `self.states.items()` và chỉ lấy phần thỏa `now - value[0]` nhỏ hơn `1800`. |
| [171](../ai-service/rag_app/meal_gateway.py#L171) | `self.proposals = {key: value for key, value in self.proposals.items() if value[1].…` | Lưu vào `self.proposals` từ điển tạo từ khóa `key` và giá trị `value` khi duyệt `(key, value)` trong `self.proposals.items()` và chỉ lấy phần thỏa `value[1].expires_at` lớn hơn `now`. |

<a id="meal_gateway-l173"></a>

### `MockMealGateway.snapshot` ở dòng 173

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [173](../ai-service/rag_app/meal_gateway.py#L173) | `def snapshot(self, owner, authorization=None, plan_id=None):` | Lấy bản mẫu của chủ phiên. Nếu chưa có mẫu, tạo theo fixture hoặc cấu hình demo tương ứng. Khai báo hàm `snapshot()`. Đầu vào gồm `owner` là chủ tài khoản đã xác minh, `authorization` là thông tin xác thực chuyển tiếp, `plan_id`. |
| [174](../ai-service/rag_app/meal_gateway.py#L174) | `with self.lock:` | Mở phạm vi quản lý bằng `self.lock`. Python gọi bước kết thúc của đối tượng khi rời khối, kể cả khi có lỗi. |
| [175](../ai-service/rag_app/meal_gateway.py#L175) | `self._prune()` | Gọi `self._prune()`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [176](../ai-service/rag_app/meal_gateway.py#L176) | `if owner not in self.states:` | Chạy nhánh thụt vào bên dưới khi `owner` không nằm trong `self.states`. |
| [177](../ai-service/rag_app/meal_gateway.py#L177) | `if plan_id:` | Chạy nhánh thụt vào bên dưới khi `plan_id` có giá trị được Python coi là đúng. |
| [178](../ai-service/rag_app/meal_gateway.py#L178) | `raise MealServiceError("NOT_FOUND")` | Dừng đường chạy bình thường và phát lỗi `MealServiceError('NOT_FOUND')`. |
| [179](../ai-service/rag_app/meal_gateway.py#L179) | `if len(self.states) >= 200:` | Chạy nhánh thụt vào bên dưới khi `len(self.states)` lớn hơn hoặc bằng `200`. |
| [180](../ai-service/rag_app/meal_gateway.py#L180) | `del self.states[min(self.states, key=lambda key: self.states[key][0])]` | Xóa `self.states[min(self.states, key=lambda key: self.states[key][0])]` khỏi cấu trúc hoặc phạm vi hiện tại. |
| [181](../ai-service/rag_app/meal_gateway.py#L181) | `profile = NutritionProfile.model_validate(self.fixture["profile"])` | Lưu vào `profile` kết quả kiểm dữ liệu theo lớp Pydantic và chuyển thành đối tượng qua `NutritionProfile.model_validate(self.fixture['profile'])`. |
| [182](../ai-service/rag_app/meal_gateway.py#L182) | `items = [PlanItem.model_validate(row) for row in self.fixture["items"]]` | Lưu vào `items` danh sách tạo từ giá trị `PlanItem.model_validate(row)` khi duyệt `row` trong `self.fixture['items']`. |
| [183–190](../ai-service/rag_app/meal_gateway.py#L183) | `plan = MealPlan( id=str(uuid4()), version=1, profile_version=profile.profile_versi…` | Lưu vào `plan` đối tượng `MealPlan(id=str(uuid4()), version=1, profile_version=profile.profile_version, catalog_version='name…`. |
| [184](../ai-service/rag_app/meal_gateway.py#L184) | `id=str(uuid4()), version=1, profile_version=profile.profile_version,` | ↳ Đưa tham số `id` vào cùng lời gọi. Giá trị là kết quả của lời gọi `str(uuid4())`. |
| [184](../ai-service/rag_app/meal_gateway.py#L184) | `id=str(uuid4()), version=1, profile_version=profile.profile_version,` | ↳ Đưa tham số `version` vào cùng lời gọi. Giá trị là `1`. |
| [184](../ai-service/rag_app/meal_gateway.py#L184) | `id=str(uuid4()), version=1, profile_version=profile.profile_version,` | ↳ Đưa tham số `profile_version` vào cùng lời gọi. Giá trị là `profile.profile_version` (phiên bản hồ sơ). |
| [185](../ai-service/rag_app/meal_gateway.py#L185) | `catalog_version="named-demo-v1" if self.named_demo else "fictional-v1", date=datet…` | ↳ Đưa tham số `catalog_version` vào cùng lời gọi. Giá trị là `'named-demo-v1'` khi `self.named_demo` có giá trị được Python coi là đúng, ngược lại lấy `'fictional-v1'`. |
| [185](../ai-service/rag_app/meal_gateway.py#L185) | `catalog_version="named-demo-v1" if self.named_demo else "fictional-v1", date=datet…` | ↳ Đưa tham số `date` vào cùng lời gọi. Giá trị là kết quả của lời gọi `datetime.now(timezone(timedelta(hours=7))).date()`. |
| [186](../ai-service/rag_app/meal_gateway.py#L186) | `solver_status="NOT_RUN", validation_passed=not self.named_demo,` | ↳ Đưa tham số `solver_status` vào cùng lời gọi. Giá trị là `'NOT_RUN'`. |
| [186](../ai-service/rag_app/meal_gateway.py#L186) | `solver_status="NOT_RUN", validation_passed=not self.named_demo,` | ↳ Đưa tham số `validation_passed` vào cùng lời gọi. Giá trị là kết quả kiểm `self.named_demo` rỗng hoặc sai theo cách Python đánh giá. |
| [187](../ai-service/rag_app/meal_gateway.py#L187) | `checked_constraints=["Cộng số dinh dưỡng của các phần ăn mẫu; chưa kiểm tra phù hợ…` | ↳ Đưa tham số `checked_constraints` vào cùng lời gọi. Giá trị là danh sách `['Cộng số dinh dưỡng của các phần ăn mẫu; chưa kiểm tra phù hợp cá nhân' if self.named_demo else 'Kiểm s…`. |
| [188](../ai-service/rag_app/meal_gateway.py#L188) | `limitations=[self.fixture["notice"]] if self.named_demo else [self.fixture["notice…` | ↳ Đưa tham số `limitations` vào cùng lời gọi. Giá trị là `[self.fixture['notice']]` khi `self.named_demo` có giá trị được Python coi là đúng, ngược lại lấy `[self.fixture['notice'], 'Chưa có dữ liệu xơ, natri và cơ sở sống/chí…`. |
| [189](../ai-service/rag_app/meal_gateway.py#L189) | `target=self.fixture["target"], items=items, totals=sum_nutrients(items),` | ↳ Đưa tham số `target` vào cùng lời gọi. Giá trị là phần tử có khóa hoặc chỉ số `'target'` trong `self.fixture`. |
| [189](../ai-service/rag_app/meal_gateway.py#L189) | `target=self.fixture["target"], items=items, totals=sum_nutrients(items),` | ↳ Đưa tham số `items` vào cùng lời gọi. Giá trị là `items` (các món hoặc các bản ghi đang xét). |
| [189](../ai-service/rag_app/meal_gateway.py#L189) | `target=self.fixture["target"], items=items, totals=sum_nutrients(items),` | ↳ Đưa tham số `totals` vào cùng lời gọi. Giá trị là kết quả cộng số dinh dưỡng các món theo từng chất qua `sum_nutrients(items)`. |
| [191](../ai-service/rag_app/meal_gateway.py#L191) | `self.states[owner] = (time.time(), MealSnapshot(data_mode="mock", profile=profile,…` | Lưu vào `self.states[owner]` bộ giá trị `(time.time(), MealSnapshot(data_mode='mock', profile=profile, plan=plan))`. |
| [192](../ai-service/rag_app/meal_gateway.py#L192) | `value = self.states[owner][1]` | Lưu vào `value` phần tử có khóa hoặc chỉ số `1` trong `self.states[owner]`. |
| [193](../ai-service/rag_app/meal_gateway.py#L193) | `if plan_id and value.plan.id != plan_id:` | Chạy nhánh thụt vào bên dưới khi `plan_id` có giá trị được Python coi là đúng và `value.plan.id` khác `plan_id`. |
| [194](../ai-service/rag_app/meal_gateway.py#L194) | `raise MealServiceError("NOT_FOUND")` | Dừng đường chạy bình thường và phát lỗi `MealServiceError('NOT_FOUND')`. |
| [195](../ai-service/rag_app/meal_gateway.py#L195) | `return value.model_copy(deep=True)` | Kết thúc hàm và trả kết quả tạo bản sao của đối tượng Pydantic qua `value.model_copy(deep=True)`. |

<a id="meal_gateway-l197"></a>

### `MockMealGateway.update_profile` ở dòng 197

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [197](../ai-service/rag_app/meal_gateway.py#L197) | `def update_profile(self, owner, body):` | Cập nhật hồ sơ mẫu theo phiên bản. Bước này giúp mô phỏng tình huống hồ sơ thay đổi làm kế hoạch cũ mất hiệu lực. Khai báo hàm `update_profile()`. Đầu vào gồm `owner` là chủ tài khoản đã xác minh, `body` là dữ liệu đầu vào đã được kiểm. |
| [198](../ai-service/rag_app/meal_gateway.py#L198) | `with self.lock:` | Mở phạm vi quản lý bằng `self.lock`. Python gọi bước kết thúc của đối tượng khi rời khối, kể cả khi có lỗi. |
| [199](../ai-service/rag_app/meal_gateway.py#L199) | `snapshot = self.snapshot(owner)` | Lưu vào `snapshot` kết quả đọc dữ liệu hồ sơ và thực đơn qua `self.snapshot(owner)`. |
| [200](../ai-service/rag_app/meal_gateway.py#L200) | `if body.base_version != snapshot.profile.profile_version:` | Chạy nhánh thụt vào bên dưới khi `body.base_version` khác `snapshot.profile.profile_version`. |
| [201](../ai-service/rag_app/meal_gateway.py#L201) | `raise MealServiceError("STALE_PLAN")` | Dừng đường chạy bình thường và phát lỗi `MealServiceError('STALE_PLAN')`. |
| [202](../ai-service/rag_app/meal_gateway.py#L202) | `values = body.profile.model_dump(by_alias=False)` | Lưu vào `values` kết quả đổi đối tượng Pydantic thành dữ liệu có thể tuần tự hóa qua `body.profile.model_dump(by_alias=False)`. |
| [203](../ai-service/rag_app/meal_gateway.py#L203) | `# Client cannot assert backend eligibility or resolve arbitrary real allergies.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [204–207](../ai-service/rag_app/meal_gateway.py#L204) | `values.update(profile_version=snapshot.profile.profile_version + 1,` | Gộp các giá trị mới và ghi đè khóa đã có bằng `values.update(profile_version=snapshot.profile.profile_version + 1, scope_status='out_of_scope' if…`. |
| [208](../ai-service/rag_app/meal_gateway.py#L208) | `profile = NutritionProfile.model_validate(values)` | Lưu vào `profile` kết quả kiểm dữ liệu theo lớp Pydantic và chuyển thành đối tượng qua `NutritionProfile.model_validate(values)`. |
| [209](../ai-service/rag_app/meal_gateway.py#L209) | `value = snapshot.model_copy(update={"profile": profile})` | Lưu vào `value` kết quả tạo bản sao của đối tượng Pydantic qua `snapshot.model_copy(update={'profile': profile})`. |
| [210–211](../ai-service/rag_app/meal_gateway.py#L210) | `if self.named_demo:` | Chạy nhánh thụt vào bên dưới khi `self.named_demo` có giá trị được Python coi là đúng. |
| [212–213](../ai-service/rag_app/meal_gateway.py#L212) | `value = value.model_copy(update={"plan": snapshot.plan.model_copy(update={` | Lưu vào `value` kết quả tạo bản sao của đối tượng Pydantic qua `value.model_copy(update={'plan': snapshot.plan.model_copy(update={'profile_version': profile.profil…`. |
| [214](../ai-service/rag_app/meal_gateway.py#L214) | `self.states[owner] = (time.time(), value)` | Lưu vào `self.states[owner]` bộ giá trị `(time.time(), value)`. |
| [215](../ai-service/rag_app/meal_gateway.py#L215) | `self.proposals = {key: row for key, row in self.proposals.items() if row[0] != own…` | Lưu vào `self.proposals` từ điển tạo từ khóa `key` và giá trị `row` khi duyệt `(key, row)` trong `self.proposals.items()` và chỉ lấy phần thỏa `row[0]` khác `owner`. |
| [216](../ai-service/rag_app/meal_gateway.py#L216) | `return value.model_copy(deep=True)` | Kết thúc hàm và trả kết quả tạo bản sao của đối tượng Pydantic qua `value.model_copy(deep=True)`. |

<a id="meal_gateway-l218"></a>

### `MockMealGateway.refresh_demo_plan` ở dòng 218

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [218](../ai-service/rag_app/meal_gateway.py#L218) | `def refresh_demo_plan(self, owner):` | Khai báo hàm `refresh_demo_plan()`. Đầu vào gồm `owner` là chủ tài khoản đã xác minh. |
| [219](../ai-service/rag_app/meal_gateway.py#L219) | `with self.lock:` | Mở phạm vi quản lý bằng `self.lock`. Python gọi bước kết thúc của đối tượng khi rời khối, kể cả khi có lỗi. |
| [220](../ai-service/rag_app/meal_gateway.py#L220) | `snapshot = self.snapshot(owner)` | Lưu vào `snapshot` kết quả đọc dữ liệu hồ sơ và thực đơn qua `self.snapshot(owner)`. |
| [221](../ai-service/rag_app/meal_gateway.py#L221) | `profile = snapshot.profile` | Gán `profile` bằng `snapshot.profile` để giữ hồ sơ người dùng. |
| [222](../ai-service/rag_app/meal_gateway.py#L222) | `if profile.scope_status != "eligible":` | Chạy nhánh thụt vào bên dưới khi `profile.scope_status` khác `'eligible'`. |
| [223](../ai-service/rag_app/meal_gateway.py#L223) | `raise MealServiceError("OUT_OF_SCOPE")` | Dừng đường chạy bình thường và phát lỗi `MealServiceError('OUT_OF_SCOPE')`. |
| [224](../ai-service/rag_app/meal_gateway.py#L224) | `if not profile.restrictions_resolved:` | Chạy nhánh thụt vào bên dưới khi `profile.restrictions_resolved` rỗng hoặc sai theo cách Python đánh giá. |
| [225](../ai-service/rag_app/meal_gateway.py#L225) | `raise MealServiceError("PROFILE_INCOMPLETE")` | Dừng đường chạy bình thường và phát lỗi `MealServiceError('PROFILE_INCOMPLETE')`. |
| [226](../ai-service/rag_app/meal_gateway.py#L226) | `if check_plan(snapshot.plan, profile, mock=True):` | Chạy nhánh thụt vào bên dưới khi `check_plan(snapshot.plan, profile, mock=True)` cho kết quả đúng hoặc tìm được dữ liệu. |
| [227](../ai-service/rag_app/meal_gateway.py#L227) | `raise MealServiceError("DATA_INCOMPLETE")` | Dừng đường chạy bình thường và phát lỗi `MealServiceError('DATA_INCOMPLETE')`. |
| [228](../ai-service/rag_app/meal_gateway.py#L228) | `plan = snapshot.plan.model_copy(update={"profile_version": profile.profile_version…` | Lưu vào `plan` kết quả tạo bản sao của đối tượng Pydantic qua `snapshot.plan.model_copy(update={'profile_version': profile.profile_version, 'version': snapshot.pl…`. |
| [229](../ai-service/rag_app/meal_gateway.py#L229) | `value = snapshot.model_copy(update={"plan": plan})` | Lưu vào `value` kết quả tạo bản sao của đối tượng Pydantic qua `snapshot.model_copy(update={'plan': plan})`. |
| [230](../ai-service/rag_app/meal_gateway.py#L230) | `self.states[owner] = (time.time(), value)` | Lưu vào `self.states[owner]` bộ giá trị `(time.time(), value)`. |
| [231](../ai-service/rag_app/meal_gateway.py#L231) | `return value.model_copy(deep=True)` | Kết thúc hàm và trả kết quả tạo bản sao của đối tượng Pydantic qua `value.model_copy(deep=True)`. |

<a id="meal_gateway-l233"></a>

### `MockMealGateway.preview` ở dòng 233

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [233](../ai-service/rag_app/meal_gateway.py#L233) | `def preview(self, owner, request, authorization=None):` | Dựng và kiểm đề xuất đổi món mẫu. Đề xuất là bản thử, có ID, phiên bản và thời gian hết hạn để bước ghi kiểm lại. Khai báo hàm `preview()`. Đầu vào gồm `owner` là chủ tài khoản đã xác minh, `request` là yêu cầu đang xử lý, `authorization` là thông tin xác thực chuyển tiếp. |
| [234](../ai-service/rag_app/meal_gateway.py#L234) | `with self.lock:` | Mở phạm vi quản lý bằng `self.lock`. Python gọi bước kết thúc của đối tượng khi rời khối, kể cả khi có lỗi. |
| [235](../ai-service/rag_app/meal_gateway.py#L235) | `snapshot = self.snapshot(owner, plan_id=request.plan_id)` | Lưu vào `snapshot` kết quả đọc dữ liệu hồ sơ và thực đơn qua `self.snapshot(owner, plan_id=request.plan_id)`. |
| [236](../ai-service/rag_app/meal_gateway.py#L236) | `require_editable(snapshot)` | Gọi `require_editable(snapshot)`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [237](../ai-service/rag_app/meal_gateway.py#L237) | `if request.base_version != snapshot.plan.version:` | Chạy nhánh thụt vào bên dưới khi `request.base_version` khác `snapshot.plan.version`. |
| [238](../ai-service/rag_app/meal_gateway.py#L238) | `raise MealServiceError("STALE_PLAN")` | Dừng đường chạy bình thường và phát lỗi `MealServiceError('STALE_PLAN')`. |
| [239](../ai-service/rag_app/meal_gateway.py#L239) | `original = next((item for item in snapshot.plan.items if item.id == request.item_i…` | Lưu vào `original` kết quả của lời gọi `next((item for item in snapshot.plan.items if item.id == request.item_id), None)`. |
| [240](../ai-service/rag_app/meal_gateway.py#L240) | `if original is None:` | Chạy nhánh thụt vào bên dưới khi `original` chính là `None`. |
| [241](../ai-service/rag_app/meal_gateway.py#L241) | `raise MealServiceError("NOT_FOUND")` | Dừng đường chạy bình thường và phát lỗi `MealServiceError('NOT_FOUND')`. |
| [242](../ai-service/rag_app/meal_gateway.py#L242) | `change = parse_meal_change(request.instruction)` | Lưu vào `change` kết quả đọc yêu cầu đổi món, đổi lượng hoặc đổi chất qua `parse_meal_change(request.instruction)`. |
| [243](../ai-service/rag_app/meal_gateway.py#L243) | `alternatives = [PlanItem.model_validate(row) for row in self.fixture["alternatives…` | Lưu vào `alternatives` danh sách tạo từ giá trị `PlanItem.model_validate(row)` khi duyệt `row` trong `self.fixture['alternatives']`. |
| [244](../ai-service/rag_app/meal_gateway.py#L244) | `amount = change.requested_amount(original)` | Lưu vào `amount` kết quả của lời gọi `change.requested_amount(original)`. |
| [245](../ai-service/rag_app/meal_gateway.py#L245) | `current_amount = decimal(original.amount)` | Lưu vào `current_amount` kết quả của lời gọi `decimal(original.amount)`. |
| [246](../ai-service/rag_app/meal_gateway.py#L246) | `requested_amounts = [amount] if amount is not None else []` | Lưu vào `requested_amounts` `[amount]` khi `amount` khác giá trị `None`, ngược lại lấy `[]`. |
| [247–249](../ai-service/rag_app/meal_gateway.py#L247) | `if not requested_amounts and change.amount is None and change.amount_direction:` | Chạy nhánh thụt vào bên dưới khi `requested_amounts` rỗng hoặc sai theo cách Python đánh giá và `change.amount` chính là `None` và `change.amount_direction` có giá trị được Python coi là đúng. |
| [250](../ai-service/rag_app/meal_gateway.py#L250) | `requested_amounts = [current_amount * (1 + decimal(percent * change.amount_directi…` | Lưu vào `requested_amounts` danh sách tạo từ giá trị `current_amount * (1 + decimal(percent * change.amount_direction) / 10…` khi duyệt `percent` trong `(2, 1)`. |
| [251](../ai-service/rag_app/meal_gateway.py#L251) | `portion_options = []` | Lưu vào `portion_options` danh sách rỗng. |
| [252](../ai-service/rag_app/meal_gateway.py#L252) | `for amount in requested_amounts if change.keep_recipe and not self.named_demo else…` | Lần lượt lấy `amount` từ `requested_amounts if change.keep_recipe and (not self.named_demo) else []` và chạy cùng khối lệnh cho mỗi lượt. |
| [253](../ai-service/rag_app/meal_gateway.py#L253) | `if not 0 < amount != current_amount:` | Chạy nhánh thụt vào bên dưới khi điều kiện `0 < amount != current_amount` sai. |
| [254](../ai-service/rag_app/meal_gateway.py#L254) | `continue` | Bỏ phần còn lại của lượt lặp hiện tại và sang phần tử tiếp theo. |
| [255–256](../ai-service/rag_app/meal_gateway.py#L255) | `# The mathematical fixture defines an additive, fictional portion.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [257](../ai-service/rag_app/meal_gateway.py#L257) | `ratio = amount / current_amount` | Lưu vào `ratio` `amount` chia cho `current_amount`. |
| [258–261](../ai-service/rag_app/meal_gateway.py#L258) | `nutrients = Nutrients(**{ key: None if value is None else float(decimal(value) * r…` | Lưu vào `nutrients` đối tượng `Nutrients(**{key: None if value is None else float(decimal(value) * ratio) for key, value in origin…`. |
| [262](../ai-service/rag_app/meal_gateway.py#L262) | `portion_options.append(original.model_copy(update={"amount": float(amount), "nutri…` | Thêm một phần tử vào cuối danh sách bằng `portion_options.append(original.model_copy(update={'amount': float(amount), 'nutrients': nutrients}…`. |
| [263](../ai-service/rag_app/meal_gateway.py#L263) | `for replacement in portion_options + alternatives:` | Lần lượt lấy `replacement` từ `portion_options + alternatives` và chạy cùng khối lệnh cho mỗi lượt. |
| [264](../ai-service/rag_app/meal_gateway.py#L264) | `if replacement.meal_type != original.meal_type:` | Chạy nhánh thụt vào bên dưới khi `replacement.meal_type` khác `original.meal_type`. |
| [265](../ai-service/rag_app/meal_gateway.py#L265) | `continue` | Bỏ phần còn lại của lượt lặp hiện tại và sang phần tử tiếp theo. |
| [266](../ai-service/rag_app/meal_gateway.py#L266) | `replacement = replacement.model_copy(update={"id": original.id})` | Lưu vào `replacement` kết quả tạo bản sao của đối tượng Pydantic qua `replacement.model_copy(update={'id': original.id})`. |
| [267](../ai-service/rag_app/meal_gateway.py#L267) | `if replacement == original:` | Chạy nhánh thụt vào bên dưới khi `replacement` bằng `original`. |
| [268](../ai-service/rag_app/meal_gateway.py#L268) | `continue` | Bỏ phần còn lại của lượt lặp hiện tại và sang phần tử tiếp theo. |
| [269](../ai-service/rag_app/meal_gateway.py#L269) | `items = [replacement if item.id == original.id else item for item in snapshot.plan…` | Lưu vào `items` danh sách tạo từ giá trị `replacement if item.id == original.id else item` khi duyệt `item` trong `snapshot.plan.items`. |
| [270](../ai-service/rag_app/meal_gateway.py#L270) | `values = snapshot.plan.model_dump(by_alias=False)` | Lưu vào `values` kết quả đổi đối tượng Pydantic thành dữ liệu có thể tuần tự hóa qua `snapshot.plan.model_dump(by_alias=False)`. |
| [271](../ai-service/rag_app/meal_gateway.py#L271) | `values.update(version=snapshot.plan.version + 1, items=items, totals=sum_nutrients…` | Gộp các giá trị mới và ghi đè khóa đã có bằng `values.update(version=snapshot.plan.version + 1, items=items, totals=sum_nutrients(items))`. |
| [272](../ai-service/rag_app/meal_gateway.py#L272) | `plan = MealPlan.model_validate(values)` | Lưu vào `plan` kết quả kiểm dữ liệu theo lớp Pydantic và chuyển thành đối tượng qua `MealPlan.model_validate(values)`. |
| [273](../ai-service/rag_app/meal_gateway.py#L273) | `if not change.matches(original, replacement, snapshot.plan, plan) or check_plan(pl…` | Chạy nhánh thụt vào bên dưới khi `change.matches(original, replacement, snapshot.plan, plan)` rỗng hoặc sai theo cách Python đánh giá hoặc `check_plan(plan, snapshot.profile, mock=True)` cho kết quả đúng hoặc tìm được dữ liệu. |
| [274](../ai-service/rag_app/meal_gateway.py#L274) | `continue` | Bỏ phần còn lại của lượt lặp hiện tại và sang phần tử tiếp theo. |
| [275–279](../ai-service/rag_app/meal_gateway.py#L275) | `proposal = SwapProposal( id=uuid4(), plan_id=plan.id, base_version=request.base_ve…` | Lưu vào `proposal` đối tượng `SwapProposal(id=uuid4(), plan_id=plan.id, base_version=request.base_version, profile_version=snapsh…`. |
| [276](../ai-service/rag_app/meal_gateway.py#L276) | `id=uuid4(), plan_id=plan.id, base_version=request.base_version,` | ↳ Đưa tham số `id` vào cùng lời gọi. Giá trị là kết quả tạo mã UUID mới qua `uuid4()`. |
| [276](../ai-service/rag_app/meal_gateway.py#L276) | `id=uuid4(), plan_id=plan.id, base_version=request.base_version,` | ↳ Đưa tham số `plan_id` vào cùng lời gọi. Giá trị là `plan.id`. |
| [276](../ai-service/rag_app/meal_gateway.py#L276) | `id=uuid4(), plan_id=plan.id, base_version=request.base_version,` | ↳ Đưa tham số `base_version` vào cùng lời gọi. Giá trị là `request.base_version` (phiên bản thực đơn lúc đề xuất). |
| [277](../ai-service/rag_app/meal_gateway.py#L277) | `profile_version=snapshot.profile.profile_version, changed_item_id=original.id,` | ↳ Đưa tham số `profile_version` vào cùng lời gọi. Giá trị là `snapshot.profile.profile_version` (phiên bản hồ sơ). |
| [277](../ai-service/rag_app/meal_gateway.py#L277) | `profile_version=snapshot.profile.profile_version, changed_item_id=original.id,` | ↳ Đưa tham số `changed_item_id` vào cùng lời gọi. Giá trị là `original.id`. |
| [278](../ai-service/rag_app/meal_gateway.py#L278) | `expires_at=time.time() + 300, data_mode="mock", plan=plan,` | ↳ Đưa tham số `expires_at` vào cùng lời gọi. Giá trị là `time.time()` cộng với `300`. |
| [278](../ai-service/rag_app/meal_gateway.py#L278) | `expires_at=time.time() + 300, data_mode="mock", plan=plan,` | ↳ Đưa tham số `data_mode` vào cùng lời gọi. Giá trị là `'mock'`. |
| [278](../ai-service/rag_app/meal_gateway.py#L278) | `expires_at=time.time() + 300, data_mode="mock", plan=plan,` | ↳ Đưa tham số `plan` vào cùng lời gọi. Giá trị là `plan` (thực đơn hoặc cấu hình cho thao tác hiện tại). |
| [280](../ai-service/rag_app/meal_gateway.py#L280) | `validate_proposal(snapshot, request, proposal)` | Gọi `validate_proposal(snapshot, request, proposal)`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [281](../ai-service/rag_app/meal_gateway.py#L281) | `if len(self.proposals) >= 500:` | Chạy nhánh thụt vào bên dưới khi `len(self.proposals)` lớn hơn hoặc bằng `500`. |
| [282](../ai-service/rag_app/meal_gateway.py#L282) | `del self.proposals[min(self.proposals, key=lambda key: self.proposals[key][1].expi…` | Xóa `self.proposals[min(self.proposals, key=lambda key: self.proposals[key…` khỏi cấu trúc hoặc phạm vi hiện tại. |
| [283](../ai-service/rag_app/meal_gateway.py#L283) | `self.proposals[str(proposal.id)] = (owner, proposal.model_copy(deep=True))` | Lưu vào `self.proposals[str(proposal.id)]` bộ giá trị `(owner, proposal.model_copy(deep=True))`. |
| [284](../ai-service/rag_app/meal_gateway.py#L284) | `return proposal` | Kết thúc hàm và trả `proposal` (đề xuất đang chờ áp dụng). |
| [285](../ai-service/rag_app/meal_gateway.py#L285) | `raise MealServiceError("NO_FEASIBLE_PLAN")` | Dừng đường chạy bình thường và phát lỗi `MealServiceError('NO_FEASIBLE_PLAN')`. |

<a id="meal_gateway-l287"></a>

### `MockMealGateway.apply` ở dòng 287

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [287](../ai-service/rag_app/meal_gateway.py#L287) | `def apply(self, owner, request, authorization=None):` | Xác nhận proposal demo theo chủ sở hữu. Kiểm còn hạn và phiên bản gốc rồi mới ghi kế hoạch mẫu mới. Khai báo hàm `apply()`. Đầu vào gồm `owner` là chủ tài khoản đã xác minh, `request` là yêu cầu đang xử lý, `authorization` là thông tin xác thực chuyển tiếp. |
| [288](../ai-service/rag_app/meal_gateway.py#L288) | `with self.lock:` | Mở phạm vi quản lý bằng `self.lock`. Python gọi bước kết thúc của đối tượng khi rời khối, kể cả khi có lỗi. |
| [289](../ai-service/rag_app/meal_gateway.py#L289) | `entry = self.proposals.get(str(request.proposal_id))` | Lưu vào `entry` giá trị của khóa `str(request.proposal_id)` trong `self.proposals`, thiếu khóa thì nhận `None`. |
| [290](../ai-service/rag_app/meal_gateway.py#L290) | `if entry is None or entry[0] != owner:` | Chạy nhánh thụt vào bên dưới khi `entry` chính là `None` hoặc `entry[0]` khác `owner`. |
| [291](../ai-service/rag_app/meal_gateway.py#L291) | `raise MealServiceError("NOT_FOUND")` | Dừng đường chạy bình thường và phát lỗi `MealServiceError('NOT_FOUND')`. |
| [292](../ai-service/rag_app/meal_gateway.py#L292) | `proposal = entry[1]` | Lưu vào `proposal` phần tử có khóa hoặc chỉ số `1` trong `entry`. |
| [293](../ai-service/rag_app/meal_gateway.py#L293) | `if proposal.expires_at <= time.time():` | Chạy nhánh thụt vào bên dưới khi `proposal.expires_at` nhỏ hơn hoặc bằng `time.time()`. |
| [294](../ai-service/rag_app/meal_gateway.py#L294) | `raise MealServiceError("PROPOSAL_EXPIRED")` | Dừng đường chạy bình thường và phát lỗi `MealServiceError('PROPOSAL_EXPIRED')`. |
| [295](../ai-service/rag_app/meal_gateway.py#L295) | `if request.plan_id != proposal.plan_id or request.base_version != proposal.base_ve…` | Chạy nhánh thụt vào bên dưới khi `request.plan_id` khác `proposal.plan_id` hoặc `request.base_version` khác `proposal.base_version`. |
| [296](../ai-service/rag_app/meal_gateway.py#L296) | `raise MealServiceError("STALE_PLAN")` | Dừng đường chạy bình thường và phát lỗi `MealServiceError('STALE_PLAN')`. |
| [297](../ai-service/rag_app/meal_gateway.py#L297) | `snapshot = self.snapshot(owner, plan_id=request.plan_id)` | Lưu vào `snapshot` kết quả đọc dữ liệu hồ sơ và thực đơn qua `self.snapshot(owner, plan_id=request.plan_id)`. |
| [298–300](../ai-service/rag_app/meal_gateway.py#L298) | `validate_proposal(snapshot, SwapRequest( plan_id=request.plan_id, base_version=req…` | Gọi `validate_proposal(snapshot, SwapRequest(plan_id=request.plan_id, base_version=request.base_version, ite…`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [301](../ai-service/rag_app/meal_gateway.py#L301) | `value = snapshot.model_copy(update={"plan": proposal.plan.model_copy(deep=True)})` | Lưu vào `value` kết quả tạo bản sao của đối tượng Pydantic qua `snapshot.model_copy(update={'plan': proposal.plan.model_copy(deep=True)})`. |
| [302](../ai-service/rag_app/meal_gateway.py#L302) | `self.states[owner] = (time.time(), value)` | Lưu vào `self.states[owner]` bộ giá trị `(time.time(), value)`. |
| [303](../ai-service/rag_app/meal_gateway.py#L303) | `del self.proposals[str(request.proposal_id)]` | Xóa `self.proposals[str(request.proposal_id)]` khỏi cấu trúc hoặc phạm vi hiện tại. |
| [304](../ai-service/rag_app/meal_gateway.py#L304) | `return value.model_copy(deep=True)` | Kết thúc hàm và trả kết quả tạo bản sao của đối tượng Pydantic qua `value.model_copy(deep=True)`. |

<a id="meal_gateway-l307"></a>

### `HttpMealGateway` ở dòng 307

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [307](../ai-service/rag_app/meal_gateway.py#L307) | `class HttpMealGateway(DisabledMealGateway):` | Adapter HTTP cho dữ liệu thật. Các phương thức ở lớp này chuyển dữ liệu qua địa chỉ backend cài sẵn. Khai báo lớp `HttpMealGateway` kế thừa `DisabledMealGateway`. |
| [308](../ai-service/rag_app/meal_gateway.py#L308) | `mode = "http"` | Lưu vào `mode` `'http'`. |

<a id="meal_gateway-l310"></a>

### `HttpMealGateway.__init__` ở dòng 310

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [310](../ai-service/rag_app/meal_gateway.py#L310) | `def __init__(self, settings, transport=None):` | Khai báo hàm `__init__()`. Đầu vào gồm `settings` là cấu hình dịch vụ, `transport`. |
| [311–314](../ai-service/rag_app/meal_gateway.py#L311) | `self.client = httpx.Client( base_url=settings.meal_api_base_url.rstrip("/") + "/",…` | Lưu vào `self.client` đối tượng `httpx.Client(base_url=settings.meal_api_base_url.rstrip('/') + '/', timeout=settings.meal_api_timeo…`. |
| [315](../ai-service/rag_app/meal_gateway.py#L315) | `self.last_success = 0` | Lưu vào `self.last_success` `0`. |

<a id="meal_gateway-l317"></a>

### `HttpMealGateway.status` ở dòng 317

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [317](../ai-service/rag_app/meal_gateway.py#L317) | `def status(self):` | Khai báo hàm `status()`. |
| [318](../ai-service/rag_app/meal_gateway.py#L318) | `return {"mode": self.mode, "configured": True, "connected": time.monotonic() - sel…` | Kết thúc hàm và trả từ điển có `'mode'` lấy từ `self.mode`, `'configured'` lấy từ `True`, `'connected'` lấy từ `time.monotonic() - self.last_success < 60 i…`. |
| [320](../ai-service/rag_app/meal_gateway.py#L320) | `@staticmethod` | Hàm nằm trong lớp và không nhận `self` tự động. |

<a id="meal_gateway-l321"></a>

### `HttpMealGateway._clean_unset_profile_zeros` ở dòng 321

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [321](../ai-service/rag_app/meal_gateway.py#L321) | `def _clean_unset_profile_zeros(payload):` | Chuẩn hóa các số 0 được backend dùng làm dấu chưa khai trong một số trường hồ sơ trước khi tạo đối tượng Python. Khai báo hàm `_clean_unset_profile_zeros()`. Đầu vào gồm `payload`. |
| [322](../ai-service/rag_app/meal_gateway.py#L322) | `if not isinstance(payload, dict):` | Chạy nhánh thụt vào bên dưới khi `isinstance(payload, dict)` rỗng hoặc sai theo cách Python đánh giá. |
| [323](../ai-service/rag_app/meal_gateway.py#L323) | `return payload` | Kết thúc hàm và trả `payload`. |
| [324](../ai-service/rag_app/meal_gateway.py#L324) | `profile = payload.get("profile")` | Lưu vào `profile` giá trị của khóa `'profile'` trong `payload`, thiếu khóa thì nhận `None`. |
| [325](../ai-service/rag_app/meal_gateway.py#L325) | `if not isinstance(profile, dict):` | Chạy nhánh thụt vào bên dưới khi `isinstance(profile, dict)` rỗng hoặc sai theo cách Python đánh giá. |
| [326](../ai-service/rag_app/meal_gateway.py#L326) | `return payload` | Kết thúc hàm và trả `payload`. |
| [327](../ai-service/rag_app/meal_gateway.py#L327) | `cleaned_profile = dict(profile)` | Lưu vào `cleaned_profile` kết quả của lời gọi `dict(profile)`. |
| [328](../ai-service/rag_app/meal_gateway.py#L328) | `changed = False` | Lưu vào `changed` `False`. |
| [329](../ai-service/rag_app/meal_gateway.py#L329) | `for key in ("age", "height", "weight", "targetWeight"):` | Lần lượt lấy `key` từ `('age', 'height', 'weight', 'targetWeight')` và chạy cùng khối lệnh cho mỗi lượt. |
| [330](../ai-service/rag_app/meal_gateway.py#L330) | `value = cleaned_profile.get(key)` | Lưu vào `value` giá trị của khóa `key` trong `cleaned_profile`, thiếu khóa thì nhận `None`. |
| [331](../ai-service/rag_app/meal_gateway.py#L331) | `if isinstance(value, (int, float)) and not isinstance(value, bool) and value == 0:` | Chạy nhánh thụt vào bên dưới khi `isinstance(value, (int, float))` cho kết quả đúng hoặc tìm được dữ liệu và `isinstance(value, bool)` rỗng hoặc sai theo cách Python đánh giá và `value` bằng `0`. |
| [332](../ai-service/rag_app/meal_gateway.py#L332) | `cleaned_profile[key] = None` | Lưu vào `cleaned_profile[key]` `None`, tức chưa có giá trị. |
| [333](../ai-service/rag_app/meal_gateway.py#L333) | `changed = True` | Lưu vào `changed` `True`. |
| [334](../ai-service/rag_app/meal_gateway.py#L334) | `if not changed:` | Chạy nhánh thụt vào bên dưới khi `changed` rỗng hoặc sai theo cách Python đánh giá. |
| [335](../ai-service/rag_app/meal_gateway.py#L335) | `return payload` | Kết thúc hàm và trả `payload`. |
| [336](../ai-service/rag_app/meal_gateway.py#L336) | `return {**payload, "profile": cleaned_profile}` | Kết thúc hàm và trả từ điển có gộp từ `payload`, `'profile'` lấy từ `cleaned_profile`. |

<a id="meal_gateway-l338"></a>

### `HttpMealGateway._request` ở dòng 338

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [338](../ai-service/rag_app/meal_gateway.py#L338) | `def _request(self, method, path, authorization, model, **kwargs):` | Gửi request kèm xác thực, chuyển mã lỗi và kiểm JSON theo schema `model`. Khi dữ liệu bất thường, đưa về lỗi thống nhất để tầng chat xử lý. Khai báo hàm `_request()`. Đầu vào gồm `method`, `path`, `authorization` là thông tin xác thực chuyển tiếp, `model`. |
| [339](../ai-service/rag_app/meal_gateway.py#L339) | `if not authorization or not authorization.startswith("Bearer ") or not authorizati…` | Chạy nhánh thụt vào bên dưới khi `authorization` rỗng hoặc sai theo cách Python đánh giá hoặc `authorization.startswith('Bearer ')` rỗng hoặc sai theo cách Python đánh giá hoặc `authorization[7:].strip()` rỗng hoặc sai theo cách Python đánh giá hoặc `'\n'` nằm trong `authorization` hoặc `'\r'` nằm trong `authorization`. |
| [340](../ai-service/rag_app/meal_gateway.py#L340) | `raise MealServiceError("AUTH_REQUIRED")` | Dừng đường chạy bình thường và phát lỗi `MealServiceError('AUTH_REQUIRED')`. |
| [341](../ai-service/rag_app/meal_gateway.py#L341) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [342](../ai-service/rag_app/meal_gateway.py#L342) | `headers = {"Authorization": authorization}` | Lưu vào `headers` từ điển có `'Authorization'` lấy từ `authorization`. |
| [343](../ai-service/rag_app/meal_gateway.py#L343) | `response = self.client.request(method, path, headers=headers, **kwargs)` | Lưu vào `response` kết quả của lời gọi `self.client.request(method, path, headers=headers, **kwargs)`. |
| [344](../ai-service/rag_app/meal_gateway.py#L344) | `if response.status_code >= 300:` | Chạy nhánh thụt vào bên dưới khi `response.status_code` lớn hơn hoặc bằng `300`. |
| [345](../ai-service/rag_app/meal_gateway.py#L345) | `code = {401: "AUTH_REQUIRED", 403: "NOT_FOUND", 404: "NOT_FOUND", 409: "STALE_PLAN…` | Lưu vào `code` giá trị của khóa `response.status_code` trong `{401: 'AUTH_REQUIRED', 403: 'NOT_FOUND', 404: 'NOT_FOUND', 409: 'STAL…`, dùng `'SERVICE_UNAVAILABLE'` nếu thiếu khóa. |
| [346](../ai-service/rag_app/meal_gateway.py#L346) | `if response.status_code in {409, 422}:` | Chạy nhánh thụt vào bên dưới khi `response.status_code` nằm trong `{409, 422}`. |
| [347](../ai-service/rag_app/meal_gateway.py#L347) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [348](../ai-service/rag_app/meal_gateway.py#L348) | `code = response.json().get("code", code)` | Lưu vào `code` giá trị của khóa `'code'` trong `response.json()`, dùng `code` nếu thiếu khóa. |
| [349](../ai-service/rag_app/meal_gateway.py#L349) | `except (ValueError, AttributeError):` | Đón lỗi `(ValueError, AttributeError)`, rồi chạy phần xử lý bên dưới. |
| [350](../ai-service/rag_app/meal_gateway.py#L350) | `pass` | Để nguyên khối trống một cách hợp lệ trong Python. |
| [351](../ai-service/rag_app/meal_gateway.py#L351) | `raise MealServiceError(code)` | Dừng đường chạy bình thường và phát lỗi `MealServiceError(code)`. |
| [352](../ai-service/rag_app/meal_gateway.py#L352) | `raw_payload = response.json()` | Lưu vào `raw_payload` kết quả của lời gọi `response.json()`. |
| [353](../ai-service/rag_app/meal_gateway.py#L353) | `if model is MealSnapshot:` | Chạy nhánh thụt vào bên dưới khi `model` chính là `MealSnapshot`. |
| [354](../ai-service/rag_app/meal_gateway.py#L354) | `raw_payload = self._clean_unset_profile_zeros(raw_payload)` | Lưu vào `raw_payload` kết quả của lời gọi `self._clean_unset_profile_zeros(raw_payload)`. |
| [355](../ai-service/rag_app/meal_gateway.py#L355) | `value = model.model_validate(raw_payload)` | Lưu vào `value` kết quả kiểm dữ liệu theo lớp Pydantic và chuyển thành đối tượng qua `model.model_validate(raw_payload)`. |
| [356](../ai-service/rag_app/meal_gateway.py#L356) | `if value.data_mode != "http":` | Chạy nhánh thụt vào bên dưới khi `value.data_mode` khác `'http'`. |
| [357](../ai-service/rag_app/meal_gateway.py#L357) | `raise MealServiceError("SERVICE_UNAVAILABLE")` | Dừng đường chạy bình thường và phát lỗi `MealServiceError('SERVICE_UNAVAILABLE')`. |
| [358](../ai-service/rag_app/meal_gateway.py#L358) | `if isinstance(value, MealSnapshot) and value.plan.solver_status not in {"OPTIMAL",…` | Chạy nhánh thụt vào bên dưới khi `isinstance(value, MealSnapshot)` cho kết quả đúng hoặc tìm được dữ liệu và `value.plan.solver_status` không nằm trong `{'OPTIMAL', 'FEASIBLE'}`. |
| [359](../ai-service/rag_app/meal_gateway.py#L359) | `raise MealServiceError({"INFEASIBLE": "NO_FEASIBLE_PLAN", "UNKNOWN": "SOLVER_UNRES…` | Dừng đường chạy bình thường và phát lỗi `MealServiceError({'INFEASIBLE': 'NO_FEASIBLE_PLAN', 'UNKNOWN': 'SOLVER_UNRESOLVED', 'MODEL_INVALID': 'MO…`. |
| [360](../ai-service/rag_app/meal_gateway.py#L360) | `self.last_success = time.monotonic()` | Lưu vào `self.last_success` kết quả lấy mốc đồng hồ tăng đều để tính thời hạn qua `time.monotonic()`. |
| [361](../ai-service/rag_app/meal_gateway.py#L361) | `return value` | Kết thúc hàm và trả `value`. |
| [362](../ai-service/rag_app/meal_gateway.py#L362) | `except (httpx.HTTPError, ValueError, ValidationError) as error:` | Đón lỗi `(httpx.HTTPError, ValueError, ValidationError)` và gán lỗi vào `error`, rồi chạy phần xử lý bên dưới. |
| [363](../ai-service/rag_app/meal_gateway.py#L363) | `raise MealServiceError("SERVICE_UNAVAILABLE") from error` | Dừng đường chạy bình thường và phát lỗi `MealServiceError('SERVICE_UNAVAILABLE')`, giữ lỗi gốc `error` làm nguyên nhân. |

<a id="meal_gateway-l365"></a>

### `HttpMealGateway.snapshot` ở dòng 365

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [365](../ai-service/rag_app/meal_gateway.py#L365) | `def snapshot(self, owner, authorization=None, plan_id=None, *, plan_date=None):` | Đọc snapshot bằng đường `me/meal-context` tương đối với base URL. Tham số có thể gồm ID thực đơn và/hoặc ngày cần đọc. Khai báo hàm `snapshot()`. Đầu vào gồm `owner` là chủ tài khoản đã xác minh, `authorization` là thông tin xác thực chuyển tiếp, `plan_id`, `plan_date`. |
| [366](../ai-service/rag_app/meal_gateway.py#L366) | `params = {"planId": plan_id} if plan_id else {}` | Lưu vào `params` `{'planId': plan_id}` khi `plan_id` có giá trị được Python coi là đúng, ngược lại lấy `{}`. |
| [367](../ai-service/rag_app/meal_gateway.py#L367) | `if plan_date is not None:` | Chạy nhánh thụt vào bên dưới khi `plan_date` khác giá trị `None`. |
| [368](../ai-service/rag_app/meal_gateway.py#L368) | `params["planDate"] = plan_date.isoformat()` | Lưu vào `params['planDate']` kết quả đổi ngày hoặc giờ sang chuỗi dạng ISO qua `plan_date.isoformat()`. |
| [369](../ai-service/rag_app/meal_gateway.py#L369) | `value = self._request("GET", "me/meal-context", authorization, MealSnapshot, param…` | Lưu vào `value` kết quả của lời gọi `self._request('GET', 'me/meal-context', authorization, MealSnapshot, params=params)`. |
| [370](../ai-service/rag_app/meal_gateway.py#L370) | `if plan_date is not None and value.plan.date != plan_date:` | Chạy nhánh thụt vào bên dưới khi `plan_date` khác giá trị `None` và `value.plan.date` khác `plan_date`. |
| [371](../ai-service/rag_app/meal_gateway.py#L371) | `raise MealServiceError("DATA_INCOMPLETE")` | Dừng đường chạy bình thường và phát lỗi `MealServiceError('DATA_INCOMPLETE')`. |
| [372](../ai-service/rag_app/meal_gateway.py#L372) | `if plan_date is None and plan_id and value.plan.id != plan_id:` | Chạy nhánh thụt vào bên dưới khi `plan_date` chính là `None` và `plan_id` có giá trị được Python coi là đúng và `value.plan.id` khác `plan_id`. |
| [373](../ai-service/rag_app/meal_gateway.py#L373) | `raise MealServiceError("NOT_FOUND")` | Dừng đường chạy bình thường và phát lỗi `MealServiceError('NOT_FOUND')`. |
| [374](../ai-service/rag_app/meal_gateway.py#L374) | `if value.profile.scope_status == "unknown":` | Chạy nhánh thụt vào bên dưới khi `value.profile.scope_status` bằng `'unknown'`. |
| [375](../ai-service/rag_app/meal_gateway.py#L375) | `enriched = self._enrich_profile_from_user_service(owner, authorization, value.prof…` | Lưu vào `enriched` kết quả của lời gọi `self._enrich_profile_from_user_service(owner, authorization, value.profile)`. |
| [376](../ai-service/rag_app/meal_gateway.py#L376) | `if enriched is not value.profile:` | Chạy nhánh thụt vào bên dưới khi `enriched` khác giá trị `value.profile`. |
| [377](../ai-service/rag_app/meal_gateway.py#L377) | `return value.model_copy(update={"profile": enriched})` | Kết thúc hàm và trả kết quả tạo bản sao của đối tượng Pydantic qua `value.model_copy(update={'profile': enriched})`. |
| [378](../ai-service/rag_app/meal_gateway.py#L378) | `return value` | Kết thúc hàm và trả `value`. |

<a id="meal_gateway-l380"></a>

### `HttpMealGateway._enrich_profile_from_user_service` ở dòng 380

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [380](../ai-service/rag_app/meal_gateway.py#L380) | `def _enrich_profile_from_user_service(self, owner, authorization, profile):` | Khi trạng thái phạm vi cần bổ sung, thử làm giàu thông tin hồ sơ từ User Service với chủ thể hiện tại. Khai báo hàm `_enrich_profile_from_user_service()`. Đầu vào gồm `owner` là chủ tài khoản đã xác minh, `authorization` là thông tin xác thực chuyển tiếp, `profile` là hồ sơ người dùng. |
| [381](../ai-service/rag_app/meal_gateway.py#L381) | `"""Infer scopeStatus from User Service when backend meal-context leaves scopeStatu…` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [382](../ai-service/rag_app/meal_gateway.py#L382) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [383](../ai-service/rag_app/meal_gateway.py#L383) | `user_profile = self.profile_snapshot(owner, authorization)` | Lưu vào `user_profile` kết quả đọc hồ sơ tài khoản qua API đã kết nối qua `self.profile_snapshot(owner, authorization)`. |
| [384](../ai-service/rag_app/meal_gateway.py#L384) | `except MealServiceError:` | Đón lỗi `MealServiceError`, rồi chạy phần xử lý bên dưới. |
| [385](../ai-service/rag_app/meal_gateway.py#L385) | `return profile` | Kết thúc hàm và trả `profile` (hồ sơ người dùng). |
| [386](../ai-service/rag_app/meal_gateway.py#L386) | `if user_profile is None:` | Chạy nhánh thụt vào bên dưới khi `user_profile` chính là `None`. |
| [387](../ai-service/rag_app/meal_gateway.py#L387) | `return profile` | Kết thúc hàm và trả `profile` (hồ sơ người dùng). |
| [388](../ai-service/rag_app/meal_gateway.py#L388) | `merged = {}` | Lưu vào `merged` từ điển rỗng `{}`. |
| [389](../ai-service/rag_app/meal_gateway.py#L389) | `if user_profile.scope_status != "unknown":` | Chạy nhánh thụt vào bên dưới khi `user_profile.scope_status` khác `'unknown'`. |
| [390](../ai-service/rag_app/meal_gateway.py#L390) | `merged["scope_status"] = user_profile.scope_status` | Gán `merged['scope_status']` bằng `user_profile.scope_status`. |
| [391](../ai-service/rag_app/meal_gateway.py#L391) | `for field in ("age", "gender", "height", "weight", "target_weight", "activity_leve…` | Lần lượt lấy `field` từ `('age', 'gender', 'height', 'weight', 'target_weight', 'activity_level', 'goal')` và chạy cùng khối lệnh cho mỗi lượt. |
| [392](../ai-service/rag_app/meal_gateway.py#L392) | `if getattr(profile, field) is None and getattr(user_profile, field) is not None:` | Chạy nhánh thụt vào bên dưới khi `getattr(profile, field)` chính là `None` và `getattr(user_profile, field)` khác giá trị `None`. |
| [393](../ai-service/rag_app/meal_gateway.py#L393) | `merged[field] = getattr(user_profile, field)` | Lưu vào `merged[field]` kết quả đọc thuộc tính theo tên và có thể trả giá trị mặc định qua `getattr(user_profile, field)`. |
| [394](../ai-service/rag_app/meal_gateway.py#L394) | `if not profile.preferences and user_profile.preferences:` | Chạy nhánh thụt vào bên dưới khi `profile.preferences` rỗng hoặc sai theo cách Python đánh giá và `user_profile.preferences` có giá trị được Python coi là đúng. |
| [395](../ai-service/rag_app/meal_gateway.py#L395) | `merged["preferences"] = list(user_profile.preferences)` | Lưu vào `merged['preferences']` kết quả của lời gọi `list(user_profile.preferences)`. |
| [396](../ai-service/rag_app/meal_gateway.py#L396) | `return profile.model_copy(update=merged) if merged else profile` | Kết thúc hàm và trả `profile.model_copy(update=merged)` khi `merged` có giá trị được Python coi là đúng, ngược lại lấy `profile`. |

<a id="meal_gateway-l398"></a>

### `HttpMealGateway.profile_snapshot` ở dòng 398

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [398](../ai-service/rag_app/meal_gateway.py#L398) | `def profile_snapshot(self, owner, authorization=None):` | Đọc hồ sơ từ API riêng nếu không có snapshot thực đơn phù hợp. Bước này vẫn cần xác thực thật của chủ phiên. Khai báo hàm `profile_snapshot()`. Đầu vào gồm `owner` là chủ tài khoản đã xác minh, `authorization` là thông tin xác thực chuyển tiếp. |
| [399](../ai-service/rag_app/meal_gateway.py#L399) | `"""Read authenticated User Service profile when no daily meal plan exists yet."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [400](../ai-service/rag_app/meal_gateway.py#L400) | `if not authorization or not authorization.startswith("Bearer ") or not authorizati…` | Chạy nhánh thụt vào bên dưới khi `authorization` rỗng hoặc sai theo cách Python đánh giá hoặc `authorization.startswith('Bearer ')` rỗng hoặc sai theo cách Python đánh giá hoặc `authorization[7:].strip()` rỗng hoặc sai theo cách Python đánh giá hoặc `'\n'` nằm trong `authorization` hoặc `'\r'` nằm trong `authorization`. |
| [401](../ai-service/rag_app/meal_gateway.py#L401) | `raise MealServiceError("AUTH_REQUIRED")` | Dừng đường chạy bình thường và phát lỗi `MealServiceError('AUTH_REQUIRED')`. |
| [402](../ai-service/rag_app/meal_gateway.py#L402) | `base_path = str(self.client.base_url).rstrip("/")` | Lưu vào `base_path` kết quả của lời gọi `str(self.client.base_url).rstrip('/')`. |
| [403](../ai-service/rag_app/meal_gateway.py#L403) | `if base_path.endswith("/api/internal"):` | Chạy nhánh thụt vào bên dưới khi `base_path.endswith('/api/internal')` cho kết quả đúng hoặc tìm được dữ liệu. |
| [404](../ai-service/rag_app/meal_gateway.py#L404) | `path = "../me/profile"` | Lưu vào `path` `'../me/profile'`. |
| [405](../ai-service/rag_app/meal_gateway.py#L405) | `elif base_path.endswith("/api"):` | Chạy nhánh thụt vào bên dưới khi `base_path.endswith('/api')` cho kết quả đúng hoặc tìm được dữ liệu. |
| [406](../ai-service/rag_app/meal_gateway.py#L406) | `path = "me/profile"` | Lưu vào `path` `'me/profile'`. |
| [407](../ai-service/rag_app/meal_gateway.py#L407) | `else:` | Chạy nhánh này khi điều kiện hoặc các nhánh ở trên không chọn khối khác. |
| [408](../ai-service/rag_app/meal_gateway.py#L408) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [409](../ai-service/rag_app/meal_gateway.py#L409) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [410](../ai-service/rag_app/meal_gateway.py#L410) | `response = self.client.request("GET", path, headers={"Authorization": authorizatio…` | Lưu vào `response` kết quả của lời gọi `self.client.request('GET', path, headers={'Authorization': authorization})`. |
| [411](../ai-service/rag_app/meal_gateway.py#L411) | `if response.status_code >= 300:` | Chạy nhánh thụt vào bên dưới khi `response.status_code` lớn hơn hoặc bằng `300`. |
| [412](../ai-service/rag_app/meal_gateway.py#L412) | `code = {401: "AUTH_REQUIRED", 403: "NOT_FOUND", 404: "NOT_FOUND"}.get(response.sta…` | Lưu vào `code` giá trị của khóa `response.status_code` trong `{401: 'AUTH_REQUIRED', 403: 'NOT_FOUND', 404: 'NOT_FOUND'}`, dùng `'SERVICE_UNAVAILABLE'` nếu thiếu khóa. |
| [413](../ai-service/rag_app/meal_gateway.py#L413) | `raise MealServiceError(code)` | Dừng đường chạy bình thường và phát lỗi `MealServiceError(code)`. |
| [414](../ai-service/rag_app/meal_gateway.py#L414) | `data = response.json()` | Lưu vào `data` kết quả của lời gọi `response.json()`. |
| [415](../ai-service/rag_app/meal_gateway.py#L415) | `version = int(data.get("version") or 0)` | Lưu vào `version` kết quả của lời gọi `int(data.get('version') or 0)`. |
| [416](../ai-service/rag_app/meal_gateway.py#L416) | `raw_age = data.get("age")` | Lưu vào `raw_age` giá trị của khóa `'age'` trong `data`, thiếu khóa thì nhận `None`. |
| [417](../ai-service/rag_app/meal_gateway.py#L417) | `age = raw_age if isinstance(raw_age, int) and not isinstance(raw_age, bool) and ra…` | Lưu vào `age` `raw_age` khi `isinstance(raw_age, int)` cho kết quả đúng hoặc tìm được dữ liệu và `isinstance(raw_age, bool)` rỗng hoặc sai theo cách Python đánh giá và `raw_age` lớn hơn `0`, ngược lại lấy `None`. |
| [418](../ai-service/rag_app/meal_gateway.py#L418) | `if version == 0 and age is None and not any(data.get(k) for k in ("height", "weigh…` | Chạy nhánh thụt vào bên dưới khi `version` bằng `0` và `age` chính là `None` và `any((data.get(k) for k in ('height', 'weight', 'confirmed', 'pregnant…` rỗng hoặc sai theo cách Python đánh giá. |
| [419](../ai-service/rag_app/meal_gateway.py#L419) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [420](../ai-service/rag_app/meal_gateway.py#L420) | `raw_height = data.get("height")` | Lưu vào `raw_height` giá trị của khóa `'height'` trong `data`, thiếu khóa thì nhận `None`. |
| [421](../ai-service/rag_app/meal_gateway.py#L421) | `height = float(raw_height) if isinstance(raw_height, (int, float)) and raw_height…` | Lưu vào `height` `float(raw_height)` khi `isinstance(raw_height, (int, float))` cho kết quả đúng hoặc tìm được dữ liệu và `raw_height` lớn hơn `0`, ngược lại lấy `None`. |
| [422](../ai-service/rag_app/meal_gateway.py#L422) | `raw_weight = data.get("weight")` | Lưu vào `raw_weight` giá trị của khóa `'weight'` trong `data`, thiếu khóa thì nhận `None`. |
| [423](../ai-service/rag_app/meal_gateway.py#L423) | `weight = float(raw_weight) if isinstance(raw_weight, (int, float)) and raw_weight…` | Lưu vào `weight` `float(raw_weight)` khi `isinstance(raw_weight, (int, float))` cho kết quả đúng hoặc tìm được dữ liệu và `raw_weight` lớn hơn `0`, ngược lại lấy `None`. |
| [424](../ai-service/rag_app/meal_gateway.py#L424) | `raw_target = data.get("targetWeight")` | Lưu vào `raw_target` giá trị của khóa `'targetWeight'` trong `data`, thiếu khóa thì nhận `None`. |
| [425](../ai-service/rag_app/meal_gateway.py#L425) | `target_weight = float(raw_target) if isinstance(raw_target, (int, float)) and raw_…` | Lưu vào `target_weight` `float(raw_target)` khi `isinstance(raw_target, (int, float))` cho kết quả đúng hoặc tìm được dữ liệu và `raw_target` lớn hơn `0`, ngược lại lấy `None`. |
| [426](../ai-service/rag_app/meal_gateway.py#L426) | `pregnant = bool(data.get("pregnant"))` | Lưu vào `pregnant` kết quả đổi giá trị thành đúng hoặc sai qua `bool(data.get('pregnant'))`. |
| [427](../ai-service/rag_app/meal_gateway.py#L427) | `special_diet = bool(data.get("specialDiet"))` | Lưu vào `special_diet` kết quả đổi giá trị thành đúng hoặc sai qua `bool(data.get('specialDiet'))`. |
| [428](../ai-service/rag_app/meal_gateway.py#L428) | `confirmed = bool(data.get("confirmed"))` | Lưu vào `confirmed` kết quả đổi giá trị thành đúng hoặc sai qua `bool(data.get('confirmed'))`. |
| [429–433](../ai-service/rag_app/meal_gateway.py#L429) | `scope_status = ( "out_of_scope" if (pregnant or special_diet or (age is not None a…` | Lưu vào `scope_status` `'out_of_scope'` khi `pregnant` có giá trị được Python coi là đúng hoặc `special_diet` có giá trị được Python coi là đúng hoặc (`age` khác giá trị `None` và `age` nhỏ hơn `18`), ngược lại lấy `'eligible' if confirmed and age is not None and (age >= 18) else 'unk…`. |
| [434](../ai-service/rag_app/meal_gateway.py#L434) | `prefs_raw = data.get("preferences") or ""` | Lưu vào `prefs_raw` giá trị đầu dùng được khi xét lần lượt `data.get('preferences')`, `''`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [435](../ai-service/rag_app/meal_gateway.py#L435) | `prefs = [p.strip() for p in prefs_raw.split(",") if p.strip()] if isinstance(prefs…` | Lưu vào `prefs` `[p.strip() for p in prefs_raw.split(',') if p.strip()]` khi `isinstance(prefs_raw, str)` cho kết quả đúng hoặc tìm được dữ liệu, ngược lại lấy `list(prefs_raw)`. |
| [436](../ai-service/rag_app/meal_gateway.py#L436) | `allergies = list(data.get("allergies") or []) if confirmed or data.get("allergies"…` | Lưu vào `allergies` `list(data.get('allergies') or [])` khi `confirmed` có giá trị được Python coi là đúng hoặc `data.get('allergies')` cho kết quả đúng hoặc tìm được dữ liệu, ngược lại lấy `None`. |
| [437](../ai-service/rag_app/meal_gateway.py#L437) | `excluded = list(data.get("excludedFoods") or []) if confirmed or data.get("exclude…` | Lưu vào `excluded` `list(data.get('excludedFoods') or [])` khi `confirmed` có giá trị được Python coi là đúng hoặc `data.get('excludedFoods')` cho kết quả đúng hoặc tìm được dữ liệu, ngược lại lấy `None`. |
| [438](../ai-service/rag_app/meal_gateway.py#L438) | `self.last_success = time.monotonic()` | Lưu vào `self.last_success` kết quả lấy mốc đồng hồ tăng đều để tính thời hạn qua `time.monotonic()`. |
| [439–453](../ai-service/rag_app/meal_gateway.py#L439) | `return NutritionProfile.model_validate({ "profileVersion": max(version, 0) + 1,` | Kết thúc hàm và trả kết quả kiểm dữ liệu theo lớp Pydantic và chuyển thành đối tượng qua `NutritionProfile.model_validate({'profileVersion': max(version, 0) + 1, 'age': age, 'gender': data.…`. |
| [440](../ai-service/rag_app/meal_gateway.py#L440) | `"profileVersion": max(version, 0) + 1,` | ↳ Trường `'profileVersion'` nhận `max(version, 0)` cộng với `1`. |
| [441](../ai-service/rag_app/meal_gateway.py#L441) | `"age": age,` | ↳ Trường `'age'` nhận `age`. |
| [442](../ai-service/rag_app/meal_gateway.py#L442) | `"gender": data.get("gender") or None,` | ↳ Trường `'gender'` nhận giá trị đầu dùng được khi xét lần lượt `data.get('gender')`, `None`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [443](../ai-service/rag_app/meal_gateway.py#L443) | `"height": height,` | ↳ Trường `'height'` nhận `height`. |
| [444](../ai-service/rag_app/meal_gateway.py#L444) | `"weight": weight,` | ↳ Trường `'weight'` nhận `weight`. |
| [445](../ai-service/rag_app/meal_gateway.py#L445) | `"targetWeight": target_weight,` | ↳ Trường `'targetWeight'` nhận `target_weight`. |
| [446](../ai-service/rag_app/meal_gateway.py#L446) | `"activityLevel": data.get("activityLevel") or None,` | ↳ Trường `'activityLevel'` nhận giá trị đầu dùng được khi xét lần lượt `data.get('activityLevel')`, `None`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [447](../ai-service/rag_app/meal_gateway.py#L447) | `"goal": data.get("goal") or None,` | ↳ Trường `'goal'` nhận giá trị đầu dùng được khi xét lần lượt `data.get('goal')`, `None`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [448](../ai-service/rag_app/meal_gateway.py#L448) | `"allergies": allergies,` | ↳ Trường `'allergies'` nhận `allergies`. |
| [449](../ai-service/rag_app/meal_gateway.py#L449) | `"restrictedIngredients": excluded,` | ↳ Trường `'restrictedIngredients'` nhận `excluded`. |
| [450](../ai-service/rag_app/meal_gateway.py#L450) | `"preferences": prefs,` | ↳ Trường `'preferences'` nhận `prefs`. |
| [451](../ai-service/rag_app/meal_gateway.py#L451) | `"scopeStatus": scope_status,` | ↳ Trường `'scopeStatus'` nhận `scope_status`. |
| [452](../ai-service/rag_app/meal_gateway.py#L452) | `"restrictionsResolved": False,` | ↳ Trường `'restrictionsResolved'` nhận `False`. |
| [454](../ai-service/rag_app/meal_gateway.py#L454) | `except MealServiceError:` | Đón lỗi `MealServiceError`, rồi chạy phần xử lý bên dưới. |
| [455](../ai-service/rag_app/meal_gateway.py#L455) | `raise` | Dừng đường chạy bình thường và phát lại lỗi đang xử lý. |
| [456](../ai-service/rag_app/meal_gateway.py#L456) | `except (httpx.HTTPError, ValueError, TypeError, ValidationError) as error:` | Đón lỗi `(httpx.HTTPError, ValueError, TypeError, ValidationError)` và gán lỗi vào `error`, rồi chạy phần xử lý bên dưới. |
| [457](../ai-service/rag_app/meal_gateway.py#L457) | `raise MealServiceError("SERVICE_UNAVAILABLE") from error` | Dừng đường chạy bình thường và phát lỗi `MealServiceError('SERVICE_UNAVAILABLE')`, giữ lỗi gốc `error` làm nguyên nhân. |

<a id="meal_gateway-l459"></a>

### `HttpMealGateway.preview` ở dòng 459

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [459](../ai-service/rag_app/meal_gateway.py#L459) | `def preview(self, owner, request, authorization=None):` | Đường đề xuất HTTP theo hợp đồng `swap-preview` của adapter. Nó đọc lại snapshot, kiểm phiên bản và kiểm nội dung proposal. Khai báo hàm `preview()`. Đầu vào gồm `owner` là chủ tài khoản đã xác minh, `request` là yêu cầu đang xử lý, `authorization` là thông tin xác thực chuyển tiếp. |
| [460](../ai-service/rag_app/meal_gateway.py#L460) | `snapshot = self.snapshot(owner, authorization, request.plan_id)` | Lưu vào `snapshot` kết quả đọc dữ liệu hồ sơ và thực đơn qua `self.snapshot(owner, authorization, request.plan_id)`. |
| [461](../ai-service/rag_app/meal_gateway.py#L461) | `require_editable(snapshot)` | Gọi `require_editable(snapshot)`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [462](../ai-service/rag_app/meal_gateway.py#L462) | `if snapshot.plan.version != request.base_version:` | Chạy nhánh thụt vào bên dưới khi `snapshot.plan.version` khác `request.base_version`. |
| [463](../ai-service/rag_app/meal_gateway.py#L463) | `raise MealServiceError("STALE_PLAN")` | Dừng đường chạy bình thường và phát lỗi `MealServiceError('STALE_PLAN')`. |
| [464–465](../ai-service/rag_app/meal_gateway.py#L464) | `proposal = self._request("POST", "me/meal-plans/swap-preview", authorization, Swap…` | Lưu vào `proposal` kết quả của lời gọi `self._request('POST', 'me/meal-plans/swap-preview', authorization, SwapProposal, json=request.model…`. |
| [466](../ai-service/rag_app/meal_gateway.py#L466) | `validate_proposal(snapshot, request, proposal)` | Gọi `validate_proposal(snapshot, request, proposal)`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [467](../ai-service/rag_app/meal_gateway.py#L467) | `return proposal` | Kết thúc hàm và trả `proposal` (đề xuất đang chờ áp dụng). |

<a id="meal_gateway-l469"></a>

### `HttpMealGateway.apply` ở dòng 469

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [469–471](../ai-service/rag_app/meal_gateway.py#L469) | `def apply(self, owner, request, authorization=None):` | Đường áp dụng proposal theo hợp đồng adapter. UI đổi món Java hiện hành dùng nhánh editor và endpoint kiểm riêng ở dịch vụ thực đơn. Khai báo hàm `apply()`. Đầu vào gồm `owner` là chủ tài khoản đã xác minh, `request` là yêu cầu đang xử lý, `authorization` là thông tin xác thực chuyển tiếp. |
| [472](../ai-service/rag_app/meal_gateway.py#L472) | `before = self.snapshot(owner, authorization, request.plan_id)` | Lưu vào `before` kết quả đọc dữ liệu hồ sơ và thực đơn qua `self.snapshot(owner, authorization, request.plan_id)`. |
| [473](../ai-service/rag_app/meal_gateway.py#L473) | `require_editable(before)` | Gọi `require_editable(before)`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [474](../ai-service/rag_app/meal_gateway.py#L474) | `if before.plan.version != request.base_version:` | Chạy nhánh thụt vào bên dưới khi `before.plan.version` khác `request.base_version`. |
| [475](../ai-service/rag_app/meal_gateway.py#L475) | `raise MealServiceError("STALE_PLAN")` | Dừng đường chạy bình thường và phát lỗi `MealServiceError('STALE_PLAN')`. |
| [476–477](../ai-service/rag_app/meal_gateway.py#L476) | `result = self._request("POST", "me/meal-plans/apply-swap", authorization, MealSnap…` | Lưu vào `result` kết quả của lời gọi `self._request('POST', 'me/meal-plans/apply-swap', authorization, MealSnapshot, json=request.model_d…`. |
| [478](../ai-service/rag_app/meal_gateway.py#L478) | `if result.plan.id != request.plan_id or result.plan.version != request.base_versio…` | Chạy nhánh thụt vào bên dưới khi `result.plan.id` khác `request.plan_id` hoặc `result.plan.version` khác `request.base_version + 1` hoặc `result.profile.profile_version` khác `before.profile.profile_version` hoặc `result.plan.profile_version` khác `result.profile.profile_version` hoặc `check_plan(result.plan, result.profile)` cho kết quả đúng hoặc tìm được dữ liệu. |
| [479](../ai-service/rag_app/meal_gateway.py#L479) | `raise MealServiceError("SERVICE_UNAVAILABLE")` | Dừng đường chạy bình thường và phát lỗi `MealServiceError('SERVICE_UNAVAILABLE')`. |
| [480](../ai-service/rag_app/meal_gateway.py#L480) | `return result` | Kết thúc hàm và trả `result`. |

<a id="meal_gateway-l482"></a>

### `HttpMealGateway.close` ở dòng 482

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [482](../ai-service/rag_app/meal_gateway.py#L482) | `def close(self):` | Khai báo hàm `close()`. |
| [483](../ai-service/rag_app/meal_gateway.py#L483) | `self.client.close()` | Đóng tài nguyên đang dùng bằng `self.client.close()`. |

<a id="meal_gateway-l486"></a>

### `create_meal_gateway` ở dòng 486

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [486](../ai-service/rag_app/meal_gateway.py#L486) | `def create_meal_gateway(settings: Settings):` | Chọn adapter theo `meal_service_mode`. Một lỗi ở HTTP không tự chuyển sang dữ liệu mock. Khai báo hàm `create_meal_gateway()`. Đầu vào gồm `settings` là cấu hình dịch vụ. |
| [487](../ai-service/rag_app/meal_gateway.py#L487) | `if settings.meal_service_mode == "mock":` | Chạy nhánh thụt vào bên dưới khi `settings.meal_service_mode` bằng `'mock'`. |
| [488](../ai-service/rag_app/meal_gateway.py#L488) | `return MockMealGateway(settings.meal_demo_dataset)` | Kết thúc hàm và trả đối tượng `MockMealGateway(settings.meal_demo_dataset)`. |
| [489](../ai-service/rag_app/meal_gateway.py#L489) | `if settings.meal_service_mode == "http":` | Chạy nhánh thụt vào bên dưới khi `settings.meal_service_mode` bằng `'http'`. |
| [490](../ai-service/rag_app/meal_gateway.py#L490) | `return HttpMealGateway(settings)` | Kết thúc hàm và trả đối tượng `HttpMealGateway(settings)`. |
| [491](../ai-service/rag_app/meal_gateway.py#L491) | `return DisabledMealGateway()` | Kết thúc hàm và trả đối tượng `DisabledMealGateway()`. |

[Về tài liệu chính](../HUONG_DAN_BAO_VE_CHATBOT.md)

<a id="module-meal_models"></a>

## `meal_models.py`

Đây là hợp đồng dữ liệu vào ra của phần thực đơn. `Nutrients` chứa số theo chất. `PlanItem` mô tả món, `MealPlan` gom các món, còn `MealSnapshot` gói hồ sơ và kế hoạch để Python xử lý một câu có đầy đủ ngữ cảnh.

[Mở file gốc](../ai-service/rag_app/meal_models.py) · 205 dòng trong bản được đọc.

[`MealModel`](#meal_models-l16) · [`NutritionProfile`](#meal_models-l23) · [`NutritionProfile.resolved_exclusions`](#meal_models-l42) · [`Nutrients`](#meal_models-l48) · [`NumericRange`](#meal_models-l57) · [`NumericRange.ordered`](#meal_models-l62) · [`NutritionTarget`](#meal_models-l70) · [`NutritionTarget.explicit_target`](#meal_models-l81) · [`Ingredient`](#meal_models-l89) · [`PlanItem`](#meal_models-l94) · [`PlanItem.complete_ingredients_exist`](#meal_models-l112) · [`sum_nutrients`](#meal_models-l118) · [`MealPlan`](#meal_models-l126) · [`MealPlan.consistent_items`](#meal_models-l142) · [`MealSnapshot`](#meal_models-l153) · [`SwapRequest`](#meal_models-l159) · [`SwapProposal`](#meal_models-l166) · [`ConfirmedPlan`](#meal_models-l177) · [`MealConfirmation`](#meal_models-l182) · [`ApplySwap`](#meal_models-l188) · [`MealContext`](#meal_models-l194) · [`DemoProfileUpdate`](#meal_models-l203)

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [1](../ai-service/rag_app/meal_models.py#L1) | `"""Boundary contract for TV1/TV2. No clinical defaults or target calculations."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [3](../ai-service/rag_app/meal_models.py#L3) | `from datetime import date` | Lấy `date` từ `datetime` để các đoạn bên dưới gọi trực tiếp. |
| [4](../ai-service/rag_app/meal_models.py#L4) | `from decimal import Decimal` | Lấy `Decimal` từ `decimal` để các đoạn bên dưới gọi trực tiếp. |
| [5](../ai-service/rag_app/meal_models.py#L5) | `from typing import Annotated, Literal` | Lấy `Annotated`, `Literal` từ `typing` để các đoạn bên dưới gọi trực tiếp. |
| [6](../ai-service/rag_app/meal_models.py#L6) | `from uuid import UUID` | Lấy `UUID` từ `uuid` để các đoạn bên dưới gọi trực tiếp. |
| [8](../ai-service/rag_app/meal_models.py#L8) | `from pydantic import BaseModel, ConfigDict, Field, model_validator` | Lấy `BaseModel`, `ConfigDict`, `Field`, `model_validator` từ `pydantic` để các đoạn bên dưới gọi trực tiếp. |
| [9](../ai-service/rag_app/meal_models.py#L9) | `from pydantic.alias_generators import to_camel` | Lấy `to_camel` từ `pydantic.alias_generators` để các đoạn bên dưới gọi trực tiếp. |
| [11](../ai-service/rag_app/meal_models.py#L11) | `Amount = Annotated[float, Field(ge=0, allow_inf_nan=False)]` | Lưu vào `Amount` phần tử có khóa hoặc chỉ số `(float, Field(ge=0, allow_inf_nan=False))` trong `Annotated`. |
| [12](../ai-service/rag_app/meal_models.py#L12) | `Identifier = Annotated[str, Field(min_length=1, max_length=100, pattern=r"^[\w:.-]…` | Lưu vào `Identifier` phần tử có khóa hoặc chỉ số `(str, Field(min_length=1, max_length=100, pattern='^[\\w:.-]+$'))` trong `Annotated`. |
| [13](../ai-service/rag_app/meal_models.py#L13) | `MealType = Literal["BREAKFAST", "LUNCH", "DINNER", "SNACK"]` | Lưu vào `MealType` phần tử có khóa hoặc chỉ số `('BREAKFAST', 'LUNCH', 'DINNER', 'SNACK')` trong `Literal`. |

<a id="meal_models-l16"></a>

### `MealModel` ở dòng 16

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [16](../ai-service/rag_app/meal_models.py#L16) | `class MealModel(BaseModel):` | Dùng Pydantic để nhận hoặc xuất trường theo cách đặt tên camelCase ở biên giao tiếp với Java. Khai báo lớp `MealModel` kế thừa `BaseModel`. |
| [17–20](../ai-service/rag_app/meal_models.py#L17) | `model_config = ConfigDict( extra="forbid", alias_generator=to_camel, populate_by_n…` | Lưu vào `model_config` đối tượng `ConfigDict(extra='forbid', alias_generator=to_camel, populate_by_name=True, serialize_by_alias=True…`. |

<a id="meal_models-l23"></a>

### `NutritionProfile` ở dòng 23

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [23](../ai-service/rag_app/meal_models.py#L23) | `class NutritionProfile(MealModel):` | Hồ sơ cần cho quyết định về thực đơn. Bao gồm phiên bản để phát hiện lúc hồ sơ được chỉnh trong khi có một thao tác đang chờ. Khai báo lớp `NutritionProfile` kế thừa `MealModel`. |
| [24](../ai-service/rag_app/meal_models.py#L24) | `profile_version: Annotated[int, Field(ge=1)]` | Khai báo trường `profile_version` kiểu `Annotated[int, Field(ge=1)]`. Dòng này chưa đặt giá trị mặc định. |
| [25](../ai-service/rag_app/meal_models.py#L25) | `age: Annotated[int, Field(ge=1, le=120)] \| None = None` | Khai báo `age` kiểu `Annotated[int, Field(ge=1, le=120)] \| None`, đặt giá trị hoặc quy tắc mặc định từ `None`, tức chưa có giá trị. |
| [26](../ai-service/rag_app/meal_models.py#L26) | `gender: Annotated[str, Field(max_length=50)] \| None = None` | Khai báo `gender` kiểu `Annotated[str, Field(max_length=50)] \| None`, đặt giá trị hoặc quy tắc mặc định từ `None`, tức chưa có giá trị. |
| [27](../ai-service/rag_app/meal_models.py#L27) | `height: Annotated[float, Field(gt=0, le=300)] \| None = None` | Khai báo `height` kiểu `Annotated[float, Field(gt=0, le=300)] \| None`, đặt giá trị hoặc quy tắc mặc định từ `None`, tức chưa có giá trị. |
| [28](../ai-service/rag_app/meal_models.py#L28) | `weight: Annotated[float, Field(gt=0, le=600)] \| None = None` | Khai báo `weight` kiểu `Annotated[float, Field(gt=0, le=600)] \| None`, đặt giá trị hoặc quy tắc mặc định từ `None`, tức chưa có giá trị. |
| [29](../ai-service/rag_app/meal_models.py#L29) | `activity_level: Annotated[str, Field(max_length=100)] \| None = None` | Khai báo `activity_level` kiểu `Annotated[str, Field(max_length=100)] \| None`, đặt giá trị hoặc quy tắc mặc định từ `None`, tức chưa có giá trị. |
| [30](../ai-service/rag_app/meal_models.py#L30) | `goal: Annotated[str, Field(max_length=100)] \| None = None` | Khai báo `goal` kiểu `Annotated[str, Field(max_length=100)] \| None`, đặt giá trị hoặc quy tắc mặc định từ `None`, tức chưa có giá trị. |
| [31](../ai-service/rag_app/meal_models.py#L31) | `target_weight: Annotated[float, Field(gt=0, le=600)] \| None = None` | Khai báo `target_weight` kiểu `Annotated[float, Field(gt=0, le=600)] \| None`, đặt giá trị hoặc quy tắc mặc định từ `None`, tức chưa có giá trị. |
| [32](../ai-service/rag_app/meal_models.py#L32) | `# null = not collected; [] = explicitly declared no known exclusions.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [33](../ai-service/rag_app/meal_models.py#L33) | `allergies: list[Annotated[str, Field(min_length=1, max_length=100)]] \| None = Fiel…` | Khai báo `allergies` kiểu `list[Annotated[str, Field(min_length=1, max_length=100)]] \| None`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(default=None, max_length=100)`. |
| [34](../ai-service/rag_app/meal_models.py#L34) | `restricted_ingredients: list[Annotated[str, Field(min_length=1, max_length=100)]]…` | Khai báo `restricted_ingredients` kiểu `list[Annotated[str, Field(min_length=1, max_length=100)]] \| None`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(default=None, max_length=100)`. |
| [35](../ai-service/rag_app/meal_models.py#L35) | `preferences: list[Annotated[str, Field(min_length=1, max_length=100)]] = Field(def…` | Khai báo `preferences` kiểu `list[Annotated[str, Field(min_length=1, max_length=100)]]`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(default_factory=list, max_length=100)`. |
| [36](../ai-service/rag_app/meal_models.py#L36) | `# These are backend decisions, never inferred by the chatbot from demographics.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [37](../ai-service/rag_app/meal_models.py#L37) | `scope_status: Literal["eligible", "out_of_scope", "unknown"] = "unknown"` | Khai báo `scope_status` kiểu `Literal['eligible', 'out_of_scope', 'unknown']`, đặt giá trị hoặc quy tắc mặc định từ `'unknown'`. |
| [38](../ai-service/rag_app/meal_models.py#L38) | `restrictions_resolved: bool = False` | Khai báo `restrictions_resolved` kiểu `bool`, đặt giá trị hoặc quy tắc mặc định từ `False`. |
| [39](../ai-service/rag_app/meal_models.py#L39) | `excluded_ingredient_ids: list[Identifier] = Field(default_factory=list, max_length…` | Khai báo `excluded_ingredient_ids` kiểu `list[Identifier]`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(default_factory=list, max_length=200)`. |
| [41](../ai-service/rag_app/meal_models.py#L41) | `@model_validator(mode="after")` | Đăng ký hàm ngay dưới với Pydantic để nó chạy ở bước kiểm dữ liệu được khai báo. |

<a id="meal_models-l42"></a>

### `NutritionProfile.resolved_exclusions` ở dòng 42

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [42](../ai-service/rag_app/meal_models.py#L42) | `def resolved_exclusions(self):` | Kết hợp các giá trị loại trừ chuẩn hóa để các phần kiểm đổi món dùng được theo dữ liệu đang lưu. Khai báo hàm `resolved_exclusions()`. |
| [43](../ai-service/rag_app/meal_models.py#L43) | `if self.restrictions_resolved and (self.allergies or self.restricted_ingredients)…` | Chạy nhánh thụt vào bên dưới khi `self.restrictions_resolved` có giá trị được Python coi là đúng và (`self.allergies` có giá trị được Python coi là đúng hoặc `self.restricted_ingredients` có giá trị được Python coi là đúng) và `self.excluded_ingredient_ids` rỗng hoặc sai theo cách Python đánh giá. |
| [44](../ai-service/rag_app/meal_models.py#L44) | `raise ValueError("Declared exclusions require resolved ingredient IDs")` | Dừng đường chạy bình thường và phát lỗi `ValueError('Declared exclusions require resolved ingredient IDs')`. |
| [45](../ai-service/rag_app/meal_models.py#L45) | `return self` | Kết thúc hàm và trả `self`. |

<a id="meal_models-l48"></a>

### `Nutrients` ở dòng 48

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [48](../ai-service/rag_app/meal_models.py#L48) | `class Nutrients(MealModel):` | Dữ liệu số theo các chất code hỗ trợ, cho phép trường chưa có giá trị. `None` có nghĩa chưa biết, cần phân biệt với số 0. Khai báo lớp `Nutrients` kế thừa `MealModel`. |
| [49](../ai-service/rag_app/meal_models.py#L49) | `energy_kcal: Amount \| None = None` | Khai báo `energy_kcal` kiểu `Amount \| None`, đặt giá trị hoặc quy tắc mặc định từ `None`, tức chưa có giá trị. |
| [50](../ai-service/rag_app/meal_models.py#L50) | `carbohydrate_g: Amount \| None = None` | Khai báo `carbohydrate_g` kiểu `Amount \| None`, đặt giá trị hoặc quy tắc mặc định từ `None`, tức chưa có giá trị. |
| [51](../ai-service/rag_app/meal_models.py#L51) | `protein_g: Amount \| None = None` | Khai báo `protein_g` kiểu `Amount \| None`, đặt giá trị hoặc quy tắc mặc định từ `None`, tức chưa có giá trị. |
| [52](../ai-service/rag_app/meal_models.py#L52) | `fat_g: Amount \| None = None` | Khai báo `fat_g` kiểu `Amount \| None`, đặt giá trị hoặc quy tắc mặc định từ `None`, tức chưa có giá trị. |
| [53](../ai-service/rag_app/meal_models.py#L53) | `fiber_g: Amount \| None = None` | Khai báo `fiber_g` kiểu `Amount \| None`, đặt giá trị hoặc quy tắc mặc định từ `None`, tức chưa có giá trị. |
| [54](../ai-service/rag_app/meal_models.py#L54) | `sodium_mg: Amount \| None = None` | Khai báo `sodium_mg` kiểu `Amount \| None`, đặt giá trị hoặc quy tắc mặc định từ `None`, tức chưa có giá trị. |

<a id="meal_models-l57"></a>

### `NumericRange` ở dòng 57

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [57](../ai-service/rag_app/meal_models.py#L57) | `class NumericRange(MealModel):` | Khai báo lớp `NumericRange` kế thừa `MealModel`. |
| [58](../ai-service/rag_app/meal_models.py#L58) | `minimum: Amount \| None = None` | Khai báo `minimum` kiểu `Amount \| None`, đặt giá trị hoặc quy tắc mặc định từ `None`, tức chưa có giá trị. |
| [59](../ai-service/rag_app/meal_models.py#L59) | `maximum: Amount \| None = None` | Khai báo `maximum` kiểu `Amount \| None`, đặt giá trị hoặc quy tắc mặc định từ `None`, tức chưa có giá trị. |
| [61](../ai-service/rag_app/meal_models.py#L61) | `@model_validator(mode="after")` | Đăng ký hàm ngay dưới với Pydantic để nó chạy ở bước kiểm dữ liệu được khai báo. |

<a id="meal_models-l62"></a>

### `NumericRange.ordered` ở dòng 62

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [62](../ai-service/rag_app/meal_models.py#L62) | `def ordered(self):` | Kiểm cận của khoảng mục tiêu có thứ tự hợp lệ để có thể so điểm nằm trong khoảng. Khai báo hàm `ordered()`. |
| [63](../ai-service/rag_app/meal_models.py#L63) | `if self.minimum is None and self.maximum is None:` | Chạy nhánh thụt vào bên dưới khi `self.minimum` chính là `None` và `self.maximum` chính là `None`. |
| [64](../ai-service/rag_app/meal_models.py#L64) | `raise ValueError("A bound is required")` | Dừng đường chạy bình thường và phát lỗi `ValueError('A bound is required')`. |
| [65](../ai-service/rag_app/meal_models.py#L65) | `if self.minimum is not None and self.maximum is not None and self.minimum > self.m…` | Chạy nhánh thụt vào bên dưới khi `self.minimum` khác giá trị `None` và `self.maximum` khác giá trị `None` và `self.minimum` lớn hơn `self.maximum`. |
| [66](../ai-service/rag_app/meal_models.py#L66) | `raise ValueError("Minimum exceeds maximum")` | Dừng đường chạy bình thường và phát lỗi `ValueError('Minimum exceeds maximum')`. |
| [67](../ai-service/rag_app/meal_models.py#L67) | `return self` | Kết thúc hàm và trả `self`. |

<a id="meal_models-l70"></a>

### `NutritionTarget` ở dòng 70

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [70](../ai-service/rag_app/meal_models.py#L70) | `class NutritionTarget(MealModel):` | Khai báo lớp `NutritionTarget` kế thừa `MealModel`. |
| [71](../ai-service/rag_app/meal_models.py#L71) | `version: Identifier` | Khai báo trường `version` kiểu `Identifier`. Dòng này chưa đặt giá trị mặc định. |
| [72](../ai-service/rag_app/meal_models.py#L72) | `source_refs: list[str] = Field(min_length=1, max_length=30)` | Khai báo `source_refs` kiểu `list[str]`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(min_length=1, max_length=30)`. |
| [73](../ai-service/rag_app/meal_models.py#L73) | `# Keys use the snake_case nutrient field names; values have explicit units in keys.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [74](../ai-service/rag_app/meal_models.py#L74) | `bounds: dict[Literal["energy_kcal", "carbohydrate_g", "protein_g", "fat_g", "fiber…` | Khai báo trường `bounds` kiểu `dict[Literal['energy_kcal', 'carbohydrate_g', 'protein_g', 'fat_g', '…`. Dòng này chưa đặt giá trị mặc định. |
| [75](../ai-service/rag_app/meal_models.py#L75) | `# Existing Java API exposes point targets, not accepted min/max ranges.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [76](../ai-service/rag_app/meal_models.py#L76) | `point_targets: dict[Literal["energy_kcal", "carbohydrate_g", "protein_g", "fat_g"]…` | Khai báo `point_targets` kiểu `dict[Literal['energy_kcal', 'carbohydrate_g', 'protein_g', 'fat_g'],…`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(default_factory=dict)`. |
| [77](../ai-service/rag_app/meal_models.py#L77) | `# Ratios refer to actual plan energy, as specified in recom.docx.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [78](../ai-service/rag_app/meal_models.py#L78) | `energy_percent: dict[Literal["carbohydrate_g", "protein_g", "fat_g"], NumericRange…` | Khai báo `energy_percent` kiểu `dict[Literal['carbohydrate_g', 'protein_g', 'fat_g'], NumericRange]`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(default_factory=dict)`. |
| [80](../ai-service/rag_app/meal_models.py#L80) | `@model_validator(mode="after")` | Đăng ký hàm ngay dưới với Pydantic để nó chạy ở bước kiểm dữ liệu được khai báo. |

<a id="meal_models-l81"></a>

### `NutritionTarget.explicit_target` ở dòng 81

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [81](../ai-service/rag_app/meal_models.py#L81) | `def explicit_target(self):` | Khai báo hàm `explicit_target()`. |
| [82](../ai-service/rag_app/meal_models.py#L82) | `if "energy_kcal" not in self.bounds and not self.point_targets.get('energy_kcal'):` | Chạy nhánh thụt vào bên dưới khi `'energy_kcal'` không nằm trong `self.bounds` và `self.point_targets.get('energy_kcal')` rỗng hoặc sai theo cách Python đánh giá. |
| [83](../ai-service/rag_app/meal_models.py#L83) | `raise ValueError("Explicit energy bounds are required")` | Dừng đường chạy bình thường và phát lỗi `ValueError('Explicit energy bounds are required')`. |
| [84](../ai-service/rag_app/meal_models.py#L84) | `if any(value.minimum is not None and value.minimum > 100 or value.maximum is not N…` | Chạy nhánh thụt vào bên dưới khi `any((value.minimum is not None and value.minimum > 100 or (value.maxi…` cho kết quả đúng hoặc tìm được dữ liệu. |
| [85](../ai-service/rag_app/meal_models.py#L85) | `raise ValueError("Energy shares must be percentages")` | Dừng đường chạy bình thường và phát lỗi `ValueError('Energy shares must be percentages')`. |
| [86](../ai-service/rag_app/meal_models.py#L86) | `return self` | Kết thúc hàm và trả `self`. |

<a id="meal_models-l89"></a>

### `Ingredient` ở dòng 89

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [89](../ai-service/rag_app/meal_models.py#L89) | `class Ingredient(MealModel):` | Khai báo lớp `Ingredient` kế thừa `MealModel`. |
| [90](../ai-service/rag_app/meal_models.py#L90) | `id: Identifier` | Khai báo trường `id` kiểu `Identifier`. Dòng này chưa đặt giá trị mặc định. |
| [91](../ai-service/rag_app/meal_models.py#L91) | `name: Annotated[str, Field(min_length=1, max_length=150)]` | Khai báo trường `name` kiểu `Annotated[str, Field(min_length=1, max_length=150)]`. Dòng này chưa đặt giá trị mặc định. |

<a id="meal_models-l94"></a>

### `PlanItem` ở dòng 94

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [94](../ai-service/rag_app/meal_models.py#L94) | `class PlanItem(MealModel):` | Khai báo lớp `PlanItem` kế thừa `MealModel`. |
| [95](../ai-service/rag_app/meal_models.py#L95) | `id: Identifier` | Khai báo trường `id` kiểu `Identifier`. Dòng này chưa đặt giá trị mặc định. |
| [96](../ai-service/rag_app/meal_models.py#L96) | `recipe_id: Identifier` | Khai báo trường `recipe_id` kiểu `Identifier`. Dòng này chưa đặt giá trị mặc định. |
| [97](../ai-service/rag_app/meal_models.py#L97) | `recipe_version: Identifier` | Khai báo trường `recipe_version` kiểu `Identifier`. Dòng này chưa đặt giá trị mặc định. |
| [98](../ai-service/rag_app/meal_models.py#L98) | `name: Annotated[str, Field(min_length=1, max_length=200)]` | Khai báo trường `name` kiểu `Annotated[str, Field(min_length=1, max_length=200)]`. Dòng này chưa đặt giá trị mặc định. |
| [99](../ai-service/rag_app/meal_models.py#L99) | `meal_type: MealType` | Khai báo trường `meal_type` kiểu `MealType`. Dòng này chưa đặt giá trị mặc định. |
| [100](../ai-service/rag_app/meal_models.py#L100) | `portion_id: Identifier` | Khai báo trường `portion_id` kiểu `Identifier`. Dòng này chưa đặt giá trị mặc định. |
| [101](../ai-service/rag_app/meal_models.py#L101) | `amount: Annotated[float, Field(gt=0)]` | Khai báo trường `amount` kiểu `Annotated[float, Field(gt=0)]`. Dòng này chưa đặt giá trị mặc định. |
| [102](../ai-service/rag_app/meal_models.py#L102) | `unit: Literal["g", "ml", "serving"]` | Khai báo trường `unit` kiểu `Literal['g', 'ml', 'serving']`. Dòng này chưa đặt giá trị mặc định. |
| [103](../ai-service/rag_app/meal_models.py#L103) | `state: Literal["raw", "cooked", "ready_to_eat", "unknown"]` | Khai báo trường `state` kiểu `Literal['raw', 'cooked', 'ready_to_eat', 'unknown']`. Dòng này chưa đặt giá trị mặc định. |
| [104](../ai-service/rag_app/meal_models.py#L104) | `nutrition_basis: Literal["as_consumed", "raw_ingredients_estimate", "unknown"]` | Khai báo trường `nutrition_basis` kiểu `Literal['as_consumed', 'raw_ingredients_estimate', 'unknown']`. Dòng này chưa đặt giá trị mặc định. |
| [105](../ai-service/rag_app/meal_models.py#L105) | `carbohydrate_definition: Annotated[str, Field(max_length=120)] \| None = None` | Khai báo `carbohydrate_definition` kiểu `Annotated[str, Field(max_length=120)] \| None`, đặt giá trị hoặc quy tắc mặc định từ `None`, tức chưa có giá trị. |
| [106](../ai-service/rag_app/meal_models.py#L106) | `nutrients: Nutrients` | Khai báo trường `nutrients` kiểu `Nutrients`. Dòng này chưa đặt giá trị mặc định. |
| [107](../ai-service/rag_app/meal_models.py#L107) | `ingredients: list[Ingredient] = Field(default_factory=list, max_length=100)` | Khai báo `ingredients` kiểu `list[Ingredient]`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(default_factory=list, max_length=100)`. |
| [108](../ai-service/rag_app/meal_models.py#L108) | `ingredients_complete: bool = False` | Khai báo `ingredients_complete` kiểu `bool`, đặt giá trị hoặc quy tắc mặc định từ `False`. |
| [109](../ai-service/rag_app/meal_models.py#L109) | `source_refs: list[Annotated[str, Field(min_length=1, max_length=300)]] = Field(min…` | Khai báo `source_refs` kiểu `list[Annotated[str, Field(min_length=1, max_length=300)]]`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(min_length=1, max_length=30)`. |
| [111](../ai-service/rag_app/meal_models.py#L111) | `@model_validator(mode='after')` | Đăng ký hàm ngay dưới với Pydantic để nó chạy ở bước kiểm dữ liệu được khai báo. |

<a id="meal_models-l112"></a>

### `PlanItem.complete_ingredients_exist` ở dòng 112

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [112](../ai-service/rag_app/meal_models.py#L112) | `def complete_ingredients_exist(self):` | Khai báo hàm `complete_ingredients_exist()`. |
| [113](../ai-service/rag_app/meal_models.py#L113) | `if self.ingredients_complete and not self.ingredients:` | Chạy nhánh thụt vào bên dưới khi `self.ingredients_complete` có giá trị được Python coi là đúng và `self.ingredients` rỗng hoặc sai theo cách Python đánh giá. |
| [114](../ai-service/rag_app/meal_models.py#L114) | `raise ValueError('Complete ingredients cannot be empty')` | Dừng đường chạy bình thường và phát lỗi `ValueError('Complete ingredients cannot be empty')`. |
| [115](../ai-service/rag_app/meal_models.py#L115) | `return self` | Kết thúc hàm và trả `self`. |

<a id="meal_models-l118"></a>

### `sum_nutrients` ở dòng 118

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [118](../ai-service/rag_app/meal_models.py#L118) | `def sum_nutrients(items: list[PlanItem]) -> Nutrients:` | Cộng các chất của danh sách món theo từng trường dữ liệu. Khi thiếu số của một thành phần, hàm giữ trạng thái thiếu thay vì mặc định là 0. Khai báo hàm `sum_nutrients()`. Đầu vào gồm `items` là các món hoặc các bản ghi đang xét. |
| [119](../ai-service/rag_app/meal_models.py#L119) | `totals = {}` | Lưu vào `totals` từ điển rỗng `{}`. |
| [120](../ai-service/rag_app/meal_models.py#L120) | `for field in Nutrients.model_fields:` | Lần lượt lấy `field` từ `Nutrients.model_fields` và chạy cùng khối lệnh cho mỗi lượt. |
| [121](../ai-service/rag_app/meal_models.py#L121) | `values = [getattr(item.nutrients, field) for item in items]` | Lưu vào `values` danh sách tạo từ giá trị `getattr(item.nutrients, field)` khi duyệt `item` trong `items`. |
| [122](../ai-service/rag_app/meal_models.py#L122) | `totals[field] = None if any(v is None for v in values) else float(sum((Decimal(str…` | Lưu vào `totals[field]` `None` khi `any((v is None for v in values))` cho kết quả đúng hoặc tìm được dữ liệu, ngược lại lấy `float(sum((Decimal(str(v)) for v in values), Decimal(0)))`. |
| [123](../ai-service/rag_app/meal_models.py#L123) | `return Nutrients(**totals)` | Kết thúc hàm và trả đối tượng `Nutrients(**totals)`. |

<a id="meal_models-l126"></a>

### `MealPlan` ở dòng 126

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [126](../ai-service/rag_app/meal_models.py#L126) | `class MealPlan(MealModel):` | Khai báo lớp `MealPlan` kế thừa `MealModel`. |
| [127](../ai-service/rag_app/meal_models.py#L127) | `planning_mode: Literal["MEDICAL", "GENERAL_REFERENCE", "TYPE2_REFERENCE", "TEAM_TY…` | Khai báo `planning_mode` kiểu `Literal['MEDICAL', 'GENERAL_REFERENCE', 'TYPE2_REFERENCE', 'TEAM_TYPE…`, đặt giá trị hoặc quy tắc mặc định từ `'MEDICAL'`. |
| [128](../ai-service/rag_app/meal_models.py#L128) | `id: Identifier` | Khai báo trường `id` kiểu `Identifier`. Dòng này chưa đặt giá trị mặc định. |
| [129](../ai-service/rag_app/meal_models.py#L129) | `version: Annotated[int, Field(ge=1)]` | Khai báo trường `version` kiểu `Annotated[int, Field(ge=1)]`. Dòng này chưa đặt giá trị mặc định. |
| [130](../ai-service/rag_app/meal_models.py#L130) | `profile_version: Annotated[int, Field(ge=1)]` | Khai báo trường `profile_version` kiểu `Annotated[int, Field(ge=1)]`. Dòng này chưa đặt giá trị mặc định. |
| [131](../ai-service/rag_app/meal_models.py#L131) | `catalog_version: Identifier` | Khai báo trường `catalog_version` kiểu `Identifier`. Dòng này chưa đặt giá trị mặc định. |
| [132](../ai-service/rag_app/meal_models.py#L132) | `date: date` | Khai báo trường `date` kiểu `date`. Dòng này chưa đặt giá trị mặc định. |
| [133](../ai-service/rag_app/meal_models.py#L133) | `solver_status: Literal["OPTIMAL", "FEASIBLE", "INFEASIBLE", "UNKNOWN", "MODEL_INVA…` | Khai báo trường `solver_status` kiểu `Literal['OPTIMAL', 'FEASIBLE', 'INFEASIBLE', 'UNKNOWN', 'MODEL_INVALI…`. Dòng này chưa đặt giá trị mặc định. |
| [134](../ai-service/rag_app/meal_models.py#L134) | `validation_passed: bool` | Khai báo trường `validation_passed` kiểu `bool`. Dòng này chưa đặt giá trị mặc định. |
| [135](../ai-service/rag_app/meal_models.py#L135) | `checked_constraints: list[str] = Field(default_factory=list, max_length=100)` | Khai báo `checked_constraints` kiểu `list[str]`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(default_factory=list, max_length=100)`. |
| [136](../ai-service/rag_app/meal_models.py#L136) | `limitations: list[str] = Field(default_factory=list, max_length=30)` | Khai báo `limitations` kiểu `list[str]`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(default_factory=list, max_length=30)`. |
| [137](../ai-service/rag_app/meal_models.py#L137) | `target: NutritionTarget` | Khai báo trường `target` kiểu `NutritionTarget`. Dòng này chưa đặt giá trị mặc định. |
| [138](../ai-service/rag_app/meal_models.py#L138) | `items: list[PlanItem] = Field(min_length=1, max_length=40)` | Khai báo `items` kiểu `list[PlanItem]`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(min_length=1, max_length=40)`. |
| [139](../ai-service/rag_app/meal_models.py#L139) | `totals: Nutrients` | Khai báo trường `totals` kiểu `Nutrients`. Dòng này chưa đặt giá trị mặc định. |
| [141](../ai-service/rag_app/meal_models.py#L141) | `@model_validator(mode="after")` | Đăng ký hàm ngay dưới với Pydantic để nó chạy ở bước kiểm dữ liệu được khai báo. |

<a id="meal_models-l142"></a>

### `MealPlan.consistent_items` ở dòng 142

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [142](../ai-service/rag_app/meal_models.py#L142) | `def consistent_items(self):` | Kiểm tổng khai báo của kế hoạch khớp tổng cộng từ món trong sai số được phép, đồng thời kiểm các điều kiện nhất quán của bản ghi. Khai báo hàm `consistent_items()`. |
| [143](../ai-service/rag_app/meal_models.py#L143) | `if len({item.id for item in self.items}) != len(self.items):` | Chạy nhánh thụt vào bên dưới khi `len({item.id for item in self.items})` khác `len(self.items)`. |
| [144](../ai-service/rag_app/meal_models.py#L144) | `raise ValueError("Duplicate plan item IDs")` | Dừng đường chạy bình thường và phát lỗi `ValueError('Duplicate plan item IDs')`. |
| [145](../ai-service/rag_app/meal_models.py#L145) | `actual = sum_nutrients(self.items)` | Lưu vào `actual` kết quả cộng số dinh dưỡng các món theo từng chất qua `sum_nutrients(self.items)`. |
| [146](../ai-service/rag_app/meal_models.py#L146) | `for field in Nutrients.model_fields:` | Lần lượt lấy `field` từ `Nutrients.model_fields` và chạy cùng khối lệnh cho mỗi lượt. |
| [147](../ai-service/rag_app/meal_models.py#L147) | `expected, claimed = getattr(actual, field), getattr(self.totals, field)` | Lưu vào `(expected, claimed)` bộ giá trị `(getattr(actual, field), getattr(self.totals, field))`. |
| [148](../ai-service/rag_app/meal_models.py#L148) | `if (expected is None) != (claimed is None) or expected is not None and abs(Decimal…` | Chạy nhánh thụt vào bên dưới khi `expected is None` khác `claimed is None` hoặc (`expected` khác giá trị `None` và `abs(Decimal(str(expected)) - Decimal(str(claimed)))` lớn hơn `Decimal('0.02')`). |
| [149](../ai-service/rag_app/meal_models.py#L149) | `raise ValueError(f"Plan total mismatch: {field}")` | Dừng đường chạy bình thường và phát lỗi `ValueError(f'Plan total mismatch: {field}')`. |
| [150](../ai-service/rag_app/meal_models.py#L150) | `return self` | Kết thúc hàm và trả `self`. |

<a id="meal_models-l153"></a>

### `MealSnapshot` ở dòng 153

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [153](../ai-service/rag_app/meal_models.py#L153) | `class MealSnapshot(MealModel):` | Gom chế độ dữ liệu, hồ sơ và thực đơn trong một bản để `meal_chat.py` không cần tự suy thông tin còn thiếu. Khai báo lớp `MealSnapshot` kế thừa `MealModel`. |
| [154](../ai-service/rag_app/meal_models.py#L154) | `data_mode: Literal["mock", "http"]` | Khai báo trường `data_mode` kiểu `Literal['mock', 'http']`. Dòng này chưa đặt giá trị mặc định. |
| [155](../ai-service/rag_app/meal_models.py#L155) | `profile: NutritionProfile` | Khai báo trường `profile` kiểu `NutritionProfile`. Dòng này chưa đặt giá trị mặc định. |
| [156](../ai-service/rag_app/meal_models.py#L156) | `plan: MealPlan` | Khai báo trường `plan` kiểu `MealPlan`. Dòng này chưa đặt giá trị mặc định. |

<a id="meal_models-l159"></a>

### `SwapRequest` ở dòng 159

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [159](../ai-service/rag_app/meal_models.py#L159) | `class SwapRequest(MealModel):` | Khai báo lớp `SwapRequest` kế thừa `MealModel`. |
| [160](../ai-service/rag_app/meal_models.py#L160) | `plan_id: Identifier` | Khai báo trường `plan_id` kiểu `Identifier`. Dòng này chưa đặt giá trị mặc định. |
| [161](../ai-service/rag_app/meal_models.py#L161) | `base_version: Annotated[int, Field(ge=1)]` | Khai báo trường `base_version` kiểu `Annotated[int, Field(ge=1)]`. Dòng này chưa đặt giá trị mặc định. |
| [162](../ai-service/rag_app/meal_models.py#L162) | `item_id: Identifier` | Khai báo trường `item_id` kiểu `Identifier`. Dòng này chưa đặt giá trị mặc định. |
| [163](../ai-service/rag_app/meal_models.py#L163) | `instruction: Annotated[str, Field(min_length=1, max_length=2000)]` | Khai báo trường `instruction` kiểu `Annotated[str, Field(min_length=1, max_length=2000)]`. Dòng này chưa đặt giá trị mặc định. |

<a id="meal_models-l166"></a>

### `SwapProposal` ở dòng 166

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [166](../ai-service/rag_app/meal_models.py#L166) | `class SwapProposal(MealModel):` | Mô tả một đề xuất đổi món có phiên bản gốc và thời gian hết hạn. Đề xuất còn phải được kiểm bởi `validate_proposal()`. Khai báo lớp `SwapProposal` kế thừa `MealModel`. |
| [167](../ai-service/rag_app/meal_models.py#L167) | `id: UUID` | Khai báo trường `id` kiểu `UUID`. Dòng này chưa đặt giá trị mặc định. |
| [168](../ai-service/rag_app/meal_models.py#L168) | `plan_id: Identifier` | Khai báo trường `plan_id` kiểu `Identifier`. Dòng này chưa đặt giá trị mặc định. |
| [169](../ai-service/rag_app/meal_models.py#L169) | `base_version: Annotated[int, Field(ge=1)]` | Khai báo trường `base_version` kiểu `Annotated[int, Field(ge=1)]`. Dòng này chưa đặt giá trị mặc định. |
| [170](../ai-service/rag_app/meal_models.py#L170) | `profile_version: Annotated[int, Field(ge=1)]` | Khai báo trường `profile_version` kiểu `Annotated[int, Field(ge=1)]`. Dòng này chưa đặt giá trị mặc định. |
| [171](../ai-service/rag_app/meal_models.py#L171) | `changed_item_id: Identifier` | Khai báo trường `changed_item_id` kiểu `Identifier`. Dòng này chưa đặt giá trị mặc định. |
| [172](../ai-service/rag_app/meal_models.py#L172) | `expires_at: Annotated[float, Field(gt=0)]` | Khai báo trường `expires_at` kiểu `Annotated[float, Field(gt=0)]`. Dòng này chưa đặt giá trị mặc định. |
| [173](../ai-service/rag_app/meal_models.py#L173) | `data_mode: Literal["mock", "http"]` | Khai báo trường `data_mode` kiểu `Literal['mock', 'http']`. Dòng này chưa đặt giá trị mặc định. |
| [174](../ai-service/rag_app/meal_models.py#L174) | `plan: MealPlan` | Khai báo trường `plan` kiểu `MealPlan`. Dòng này chưa đặt giá trị mặc định. |

<a id="meal_models-l177"></a>

### `ConfirmedPlan` ở dòng 177

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [177](../ai-service/rag_app/meal_models.py#L177) | `class ConfirmedPlan(MealModel):` | Khai báo lớp `ConfirmedPlan` kế thừa `MealModel`. |
| [178](../ai-service/rag_app/meal_models.py#L178) | `plan_id: Identifier` | Khai báo trường `plan_id` kiểu `Identifier`. Dòng này chưa đặt giá trị mặc định. |
| [179](../ai-service/rag_app/meal_models.py#L179) | `version: Annotated[int, Field(ge=1)]` | Khai báo trường `version` kiểu `Annotated[int, Field(ge=1)]`. Dòng này chưa đặt giá trị mặc định. |

<a id="meal_models-l182"></a>

### `MealConfirmation` ở dòng 182

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [182](../ai-service/rag_app/meal_models.py#L182) | `class MealConfirmation(ConfirmedPlan):` | Mở rộng biên nhận một kế hoạch bằng thông tin món, kế hoạch các ngày bổ sung và ngày tạo không thành công khi có. Khai báo lớp `MealConfirmation` kế thừa `ConfirmedPlan`. |
| [183](../ai-service/rag_app/meal_models.py#L183) | `item_id: Identifier \| None = None` | Khai báo `item_id` kiểu `Identifier \| None`, đặt giá trị hoặc quy tắc mặc định từ `None`, tức chưa có giá trị. |
| [184](../ai-service/rag_app/meal_models.py#L184) | `additional_plans: list[ConfirmedPlan] = Field(default_factory=list, max_length=6)` | Khai báo `additional_plans` kiểu `list[ConfirmedPlan]`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(default_factory=list, max_length=6)`. |
| [185](../ai-service/rag_app/meal_models.py#L185) | `failed_dates: list[date] = Field(default_factory=list, max_length=6)` | Khai báo `failed_dates` kiểu `list[date]`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(default_factory=list, max_length=6)`. |

<a id="meal_models-l188"></a>

### `ApplySwap` ở dòng 188

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [188](../ai-service/rag_app/meal_models.py#L188) | `class ApplySwap(MealModel):` | Khai báo lớp `ApplySwap` kế thừa `MealModel`. |
| [189](../ai-service/rag_app/meal_models.py#L189) | `plan_id: Identifier` | Khai báo trường `plan_id` kiểu `Identifier`. Dòng này chưa đặt giá trị mặc định. |
| [190](../ai-service/rag_app/meal_models.py#L190) | `proposal_id: UUID` | Khai báo trường `proposal_id` kiểu `UUID`. Dòng này chưa đặt giá trị mặc định. |
| [191](../ai-service/rag_app/meal_models.py#L191) | `base_version: Annotated[int, Field(ge=1)]` | Khai báo trường `base_version` kiểu `Annotated[int, Field(ge=1)]`. Dòng này chưa đặt giá trị mặc định. |

<a id="meal_models-l194"></a>

### `MealContext` ở dòng 194

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [194](../ai-service/rag_app/meal_models.py#L194) | `class MealContext(BaseModel):` | Gói ngữ cảnh của phía gọi, gồm mã thực đơn, phiên bản, bữa hoặc món đang được nhắc tới. Khai báo lớp `MealContext` kế thừa `BaseModel`. |
| [195](../ai-service/rag_app/meal_models.py#L195) | `model_config = ConfigDict(extra="forbid")` | Lưu vào `model_config` đối tượng `ConfigDict(extra='forbid')`. |
| [196](../ai-service/rag_app/meal_models.py#L196) | `plan_id: Identifier \| None = None` | Khai báo `plan_id` kiểu `Identifier \| None`, đặt giá trị hoặc quy tắc mặc định từ `None`, tức chưa có giá trị. |
| [197](../ai-service/rag_app/meal_models.py#L197) | `plan_version: Annotated[int, Field(ge=1)] \| None = None` | Khai báo `plan_version` kiểu `Annotated[int, Field(ge=1)] \| None`, đặt giá trị hoặc quy tắc mặc định từ `None`, tức chưa có giá trị. |
| [198](../ai-service/rag_app/meal_models.py#L198) | `item_id: Identifier \| None = None` | Khai báo `item_id` kiểu `Identifier \| None`, đặt giá trị hoặc quy tắc mặc định từ `None`, tức chưa có giá trị. |
| [199](../ai-service/rag_app/meal_models.py#L199) | `meal_type: MealType \| None = None` | Khai báo `meal_type` kiểu `MealType \| None`, đặt giá trị hoặc quy tắc mặc định từ `None`, tức chưa có giá trị. |

<a id="meal_models-l203"></a>

### `DemoProfileUpdate` ở dòng 203

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [203](../ai-service/rag_app/meal_models.py#L203) | `class DemoProfileUpdate(MealModel):` | Khai báo lớp `DemoProfileUpdate` kế thừa `MealModel`. |
| [204](../ai-service/rag_app/meal_models.py#L204) | `base_version: Annotated[int, Field(ge=1)]` | Khai báo trường `base_version` kiểu `Annotated[int, Field(ge=1)]`. Dòng này chưa đặt giá trị mặc định. |
| [205](../ai-service/rag_app/meal_models.py#L205) | `profile: NutritionProfile` | Khai báo trường `profile` kiểu `NutritionProfile`. Dòng này chưa đặt giá trị mặc định. |

[Về tài liệu chính](../HUONG_DAN_BAO_VE_CHATBOT.md)
