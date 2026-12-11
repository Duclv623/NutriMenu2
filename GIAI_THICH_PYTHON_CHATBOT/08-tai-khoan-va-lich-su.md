# Xác thực, quyền và lịch sử hội thoại

[Về tài liệu chính](../HUONG_DAN_BAO_VE_CHATBOT.md)

[`security.py`](#module-security) · [`history_store.py`](#module-history_store) · [`store.py`](#module-store)

Cột **Dòng gốc** bám theo file Python. Một hàng có khoảng dòng là một câu lệnh trải trên nhiều dòng. Hàng có dấu ↳ giải thích chi tiết bên trong câu lệnh đó. Cột giữa là đoạn đầu để tìm nhanh. Dòng trống được bỏ qua.

<a id="module-security"></a>

## `security.py`

API cần đọc/lưu dữ liệu cá nhân dùng `identity()` để xác định `owner`. Cấu hình Java đi qua xác minh JWT ở User Service. Chế độ development độc lập có danh tính khách theo cookie. Luồng ứng dụng thật không lấy chủ phiên từ câu người dùng nhập.

[Mở file gốc](../ai-service/rag_app/security.py) · 88 dòng trong bản được đọc.

[`identity`](#security-l13) · [`RateLimiter`](#security-l68) · [`RateLimiter.__init__`](#security-l69) · [`RateLimiter.check`](#security-l74)

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [1](../ai-service/rag_app/security.py#L1) | `import threading` | Nạp `threading` để dùng trong file này. |
| [2](../ai-service/rag_app/security.py#L2) | `import time` | Nạp `time` để dùng trong file này. |
| [3](../ai-service/rag_app/security.py#L3) | `from collections import deque` | Lấy `deque` từ `collections` để các đoạn bên dưới gọi trực tiếp. |
| [4](../ai-service/rag_app/security.py#L4) | `from uuid import UUID, uuid4` | Lấy `UUID`, `uuid4` từ `uuid` để các đoạn bên dưới gọi trực tiếp. |
| [6](../ai-service/rag_app/security.py#L6) | `import httpx` | Nạp `httpx` để dùng trong file này. |
| [7](../ai-service/rag_app/security.py#L7) | `import jwt` | Nạp `jwt` để dùng trong file này. |
| [8](../ai-service/rag_app/security.py#L8) | `from fastapi import HTTPException, Request, Response` | Lấy `HTTPException`, `Request`, `Response` từ `fastapi` để các đoạn bên dưới gọi trực tiếp. |
| [10](../ai-service/rag_app/security.py#L10) | `from rag_app.config import Settings` | Lấy `Settings` từ [`config.py`](../ai-service/rag_app/config.py) để các đoạn bên dưới gọi trực tiếp. |

<a id="security-l13"></a>

### `identity` ở dòng 13

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [13](../ai-service/rag_app/security.py#L13) | `def identity(request: Request, response: Response, settings: Settings) -> str:` | Phân nhánh theo cách xác thực đã cấu hình. Nhánh có URL xác thực được xét trước các nhánh còn lại. Khai báo hàm `identity()`. Đầu vào gồm `request` là yêu cầu đang xử lý, `response` là gói phản hồi, `settings` là cấu hình dịch vụ. |
| [14](../ai-service/rag_app/security.py#L14) | `if settings.gateway_auth_url:` | Chạy nhánh thụt vào bên dưới khi `settings.gateway_auth_url` có giá trị được Python coi là đúng. |
| [15](../ai-service/rag_app/security.py#L15) | `authorization = request.headers.get('authorization', '')` | Lưu vào `authorization` giá trị của khóa `'authorization'` trong `request.headers`, dùng `''` nếu thiếu khóa. |
| [16](../ai-service/rag_app/security.py#L16) | `# HttpOnly JWT cookie supports opening cited PDFs/previews in a new tab.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [17](../ai-service/rag_app/security.py#L17) | `if not authorization and request.method == 'GET':` | Chỉ GET được lấy JWT từ cookie khi thiếu header. Việc này giúp mở nguồn PDF/HTML qua liên kết thông thường. |
| [18](../ai-service/rag_app/security.py#L18) | `token = request.cookies.get('nutriguide_access', '')` | Lưu vào `token` giá trị của khóa `'nutriguide_access'` trong `request.cookies`, dùng `''` nếu thiếu khóa. |
| [19](../ai-service/rag_app/security.py#L19) | `if token:` | Chạy nhánh thụt vào bên dưới khi `token` có giá trị được Python coi là đúng. |
| [20](../ai-service/rag_app/security.py#L20) | `authorization = 'Bearer ' + token` | Lưu vào `authorization` `'Bearer '` nối với `token`. |
| [21](../ai-service/rag_app/security.py#L21) | `if not authorization.startswith('Bearer '):` | Chạy nhánh thụt vào bên dưới khi `authorization.startswith('Bearer ')` rỗng hoặc sai theo cách Python đánh giá. |
| [22](../ai-service/rag_app/security.py#L22) | `raise HTTPException(401, 'Cần đăng nhập qua API Gateway.')` | Dừng đường chạy bình thường và phát lỗi `HTTPException(401, 'Cần đăng nhập qua API Gateway.')`. |
| [23](../ai-service/rag_app/security.py#L23) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [24](../ai-service/rag_app/security.py#L24) | `with httpx.Client(timeout=settings.meal_api_timeout, trust_env=False, follow_redir…` | Mở phạm vi quản lý bằng `httpx.Client(timeout=settings.meal_api_timeout, trust_env=False, foll…` và đặt tên `client`. Python gọi bước kết thúc của đối tượng khi rời khối, kể cả khi có lỗi. |
| [25–26](../ai-service/rag_app/security.py#L25) | `result = client.get(settings.gateway_auth_url, headers={'Authorization': authoriza…` | Gửi `Authorization` sang User Service, chờ phản hồi và đọc định danh từ kết quả đã xác thực. |
| [27](../ai-service/rag_app/security.py#L27) | `if result.status_code in {401, 403}:` | Chạy nhánh thụt vào bên dưới khi `result.status_code` nằm trong `{401, 403}`. |
| [28](../ai-service/rag_app/security.py#L28) | `raise HTTPException(401, 'Phiên đăng nhập đã hết hạn.')` | Dừng đường chạy bình thường và phát lỗi `HTTPException(401, 'Phiên đăng nhập đã hết hạn.')`. |
| [29](../ai-service/rag_app/security.py#L29) | `if result.status_code != 200:` | Chạy nhánh thụt vào bên dưới khi `result.status_code` khác `200`. |
| [30](../ai-service/rag_app/security.py#L30) | `raise HTTPException(503, 'Dịch vụ xác thực chưa sẵn sàng.')` | Dừng đường chạy bình thường và phát lỗi `HTTPException(503, 'Dịch vụ xác thực chưa sẵn sàng.')`. |
| [31](../ai-service/rag_app/security.py#L31) | `owner = result.json()['owner']` | Lưu vào `owner` phần tử có khóa hoặc chỉ số `'owner'` trong `result.json()`. |
| [32](../ai-service/rag_app/security.py#L32) | `if not isinstance(owner, str) or not owner.startswith('user:'):` | Kiểm định danh đúng kiểu chuỗi và bắt đầu bằng `user:`. Dòng `UUID()` ngay sau nhánh lỗi còn kiểm phần định danh còn lại. |
| [33](../ai-service/rag_app/security.py#L33) | `raise ValueError('Invalid owner')` | Dừng đường chạy bình thường và phát lỗi `ValueError('Invalid owner')`. |
| [34](../ai-service/rag_app/security.py#L34) | `UUID(owner[5:])` | Gọi `UUID(owner[5:])`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [35](../ai-service/rag_app/security.py#L35) | `request.state.gateway_authorization = authorization` | Gán `request.state.gateway_authorization` bằng `authorization` để giữ thông tin xác thực chuyển tiếp. |
| [36](../ai-service/rag_app/security.py#L36) | `return owner` | Kết thúc hàm và trả `owner` (chủ tài khoản đã xác minh). |
| [37](../ai-service/rag_app/security.py#L37) | `except (httpx.HTTPError, ValueError, KeyError, TypeError):` | Đón lỗi `(httpx.HTTPError, ValueError, KeyError, TypeError)`, rồi chạy phần xử lý bên dưới. |
| [38](../ai-service/rag_app/security.py#L38) | `raise HTTPException(503, 'Không xác minh được danh tính từ API Gateway.') from None` | Dừng đường chạy bình thường và phát lỗi `HTTPException(503, 'Không xác minh được danh tính từ API Gateway.')`. |
| [39](../ai-service/rag_app/security.py#L39) | `if settings.app_env == "production":` | Chạy nhánh thụt vào bên dưới khi `settings.app_env` bằng `'production'`. |
| [40](../ai-service/rag_app/security.py#L40) | `authorization = request.headers.get("authorization", "")` | Khi chạy production theo cấu hình xác minh cục bộ, đọc public key và kiểm chữ ký, issuer, audience cùng các trường JWT bắt buộc. |
| [41](../ai-service/rag_app/security.py#L41) | `if not authorization.startswith("Bearer "):` | Chạy nhánh thụt vào bên dưới khi `authorization.startswith('Bearer ')` rỗng hoặc sai theo cách Python đánh giá. |
| [42](../ai-service/rag_app/security.py#L42) | `raise HTTPException(401, "Cần Bearer JWT của User Service")` | Dừng đường chạy bình thường và phát lỗi `HTTPException(401, 'Cần Bearer JWT của User Service')`. |
| [43](../ai-service/rag_app/security.py#L43) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [44–51](../ai-service/rag_app/security.py#L44) | `payload = jwt.decode( authorization[7:],` | Lưu vào `payload` kết quả của lời gọi `jwt.decode(authorization[7:], settings.jwt_public_key_path.read_text(encoding='utf-8'), algorithms=…`. |
| [47](../ai-service/rag_app/security.py#L47) | `algorithms=["RS256"],` | ↳ Đưa tham số `algorithms` vào cùng lời gọi. Giá trị là danh sách `['RS256']`. |
| [48](../ai-service/rag_app/security.py#L48) | `issuer=settings.jwt_issuer,` | ↳ Đưa tham số `issuer` vào cùng lời gọi. Giá trị là `settings.jwt_issuer`. |
| [49](../ai-service/rag_app/security.py#L49) | `audience=settings.jwt_audience,` | ↳ Đưa tham số `audience` vào cùng lời gọi. Giá trị là `settings.jwt_audience`. |
| [50](../ai-service/rag_app/security.py#L50) | `options={"require": ["exp", "iat", "sub", "iss", "aud"]},` | ↳ Đưa tham số `options` vào cùng lời gọi. Giá trị là từ điển có `'require'` lấy từ `['exp', 'iat', 'sub', 'iss', 'aud']`. |
| [52](../ai-service/rag_app/security.py#L52) | `subject = payload["sub"]` | Lưu vào `subject` phần tử có khóa hoặc chỉ số `'sub'` trong `payload`. |
| [53](../ai-service/rag_app/security.py#L53) | `if not isinstance(subject, str) or not subject or len(subject) > 200:` | Chạy nhánh thụt vào bên dưới khi `isinstance(subject, str)` rỗng hoặc sai theo cách Python đánh giá hoặc `subject` rỗng hoặc sai theo cách Python đánh giá hoặc `len(subject)` lớn hơn `200`. |
| [54](../ai-service/rag_app/security.py#L54) | `raise ValueError("sub không hợp lệ")` | Dừng đường chạy bình thường và phát lỗi `ValueError('sub không hợp lệ')`. |
| [55](../ai-service/rag_app/security.py#L55) | `return "jwt:" + subject` | Kết thúc hàm và trả `'jwt:'` nối với `subject`. |
| [56](../ai-service/rag_app/security.py#L56) | `except (jwt.PyJWTError, ValueError, OSError) as error:` | Đón lỗi `(jwt.PyJWTError, ValueError, OSError)` và gán lỗi vào `error`, rồi chạy phần xử lý bên dưới. |
| [57](../ai-service/rag_app/security.py#L57) | `raise HTTPException(401, "JWT không hợp lệ hoặc hết hạn") from error` | Dừng đường chạy bình thường và phát lỗi `HTTPException(401, 'JWT không hợp lệ hoặc hết hạn')`, giữ lỗi gốc `error` làm nguyên nhân. |
| [58](../ai-service/rag_app/security.py#L58) | `# Anonymous development only. Never enable this on a public server.` | Ở development độc lập, dùng cookie khách hiện có hoặc tạo UUID mới. Đây là phạm vi thực hành địa phương của dịch vụ. |
| [59](../ai-service/rag_app/security.py#L59) | `value = request.cookies.get("datn_owner", "")` | Lưu vào `value` giá trị của khóa `'datn_owner'` trong `request.cookies`, dùng `''` nếu thiếu khóa. |
| [60](../ai-service/rag_app/security.py#L60) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [61](../ai-service/rag_app/security.py#L61) | `UUID(value)` | Gọi `UUID(value)`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [62](../ai-service/rag_app/security.py#L62) | `except ValueError:` | Đón lỗi `ValueError`, rồi chạy phần xử lý bên dưới. |
| [63](../ai-service/rag_app/security.py#L63) | `value = str(uuid4())` | Lưu vào `value` kết quả của lời gọi `str(uuid4())`. |
| [64](../ai-service/rag_app/security.py#L64) | `response.set_cookie("datn_owner", value, httponly=True, samesite="strict", max_age…` | Gọi `response.set_cookie('datn_owner', value, httponly=True, samesite='strict', max_age=604800)`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [65](../ai-service/rag_app/security.py#L65) | `return "dev:" + value` | Kết thúc hàm và trả `'dev:'` nối với `value`. |

<a id="security-l68"></a>

### `RateLimiter` ở dòng 68

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [68](../ai-service/rag_app/security.py#L68) | `class RateLimiter:` | Bộ đếm theo khóa. Khóa có thể là định danh người dùng hoặc IP, tùy đoạn gọi `check()` ở `main.py`. Khai báo lớp `RateLimiter` để nhóm trường dữ liệu hoặc các hàm liên quan. |

<a id="security-l69"></a>

### `RateLimiter.__init__` ở dòng 69

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [69](../ai-service/rag_app/security.py#L69) | `def __init__(self, per_minute: int):` | Khai báo hàm `__init__()`. Đầu vào gồm `per_minute`. |
| [70](../ai-service/rag_app/security.py#L70) | `self.limit = per_minute` | Gán `self.limit` bằng `per_minute`. |
| [71](../ai-service/rag_app/security.py#L71) | `self.events: dict[str, deque] = {}` | Khai báo `self.events` kiểu `dict[str, deque]`, đặt giá trị hoặc quy tắc mặc định từ từ điển rỗng `{}`. |
| [72](../ai-service/rag_app/security.py#L72) | `self.lock = threading.Lock()` | Lưu vào `self.lock` đối tượng `threading.Lock()`. |

<a id="security-l74"></a>

### `RateLimiter.check` ở dòng 74

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [74](../ai-service/rag_app/security.py#L74) | `def check(self, key: str, now: float \| None = None):` | Dọn các mốc đã nằm ngoài cửa sổ 60 giây và kiểm hạn. Khóa luồng tránh hai request cập nhật cùng lúc làm sai bộ đếm. Khai báo hàm `check()`. Đầu vào gồm `key`, `now`. |
| [75](../ai-service/rag_app/security.py#L75) | `now = time.monotonic() if now is None else now` | Lưu vào `now` `time.monotonic()` khi `now` chính là `None`, ngược lại lấy `now`. |
| [76–77](../ai-service/rag_app/security.py#L76) | `with self.lock:` | Mở phạm vi quản lý bằng `self.lock`. Python gọi bước kết thúc của đối tượng khi rời khối, kể cả khi có lỗi. |
| [78](../ai-service/rag_app/security.py#L78) | `self.events = {k: v for k, v in self.events.items() if v and v[-1] > now - 60}` | Lưu vào `self.events` từ điển tạo từ khóa `k` và giá trị `v` khi duyệt `(k, v)` trong `self.events.items()` và chỉ lấy phần thỏa `v` có giá trị được Python coi là đúng và `v[-1]` lớn hơn `now - 60`. |
| [79](../ai-service/rag_app/security.py#L79) | `if key not in self.events and len(self.events) >= 10000:` | Chạy nhánh thụt vào bên dưới khi `key` không nằm trong `self.events` và `len(self.events)` lớn hơn hoặc bằng `10000`. |
| [80](../ai-service/rag_app/security.py#L80) | `raise HTTPException(429, "Máy chủ bận; thử lại sau", headers={"Retry-After": "60"})` | Dừng đường chạy bình thường và phát lỗi `HTTPException(429, 'Máy chủ bận; thử lại sau', headers={'Retry-After': '60'})`. |
| [81](../ai-service/rag_app/security.py#L81) | `events = self.events.setdefault(key, deque())` | Lưu vào `events` kết quả lấy giá trị hiện có hoặc tạo giá trị mặc định cho khóa qua `self.events.setdefault(key, deque())`. |
| [82](../ai-service/rag_app/security.py#L82) | `while events and events[0] <= now - 60:` | Lặp khối bên dưới trong khi `events` có giá trị được Python coi là đúng và `events[0]` nhỏ hơn hoặc bằng `now - 60`. |
| [83](../ai-service/rag_app/security.py#L83) | `events.popleft()` | Gọi `events.popleft()`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [84](../ai-service/rag_app/security.py#L84) | `if len(events) >= self.limit:` | Chạy nhánh thụt vào bên dưới khi `len(events)` lớn hơn hoặc bằng `self.limit`. |
| [85–87](../ai-service/rag_app/security.py#L85) | `raise HTTPException( 429, "Quá nhiều câu hỏi; thử lại sau", headers={"Retry-After"…` | Dừng đường chạy bình thường và phát lỗi `HTTPException(429, 'Quá nhiều câu hỏi; thử lại sau', headers={'Retry-After': '60'})`. |
| [88](../ai-service/rag_app/security.py#L88) | `events.append(now)` | Thêm một phần tử vào cuối danh sách bằng `events.append(now)`. |

[Về tài liệu chính](../HUONG_DAN_BAO_VE_CHATBOT.md)

<a id="module-history_store"></a>

## `history_store.py`

Một cuộc hội thoại có bản ghi trong `sessions`. Mỗi lượt có dòng trong `messages`. `feedback` liên kết với mã tin. Quan hệ `ON DELETE CASCADE` khiến bản ghi con bị dọn khi xóa phiên hoặc tin cha.

[Mở file gốc](../ai-service/rag_app/history_store.py) · 155 dòng trong bản được đọc.

[`record_meal_confirmation`](#history_store-l14) · [`HistoryStoreError`](#history_store-l49) · [`PostgresHistory`](#history_store-l53) · [`PostgresHistory.__init__`](#history_store-l54) · [`PostgresHistory.connect`](#history_store-l59) · [`PostgresHistory.initialize`](#history_store-l70) · [`PostgresHistory.save_message`](#history_store-l87) · [`PostgresHistory.confirm_meal`](#history_store-l98) · [`PostgresHistory.session_exists`](#history_store-l111) · [`PostgresHistory.history`](#history_store-l115) · [`PostgresHistory.sessions`](#history_store-l126) · [`PostgresHistory.delete_session`](#history_store-l137) · [`PostgresHistory.feedback`](#history_store-l141) · [`PostgresHistory.purge_history`](#history_store-l147)

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [1](../ai-service/rag_app/history_store.py#L1) | `"""Account-scoped PostgreSQL conversation history."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [3](../ai-service/rag_app/history_store.py#L3) | `import logging` | Nạp `logging` để dùng trong file này. |
| [4](../ai-service/rag_app/history_store.py#L4) | `from contextlib import contextmanager` | Lấy `contextmanager` từ `contextlib` để các đoạn bên dưới gọi trực tiếp. |
| [5](../ai-service/rag_app/history_store.py#L5) | `from datetime import UTC, datetime, timedelta` | Lấy `UTC`, `datetime`, `timedelta` từ `datetime` để các đoạn bên dưới gọi trực tiếp. |
| [7](../ai-service/rag_app/history_store.py#L7) | `import psycopg` | Nạp `psycopg` để dùng trong file này. |
| [8](../ai-service/rag_app/history_store.py#L8) | `from psycopg import sql` | Lấy `sql` từ `psycopg` để các đoạn bên dưới gọi trực tiếp. |
| [9](../ai-service/rag_app/history_store.py#L9) | `from psycopg.types.json import Jsonb` | Lấy `Jsonb` từ `psycopg.types.json` để các đoạn bên dưới gọi trực tiếp. |
| [11](../ai-service/rag_app/history_store.py#L11) | `logger = logging.getLogger(__name__)` | Lưu vào `logger` kết quả của lời gọi `logging.getLogger(__name__)`. |

<a id="history_store-l14"></a>

### `record_meal_confirmation` ở dòng 14

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [14](../ai-service/rag_app/history_store.py#L14) | `def record_meal_confirmation(response, plan, receipt, additional_plans=()):` | Ghi kết quả thực đơn đã xác nhận vào nội dung câu trả lời. Kiểm view và kiểu biên nhận phù hợp trước khi đổi thông tin trong tin. Khai báo hàm `record_meal_confirmation()`. Đầu vào gồm `response` là gói phản hồi, `plan` là thực đơn hoặc cấu hình cho thao tác hiện tại, `receipt` là biên nhận về thực đơn đã lưu, `additional_plans`. |
| [15](../ai-service/rag_app/history_store.py#L15) | `result = response.get("meal_result") or {}` | Lưu vào `result` giá trị đầu dùng được khi xét lần lượt `response.get('meal_result')`, `{}`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [16](../ai-service/rag_app/history_store.py#L16) | `signature = receipt.model_dump(mode="json", by_alias=True, exclude_defaults=True)` | Lưu vào `signature` kết quả đổi đối tượng Pydantic thành dữ liệu có thể tuần tự hóa qua `receipt.model_dump(mode='json', by_alias=True, exclude_defaults=True)`. |
| [17](../ai-service/rag_app/history_store.py#L17) | `existing = result.get("confirmation")` | Lưu vào `existing` giá trị của khóa `'confirmation'` trong `result`, thiếu khóa thì nhận `None`. |
| [18](../ai-service/rag_app/history_store.py#L18) | `if existing and {key: value for key, value in existing.items() if value not in (No…` | Chạy nhánh thụt vào bên dưới khi `existing` có giá trị được Python coi là đúng và `{key: value for key, value in existing.items() if value not in (None,…` bằng `signature`. |
| [19](../ai-service/rag_app/history_store.py#L19) | `return False` | Kết thúc hàm và trả `False`. |
| [20](../ai-service/rag_app/history_store.py#L20) | `if plan.version != receipt.version or existing:` | Chạy nhánh thụt vào bên dưới khi `plan.version` khác `receipt.version` hoặc `existing` có giá trị được Python coi là đúng. |
| [21](../ai-service/rag_app/history_store.py#L21) | `raise ValueError("Phiên bản thực đơn đã thay đổi.")` | Dừng đường chạy bình thường và phát lỗi `ValueError('Phiên bản thực đơn đã thay đổi.')`. |
| [22](../ai-service/rag_app/history_store.py#L22) | `context = {"plan_id": plan.id, "plan_version": plan.version}` | Lưu vào `context` từ điển có `'plan_id'` lấy từ `plan.id`, `'plan_version'` lấy từ `plan.version`. |
| [23](../ai-service/rag_app/history_store.py#L23) | `resolved = {"view": "applied", "confirmation": signature, "context": context}` | Lưu vào `resolved` từ điển có `'view'` lấy từ `'applied'`, `'confirmation'` lấy từ `signature`, `'context'` lấy từ `context`. |
| [24](../ai-service/rag_app/history_store.py#L24) | `if receipt.item_id is None:` | Chạy nhánh thụt vào bên dưới khi `receipt.item_id` chính là `None`. |
| [25](../ai-service/rag_app/history_store.py#L25) | `if not result.get("generation"):` | Chạy nhánh thụt vào bên dưới khi `result.get('generation')` rỗng hoặc sai theo cách Python đánh giá. |
| [26](../ai-service/rag_app/history_store.py#L26) | `raise ValueError("Lượt chat không có yêu cầu tạo thực đơn.")` | Dừng đường chạy bình thường và phát lỗi `ValueError('Lượt chat không có yêu cầu tạo thực đơn.')`. |
| [27](../ai-service/rag_app/history_store.py#L27) | `plans = sorted((plan, *additional_plans), key=lambda p: p.date)` | Lưu vào `plans` kết quả tạo danh sách sắp xếp mới qua `sorted((plan, *additional_plans), key=lambda p: p.date)`. |
| [28](../ai-service/rag_app/history_store.py#L28) | `dates = sorted([p.date for p in plans] + receipt.failed_dates)` | Lưu vào `dates` kết quả tạo danh sách sắp xếp mới qua `sorted([p.date for p in plans] + receipt.failed_dates)`. |
| [29–30](../ai-service/rag_app/history_store.py#L29) | `if (len(dates) not in {1, 7} or len(set(dates)) != len(dates)` | Chạy nhánh thụt vào bên dưới khi `len(dates)` không nằm trong `{1, 7}` hoặc `len(set(dates))` khác `len(dates)` hoặc `(dates[-1] - dates[0]).days + 1` khác `len(dates)`. |
| [31](../ai-service/rag_app/history_store.py#L31) | `raise ValueError("Các thực đơn xác nhận phải thuộc cùng khoảng tạo.")` | Dừng đường chạy bình thường và phát lỗi `ValueError('Các thực đơn xác nhận phải thuộc cùng khoảng tạo.')`. |
| [32](../ai-service/rag_app/history_store.py#L32) | `by_day = {p.date: p.id for p in plans}` | Lưu vào `by_day` từ điển tạo từ khóa `p.date` và giá trị `p.id` khi duyệt `p` trong `plans`. |
| [33–34](../ai-service/rag_app/history_store.py#L33) | `resolved["generatedPlans"] = [{"date": day.isoformat(), **({"planId": by_day[day]}…` | Lưu vào `resolved['generatedPlans']` danh sách tạo từ giá trị `{'date': day.isoformat(), **({'planId': by_day[day]} if day in by_day…` khi duyệt `day` trong `dates`. |
| [35–36](../ai-service/rag_app/history_store.py#L35) | `note = (f"Đã tạo thực đơn ngày {plan.date:%d/%m/%Y}." if len(dates) == 1` | Lưu vào `note` `f'Đã tạo thực đơn ngày {plan.date:%d/%m/%Y}.'` khi `len(dates)` bằng `1`, ngược lại lấy `f'Đã lưu thực đơn cho {len(plans)}/{len(dates)} ngày.'`. |
| [37](../ai-service/rag_app/history_store.py#L37) | `else:` | Chạy nhánh này khi điều kiện hoặc các nhánh ở trên không chọn khối khác. |
| [38](../ai-service/rag_app/history_store.py#L38) | `editor = result.get("editor") or {}` | Lưu vào `editor` giá trị đầu dùng được khi xét lần lượt `result.get('editor')`, `{}`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [39](../ai-service/rag_app/history_store.py#L39) | `item = next((i for i in plan.items if i.id == receipt.item_id), None)` | Lưu vào `item` kết quả của lời gọi `next((i for i in plan.items if i.id == receipt.item_id), None)`. |
| [40–41](../ai-service/rag_app/history_store.py#L40) | `if (not item or additional_plans or receipt.failed_dates or editor.get("planId") !…` | Chạy nhánh thụt vào bên dưới khi `item` rỗng hoặc sai theo cách Python đánh giá hoặc `additional_plans` có giá trị được Python coi là đúng hoặc `receipt.failed_dates` có giá trị được Python coi là đúng hoặc `editor.get('planId')` khác `plan.id` hoặc `receipt.item_id` không nằm trong `editor.get('itemIds', [])` hoặc `editor.get('baseVersion')` khác `plan.version - 1`. |
| [42](../ai-service/rag_app/history_store.py#L42) | `raise ValueError("Lượt chat không khớp với lần đổi món.")` | Dừng đường chạy bình thường và phát lỗi `ValueError('Lượt chat không khớp với lần đổi món.')`. |
| [43](../ai-service/rag_app/history_store.py#L43) | `context.update(item_id=item.id)` | Gộp các giá trị mới và ghi đè khóa đã có bằng `context.update(item_id=item.id)`. |
| [44](../ai-service/rag_app/history_store.py#L44) | `note = f"Đã lưu {item.name}, {item.amount:g} {dict(serving='suất', g='g', ml='ml')…` | Lưu vào `note` chuỗi định dạng `f"Đã lưu {item.name}, {item.amount:g} {dict(serving='suất', g='g', ml='ml')[item.unit]}."` có chèn `item.name`, `item.amount`, `dict(serving='suất', g='g', ml='ml'…`. |
| [45](../ai-service/rag_app/history_store.py#L45) | `response.update(answer=note, meal_edit_cancelled=True, meal_result=resolved)` | Gộp các giá trị mới và ghi đè khóa đã có bằng `response.update(answer=note, meal_edit_cancelled=True, meal_result=resolved)`. |
| [46](../ai-service/rag_app/history_store.py#L46) | `return True` | Kết thúc hàm và trả `True`. |

<a id="history_store-l49"></a>

### `HistoryStoreError` ở dòng 49

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [49](../ai-service/rag_app/history_store.py#L49) | `class HistoryStoreError(RuntimeError):` | Khai báo lớp `HistoryStoreError` kế thừa `RuntimeError`. |
| [50](../ai-service/rag_app/history_store.py#L50) | `pass` | Để nguyên khối trống một cách hợp lệ trong Python. |

<a id="history_store-l53"></a>

### `PostgresHistory` ở dòng 53

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [53](../ai-service/rag_app/history_store.py#L53) | `class PostgresHistory:` | Khai báo lớp `PostgresHistory` để nhóm trường dữ liệu hoặc các hàm liên quan. |

<a id="history_store-l54"></a>

### `PostgresHistory.__init__` ở dòng 54

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [54](../ai-service/rag_app/history_store.py#L54) | `def __init__(self, dsn, schema):` | Khai báo hàm `__init__()`. Đầu vào gồm `dsn`, `schema`. |
| [55](../ai-service/rag_app/history_store.py#L55) | `self.dsn = dsn` | Gán `self.dsn` bằng `dsn`. |
| [56](../ai-service/rag_app/history_store.py#L56) | `self.schema = schema` | Gán `self.schema` bằng `schema`. |
| [58](../ai-service/rag_app/history_store.py#L58) | `@contextmanager` | Áp bộ trang trí `contextmanager` cho khai báo ngay bên dưới. |

<a id="history_store-l59"></a>

### `PostgresHistory.connect` ở dòng 59

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [59](../ai-service/rag_app/history_store.py#L59) | `def connect(self):` | Mở kết nối cơ sở dữ liệu và đặt schema. Khối `with` của tầng gọi hỗ trợ phạm vi tài nguyên và giao dịch của thao tác. Khai báo hàm `connect()`. |
| [60](../ai-service/rag_app/history_store.py#L60) | `if not self.dsn:` | Chạy nhánh thụt vào bên dưới khi `self.dsn` rỗng hoặc sai theo cách Python đánh giá. |
| [61](../ai-service/rag_app/history_store.py#L61) | `raise HistoryStoreError('Cần cấu hình POSTGRES_DSN cho lịch sử chatbot.')` | Dừng đường chạy bình thường và phát lỗi `HistoryStoreError('Cần cấu hình POSTGRES_DSN cho lịch sử chatbot.')`. |
| [62](../ai-service/rag_app/history_store.py#L62) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [63](../ai-service/rag_app/history_store.py#L63) | `with psycopg.connect(self.dsn, connect_timeout=5) as db:` | Mở phạm vi quản lý bằng `psycopg.connect(self.dsn, connect_timeout=5)` và đặt tên `db`. Python gọi bước kết thúc của đối tượng khi rời khối, kể cả khi có lỗi. |
| [64](../ai-service/rag_app/history_store.py#L64) | `db.execute(sql.SQL('SET LOCAL search_path TO {}, pg_catalog').format(sql.Identifie…` | Gọi `db.execute(sql.SQL('SET LOCAL search_path TO {}, pg_catalog').format(sql.Identifier(self.schema)))`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [65](../ai-service/rag_app/history_store.py#L65) | `yield db` | Phát `db` cho nơi đang đọc, rồi có thể tiếp tục xử lý ở lượt lấy tiếp theo. |
| [66](../ai-service/rag_app/history_store.py#L66) | `except psycopg.Error as error:` | Đón lỗi `psycopg.Error` và gán lỗi vào `error`, rồi chạy phần xử lý bên dưới. |
| [67](../ai-service/rag_app/history_store.py#L67) | `logger.warning('postgres_history_failed error_type=%s', type(error).__name__)` | Ghi sự kiện vận hành bằng `logger.warning('postgres_history_failed error_type=%s', type(error).__name__)`. |
| [68](../ai-service/rag_app/history_store.py#L68) | `raise HistoryStoreError('Không truy cập được lịch sử PostgreSQL của chatbot.') fro…` | Dừng đường chạy bình thường và phát lỗi `HistoryStoreError('Không truy cập được lịch sử PostgreSQL của chatbot.')`. |

<a id="history_store-l70"></a>

### `PostgresHistory.initialize` ở dòng 70

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [70](../ai-service/rag_app/history_store.py#L70) | `def initialize(self):` | Tạo schema và những bảng lịch sử cần thiết nếu chưa tồn tại. ID phiên và ID tin là UUID. Khai báo hàm `initialize()`. |
| [71](../ai-service/rag_app/history_store.py#L71) | `with self.connect() as db:` | Mở phạm vi quản lý bằng `self.connect()` và đặt tên `db`. Python gọi bước kết thúc của đối tượng khi rời khối, kể cả khi có lỗi. |
| [72](../ai-service/rag_app/history_store.py#L72) | `db.execute('SELECT pg_advisory_xact_lock(hashtext(%s))', ('nutriguide-history:' +…` | Gọi `db.execute('SELECT pg_advisory_xact_lock(hashtext(%s))', ('nutriguide-history:' + self.schema,))`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [73](../ai-service/rag_app/history_store.py#L73) | `db.execute(sql.SQL('CREATE SCHEMA IF NOT EXISTS {}').format(sql.Identifier(self.sc…` | Gọi `db.execute(sql.SQL('CREATE SCHEMA IF NOT EXISTS {}').format(sql.Identifier(self.schema)))`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [74–76](../ai-service/rag_app/history_store.py#L74) | `db.execute('''CREATE TABLE IF NOT EXISTS sessions (` | Gọi `db.execute('CREATE TABLE IF NOT EXISTS sessions (\n id UUID PRIMARY KEY, owner TEXT NOT NULL, created T…`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [77–80](../ai-service/rag_app/history_store.py#L77) | `db.execute('''CREATE TABLE IF NOT EXISTS messages (` | Gọi `db.execute('CREATE TABLE IF NOT EXISTS messages (\n id UUID PRIMARY KEY, session UUID NOT NULL REFERENC…`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [81–83](../ai-service/rag_app/history_store.py#L81) | `db.execute('''CREATE TABLE IF NOT EXISTS feedback (` | Gọi `db.execute('CREATE TABLE IF NOT EXISTS feedback (\n message UUID PRIMARY KEY REFERENCES messages(id) ON…`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [84](../ai-service/rag_app/history_store.py#L84) | `db.execute('CREATE INDEX IF NOT EXISTS messages_session ON messages(session, creat…` | Gọi `db.execute('CREATE INDEX IF NOT EXISTS messages_session ON messages(session, created, id)')`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [85](../ai-service/rag_app/history_store.py#L85) | `db.execute('CREATE INDEX IF NOT EXISTS sessions_owner ON sessions(owner, created)')` | Gọi `db.execute('CREATE INDEX IF NOT EXISTS sessions_owner ON sessions(owner, created)')`. Đoạn này không gán lại giá trị trả về của lời gọi. |

<a id="history_store-l87"></a>

### `PostgresHistory.save_message` ở dòng 87

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [87](../ai-service/rag_app/history_store.py#L87) | `def save_message(self, owner, session, message, question, response, *, existing_on…` | Có thể tạo phiên nếu chưa tồn tại, sau đó khóa bản ghi phiên và kiểm `owner` trước khi ghi lượt mới. Khai báo hàm `save_message()`. Đầu vào gồm `owner` là chủ tài khoản đã xác minh, `session` là phiên chat, `message`, `question`, `response` là gói phản hồi, `existing_only`. |
| [88–89](../ai-service/rag_app/history_store.py#L88) | `with self.connect() as db:` | Mở phạm vi quản lý bằng `self.connect()` và đặt tên `db`. Python gọi bước kết thúc của đối tượng khi rời khối, kể cả khi có lỗi. |
| [90](../ai-service/rag_app/history_store.py#L90) | `if not existing_only:` | Chạy nhánh thụt vào bên dưới khi `existing_only` rỗng hoặc sai theo cách Python đánh giá. |
| [91](../ai-service/rag_app/history_store.py#L91) | `db.execute('INSERT INTO sessions(id,owner) VALUES (%s,%s) ON CONFLICT (id) DO NOTH…` | Gọi `db.execute('INSERT INTO sessions(id,owner) VALUES (%s,%s) ON CONFLICT (id) DO NOTHING', (session, owner…`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [92](../ai-service/rag_app/history_store.py#L92) | `existing = db.execute('SELECT owner FROM sessions WHERE id=%s FOR UPDATE', (sessio…` | `FOR UPDATE` giữ phiên trong lúc kiểm quyền và viết tin. `existing_only` ở phía trên giúp một lượt đang chờ không tạo lại phiên đã bị xóa. |
| [93](../ai-service/rag_app/history_store.py#L93) | `if not existing or existing[0] != owner:` | Chạy nhánh thụt vào bên dưới khi `existing` rỗng hoặc sai theo cách Python đánh giá hoặc `existing[0]` khác `owner`. |
| [94](../ai-service/rag_app/history_store.py#L94) | `raise PermissionError('Session không thuộc người dùng')` | Dừng đường chạy bình thường và phát lỗi `PermissionError('Session không thuộc người dùng')`. |
| [95–96](../ai-service/rag_app/history_store.py#L95) | `db.execute('INSERT INTO messages(id,session,question,response) VALUES (%s,%s,%s,%s…` | Gọi `db.execute('INSERT INTO messages(id,session,question,response) VALUES (%s,%s,%s,%s)', (message, session…`. Đoạn này không gán lại giá trị trả về của lời gọi. |

<a id="history_store-l98"></a>

### `PostgresHistory.confirm_meal` ở dòng 98

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [98](../ai-service/rag_app/history_store.py#L98) | `def confirm_meal(self, owner, session, message, plan, receipt, additional_plans=()…` | Khóa đúng tin nhắn theo ID phiên và `owner`. Chỉ cập nhật sau khi `record_meal_confirmation()` thấy biên nhận làm thay đổi dữ liệu. Khai báo hàm `confirm_meal()`. Đầu vào gồm `owner` là chủ tài khoản đã xác minh, `session` là phiên chat, `message`, `plan` là thực đơn hoặc cấu hình cho thao tác hiện tại, `receipt` là biên nhận về thực đơn đã lưu, `additional_plans`. |
| [99](../ai-service/rag_app/history_store.py#L99) | `with self.connect() as db:` | Mở phạm vi quản lý bằng `self.connect()` và đặt tên `db`. Python gọi bước kết thúc của đối tượng khi rời khối, kể cả khi có lỗi. |
| [100–103](../ai-service/rag_app/history_store.py#L100) | `row = db.execute(""" SELECT m.response FROM messages m JOIN sessions s ON s.id=m.s…` | Lưu vào `row` kết quả lấy một hàng từ kết quả truy vấn qua `db.execute('\n SELECT m.response FROM messages m JOIN sessions s ON s.id=m.session\n WHERE s.owner=…`. |
| [104](../ai-service/rag_app/history_store.py#L104) | `if not row:` | Chạy nhánh thụt vào bên dưới khi `row` rỗng hoặc sai theo cách Python đánh giá. |
| [105](../ai-service/rag_app/history_store.py#L105) | `raise PermissionError("Không tìm thấy lượt chat đã lưu.")` | Dừng đường chạy bình thường và phát lỗi `PermissionError('Không tìm thấy lượt chat đã lưu.')`. |
| [106](../ai-service/rag_app/history_store.py#L106) | `response = row[0]` | Lưu vào `response` phần tử có khóa hoặc chỉ số `0` trong `row`. |
| [107](../ai-service/rag_app/history_store.py#L107) | `if record_meal_confirmation(response, plan, receipt, additional_plans):` | Chạy nhánh thụt vào bên dưới khi `record_meal_confirmation(response, plan, receipt, additional_plans)` cho kết quả đúng hoặc tìm được dữ liệu. |
| [108–109](../ai-service/rag_app/history_store.py#L108) | `db.execute("UPDATE messages SET response=%s WHERE id=%s AND session=%s",` | Gọi `db.execute('UPDATE messages SET response=%s WHERE id=%s AND session=%s', (Jsonb(response), message, ses…`. Đoạn này không gán lại giá trị trả về của lời gọi. |

<a id="history_store-l111"></a>

### `PostgresHistory.session_exists` ở dòng 111

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [111](../ai-service/rag_app/history_store.py#L111) | `def session_exists(self, owner, session):` | Khai báo hàm `session_exists()`. Đầu vào gồm `owner` là chủ tài khoản đã xác minh, `session` là phiên chat. |
| [112](../ai-service/rag_app/history_store.py#L112) | `with self.connect() as db:` | Mở phạm vi quản lý bằng `self.connect()` và đặt tên `db`. Python gọi bước kết thúc của đối tượng khi rời khối, kể cả khi có lỗi. |
| [113](../ai-service/rag_app/history_store.py#L113) | `return bool(db.execute('SELECT 1 FROM sessions WHERE id=%s AND owner=%s', (session…` | Kết thúc hàm và trả kết quả đổi giá trị thành đúng hoặc sai qua `bool(db.execute('SELECT 1 FROM sessions WHERE id=%s AND owner=%s', (session, owner)).fetchone())`. |

<a id="history_store-l115"></a>

### `PostgresHistory.history` ở dòng 115

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [115](../ai-service/rag_app/history_store.py#L115) | `def history(self, owner, session, limit=50):` | Kiểm chủ phiên trước. Truy vấn lấy những lượt gần nhất, sau đó trả về theo thứ tự cũ tới mới để dựng lại cuộc trò chuyện. Khai báo hàm `history()`. Đầu vào gồm `owner` là chủ tài khoản đã xác minh, `session` là phiên chat, `limit`. |
| [116](../ai-service/rag_app/history_store.py#L116) | `with self.connect() as db:` | Mở phạm vi quản lý bằng `self.connect()` và đặt tên `db`. Python gọi bước kết thúc của đối tượng khi rời khối, kể cả khi có lỗi. |
| [117](../ai-service/rag_app/history_store.py#L117) | `if not db.execute('SELECT 1 FROM sessions WHERE id=%s AND owner=%s', (session, own…` | Chạy nhánh thụt vào bên dưới khi `db.execute('SELECT 1 FROM sessions WHERE id=%s AND owner=%s', (sessio…` rỗng hoặc sai theo cách Python đánh giá. |
| [118](../ai-service/rag_app/history_store.py#L118) | `raise PermissionError('Session không tồn tại hoặc không thuộc người dùng')` | Dừng đường chạy bình thường và phát lỗi `PermissionError('Session không tồn tại hoặc không thuộc người dùng')`. |
| [119–121](../ai-service/rag_app/history_store.py#L119) | `rows = db.execute('''SELECT m.id,m.question,m.response,m.created FROM messages m` | Lưu vào `rows` kết quả lấy tất cả các hàng kết quả còn lại qua `db.execute('SELECT m.id,m.question,m.response,m.created FROM messages m\n JOIN sessions s ON s.id=m…`. |
| [122–124](../ai-service/rag_app/history_store.py#L122) | `return [{'id': str(mid), 'question': question, 'response': response,` | Kết thúc hàm và trả danh sách tạo từ giá trị `{'id': str(mid), 'question': question, 'response': response, 'created…` khi duyệt `(mid, question, response, created)` trong `reversed(rows)`. |

<a id="history_store-l126"></a>

### `PostgresHistory.sessions` ở dòng 126

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [126](../ai-service/rag_app/history_store.py#L126) | `def sessions(self, owner):` | Chỉ liệt kê phiên của chủ đang xác thực, tính số lượt và lấy câu mở đầu làm tiêu đề ngắn. Khai báo hàm `sessions()`. Đầu vào gồm `owner` là chủ tài khoản đã xác minh. |
| [127](../ai-service/rag_app/history_store.py#L127) | `with self.connect() as db:` | Mở phạm vi quản lý bằng `self.connect()` và đặt tên `db`. Python gọi bước kết thúc của đối tượng khi rời khối, kể cả khi có lỗi. |
| [128–133](../ai-service/rag_app/history_store.py#L128) | `rows = db.execute('''SELECT s.id,s.created,COUNT(m.id),` | Lưu vào `rows` kết quả lấy tất cả các hàng kết quả còn lại qua `db.execute('SELECT s.id,s.created,COUNT(m.id),\n (SELECT initial_message.question FROM messages ini…`. |
| [134–135](../ai-service/rag_app/history_store.py#L134) | `return [{'id': str(sid), 'created_at': created.astimezone(UTC).isoformat(), 'messa…` | Kết thúc hàm và trả danh sách tạo từ giá trị `{'id': str(sid), 'created_at': created.astimezone(UTC).isoformat(), '…` khi duyệt `(sid, created, count, question)` trong `rows`. |

<a id="history_store-l137"></a>

### `PostgresHistory.delete_session` ở dòng 137

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [137](../ai-service/rag_app/history_store.py#L137) | `def delete_session(self, owner, session):` | Xóa theo cả ID và chủ phiên. Kết quả boolean cho API biết có thực sự xóa một phiên tương ứng hay không. Khai báo hàm `delete_session()`. Đầu vào gồm `owner` là chủ tài khoản đã xác minh, `session` là phiên chat. |
| [138](../ai-service/rag_app/history_store.py#L138) | `with self.connect() as db:` | Mở phạm vi quản lý bằng `self.connect()` và đặt tên `db`. Python gọi bước kết thúc của đối tượng khi rời khối, kể cả khi có lỗi. |
| [139](../ai-service/rag_app/history_store.py#L139) | `return bool(db.execute('DELETE FROM sessions WHERE id=%s AND owner=%s', (session,…` | Kết thúc hàm và trả kết quả đổi giá trị thành đúng hoặc sai qua `bool(db.execute('DELETE FROM sessions WHERE id=%s AND owner=%s', (session, owner)).rowcount)`. |

<a id="history_store-l141"></a>

### `PostgresHistory.feedback` ở dòng 141

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [141](../ai-service/rag_app/history_store.py#L141) | `def feedback(self, owner, message, rating):` | Thêm hoặc thay giá trị đánh giá cho mã tin thuộc chủ phiên. `ON CONFLICT` thay giá trị nếu người dùng đánh giá lại. Khai báo hàm `feedback()`. Đầu vào gồm `owner` là chủ tài khoản đã xác minh, `message`, `rating`. |
| [142](../ai-service/rag_app/history_store.py#L142) | `with self.connect() as db:` | Mở phạm vi quản lý bằng `self.connect()` và đặt tên `db`. Python gọi bước kết thúc của đối tượng khi rời khối, kể cả khi có lỗi. |
| [143–145](../ai-service/rag_app/history_store.py#L143) | `return bool(db.execute('''INSERT INTO feedback(message,rating)` | Kết thúc hàm và trả kết quả đổi giá trị thành đúng hoặc sai qua `bool(db.execute('INSERT INTO feedback(message,rating)\n SELECT m.id,%s FROM messages m JOIN session…`. |

<a id="history_store-l147"></a>

### `PostgresHistory.purge_history` ở dòng 147

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [147](../ai-service/rag_app/history_store.py#L147) | `def purge_history(self, days):` | Xóa các lượt vượt số ngày lưu, rồi tìm và dọn phiên không còn tin. Tầng `main.py` gọi lúc khởi động và định kỳ. Khai báo hàm `purge_history()`. Đầu vào gồm `days`. |
| [148](../ai-service/rag_app/history_store.py#L148) | `cutoff = datetime.now(UTC) - timedelta(days=days)` | Lưu vào `cutoff` `datetime.now(UTC)` trừ hoặc loại các phần tử trong `timedelta(days=days)`. |
| [149](../ai-service/rag_app/history_store.py#L149) | `with self.connect() as db:` | Mở phạm vi quản lý bằng `self.connect()` và đặt tên `db`. Python gọi bước kết thúc của đối tượng khi rời khối, kể cả khi có lỗi. |
| [150](../ai-service/rag_app/history_store.py#L150) | `messages = db.execute('DELETE FROM messages WHERE created<%s', (cutoff,)).rowcount` | Gán `messages` bằng `db.execute('DELETE FROM messages WHERE created<%s', (cutoff,)).rowcou…`. |
| [151–152](../ai-service/rag_app/history_store.py#L151) | `empty = db.execute('''SELECT id FROM sessions s WHERE NOT EXISTS` | Lưu vào `empty` kết quả lấy tất cả các hàng kết quả còn lại qua `db.execute('SELECT id FROM sessions s WHERE NOT EXISTS\n (SELECT 1 FROM messages m WHERE m.session=…`. |
| [153–154](../ai-service/rag_app/history_store.py#L153) | `sessions = db.execute('''DELETE FROM sessions s WHERE id=ANY(%s) AND NOT EXISTS` | Lưu vào `sessions` `db.execute('DELETE FROM sessions s WHERE id=ANY(%s) AND NOT EXISTS\n…` khi `empty` có giá trị được Python coi là đúng, ngược lại lấy `0`. |
| [155](../ai-service/rag_app/history_store.py#L155) | `logger.info('history_purged messages_deleted=%d sessions_deleted=%d', messages, se…` | Ghi sự kiện vận hành bằng `logger.info('history_purged messages_deleted=%d sessions_deleted=%d', messages, sessions)`. |

[Về tài liệu chính](../HUONG_DAN_BAO_VE_CHATBOT.md)

<a id="module-store"></a>

## `store.py`

`Store` tạo một điểm gọi cho chatbot. Phần index kế thừa từ `ChromaCorpus`. Phần hội thoại ủy quyền tới `PostgresHistory`.

[Mở file gốc](../ai-service/rag_app/store.py) · 52 dòng trong bản được đọc.

[`Store`](#store-l9) · [`Store.__init__`](#store-l10) · [`Store.from_settings`](#store-l16) · [`Store.connect`](#store-l20) · [`Store.initialize_history`](#store-l23) · [`Store.copy_index_to`](#store-l26) · [`Store.save_message`](#store-l31) · [`Store.session_exists`](#store-l36) · [`Store.history`](#store-l39) · [`Store.sessions`](#store-l42) · [`Store.delete_session`](#store-l45) · [`Store.feedback`](#store-l48) · [`Store.purge_history`](#store-l51)

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [1](../ai-service/rag_app/store.py#L1) | `"""Chatbot storage: Chroma corpus and account-scoped PostgreSQL history."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [3](../ai-service/rag_app/store.py#L3) | `from pathlib import Path` | Lấy `Path` từ `pathlib` để các đoạn bên dưới gọi trực tiếp. |
| [5](../ai-service/rag_app/store.py#L5) | `from rag_app.chroma_index import ChromaCorpus` | Lấy `ChromaCorpus` từ [`chroma_index.py`](../ai-service/rag_app/chroma_index.py) để các đoạn bên dưới gọi trực tiếp. |
| [6](../ai-service/rag_app/store.py#L6) | `from rag_app.history_store import PostgresHistory` | Lấy `PostgresHistory` từ [`history_store.py`](../ai-service/rag_app/history_store.py) để các đoạn bên dưới gọi trực tiếp. |

<a id="store-l9"></a>

### `Store` ở dòng 9

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [9](../ai-service/rag_app/store.py#L9) | `class Store(ChromaCorpus):` | Lớp kết hợp khả năng đọc index Chroma với các hàm thao tác hội thoại. Khai báo lớp `Store` kế thừa `ChromaCorpus`. |

<a id="store-l10"></a>

### `Store.__init__` ở dòng 10

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [10](../ai-service/rag_app/store.py#L10) | `def __init__(self, directory: Path, *, postgres_dsn='', postgres_schema='chatbot'):` | Khai báo hàm `__init__()`. Đầu vào gồm `directory`, `postgres_dsn`, `postgres_schema`. |
| [11](../ai-service/rag_app/store.py#L11) | `self.directory = Path(directory)` | Lưu vào `self.directory` đối tượng `Path(directory)`. |
| [12](../ai-service/rag_app/store.py#L12) | `super().__init__(self.directory / 'chroma')` | Gọi `super().__init__(self.directory / 'chroma')`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [13](../ai-service/rag_app/store.py#L13) | `self.history_db = PostgresHistory(postgres_dsn, postgres_schema)` | Lưu vào `self.history_db` đối tượng `PostgresHistory(postgres_dsn, postgres_schema)`. |
| [15](../ai-service/rag_app/store.py#L15) | `@classmethod` | Hàm nhận lớp qua `cls`. Có thể gọi bằng tên lớp. |

<a id="store-l16"></a>

### `Store.from_settings` ở dòng 16

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [16](../ai-service/rag_app/store.py#L16) | `def from_settings(cls, settings):` | Lấy đường dẫn và cấu hình lịch sử từ `Settings`, tạo đối tượng kho để bộ điều phối dùng. Khai báo hàm `from_settings()`. Đầu vào gồm `settings` là cấu hình dịch vụ. |
| [17–18](../ai-service/rag_app/store.py#L17) | `return cls(settings.storage_dir, postgres_dsn=settings.postgres_dsn.get_secret_val…` | Kết thúc hàm và trả kết quả của lời gọi `cls(settings.storage_dir, postgres_dsn=settings.postgres_dsn.get_secret_value(), postgres_schema=se…`. |

<a id="store-l20"></a>

### `Store.connect` ở dòng 20

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [20](../ai-service/rag_app/store.py#L20) | `def connect(self):` | Khai báo hàm `connect()`. |
| [21](../ai-service/rag_app/store.py#L21) | `return self.history_db.connect()` | Kết thúc hàm và trả kết quả của lời gọi `self.history_db.connect()`. |

<a id="store-l23"></a>

### `Store.initialize_history` ở dòng 23

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [23](../ai-service/rag_app/store.py#L23) | `def initialize_history(self):` | Khai báo hàm `initialize_history()`. |
| [24](../ai-service/rag_app/store.py#L24) | `self.history_db.initialize()` | Gọi `self.history_db.initialize()`. Đoạn này không gán lại giá trị trả về của lời gọi. |

<a id="store-l26"></a>

### `Store.copy_index_to` ở dòng 26

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [26](../ai-service/rag_app/store.py#L26) | `def copy_index_to(self, directory):` | Khai báo hàm `copy_index_to()`. Đầu vào gồm `directory`. |
| [27](../ai-service/rag_app/store.py#L27) | `chunks, vectors, metadata = self.load_index()` | Lưu vào `(chunks, vectors, metadata)` kết quả đọc đoạn nguồn và thông tin chỉ mục hiện hành qua `self.load_index()`. |
| [28](../ai-service/rag_app/store.py#L28) | `with Store(directory) as target:` | Mở phạm vi quản lý bằng `Store(directory)` và đặt tên `target`. Python gọi bước kết thúc của đối tượng khi rời khối, kể cả khi có lỗi. |
| [29](../ai-service/rag_app/store.py#L29) | `target.replace_index(chunks, metadata, vectors)` | Ghi chỉ mục mới rồi đổi bản đang sử dụng bằng `target.replace_index(chunks, metadata, vectors)`. |

<a id="store-l31"></a>

### `Store.save_message` ở dòng 31

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [31](../ai-service/rag_app/store.py#L31) | `def save_message(self, owner, session, message, question, response, *, existing_on…` | Chuyển các tham số ghi phiên và lượt sang lớp PostgreSQL. Điều kiện `existing_only` tiếp tục được giữ trên đường gọi này. Khai báo hàm `save_message()`. Đầu vào gồm `owner` là chủ tài khoản đã xác minh, `session` là phiên chat, `message`, `question`, `response` là gói phản hồi, `existing_only`. |
| [32–34](../ai-service/rag_app/store.py#L32) | `return self.history_db.save_message( owner, session, message, question, response,…` | Kết thúc hàm và trả kết quả lưu lượt chat vào kho hội thoại qua `self.history_db.save_message(owner, session, message, question, response, existing_only=existing_on…`. |

<a id="store-l36"></a>

### `Store.session_exists` ở dòng 36

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [36](../ai-service/rag_app/store.py#L36) | `def session_exists(self, owner, session):` | Khai báo hàm `session_exists()`. Đầu vào gồm `owner` là chủ tài khoản đã xác minh, `session` là phiên chat. |
| [37](../ai-service/rag_app/store.py#L37) | `return self.history_db.session_exists(owner, session)` | Kết thúc hàm và trả kết quả kiểm phiên có tồn tại và thuộc chủ yêu cầu qua `self.history_db.session_exists(owner, session)`. |

<a id="store-l39"></a>

### `Store.history` ở dòng 39

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [39](../ai-service/rag_app/store.py#L39) | `def history(self, owner, session, limit=50):` | Khai báo hàm `history()`. Đầu vào gồm `owner` là chủ tài khoản đã xác minh, `session` là phiên chat, `limit`. |
| [40](../ai-service/rag_app/store.py#L40) | `return self.history_db.history(owner, session, limit)` | Kết thúc hàm và trả kết quả của lời gọi `self.history_db.history(owner, session, limit)`. |

<a id="store-l42"></a>

### `Store.sessions` ở dòng 42

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [42](../ai-service/rag_app/store.py#L42) | `def sessions(self, owner):` | Khai báo hàm `sessions()`. Đầu vào gồm `owner` là chủ tài khoản đã xác minh. |
| [43](../ai-service/rag_app/store.py#L43) | `return self.history_db.sessions(owner)` | Kết thúc hàm và trả kết quả của lời gọi `self.history_db.sessions(owner)`. |

<a id="store-l45"></a>

### `Store.delete_session` ở dòng 45

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [45](../ai-service/rag_app/store.py#L45) | `def delete_session(self, owner, session):` | Khai báo hàm `delete_session()`. Đầu vào gồm `owner` là chủ tài khoản đã xác minh, `session` là phiên chat. |
| [46](../ai-service/rag_app/store.py#L46) | `return self.history_db.delete_session(owner, session)` | Kết thúc hàm và trả kết quả của lời gọi `self.history_db.delete_session(owner, session)`. |

<a id="store-l48"></a>

### `Store.feedback` ở dòng 48

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [48](../ai-service/rag_app/store.py#L48) | `def feedback(self, owner, message, rating):` | Khai báo hàm `feedback()`. Đầu vào gồm `owner` là chủ tài khoản đã xác minh, `message`, `rating`. |
| [49](../ai-service/rag_app/store.py#L49) | `return self.history_db.feedback(owner, message, rating)` | Kết thúc hàm và trả kết quả của lời gọi `self.history_db.feedback(owner, message, rating)`. |

<a id="store-l51"></a>

### `Store.purge_history` ở dòng 51

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [51](../ai-service/rag_app/store.py#L51) | `def purge_history(self, days):` | Khai báo hàm `purge_history()`. Đầu vào gồm `days`. |
| [52](../ai-service/rag_app/store.py#L52) | `return self.history_db.purge_history(days)` | Kết thúc hàm và trả kết quả của lời gọi `self.history_db.purge_history(days)`. |

[Về tài liệu chính](../HUONG_DAN_BAO_VE_CHATBOT.md)
