# FastAPI, dữ liệu vào ra và cấu hình

[Về tài liệu chính](../HUONG_DAN_BAO_VE_CHATBOT.md)

[`main.py`](#module-main) · [`domain.py`](#module-domain) · [`config.py`](#module-config)

Cột **Dòng gốc** bám theo file Python. Một hàng có khoảng dòng là một câu lệnh trải trên nhiều dòng. Hàng có dấu ↳ giải thích chi tiết bên trong câu lệnh đó. Cột giữa là đoạn đầu để tìm nhanh. Dòng trống được bỏ qua.

<a id="module-main"></a>

## `main.py`

Đọc theo thứ tự `create_app()` → `current_owner()` → `chat()` hoặc `chat_stream()` → `answer_chat()`. Đây là nơi nhận yêu cầu và đóng gói kết quả. `ChatService.chat()` mới quyết định nội dung trả lời. Các hàm nằm bên trong `create_app()` dùng chung `settings`, `store`, `service` và `limiter` đã được hàm cha chuẩn bị.

[Mở file gốc](../ai-service/rag_app/main.py) · 461 dòng trong bản được đọc.

[`purge_history_periodically`](#main-l33) · [`create_app`](#main-l44) · [`create_app.lifespan`](#main-l53) · [`create_app.meal_service_error`](#main-l87) · [`create_app.history_store_error`](#main-l92) · [`create_app.chroma_index_error`](#main-l96) · [`create_app.security_headers`](#main-l100) · [`create_app.current_owner`](#main-l131) · [`create_app.meal_authorization`](#main-l135) · [`create_app.preview_html`](#main-l138) · [`create_app.health`](#main-l145) · [`create_app.status`](#main-l149) · [`create_app.check_chat_rate`](#main-l176) · [`create_app.answer_chat`](#main-l181) · [`create_app.chat`](#main-l193) · [`create_app.chat_stream`](#main-l198) · [`create_app.meal_context`](#main-l253) · [`create_app.require_demo`](#main-l258) · [`create_app.demo_profile`](#main-l263) · [`create_app.demo_plan_refresh`](#main-l271) · [`create_app.apply_swap`](#main-l277) · [`create_app.documents`](#main-l283) · [`create_app.document_pdf`](#main-l301) · [`create_app.food_search`](#main-l320) · [`create_app.food_detail`](#main-l334) · [`create_app.supplement_search`](#main-l340) · [`create_app.supplement_preview`](#main-l352) · [`create_app.supplement_detail`](#main-l360) · [`create_app.document_original`](#main-l367) · [`create_app.supplement_original`](#main-l378) · [`create_app.food_preview`](#main-l390) · [`create_app.document_preview`](#main-l397) · [`create_app.sessions`](#main-l418) · [`create_app.confirm_meal`](#main-l422) · [`create_app.history`](#main-l433) · [`create_app.delete_history`](#main-l440) · [`create_app.feedback`](#main-l447) · [`create_app.index`](#main-l453) · [`create_app.api_docs`](#main-l457)

**Các nhánh dài**

- [Từ request HTTP đến worker phát stream · dòng 201](#main-l201)
- [Từng loại sự kiện gửi cho phía gọi · dòng 232](#main-l232)

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [1](../ai-service/rag_app/main.py#L1) | `import asyncio` | Nạp `asyncio` để dùng trong file này. |
| [2](../ai-service/rag_app/main.py#L2) | `import json` | Nạp `json` để dùng trong file này. |
| [3](../ai-service/rag_app/main.py#L3) | `import logging` | Nạp `logging` để dùng trong file này. |
| [4](../ai-service/rag_app/main.py#L4) | `import time` | Nạp `time` để dùng trong file này. |
| [5](../ai-service/rag_app/main.py#L5) | `from contextlib import asynccontextmanager` | Lấy `asynccontextmanager` từ `contextlib` để các đoạn bên dưới gọi trực tiếp. |
| [6](../ai-service/rag_app/main.py#L6) | `from html import escape` | Lấy `escape` từ `html` để các đoạn bên dưới gọi trực tiếp. |
| [7](../ai-service/rag_app/main.py#L7) | `from threading import Event` | Lấy `Event` từ `threading` để các đoạn bên dưới gọi trực tiếp. |
| [8](../ai-service/rag_app/main.py#L8) | `from uuid import UUID, uuid4` | Lấy `UUID`, `uuid4` từ `uuid` để các đoạn bên dưới gọi trực tiếp. |
| [10](../ai-service/rag_app/main.py#L10) | `from fastapi import Depends, FastAPI, HTTPException, Query, Request, Response` | Lấy `Depends`, `FastAPI`, `HTTPException`, `Query`, `Request`, `Response` từ `fastapi` để các đoạn bên dưới gọi trực tiếp. |
| [11](../ai-service/rag_app/main.py#L11) | `from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, StreamingR…` | Lấy `FileResponse`, `HTMLResponse`, `JSONResponse`, `StreamingResponse` từ `fastapi.responses` để các đoạn bên dưới gọi trực tiếp. |
| [12](../ai-service/rag_app/main.py#L12) | `from fastapi.staticfiles import StaticFiles` | Lấy `StaticFiles` từ `fastapi.staticfiles` để các đoạn bên dưới gọi trực tiếp. |
| [13](../ai-service/rag_app/main.py#L13) | `from starlette.concurrency import run_in_threadpool` | Lấy `run_in_threadpool` từ `starlette.concurrency` để các đoạn bên dưới gọi trực tiếp. |
| [15](../ai-service/rag_app/main.py#L15) | `from rag_app.chroma_index import ChromaIndexError` | Lấy `ChromaIndexError` từ [`chroma_index.py`](../ai-service/rag_app/chroma_index.py) để các đoạn bên dưới gọi trực tiếp. |
| [16](../ai-service/rag_app/main.py#L16) | `from rag_app.chat_stream import ReplyStream, StreamClosed, active_reply` | Lấy `ReplyStream`, `StreamClosed`, `active_reply` từ [`chat_stream.py`](../ai-service/rag_app/chat_stream.py) để các đoạn bên dưới gọi trực tiếp. |
| [17](../ai-service/rag_app/main.py#L17) | `from rag_app.config import ROOT, Settings` | Lấy `ROOT`, `Settings` từ [`config.py`](../ai-service/rag_app/config.py) để các đoạn bên dưới gọi trực tiếp. |
| [18](../ai-service/rag_app/main.py#L18) | `from rag_app.domain import ChatRequest, ChatResponse, FeedbackRequest` | Lấy `ChatRequest`, `ChatResponse`, `FeedbackRequest` từ [`domain.py`](../ai-service/rag_app/domain.py) để các đoạn bên dưới gọi trực tiếp. |
| [19](../ai-service/rag_app/main.py#L19) | `from rag_app.history_store import HistoryStoreError` | Lấy `HistoryStoreError` từ [`history_store.py`](../ai-service/rag_app/history_store.py) để các đoạn bên dưới gọi trực tiếp. |
| [20](../ai-service/rag_app/main.py#L20) | `from rag_app.ingestion import load_manifest, original_source_path` | Lấy `load_manifest`, `original_source_path` từ [`ingestion.py`](../ai-service/rag_app/ingestion.py) để các đoạn bên dưới gọi trực tiếp. |
| [21](../ai-service/rag_app/main.py#L21) | `from rag_app.meal_gateway import MealServiceError` | Lấy `MealServiceError` từ [`meal_gateway.py`](../ai-service/rag_app/meal_gateway.py) để các đoạn bên dưới gọi trực tiếp. |
| [22](../ai-service/rag_app/main.py#L22) | `from rag_app.meal_models import ApplySwap, DemoProfileUpdate, Identifier, MealConf…` | Lấy `ApplySwap`, `DemoProfileUpdate`, `Identifier`, `MealConfirmation`, `MealSnapshot` từ [`meal_models.py`](../ai-service/rag_app/meal_models.py) để các đoạn bên dưới gọi trực tiếp. |
| [23](../ai-service/rag_app/main.py#L23) | `from rag_app.observability import configure_logging` | Lấy `configure_logging` từ [`observability.py`](../ai-service/rag_app/observability.py) để các đoạn bên dưới gọi trực tiếp. |
| [24](../ai-service/rag_app/main.py#L24) | `from rag_app.provider import ProviderFailure, create_provider` | Lấy `ProviderFailure`, `create_provider` từ [`provider.py`](../ai-service/rag_app/provider.py) để các đoạn bên dưới gọi trực tiếp. |
| [25](../ai-service/rag_app/main.py#L25) | `from rag_app.security import RateLimiter, identity` | Lấy `RateLimiter`, `identity` từ [`security.py`](../ai-service/rag_app/security.py) để các đoạn bên dưới gọi trực tiếp. |
| [26](../ai-service/rag_app/main.py#L26) | `from rag_app.service import ChatService` | Lấy `ChatService` từ [`service.py`](../ai-service/rag_app/service.py) để các đoạn bên dưới gọi trực tiếp. |
| [27](../ai-service/rag_app/main.py#L27) | `from rag_app.store import Store` | Lấy `Store` từ [`store.py`](../ai-service/rag_app/store.py) để các đoạn bên dưới gọi trực tiếp. |
| [29](../ai-service/rag_app/main.py#L29) | `logger = logging.getLogger(__name__)` | Lưu vào `logger` kết quả của lời gọi `logging.getLogger(__name__)`. |
| [30](../ai-service/rag_app/main.py#L30) | `HISTORY_PURGE_INTERVAL_SECONDS = 3600` | Lưu vào `HISTORY_PURGE_INTERVAL_SECONDS` `3600`. |

<a id="main-l33"></a>

### `purge_history_periodically` ở dòng 33

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [33](../ai-service/rag_app/main.py#L33) | `async def purge_history_periodically(store, days, stop, interval):` | Hàm nền chờ một khoảng thời gian rồi dọn lịch sử hết hạn. Đọc `stop` như một công tắc để dừng khi ứng dụng tắt. Khai báo hàm `purge_history_periodically()` dạng bất đồng bộ. Đầu vào gồm `store` là đầu mối làm việc với kho dữ liệu, `days`, `stop`, `interval`. |
| [34](../ai-service/rag_app/main.py#L34) | `while not stop.is_set():` | Lặp khối bên dưới trong khi `stop.is_set()` rỗng hoặc sai theo cách Python đánh giá. |
| [35](../ai-service/rag_app/main.py#L35) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [36](../ai-service/rag_app/main.py#L36) | `await asyncio.wait_for(stop.wait(), timeout=interval)` | Nếu tín hiệu dừng đến trước thời hạn chờ thì thoát vòng lặp ở lượt kiểm tiếp theo. Nếu hết thời hạn, `TimeoutError` dẫn tới bước dọn dữ liệu. |
| [37](../ai-service/rag_app/main.py#L37) | `except TimeoutError:` | Đón lỗi `TimeoutError`, rồi chạy phần xử lý bên dưới. |
| [38](../ai-service/rag_app/main.py#L38) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [39](../ai-service/rag_app/main.py#L39) | `await run_in_threadpool(store.purge_history, days)` | Gọi thao tác PostgreSQL trên threadpool. Truy vấn đồng bộ có thể mất thời gian, nên vòng lặp async vẫn rảnh để tiếp nhận kết nối khác. |
| [40](../ai-service/rag_app/main.py#L40) | `except HistoryStoreError as error:` | Đón lỗi `HistoryStoreError` và gán lỗi vào `error`, rồi chạy phần xử lý bên dưới. |
| [41](../ai-service/rag_app/main.py#L41) | `logger.warning('history_purge_failed error_type=%s', type(error).__name__)` | Ghi sự kiện vận hành bằng `logger.warning('history_purge_failed error_type=%s', type(error).__name__)`. |

<a id="main-l44"></a>

### `create_app` ở dòng 44

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [44](../ai-service/rag_app/main.py#L44) | `def create_app(settings: Settings \| None = None, provider=None, meal_gateway=None,…` | Uvicorn gọi hàm này để tạo đối tượng FastAPI. Các tham số mặc định cho phép dùng cấu hình thật lúc chạy và thay bằng đối tượng thử nghiệm khi kiểm thử. Khai báo hàm `create_app()`. Đầu vào gồm `settings` là cấu hình dịch vụ, `provider` là cầu nối tới mô hình, `meal_gateway`, `store` là đầu mối làm việc với kho dữ liệu. |
| [45](../ai-service/rag_app/main.py#L45) | `configure_logging()` | Gọi `configure_logging()`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [46](../ai-service/rag_app/main.py#L46) | `settings = settings or Settings()` | Dùng cấu hình được đưa vào nếu có. Khi chạy thông thường, tự tạo `Settings()` để đọc các biến môi trường. |
| [47](../ai-service/rag_app/main.py#L47) | `store = store if store is not None else Store.from_settings(settings)` | Kiểm đúng giá trị `None` để biết có truyền kho vào hay chưa. Khi chưa truyền, tạo kho từ cấu hình. |
| [48](../ai-service/rag_app/main.py#L48) | `provider = provider or (create_provider(settings) if settings.has_key else None)` | Tái dùng provider đã truyền. Nếu chưa có, chỉ tự tạo provider khi `Settings.has_key` xác nhận có khóa của provider trả lời. |
| [49](../ai-service/rag_app/main.py#L49) | `service = ChatService(settings, store, provider, meal_gateway)` | Tạo chung một bộ điều phối `ChatService` với lớp lưu trữ, provider và cầu nối thực đơn. Các endpoint sẽ gọi lại đối tượng này. |
| [50](../ai-service/rag_app/main.py#L50) | `limiter = RateLimiter(settings.rate_limit_per_minute)` | Lưu vào `limiter` đối tượng `RateLimiter(settings.rate_limit_per_minute)`. |
| [52](../ai-service/rag_app/main.py#L52) | `@asynccontextmanager` | Biến hàm async có `yield` thành phạm vi quản lý vòng đời. Phần trước `yield` chạy lúc vào, phần sau chạy khi rời phạm vi. |

<a id="main-l53"></a>

### `create_app.lifespan` ở dòng 53

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [53](../ai-service/rag_app/main.py#L53) | `async def lifespan(app):` | Khai báo hàm `lifespan()` dạng bất đồng bộ. Đầu vào gồm `app`. |
| [54](../ai-service/rag_app/main.py#L54) | `try:` | Thử chuẩn bị bảng lịch sử và dọn lượt cũ lúc khởi động. Khi lỗi thuộc kho lịch sử, nhánh `except` ghi sự kiện để chẩn đoán. |
| [55](../ai-service/rag_app/main.py#L55) | `await run_in_threadpool(store.initialize_history)` | Chờ kết quả kết quả đưa việc đồng bộ sang luồng xử lý nền để vòng lặp async còn phục vụ việc khác qua `run_in_threadpool(store.initialize_history)`. Trong lúc chờ I/O, vòng lặp async vẫn có thể phục vụ việc khác. |
| [56](../ai-service/rag_app/main.py#L56) | `await run_in_threadpool(store.purge_history, settings.history_retention_days)` | Chờ kết quả kết quả đưa việc đồng bộ sang luồng xử lý nền để vòng lặp async còn phục vụ việc khác qua `run_in_threadpool(store.purge_history, settings.history_retention_days)`. Trong lúc chờ I/O, vòng lặp async vẫn có thể phục vụ việc khác. |
| [57](../ai-service/rag_app/main.py#L57) | `except HistoryStoreError as error:` | Đón lỗi `HistoryStoreError` và gán lỗi vào `error`, rồi chạy phần xử lý bên dưới. |
| [58](../ai-service/rag_app/main.py#L58) | `logger.warning('history_purge_failed error_type=%s', type(error).__name__)` | Ghi sự kiện vận hành bằng `logger.warning('history_purge_failed error_type=%s', type(error).__name__)`. |
| [59](../ai-service/rag_app/main.py#L59) | `stop = asyncio.Event()` | Lưu vào `stop` đối tượng `asyncio.Event()`. |
| [60–61](../ai-service/rag_app/main.py#L60) | `maintenance = asyncio.create_task(purge_history_periodically(` | Lưu vào `maintenance` kết quả của lời gọi `asyncio.create_task(purge_history_periodically(store, settings.history_retention_days, stop, HISTOR…`. |
| [62](../ai-service/rag_app/main.py#L62) | `logger.info('application_started env=%s answer_mode=%s', settings.app_env, setting…` | Ghi sự kiện vận hành bằng `logger.info('application_started env=%s answer_mode=%s', settings.app_env, settings.answer_mode)`. |
| [63](../ai-service/rag_app/main.py#L63) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [64](../ai-service/rag_app/main.py#L64) | `yield` | `yield` nhường quyền điều khiển cho FastAPI phục vụ yêu cầu. Khi ứng dụng ngừng, luồng quay lại khối `finally` để dọn tài nguyên. |
| [65](../ai-service/rag_app/main.py#L65) | `finally:` | Luôn chạy khối dọn dẹp khi rời `try`, cả khi hàm sắp trả kết quả hay có lỗi. |
| [66](../ai-service/rag_app/main.py#L66) | `stop.set()` | Bật tín hiệu hoặc đặt giá trị tùy đối tượng nhận bằng `stop.set()`. |
| [67](../ai-service/rag_app/main.py#L67) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [68](../ai-service/rag_app/main.py#L68) | `await maintenance` | Chờ kết quả `maintenance`. Trong lúc chờ I/O, vòng lặp async vẫn có thể phục vụ việc khác. |
| [69](../ai-service/rag_app/main.py#L69) | `finally:` | Luôn chạy khối dọn dẹp khi rời `try`, cả khi hàm sắp trả kết quả hay có lỗi. |
| [70](../ai-service/rag_app/main.py#L70) | `if provider and hasattr(provider, 'close'):` | Chạy nhánh thụt vào bên dưới khi `provider` có giá trị được Python coi là đúng và `hasattr(provider, 'close')` cho kết quả đúng hoặc tìm được dữ liệu. |
| [71](../ai-service/rag_app/main.py#L71) | `provider.close()` | Đóng tài nguyên đang dùng bằng `provider.close()`. |
| [72](../ai-service/rag_app/main.py#L72) | `service.meals.close()` | Đóng tài nguyên đang dùng bằng `service.meals.close()`. |
| [73](../ai-service/rag_app/main.py#L73) | `store.close()` | Đóng tài nguyên đang dùng bằng `store.close()`. |
| [74](../ai-service/rag_app/main.py#L74) | `logger.info('application_stopped')` | Ghi sự kiện vận hành bằng `logger.info('application_stopped')`. |
| [76–82](../ai-service/rag_app/main.py#L76) | `app = FastAPI( title="DATN — Chatbot giáo dục dinh dưỡng",` | Lưu vào `app` đối tượng `FastAPI(title='DATN — Chatbot giáo dục dinh dưỡng', version='0.1.0', lifespan=lifespan, docs_url=No…`. |
| [77](../ai-service/rag_app/main.py#L77) | `title="DATN — Chatbot giáo dục dinh dưỡng",` | ↳ Đưa tham số `title` vào cùng lời gọi. Giá trị là `'DATN — Chatbot giáo dục dinh dưỡng'`. |
| [78](../ai-service/rag_app/main.py#L78) | `version="0.1.0",` | ↳ Đưa tham số `version` vào cùng lời gọi. Giá trị là `'0.1.0'`. |
| [79](../ai-service/rag_app/main.py#L79) | `lifespan=lifespan,` | ↳ Đưa tham số `lifespan` vào cùng lời gọi. Giá trị là `lifespan`. |
| [80](../ai-service/rag_app/main.py#L80) | `docs_url=None,` | ↳ Đưa tham số `docs_url` vào cùng lời gọi. Giá trị là `None`, tức chưa có giá trị. |
| [81](../ai-service/rag_app/main.py#L81) | `redoc_url=None,` | ↳ Đưa tham số `redoc_url` vào cùng lời gọi. Giá trị là `None`, tức chưa có giá trị. |
| [83](../ai-service/rag_app/main.py#L83) | `app.state.store = store` | Lưu tham chiếu kho dữ liệu lên trạng thái của ứng dụng để các thành phần có thể truy cập lại đúng đối tượng đã tạo. |
| [84](../ai-service/rag_app/main.py#L84) | `app.state.service = service` | Gán `app.state.service` bằng `service`. |
| [86](../ai-service/rag_app/main.py#L86) | `@app.exception_handler(MealServiceError)` | Đăng ký hàm ngay dưới để chuyển lỗi `MealServiceError` thành phản hồi API. |

<a id="main-l87"></a>

### `create_app.meal_service_error` ở dòng 87

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [87](../ai-service/rag_app/main.py#L87) | `async def meal_service_error(request, error):` | Khai báo hàm `meal_service_error()` dạng bất đồng bộ. Đầu vào gồm `request` là yêu cầu đang xử lý, `error`. |
| [88–89](../ai-service/rag_app/main.py#L88) | `return JSONResponse(status_code=error.status_code,` | Kết thúc hàm và trả đối tượng `JSONResponse(status_code=error.status_code, content={'detail': {'code': error.code, 'message': erro…`. |
| [91](../ai-service/rag_app/main.py#L91) | `@app.exception_handler(HistoryStoreError)` | Đăng ký hàm ngay dưới để chuyển lỗi `HistoryStoreError` thành phản hồi API. |

<a id="main-l92"></a>

### `create_app.history_store_error` ở dòng 92

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [92](../ai-service/rag_app/main.py#L92) | `async def history_store_error(request, error):` | Khai báo hàm `history_store_error()` dạng bất đồng bộ. Đầu vào gồm `request` là yêu cầu đang xử lý, `error`. |
| [93](../ai-service/rag_app/main.py#L93) | `return JSONResponse(status_code=503, content={"detail": str(error)})` | Kết thúc hàm và trả đối tượng `JSONResponse(status_code=503, content={'detail': str(error)})`. |
| [95](../ai-service/rag_app/main.py#L95) | `@app.exception_handler(ChromaIndexError)` | Đăng ký hàm ngay dưới để chuyển lỗi `ChromaIndexError` thành phản hồi API. |

<a id="main-l96"></a>

### `create_app.chroma_index_error` ở dòng 96

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [96](../ai-service/rag_app/main.py#L96) | `async def chroma_index_error(request, error):` | Khai báo hàm `chroma_index_error()` dạng bất đồng bộ. Đầu vào gồm `request` là yêu cầu đang xử lý, `error`. |
| [97](../ai-service/rag_app/main.py#L97) | `return JSONResponse(status_code=503, content={"detail": str(error)})` | Kết thúc hàm và trả đối tượng `JSONResponse(status_code=503, content={'detail': str(error)})`. |
| [99](../ai-service/rag_app/main.py#L99) | `@app.middleware("http")` | Đăng ký hàm chạy bao quanh yêu cầu HTTP. Hàm được gọi trước và có thể sửa kết quả sau khi endpoint chạy. |

<a id="main-l100"></a>

### `create_app.security_headers` ở dòng 100

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [100](../ai-service/rag_app/main.py#L100) | `async def security_headers(request: Request, call_next):` | Middleware chạy bao quanh endpoint. Tại đây đặt mã request, kiểm `Origin` và gắn header bảo vệ cho phản hồi. Khai báo hàm `security_headers()` dạng bất đồng bộ. Đầu vào gồm `request` là yêu cầu đang xử lý, `call_next`. |
| [101](../ai-service/rag_app/main.py#L101) | `started = time.perf_counter()` | Lưu vào `started` kết quả lấy mốc đồng hồ chuyên đo khoảng thời gian qua `time.perf_counter()`. |
| [102](../ai-service/rag_app/main.py#L102) | `request.state.request_id = str(uuid4())` | Lưu vào `request.state.request_id` kết quả của lời gọi `str(uuid4())`. |
| [103](../ai-service/rag_app/main.py#L103) | `# Origin check helps prevent cross-site paid requests. Production also requires JW…` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [104](../ai-service/rag_app/main.py#L104) | `origin = request.headers.get("origin")` | Lưu vào `origin` giá trị của khóa `'origin'` trong `request.headers`, thiếu khóa thì nhận `None`. |
| [105–109](../ai-service/rag_app/main.py#L105) | `if ( request.method in {"POST", "PUT", "PATCH", "DELETE"}` | Kiểm riêng yêu cầu có khả năng ghi dữ liệu. Khi có header `Origin` và nó khác địa chỉ được yêu cầu, trả 403 trước khi endpoint chạy. |
| [110](../ai-service/rag_app/main.py#L110) | `logger.warning('origin_rejected request_id=%s', request.state.request_id)` | Ghi sự kiện vận hành bằng `logger.warning('origin_rejected request_id=%s', request.state.request_id)`. |
| [111](../ai-service/rag_app/main.py#L111) | `return JSONResponse({"detail": "Origin không được phép"}, status_code=403)` | Kết thúc hàm và trả đối tượng `JSONResponse({'detail': 'Origin không được phép'}, status_code=403)`. |
| [112](../ai-service/rag_app/main.py#L112) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [113](../ai-service/rag_app/main.py#L113) | `response = await call_next(request)` | Gọi phần còn lại của chuỗi xử lý và chờ phản hồi. Mọi thay đổi header ở dưới được áp sau khi FastAPI có kết quả. |
| [114](../ai-service/rag_app/main.py#L114) | `except Exception as error:` | Đón lỗi `Exception` và gán lỗi vào `error`, rồi chạy phần xử lý bên dưới. |
| [115](../ai-service/rag_app/main.py#L115) | `logger.error('request_failed request_id=%s error_type=%s', request.state.request_i…` | Ghi sự kiện vận hành bằng `logger.error('request_failed request_id=%s error_type=%s', request.state.request_id, type(error).…`. |
| [116](../ai-service/rag_app/main.py#L116) | `raise` | Dừng đường chạy bình thường và phát lại lỗi đang xử lý. |
| [117](../ai-service/rag_app/main.py#L117) | `response.headers["X-Content-Type-Options"] = "nosniff"` | Lưu vào `response.headers['X-Content-Type-Options']` `'nosniff'`. |
| [118](../ai-service/rag_app/main.py#L118) | `response.headers["Referrer-Policy"] = "no-referrer"` | Lưu vào `response.headers['Referrer-Policy']` `'no-referrer'`. |
| [119–121](../ai-service/rag_app/main.py#L119) | `response.headers["Content-Security-Policy"] = ( "default-src 'self'; script-src 's…` | Lưu vào `response.headers['Content-Security-Policy']` chuỗi bắt đầu bằng `"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'se…`. |
| [122](../ai-service/rag_app/main.py#L122) | `if request.url.path.startswith("/api/"):` | Với đường dẫn API, đặt `Cache-Control: no-store` để chặn lưu phản hồi trong cache HTTP. |
| [123](../ai-service/rag_app/main.py#L123) | `response.headers["Cache-Control"] = "no-store"` | Lưu vào `response.headers['Cache-Control']` `'no-store'`. |
| [124](../ai-service/rag_app/main.py#L124) | `response.headers["X-Request-ID"] = request.state.request_id` | Gán `response.headers['X-Request-ID']` bằng `request.state.request_id`. |
| [125](../ai-service/rag_app/main.py#L125) | `route = request.scope.get('route')` | Lưu vào `route` giá trị của khóa `'route'` trong `request.scope`, thiếu khóa thì nhận `None`. |
| [126–128](../ai-service/rag_app/main.py#L126) | `logger.info('request_completed request_id=%s method=%s route=%s status=%d duration…` | Ghi sự kiện vận hành bằng `logger.info('request_completed request_id=%s method=%s route=%s status=%d duration_ms=%d', reques…`. |
| [129](../ai-service/rag_app/main.py#L129) | `return response` | Kết thúc hàm và trả `response` (gói phản hồi). |

<a id="main-l131"></a>

### `create_app.current_owner` ở dòng 131

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [131](../ai-service/rag_app/main.py#L131) | `def current_owner(request: Request, response: Response):` | Lấy chủ hội thoại bằng `security.identity()`. `Depends(current_owner)` chạy hàm này trước khi endpoint cần xác thực thực thi. Khai báo hàm `current_owner()`. Đầu vào gồm `request` là yêu cầu đang xử lý, `response` là gói phản hồi. |
| [132](../ai-service/rag_app/main.py#L132) | `owner = identity(request, response, settings)` | Lưu vào `owner` kết quả của lời gọi `identity(request, response, settings)`. |
| [133](../ai-service/rag_app/main.py#L133) | `return owner` | Kết thúc hàm và trả `owner` (chủ tài khoản đã xác minh). |

<a id="main-l135"></a>

### `create_app.meal_authorization` ở dòng 135

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [135](../ai-service/rag_app/main.py#L135) | `def meal_authorization(request):` | Dùng `Authorization` đã được lớp nhận dạng đặt trên request nếu có. Nếu không có thuộc tính đó, đọc header gốc để chuyển sang dịch vụ thực đơn. Khai báo hàm `meal_authorization()`. Đầu vào gồm `request` là yêu cầu đang xử lý. |
| [136](../ai-service/rag_app/main.py#L136) | `return getattr(request.state, 'gateway_authorization', request.headers.get('author…` | Kết thúc hàm và trả kết quả đọc thuộc tính theo tên và có thể trả giá trị mặc định qua `getattr(request.state, 'gateway_authorization', request.headers.get('authorization'))`. |

<a id="main-l138"></a>

### `create_app.preview_html` ở dòng 138

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [138](../ai-service/rag_app/main.py#L138) | `def preview_html(html):` | Khai báo hàm `preview_html()`. Đầu vào gồm `html`. |
| [139](../ai-service/rag_app/main.py#L139) | `prefix = settings.public_api_prefix` | Gán `prefix` bằng `settings.public_api_prefix`. |
| [140](../ai-service/rag_app/main.py#L140) | `if not prefix:` | Chạy nhánh thụt vào bên dưới khi `prefix` rỗng hoặc sai theo cách Python đánh giá. |
| [141](../ai-service/rag_app/main.py#L141) | `return html` | Kết thúc hàm và trả `html`. |
| [142](../ai-service/rag_app/main.py#L142) | `return html.replace('href="/api/', f'href="{prefix}/').replace('href="/static/', f…` | Kết thúc hàm và trả kết quả tạo bản thay giá trị hoặc thành phần chỉ định, giữ bản gốc qua `html.replace('href="/api/', f'href="{prefix}/').replace('href="/static/', f'href="{prefix}/static/')`. |
| [144](../ai-service/rag_app/main.py#L144) | `@app.get("/health")` | Đăng ký endpoint `GET` tại `'/health'`. FastAPI gọi hàm đặt ngay dưới khi nhận đúng phương thức và đường dẫn. |

<a id="main-l145"></a>

### `create_app.health` ở dòng 145

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [145](../ai-service/rag_app/main.py#L145) | `def health():` | Khai báo hàm `health()`. |
| [146](../ai-service/rag_app/main.py#L146) | `return {"status": "ok", "service": "nutrition-rag", "version": "0.1.0"}` | Kết thúc hàm và trả từ điển có `'status'` lấy từ `'ok'`, `'service'` lấy từ `'nutrition-rag'`, `'version'` lấy từ `'0.1.0'`. |
| [148](../ai-service/rag_app/main.py#L148) | `@app.get("/api/status")` | Route trạng thái đọc index và trả thông tin sẵn sàng. `/health` ở phía trên báo tiến trình đang phản hồi. |

<a id="main-l149"></a>

### `create_app.status` ở dòng 149

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [149](../ai-service/rag_app/main.py#L149) | `def status():` | Khai báo hàm `status()`. |
| [150](../ai-service/rag_app/main.py#L150) | `chunks, _, metadata = store.load_index(include_vectors=False)` | Lưu vào `(chunks, _, metadata)` kết quả đọc đoạn nguồn và thông tin chỉ mục hiện hành qua `store.load_index(include_vectors=False)`. |
| [151–174](../ai-service/rag_app/main.py#L151) | `return { "index_ready": bool(chunks),` | Kết thúc hàm và trả từ điển gồm 22 mục. Các mục dài có chú giải ngay dưới. |
| [152](../ai-service/rag_app/main.py#L152) | `"index_ready": bool(chunks),` | ↳ Trường `'index_ready'` nhận kết quả đổi giá trị thành đúng hoặc sai qua `bool(chunks)`. |
| [153](../ai-service/rag_app/main.py#L153) | `"index_mode": metadata.get("mode", "missing"),` | ↳ Trường `'index_mode'` nhận giá trị của khóa `'mode'` trong `metadata`, dùng `'missing'` nếu thiếu khóa. |
| [154](../ai-service/rag_app/main.py#L154) | `"vector_backend": settings.vector_backend,` | ↳ Trường `'vector_backend'` nhận `settings.vector_backend`. |
| [155](../ai-service/rag_app/main.py#L155) | `"history_backend": "postgresql",` | ↳ Trường `'history_backend'` nhận `'postgresql'`. |
| [156](../ai-service/rag_app/main.py#L156) | `"chunk_count": len(chunks),` | ↳ Trường `'chunk_count'` nhận kết quả đếm số phần tử hoặc số ký tự qua `len(chunks)`. |
| [157](../ai-service/rag_app/main.py#L157) | `"answer_mode": settings.answer_mode,` | ↳ Trường `'answer_mode'` nhận `settings.answer_mode`. |
| [158](../ai-service/rag_app/main.py#L158) | `"provider_configured": settings.has_key,` | ↳ Trường `'provider_configured'` nhận `settings.has_key`. |
| [159](../ai-service/rag_app/main.py#L159) | `"openai_configured": bool(settings.openai_api_key.get_secret_value()),` | ↳ Trường `'openai_configured'` nhận kết quả đổi giá trị thành đúng hoặc sai qua `bool(settings.openai_api_key.get_secret_value())`. |
| [160](../ai-service/rag_app/main.py#L160) | `"gemini_configured": bool(settings.gemini_api_key.get_secret_value()),` | ↳ Trường `'gemini_configured'` nhận kết quả đổi giá trị thành đúng hoặc sai qua `bool(settings.gemini_api_key.get_secret_value())`. |
| [161](../ai-service/rag_app/main.py#L161) | `"model": settings.active_model,` | ↳ Trường `'model'` nhận `settings.active_model`. |
| [162](../ai-service/rag_app/main.py#L162) | `"embedding_model": settings.active_embedding_model,` | ↳ Trường `'embedding_model'` nhận `settings.active_embedding_model`. |
| [163](../ai-service/rag_app/main.py#L163) | `"always_real_api": False,` | ↳ Trường `'always_real_api'` nhận `False`. |
| [164](../ai-service/rag_app/main.py#L164) | `"knowledge_uses_real_api": True,` | ↳ Trường `'knowledge_uses_real_api'` nhận `True`. |
| [165](../ai-service/rag_app/main.py#L165) | `"adaptive_response_routing": True,` | ↳ Trường `'adaptive_response_routing'` nhận `True`. |
| [166](../ai-service/rag_app/main.py#L166) | `"safety_requires_provider": False,` | ↳ Trường `'safety_requires_provider'` nhận `False`. |
| [167](../ai-service/rag_app/main.py#L167) | `"app_env": settings.app_env,` | ↳ Trường `'app_env'` nhận `settings.app_env`. |
| [168](../ai-service/rag_app/main.py#L168) | `"food_service_connected": service.foods.status()['ready'],` | ↳ Trường `'food_service_connected'` nhận phần tử có khóa hoặc chỉ số `'ready'` trong `service.foods.status()`. |
| [169](../ai-service/rag_app/main.py#L169) | `"food_catalog": service.foods.status(),` | ↳ Trường `'food_catalog'` nhận kết quả của lời gọi `service.foods.status()`. |
| [170](../ai-service/rag_app/main.py#L170) | `'supplement_catalog':service.supplements.status(),` | ↳ Trường `'supplement_catalog'` nhận kết quả của lời gọi `service.supplements.status()`. |
| [171](../ai-service/rag_app/main.py#L171) | `"menu_service_connected": service.meals.status()['connected'],` | ↳ Trường `'menu_service_connected'` nhận phần tử có khóa hoặc chỉ số `'connected'` trong `service.meals.status()`. |
| [172](../ai-service/rag_app/main.py#L172) | `"meal_service": service.meals.status(),` | ↳ Trường `'meal_service'` nhận kết quả của lời gọi `service.meals.status()`. |
| [173](../ai-service/rag_app/main.py#L173) | `"history_retention_days": settings.history_retention_days,` | ↳ Trường `'history_retention_days'` nhận `settings.history_retention_days`. |

<a id="main-l176"></a>

### `create_app.check_chat_rate` ở dòng 176

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [176](../ai-service/rag_app/main.py#L176) | `def check_chat_rate(owner, request):` | Mỗi lượt kiểm hai khóa, tài khoản và IP. Việc đổi cookie khách vẫn chịu giới hạn theo IP. Khai báo hàm `check_chat_rate()`. Đầu vào gồm `owner` là chủ tài khoản đã xác minh, `request` là yêu cầu đang xử lý. |
| [177](../ai-service/rag_app/main.py#L177) | `limiter.check(owner)` | Gọi `limiter.check(owner)`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [178](../ai-service/rag_app/main.py#L178) | `# Anonymous cookies can be reset: additionally limit by network address.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [179](../ai-service/rag_app/main.py#L179) | `limiter.check("ip:" + (request.client.host if request.client else "unknown"))` | Gọi `limiter.check('ip:' + (request.client.host if request.client else 'unknown'))`. Đoạn này không gán lại giá trị trả về của lời gọi. |

<a id="main-l181"></a>

### `create_app.answer_chat` ở dòng 181

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [181](../ai-service/rag_app/main.py#L181) | `def answer_chat(body, request, owner):` | Gom cách gọi `service.chat()` và chuyển nhóm lỗi sang phản hồi HTTP. Cả hai API chat dùng đường này. Khai báo hàm `answer_chat()`. Đầu vào gồm `body` là dữ liệu đầu vào đã được kiểm, `request` là yêu cầu đang xử lý, `owner` là chủ tài khoản đã xác minh. |
| [182](../ai-service/rag_app/main.py#L182) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [183](../ai-service/rag_app/main.py#L183) | `return service.chat(body, owner, meal_authorization(request))` | Kết thúc hàm và trả kết quả của lời gọi `service.chat(body, owner, meal_authorization(request))`. |
| [184](../ai-service/rag_app/main.py#L184) | `except PermissionError as error:` | `PermissionError` được đổi thành 404 để phiên thiếu và phiên của người khác cho cùng một kết quả bên ngoài. |
| [185](../ai-service/rag_app/main.py#L185) | `raise HTTPException(404, "Không tìm thấy cuộc trò chuyện") from error` | Dừng đường chạy bình thường và phát lỗi `HTTPException(404, 'Không tìm thấy cuộc trò chuyện')`, giữ lỗi gốc `error` làm nguyên nhân. |
| [186](../ai-service/rag_app/main.py#L186) | `except ProviderFailure as error:` | Đón lỗi `ProviderFailure` và gán lỗi vào `error`, rồi chạy phần xử lý bên dưới. |
| [187](../ai-service/rag_app/main.py#L187) | `logger.warning('provider_failed request_id=%s error_type=%s', request.state.reques…` | Ghi sự kiện vận hành bằng `logger.warning('provider_failed request_id=%s error_type=%s', request.state.request_id, type(erro…`. |
| [188](../ai-service/rag_app/main.py#L188) | `raise HTTPException(503, str(error)) from error` | Dừng đường chạy bình thường và phát lỗi `HTTPException(503, str(error))`, giữ lỗi gốc `error` làm nguyên nhân. |
| [189](../ai-service/rag_app/main.py#L189) | `except ValueError as error:` | Đón lỗi `ValueError` và gán lỗi vào `error`, rồi chạy phần xử lý bên dưới. |
| [190](../ai-service/rag_app/main.py#L190) | `raise HTTPException(400, str(error)) from error` | Dừng đường chạy bình thường và phát lỗi `HTTPException(400, str(error))`, giữ lỗi gốc `error` làm nguyên nhân. |
| [192](../ai-service/rag_app/main.py#L192) | `@app.post("/api/chat", response_model=ChatResponse)` | Đăng ký API trả gói JSON hoàn chỉnh. Sau khi kiểm quyền và tần suất, hàm `chat()` trả kết quả của `answer_chat()`. |

<a id="main-l193"></a>

### `create_app.chat` ở dòng 193

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [193](../ai-service/rag_app/main.py#L193) | `def chat(body: ChatRequest, request: Request, owner: str = Depends(current_owner)):` | Khai báo hàm `chat()`. Đầu vào gồm `body` là dữ liệu đầu vào đã được kiểm, `request` là yêu cầu đang xử lý, `owner` là chủ tài khoản đã xác minh. |
| [194](../ai-service/rag_app/main.py#L194) | `check_chat_rate(owner, request)` | Gọi `check_chat_rate(owner, request)`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [195](../ai-service/rag_app/main.py#L195) | `return answer_chat(body, request, owner)` | Kết thúc hàm và trả kết quả của lời gọi `answer_chat(body, request, owner)`. |
| [197](../ai-service/rag_app/main.py#L197) | `@app.post("/api/chat/stream")` | Đăng ký API stream. Sau lúc kết nối mở, phần thân trả nhiều đối tượng NDJSON thay vì đợi một JSON duy nhất. |

<a id="main-l198"></a>

### `create_app.chat_stream` ở dòng 198

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [198–199](../ai-service/rag_app/main.py#L198) | `async def chat_stream(body: ChatRequest, request: Request, response: Response,` | Khai báo hàm `chat_stream()` dạng bất đồng bộ. Đầu vào gồm `body` là dữ liệu đầu vào đã được kiểm, `request` là yêu cầu đang xử lý, `response` là gói phản hồi, `owner` là chủ tài khoản đã xác minh. |
| [200](../ai-service/rag_app/main.py#L200) | `check_chat_rate(owner, request)` | Gọi `check_chat_rate(owner, request)`. Đoạn này không gán lại giá trị trả về của lời gọi. |

<a id="main-l201"></a>

#### Từ request HTTP đến worker phát stream · dòng 201

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [201](../ai-service/rag_app/main.py#L201) | `loop = asyncio.get_running_loop()` | Lấy vòng lặp async đang phục vụ request. Hàng đợi và cờ dừng ở các dòng sau làm kênh liên lạc giữa worker với vòng lặp này. |
| [202](../ai-service/rag_app/main.py#L202) | `events = asyncio.Queue()` | Lưu vào `events` đối tượng `asyncio.Queue()`. |
| [203](../ai-service/rag_app/main.py#L203) | `stopped = Event()` | Lưu vào `stopped` đối tượng `Event()`. |

<a id="main-l205"></a>

### `create_app.chat_stream.emit` ở dòng 205

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [205](../ai-service/rag_app/main.py#L205) | `def emit(event):` | Worker phát sự kiện qua `call_soon_threadsafe()` để đặt dữ liệu vào hàng đợi trên đúng luồng async. Khai báo hàm `emit()`. Đầu vào gồm `event`. |
| [206](../ai-service/rag_app/main.py#L206) | `if not stopped.is_set():` | Chạy nhánh thụt vào bên dưới khi `stopped.is_set()` rỗng hoặc sai theo cách Python đánh giá. |
| [207](../ai-service/rag_app/main.py#L207) | `loop.call_soon_threadsafe(events.put_nowait, event)` | Lên lịch gọi trên vòng lặp async từ một luồng khác bằng `loop.call_soon_threadsafe(events.put_nowait, event)`. |

<a id="main-l209"></a>

### `create_app.chat_stream.run` ở dòng 209

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [209](../ai-service/rag_app/main.py#L209) | `def run():` | Phần xử lý đồng bộ chạy trong worker. `active_reply.set(...)` gắn bộ phát chữ riêng cho lượt này để các tầng bên dưới có thể tìm thấy nó. Khai báo hàm `run()`. |
| [210](../ai-service/rag_app/main.py#L210) | `token = active_reply.set(ReplyStream(emit, stopped))` | Lưu vào `token` kết quả bật tín hiệu hoặc đặt giá trị tùy đối tượng nhận qua `active_reply.set(ReplyStream(emit, stopped))`. |
| [211](../ai-service/rag_app/main.py#L211) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [212](../ai-service/rag_app/main.py#L212) | `answer = answer_chat(body, request, owner)` | Lưu vào `answer` kết quả của lời gọi `answer_chat(body, request, owner)`. |
| [213](../ai-service/rag_app/main.py#L213) | `emit({"type": "result", "response": answer.model_dump(mode="json")})` | Phát `result` chứa toàn bộ `ChatResponse`, gồm ID, câu trả lời chính thức, cảnh báo, nguồn và dữ liệu thực đơn khi có. |
| [214](../ai-service/rag_app/main.py#L214) | `except StreamClosed:` | Đón lỗi `StreamClosed`, rồi chạy phần xử lý bên dưới. |
| [215](../ai-service/rag_app/main.py#L215) | `pass` | Để nguyên khối trống một cách hợp lệ trong Python. |
| [216](../ai-service/rag_app/main.py#L216) | `except HTTPException as error:` | Đón lỗi `HTTPException` và gán lỗi vào `error`, rồi chạy phần xử lý bên dưới. |
| [217](../ai-service/rag_app/main.py#L217) | `emit({"type": "error", "status": error.status_code, "detail": error.detail})` | Gọi `emit({'type': 'error', 'status': error.status_code, 'detail': error.detail})`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [218](../ai-service/rag_app/main.py#L218) | `except (HistoryStoreError, ChromaIndexError) as error:` | Đón lỗi `(HistoryStoreError, ChromaIndexError)` và gán lỗi vào `error`, rồi chạy phần xử lý bên dưới. |
| [219](../ai-service/rag_app/main.py#L219) | `emit({"type": "error", "status": 503, "detail": str(error)})` | Gọi `emit({'type': 'error', 'status': 503, 'detail': str(error)})`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [220](../ai-service/rag_app/main.py#L220) | `except MealServiceError as error:` | Đón lỗi `MealServiceError` và gán lỗi vào `error`, rồi chạy phần xử lý bên dưới. |
| [221](../ai-service/rag_app/main.py#L221) | `emit({"type": "error", "status": error.status_code, "detail": error.message})` | Gọi `emit({'type': 'error', 'status': error.status_code, 'detail': error.message})`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [222](../ai-service/rag_app/main.py#L222) | `except Exception as error:` | Đón lỗi `Exception` và gán lỗi vào `error`, rồi chạy phần xử lý bên dưới. |
| [223](../ai-service/rag_app/main.py#L223) | `logger.error('stream_failed request_id=%s error_type=%s', request.state.request_id…` | Ghi sự kiện vận hành bằng `logger.error('stream_failed request_id=%s error_type=%s', request.state.request_id, type(error)._…`. |
| [224](../ai-service/rag_app/main.py#L224) | `emit({"type": "error", "status": 500, "detail": "Chưa hoàn thành câu trả lời. Vui…` | Gọi `emit({'type': 'error', 'status': 500, 'detail': 'Chưa hoàn thành câu trả lời. Vui lòng thử lại.'})`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [225](../ai-service/rag_app/main.py#L225) | `finally:` | Luôn chạy khối dọn dẹp khi rời `try`, cả khi hàm sắp trả kết quả hay có lỗi. |
| [226](../ai-service/rag_app/main.py#L226) | `active_reply.reset(token)` | Khôi phục biến ngữ cảnh của worker. `emit(None)` bên dưới là tín hiệu nội bộ để bộ gửi dừng vòng lặp. |
| [227](../ai-service/rag_app/main.py#L227) | `emit(None)` | Gọi `emit(None)`. Đoạn này không gán lại giá trị trả về của lời gọi. |

<a id="main-l229"></a>

### `create_app.chat_stream.chunks` ở dòng 229

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [229](../ai-service/rag_app/main.py#L229) | `async def chunks():` | Bộ sinh dữ liệu phía FastAPI bắt đầu worker, gửi `start` và chuyển các sự kiện thành từng dòng JSON. Khai báo hàm `chunks()` dạng bất đồng bộ. |
| [230](../ai-service/rag_app/main.py#L230) | `worker = asyncio.create_task(run_in_threadpool(run))` | Lưu vào `worker` kết quả của lời gọi `asyncio.create_task(run_in_threadpool(run))`. |
| [231](../ai-service/rag_app/main.py#L231) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |

<a id="main-l232"></a>

#### Từng loại sự kiện gửi cho phía gọi · dòng 232

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [232](../ai-service/rag_app/main.py#L232) | `yield '{"type":"start"}\n'` | Phát `'{"type":"start"}\n'` cho nơi đang đọc, rồi có thể tiếp tục xử lý ở lượt lấy tiếp theo. |
| [233](../ai-service/rag_app/main.py#L233) | `while True:` | Lặp khối bên dưới trong khi `True` có giá trị được Python coi là đúng. |
| [234](../ai-service/rag_app/main.py#L234) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [235](../ai-service/rag_app/main.py#L235) | `event = await asyncio.wait_for(events.get(), timeout=10)` | Chờ tối đa 10 giây cho mỗi lượt lấy từ hàng đợi. Nếu chưa có chữ hay kết quả, gửi `heartbeat` để kết nối tiếp tục có tín hiệu. |
| [236](../ai-service/rag_app/main.py#L236) | `except TimeoutError:` | Đón lỗi `TimeoutError`, rồi chạy phần xử lý bên dưới. |
| [237](../ai-service/rag_app/main.py#L237) | `yield '{"type":"heartbeat"}\n'` | Phát `'{"type":"heartbeat"}\n'` cho nơi đang đọc, rồi có thể tiếp tục xử lý ở lượt lấy tiếp theo. |
| [238](../ai-service/rag_app/main.py#L238) | `continue` | Bỏ phần còn lại của lượt lặp hiện tại và sang phần tử tiếp theo. |
| [239](../ai-service/rag_app/main.py#L239) | `if event is None:` | Chạy nhánh thụt vào bên dưới khi `event` chính là `None`. |
| [240](../ai-service/rag_app/main.py#L240) | `await worker` | Chờ kết quả `worker`. Trong lúc chờ I/O, vòng lặp async vẫn có thể phục vụ việc khác. |
| [241](../ai-service/rag_app/main.py#L241) | `break` | Thoát vòng lặp đang chứa lệnh này. |
| [242](../ai-service/rag_app/main.py#L242) | `yield json.dumps(event, ensure_ascii=False, separators=(",", ":")) + "\n"` | Phát `json.dumps(event, ensure_ascii=False, separators=(',', ':'))` nối với `'\n'` cho nơi đang đọc, rồi có thể tiếp tục xử lý ở lượt lấy tiếp theo. |
| [243](../ai-service/rag_app/main.py#L243) | `finally:` | Luôn chạy khối dọn dẹp khi rời `try`, cả khi hàm sắp trả kết quả hay có lỗi. |
| [244](../ai-service/rag_app/main.py#L244) | `stopped.set()` | Đánh dấu kết nối đã dừng, kể cả khi người dùng đóng hoặc hủy stream. Các điểm gọi `ReplyStream.check()` có thể nhận biết tín hiệu này. |
| [246–247](../ai-service/rag_app/main.py#L246) | `stream = StreamingResponse(chunks(), media_type="application/x-ndjson",` | Đặt kiểu nội dung `application/x-ndjson` và gửi header đề nghị proxy đừng gom toàn bộ phản hồi vào bộ đệm trước khi phát. |
| [248](../ai-service/rag_app/main.py#L248) | `for cookie in response.headers.getlist('set-cookie'):` | Lần lượt lấy `cookie` từ `response.headers.getlist('set-cookie')` và chạy cùng khối lệnh cho mỗi lượt. |
| [249](../ai-service/rag_app/main.py#L249) | `stream.headers.append('set-cookie', cookie)` | Thêm một phần tử vào cuối danh sách bằng `stream.headers.append('set-cookie', cookie)`. |
| [250](../ai-service/rag_app/main.py#L250) | `return stream` | Kết thúc hàm và trả `stream`. |
| [252](../ai-service/rag_app/main.py#L252) | `@app.get('/api/meal-context', response_model=MealSnapshot)` | Endpoint cho phía gọi đọc dữ liệu thực đơn theo mã tùy chọn. Nó chuyển xác thực sang lớp gateway thực đơn. |

<a id="main-l253"></a>

### `create_app.meal_context` ở dòng 253

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [253–254](../ai-service/rag_app/main.py#L253) | `def meal_context(request: Request, plan_id: Identifier \| None = None,` | Khai báo hàm `meal_context()`. Đầu vào gồm `request` là yêu cầu đang xử lý, `plan_id`, `owner` là chủ tài khoản đã xác minh. |
| [255](../ai-service/rag_app/main.py#L255) | `limiter.check('meal-context:' + owner)` | Gọi `limiter.check('meal-context:' + owner)`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [256](../ai-service/rag_app/main.py#L256) | `return service.meals.snapshot(owner, meal_authorization(request), plan_id)` | Kết thúc hàm và trả kết quả đọc dữ liệu hồ sơ và thực đơn qua `service.meals.snapshot(owner, meal_authorization(request), plan_id)`. |

<a id="main-l258"></a>

### `create_app.require_demo` ở dòng 258

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [258](../ai-service/rag_app/main.py#L258) | `def require_demo():` | Kiểm chỉ cho tạo/chỉnh dữ liệu mẫu qua API demo khi gateway ở chế độ `mock`. Khai báo hàm `require_demo()`. |
| [259](../ai-service/rag_app/main.py#L259) | `if settings.app_env != "development" or service.meals.mode != "mock":` | Chạy nhánh thụt vào bên dưới khi `settings.app_env` khác `'development'` hoặc `service.meals.mode` khác `'mock'`. |
| [260](../ai-service/rag_app/main.py#L260) | `raise HTTPException(404, "Không có chức năng giả lập")` | Dừng đường chạy bình thường và phát lỗi `HTTPException(404, 'Không có chức năng giả lập')`. |
| [262](../ai-service/rag_app/main.py#L262) | `@app.put('/api/demo/profile', response_model=MealSnapshot, dependencies=[Depends(r…` | Đăng ký endpoint `PUT` tại `'/api/demo/profile'`. FastAPI gọi hàm đặt ngay dưới khi nhận đúng phương thức và đường dẫn. |

<a id="main-l263"></a>

### `create_app.demo_profile` ở dòng 263

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [263](../ai-service/rag_app/main.py#L263) | `def demo_profile(body: DemoProfileUpdate, owner: str = Depends(current_owner)):` | Khai báo hàm `demo_profile()`. Đầu vào gồm `body` là dữ liệu đầu vào đã được kiểm, `owner` là chủ tài khoản đã xác minh. |
| [264](../ai-service/rag_app/main.py#L264) | `require_demo()` | Gọi `require_demo()`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [265](../ai-service/rag_app/main.py#L265) | `limiter.check(owner)` | Gọi `limiter.check(owner)`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [266](../ai-service/rag_app/main.py#L266) | `result = service.meals.update_profile(owner, body)` | Lưu vào `result` kết quả của lời gọi `service.meals.update_profile(owner, body)`. |
| [267](../ai-service/rag_app/main.py#L267) | `service.profile_changed(owner)` | Gọi `service.profile_changed(owner)`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [268](../ai-service/rag_app/main.py#L268) | `return result` | Kết thúc hàm và trả `result`. |
| [270](../ai-service/rag_app/main.py#L270) | `@app.post('/api/demo/plan-refresh', response_model=MealSnapshot, dependencies=[Dep…` | Đăng ký endpoint `POST` tại `'/api/demo/plan-refresh'`. FastAPI gọi hàm đặt ngay dưới khi nhận đúng phương thức và đường dẫn. |

<a id="main-l271"></a>

### `create_app.demo_plan_refresh` ở dòng 271

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [271](../ai-service/rag_app/main.py#L271) | `def demo_plan_refresh(owner: str = Depends(current_owner)):` | Khai báo hàm `demo_plan_refresh()`. Đầu vào gồm `owner` là chủ tài khoản đã xác minh. |
| [272](../ai-service/rag_app/main.py#L272) | `require_demo()` | Gọi `require_demo()`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [273](../ai-service/rag_app/main.py#L273) | `limiter.check(owner)` | Gọi `limiter.check(owner)`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [274](../ai-service/rag_app/main.py#L274) | `return service.meals.refresh_demo_plan(owner)` | Kết thúc hàm và trả kết quả của lời gọi `service.meals.refresh_demo_plan(owner)`. |
| [276](../ai-service/rag_app/main.py#L276) | `@app.post('/api/meal-plans/apply-swap', response_model=MealSnapshot)` | Đăng ký endpoint `POST` tại `'/api/meal-plans/apply-swap'`. FastAPI gọi hàm đặt ngay dưới khi nhận đúng phương thức và đường dẫn. |

<a id="main-l277"></a>

### `create_app.apply_swap` ở dòng 277

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [277](../ai-service/rag_app/main.py#L277) | `def apply_swap(body: ApplySwap, request: Request, owner: str = Depends(current_own…` | Khai báo hàm `apply_swap()`. Đầu vào gồm `body` là dữ liệu đầu vào đã được kiểm, `request` là yêu cầu đang xử lý, `owner` là chủ tài khoản đã xác minh. |
| [278](../ai-service/rag_app/main.py#L278) | `limiter.check(owner)` | Gọi `limiter.check(owner)`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [279](../ai-service/rag_app/main.py#L279) | `limiter.check('ip:' + (request.client.host if request.client else 'unknown'))` | Gọi `limiter.check('ip:' + (request.client.host if request.client else 'unknown'))`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [280](../ai-service/rag_app/main.py#L280) | `return service.apply_meal_swap(owner, body, meal_authorization(request))` | Kết thúc hàm và trả kết quả kiểm trạng thái đề xuất rồi yêu cầu thực hiện đổi món qua `service.apply_meal_swap(owner, body, meal_authorization(request))`. |
| [282](../ai-service/rag_app/main.py#L282) | `@app.get("/api/documents")` | Liệt kê tài liệu cấu hình cùng số đoạn đang có, để biết nguồn nào hiện có trong index. |

<a id="main-l283"></a>

### `create_app.documents` ở dòng 283

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [283](../ai-service/rag_app/main.py#L283) | `def documents():` | Khai báo hàm `documents()`. |
| [284](../ai-service/rag_app/main.py#L284) | `manifest = load_manifest(settings.source_manifest)` | Lưu vào `manifest` kết quả của lời gọi `load_manifest(settings.source_manifest)`. |
| [285–298](../ai-service/rag_app/main.py#L285) | `return [ {` | Kết thúc hàm và trả danh sách tạo từ giá trị `{'id': s['id'], 'title': s['title'], 'year': s['year'], 'enabled': s[…` khi duyệt `s` trong `manifest['sources']`. |
| [287](../ai-service/rag_app/main.py#L287) | `"id": s["id"],` | ↳ Trường `'id'` nhận phần tử có khóa hoặc chỉ số `'id'` trong `s`. |
| [288](../ai-service/rag_app/main.py#L288) | `"title": s["title"],` | ↳ Trường `'title'` nhận phần tử có khóa hoặc chỉ số `'title'` trong `s`. |
| [289](../ai-service/rag_app/main.py#L289) | `"year": s["year"],` | ↳ Trường `'year'` nhận phần tử có khóa hoặc chỉ số `'year'` trong `s`. |
| [290](../ai-service/rag_app/main.py#L290) | `"enabled": s["enabled"],` | ↳ Trường `'enabled'` nhận phần tử có khóa hoặc chỉ số `'enabled'` trong `s`. |
| [291](../ai-service/rag_app/main.py#L291) | `"role": s["role"],` | ↳ Trường `'role'` nhận phần tử có khóa hoặc chỉ số `'role'` trong `s`. |
| [292](../ai-service/rag_app/main.py#L292) | `"reason": s.get("reason", ""),` | ↳ Trường `'reason'` nhận giá trị của khóa `'reason'` trong `s`, dùng `''` nếu thiếu khóa. |
| [293](../ai-service/rag_app/main.py#L293) | `"warnings": s.get("warnings", []),` | ↳ Trường `'warnings'` nhận giá trị của khóa `'warnings'` trong `s`, dùng `[]` nếu thiếu khóa. |
| [294](../ai-service/rag_app/main.py#L294) | `"segments": s.get("segments", []),` | ↳ Trường `'segments'` nhận giá trị của khóa `'segments'` trong `s`, dùng `[]` nếu thiếu khóa. |
| [295](../ai-service/rag_app/main.py#L295) | `"format": s.get("format", "pdf"),` | ↳ Trường `'format'` nhận giá trị của khóa `'format'` trong `s`, dùng `'pdf'` nếu thiếu khóa. |
| [300](../ai-service/rag_app/main.py#L300) | `@app.get("/api/documents/{source_id}/pdf")` | Endpoint PDF dùng mã nguồn đã đăng ký để xác định file. Nó không mở tùy ý theo đường dẫn người dùng nhập. |

<a id="main-l301"></a>

### `create_app.document_pdf` ở dòng 301

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [301](../ai-service/rag_app/main.py#L301) | `def document_pdf(source_id: str, owner: str = Depends(current_owner)):` | Khai báo hàm `document_pdf()`. Đầu vào gồm `source_id`, `owner` là chủ tài khoản đã xác minh. |
| [302–309](../ai-service/rag_app/main.py#L302) | `source = next( (` | Lưu vào `source` kết quả của lời gọi `next((s for s in load_manifest(settings.source_manifest)['sources'] if s['id'] == source_id and s.g…`. |
| [310](../ai-service/rag_app/main.py#L310) | `if source is None:` | Chạy nhánh thụt vào bên dưới khi `source` chính là `None`. |
| [311](../ai-service/rag_app/main.py#L311) | `raise HTTPException(404, "Nguồn không được duyệt hoặc không tồn tại")` | Dừng đường chạy bình thường và phát lỗi `HTTPException(404, 'Nguồn không được duyệt hoặc không tồn tại')`. |
| [312](../ai-service/rag_app/main.py#L312) | `if source.get("format", "pdf") != "pdf":` | Chạy nhánh thụt vào bên dưới khi `source.get('format', 'pdf')` khác `'pdf'`. |
| [313](../ai-service/rag_app/main.py#L313) | `raise HTTPException(404, "Nguồn này là DOCX; dùng bản xem trích đoạn")` | Dừng đường chạy bình thường và phát lỗi `HTTPException(404, 'Nguồn này là DOCX; dùng bản xem trích đoạn')`. |
| [314](../ai-service/rag_app/main.py#L314) | `path = (ROOT / "data" / source["filename"]).resolve()` | Lưu vào `path` kết quả của lời gọi `(ROOT / 'data' / source['filename']).resolve()`. |
| [315](../ai-service/rag_app/main.py#L315) | `if not path.is_relative_to((ROOT / "data").resolve()) or not path.is_file():` | Chạy nhánh thụt vào bên dưới khi `path.is_relative_to((ROOT / 'data').resolve())` rỗng hoặc sai theo cách Python đánh giá hoặc `path.is_file()` rỗng hoặc sai theo cách Python đánh giá. |
| [316](../ai-service/rag_app/main.py#L316) | `raise HTTPException(404, "Không tìm thấy PDF")` | Dừng đường chạy bình thường và phát lỗi `HTTPException(404, 'Không tìm thấy PDF')`. |
| [317](../ai-service/rag_app/main.py#L317) | `return FileResponse(path, media_type="application/pdf")` | Kết thúc hàm và trả đối tượng `FileResponse(path, media_type='application/pdf')`. |
| [319](../ai-service/rag_app/main.py#L319) | `@app.get('/api/foods')` | Đăng ký endpoint `GET` tại `'/api/foods'`. FastAPI gọi hàm đặt ngay dưới khi nhận đúng phương thức và đường dẫn. |

<a id="main-l320"></a>

### `create_app.food_search` ở dòng 320

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [320–322](../ai-service/rag_app/main.py#L320) | `def food_search(q: str = Query(default='',max_length=200), dataset: str = 'auto',` | Khai báo hàm `food_search()`. Đầu vào gồm `q`, `dataset`, `limit`, `offset`, `owner` là chủ tài khoản đã xác minh. |
| [323](../ai-service/rag_app/main.py#L323) | `from rag_app.food_data import SOURCES` | Lấy `SOURCES` từ [`food_data.py`](../ai-service/rag_app/food_data.py) để các đoạn bên dưới gọi trực tiếp. |
| [324](../ai-service/rag_app/main.py#L324) | `if dataset not in {'auto',*SOURCES}:` | Chạy nhánh thụt vào bên dưới khi `dataset` không nằm trong `{'auto', *SOURCES}`. |
| [325](../ai-service/rag_app/main.py#L325) | `raise HTTPException(422,'Nguồn dữ liệu không hợp lệ')` | Dừng đường chạy bình thường và phát lỗi `HTTPException(422, 'Nguồn dữ liệu không hợp lệ')`. |
| [326–328](../ai-service/rag_app/main.py#L326) | `matches=service.foods.search(q,dataset,len(service.foods.records)) if q.strip() el…` | Lưu vào `matches` `service.foods.search(q, dataset, len(service.foods.records))` khi `q.strip()` cho kết quả đúng hoặc tìm được dữ liệu, ngược lại lấy `[{**service.foods.get(r['id']), 'match_score': None} for r in service…`. |
| [329–331](../ai-service/rag_app/main.py#L329) | `return {'catalog':service.foods.status(),'total':len(matches),'offset':offset,'lim…` | Kết thúc hàm và trả từ điển có `'catalog'` lấy từ `service.foods.status()`, `'total'` lấy từ `len(matches)`, `'offset'` lấy từ `offset`, `'limit'` lấy từ `limit`, `'results'` lấy từ `[{k: r[k] for k in ('id', 'name', 'name_en'…`. |
| [333](../ai-service/rag_app/main.py#L333) | `@app.get('/api/foods/{food_id}')` | Đăng ký endpoint `GET` tại `'/api/foods/{food_id}'`. FastAPI gọi hàm đặt ngay dưới khi nhận đúng phương thức và đường dẫn. |

<a id="main-l334"></a>

### `create_app.food_detail` ở dòng 334

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [334](../ai-service/rag_app/main.py#L334) | `def food_detail(food_id: str, owner: str = Depends(current_owner)):` | Khai báo hàm `food_detail()`. Đầu vào gồm `food_id`, `owner` là chủ tài khoản đã xác minh. |
| [335](../ai-service/rag_app/main.py#L335) | `if food_id not in service.foods.records:` | Chạy nhánh thụt vào bên dưới khi `food_id` không nằm trong `service.foods.records`. |
| [336](../ai-service/rag_app/main.py#L336) | `raise HTTPException(404,'Không tìm thấy bản ghi thực phẩm')` | Dừng đường chạy bình thường và phát lỗi `HTTPException(404, 'Không tìm thấy bản ghi thực phẩm')`. |
| [337](../ai-service/rag_app/main.py#L337) | `return service.foods.get(food_id)` | Kết thúc hàm và trả giá trị của khóa `food_id` trong `service.foods`, thiếu khóa thì nhận `None`. |
| [339](../ai-service/rag_app/main.py#L339) | `@app.get('/api/supplements')` | Đăng ký endpoint `GET` tại `'/api/supplements'`. FastAPI gọi hàm đặt ngay dưới khi nhận đúng phương thức và đường dẫn. |

<a id="main-l340"></a>

### `create_app.supplement_search` ở dòng 340

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [340–342](../ai-service/rag_app/main.py#L340) | `def supplement_search(q:str=Query(default='',max_length=200),domain:str='',` | Khai báo hàm `supplement_search()`. Đầu vào gồm `q`, `domain`, `limit`, `offset`, `owner` là chủ tài khoản đã xác minh. |
| [343](../ai-service/rag_app/main.py#L343) | `if domain and domain not in {'label','portion','gi','yield','retention','recipe','…` | Chạy nhánh thụt vào bên dưới khi `domain` có giá trị được Python coi là đúng và `domain` không nằm trong `{'label', 'portion', 'gi', 'yield', 'retention', 'recipe', 'carb_choi…`. |
| [344](../ai-service/rag_app/main.py#L344) | `raise HTTPException(422,'Nhóm dữ liệu bổ sung không hợp lệ')` | Dừng đường chạy bình thường và phát lỗi `HTTPException(422, 'Nhóm dữ liệu bổ sung không hợp lệ')`. |
| [345–346](../ai-service/rag_app/main.py#L345) | `records=service.supplements.search(q,domain or None,len(service.supplements.record…` | Lưu vào `records` `service.supplements.search(q, domain or None, len(service.supplements…` khi `q.strip()` cho kết quả đúng hoặc tìm được dữ liệu, ngược lại lấy `[row for row in service.supplements.records.values() if not domain or…`. |
| [347–349](../ai-service/rag_app/main.py#L347) | `return {'catalog':service.supplements.status(),'total':len(records),'offset':offse…` | Kết thúc hàm và trả từ điển có `'catalog'` lấy từ `service.supplements.status()`, `'total'` lấy từ `len(records)`, `'offset'` lấy từ `offset`, `'limit'` lấy từ `limit`, `'results'` lấy từ `[{k: r[k] for k in ['id', 'domain', 'name',…`. |
| [351](../ai-service/rag_app/main.py#L351) | `@app.get('/api/supplements/{record_id}/preview',response_class=HTMLResponse)` | Đăng ký endpoint `GET` tại `'/api/supplements/{record_id}/preview'`. FastAPI gọi hàm đặt ngay dưới khi nhận đúng phương thức và đường dẫn. |

<a id="main-l352"></a>

### `create_app.supplement_preview` ở dòng 352

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [352](../ai-service/rag_app/main.py#L352) | `def supplement_preview(record_id:str,owner:str=Depends(current_owner)):` | Khai báo hàm `supplement_preview()`. Đầu vào gồm `record_id`, `owner` là chủ tài khoản đã xác minh. |
| [353](../ai-service/rag_app/main.py#L353) | `from rag_app.supplements import render_reference` | Lấy `render_reference` từ [`supplements.py`](../ai-service/rag_app/supplements.py) để các đoạn bên dưới gọi trực tiếp. |
| [354](../ai-service/rag_app/main.py#L354) | `record=service.supplements.records.get(record_id)` | Lưu vào `record` giá trị của khóa `record_id` trong `service.supplements.records`, thiếu khóa thì nhận `None`. |
| [355](../ai-service/rag_app/main.py#L355) | `if record is None:` | Chạy nhánh thụt vào bên dưới khi `record` chính là `None`. |
| [356](../ai-service/rag_app/main.py#L356) | `raise HTTPException(404,'Không tìm thấy bản ghi bổ sung')` | Dừng đường chạy bình thường và phát lỗi `HTTPException(404, 'Không tìm thấy bản ghi bổ sung')`. |
| [357](../ai-service/rag_app/main.py#L357) | `return preview_html(render_reference(record))` | Kết thúc hàm và trả kết quả của lời gọi `preview_html(render_reference(record))`. |
| [359](../ai-service/rag_app/main.py#L359) | `@app.get('/api/supplements/{record_id}')` | Đăng ký endpoint `GET` tại `'/api/supplements/{record_id}'`. FastAPI gọi hàm đặt ngay dưới khi nhận đúng phương thức và đường dẫn. |

<a id="main-l360"></a>

### `create_app.supplement_detail` ở dòng 360

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [360](../ai-service/rag_app/main.py#L360) | `def supplement_detail(record_id:str,owner:str=Depends(current_owner)):` | Khai báo hàm `supplement_detail()`. Đầu vào gồm `record_id`, `owner` là chủ tài khoản đã xác minh. |
| [361](../ai-service/rag_app/main.py#L361) | `record=service.supplements.records.get(record_id)` | Lưu vào `record` giá trị của khóa `record_id` trong `service.supplements.records`, thiếu khóa thì nhận `None`. |
| [362](../ai-service/rag_app/main.py#L362) | `if record is None:` | Chạy nhánh thụt vào bên dưới khi `record` chính là `None`. |
| [363](../ai-service/rag_app/main.py#L363) | `raise HTTPException(404,'Không tìm thấy bản ghi bổ sung')` | Dừng đường chạy bình thường và phát lỗi `HTTPException(404, 'Không tìm thấy bản ghi bổ sung')`. |
| [364](../ai-service/rag_app/main.py#L364) | `return record` | Kết thúc hàm và trả `record`. |
| [366](../ai-service/rag_app/main.py#L366) | `@app.get('/api/documents/{source_id}/original')` | Đăng ký endpoint `GET` tại `'/api/documents/{source_id}/original'`. FastAPI gọi hàm đặt ngay dưới khi nhận đúng phương thức và đường dẫn. |

<a id="main-l367"></a>

### `create_app.document_original` ở dòng 367

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [367](../ai-service/rag_app/main.py#L367) | `def document_original(source_id:str,owner:str=Depends(current_owner)):` | Khai báo hàm `document_original()`. Đầu vào gồm `source_id`, `owner` là chủ tài khoản đã xác minh. |
| [368–369](../ai-service/rag_app/main.py#L368) | `source=next((s for s in load_manifest(settings.source_manifest)['sources']` | Lưu vào `source` kết quả của lời gọi `next((s for s in load_manifest(settings.source_manifest)['sources'] if s['id'] == source_id and s.g…`. |
| [370](../ai-service/rag_app/main.py#L370) | `if source is None:` | Chạy nhánh thụt vào bên dưới khi `source` chính là `None`. |
| [371](../ai-service/rag_app/main.py#L371) | `raise HTTPException(404,'Không tìm thấy nguồn gốc được duyệt')` | Dừng đường chạy bình thường và phát lỗi `HTTPException(404, 'Không tìm thấy nguồn gốc được duyệt')`. |
| [372](../ai-service/rag_app/main.py#L372) | `path=original_source_path(source)` | Lưu vào `path` kết quả của lời gọi `original_source_path(source)`. |
| [373](../ai-service/rag_app/main.py#L373) | `if not path.is_file():` | Chạy nhánh thụt vào bên dưới khi `path.is_file()` rỗng hoặc sai theo cách Python đánh giá. |
| [374](../ai-service/rag_app/main.py#L374) | `raise HTTPException(404,'Không tìm thấy file nguồn gốc')` | Dừng đường chạy bình thường và phát lỗi `HTTPException(404, 'Không tìm thấy file nguồn gốc')`. |
| [375](../ai-service/rag_app/main.py#L375) | `return FileResponse(path,media_type='application/pdf' if path.suffix=='.pdf' else…` | Kết thúc hàm và trả đối tượng `FileResponse(path, media_type='application/pdf' if path.suffix == '.pdf' else 'text/plain', filenam…`. |
| [377](../ai-service/rag_app/main.py#L377) | `@app.get('/api/supplements/{record_id}/original')` | Đăng ký endpoint `GET` tại `'/api/supplements/{record_id}/original'`. FastAPI gọi hàm đặt ngay dưới khi nhận đúng phương thức và đường dẫn. |

<a id="main-l378"></a>

### `create_app.supplement_original` ở dòng 378

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [378](../ai-service/rag_app/main.py#L378) | `def supplement_original(record_id:str,owner:str=Depends(current_owner)):` | Khai báo hàm `supplement_original()`. Đầu vào gồm `record_id`, `owner` là chủ tài khoản đã xác minh. |
| [379](../ai-service/rag_app/main.py#L379) | `record=service.supplements.records.get(record_id)` | Lưu vào `record` giá trị của khóa `record_id` trong `service.supplements.records`, thiếu khóa thì nhận `None`. |
| [380](../ai-service/rag_app/main.py#L380) | `if record is None:` | Chạy nhánh thụt vào bên dưới khi `record` chính là `None`. |
| [381](../ai-service/rag_app/main.py#L381) | `raise HTTPException(404,'Không tìm thấy bản ghi bổ sung')` | Dừng đường chạy bình thường và phát lỗi `HTTPException(404, 'Không tìm thấy bản ghi bổ sung')`. |
| [382](../ai-service/rag_app/main.py#L382) | `source=service.supplements.manifest['sources'][record['source_id']]` | Lưu vào `source` phần tử có khóa hoặc chỉ số `record['source_id']` trong `service.supplements.manifest['sources']`. |
| [383](../ai-service/rag_app/main.py#L383) | `base=ROOT/'data/collected/rag_supplements_2026-10-08'` | Lưu vào `base` `ROOT` chia cho `'data/collected/rag_supplements_2026-10-08'`. |
| [384](../ai-service/rag_app/main.py#L384) | `path=(base/source['raw_file']).resolve()` | Lưu vào `path` kết quả của lời gọi `(base / source['raw_file']).resolve()`. |
| [385](../ai-service/rag_app/main.py#L385) | `if not path.is_relative_to(base.resolve()) or not path.is_file():` | Chạy nhánh thụt vào bên dưới khi `path.is_relative_to(base.resolve())` rỗng hoặc sai theo cách Python đánh giá hoặc `path.is_file()` rỗng hoặc sai theo cách Python đánh giá. |
| [386](../ai-service/rag_app/main.py#L386) | `raise HTTPException(404,'Không tìm thấy file gốc')` | Dừng đường chạy bình thường và phát lỗi `HTTPException(404, 'Không tìm thấy file gốc')`. |
| [387](../ai-service/rag_app/main.py#L387) | `return FileResponse(path,media_type='application/pdf' if path.suffix=='.pdf' else…` | Kết thúc hàm và trả đối tượng `FileResponse(path, media_type='application/pdf' if path.suffix == '.pdf' else 'text/plain', filenam…`. |
| [389](../ai-service/rag_app/main.py#L389) | `@app.get('/api/foods/{food_id}/preview',response_class=HTMLResponse)` | Đăng ký endpoint `GET` tại `'/api/foods/{food_id}/preview'`. FastAPI gọi hàm đặt ngay dưới khi nhận đúng phương thức và đường dẫn. |

<a id="main-l390"></a>

### `create_app.food_preview` ở dòng 390

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [390](../ai-service/rag_app/main.py#L390) | `def food_preview(food_id: str, owner: str = Depends(current_owner)):` | Khai báo hàm `food_preview()`. Đầu vào gồm `food_id`, `owner` là chủ tài khoản đã xác minh. |
| [391](../ai-service/rag_app/main.py#L391) | `if food_id not in service.foods.records:` | Chạy nhánh thụt vào bên dưới khi `food_id` không nằm trong `service.foods.records`. |
| [392](../ai-service/rag_app/main.py#L392) | `raise HTTPException(404,'Không tìm thấy bản ghi thực phẩm')` | Dừng đường chạy bình thường và phát lỗi `HTTPException(404, 'Không tìm thấy bản ghi thực phẩm')`. |
| [393](../ai-service/rag_app/main.py#L393) | `from rag_app.food_data import render_food` | Lấy `render_food` từ [`food_data.py`](../ai-service/rag_app/food_data.py) để các đoạn bên dưới gọi trực tiếp. |
| [394](../ai-service/rag_app/main.py#L394) | `return preview_html(render_food(service.foods.get(food_id)))` | Kết thúc hàm và trả kết quả của lời gọi `preview_html(render_food(service.foods.get(food_id)))`. |
| [396](../ai-service/rag_app/main.py#L396) | `@app.get("/api/documents/{source_id}/preview", response_class=HTMLResponse)` | Endpoint preview tìm đoạn đã nạp theo nguồn, dựng HTML và giữ dấu mốc đoạn để mở từ trích dẫn. |

<a id="main-l397"></a>

### `create_app.document_preview` ở dòng 397

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [397](../ai-service/rag_app/main.py#L397) | `def document_preview(source_id: str, owner: str = Depends(current_owner)):` | Khai báo hàm `document_preview()`. Đầu vào gồm `source_id`, `owner` là chủ tài khoản đã xác minh. |
| [398](../ai-service/rag_app/main.py#L398) | `sources = load_manifest(settings.source_manifest)["sources"]` | Lưu vào `sources` phần tử có khóa hoặc chỉ số `'sources'` trong `load_manifest(settings.source_manifest)`. |
| [399](../ai-service/rag_app/main.py#L399) | `source = next((s for s in sources if s["id"] == source_id and s.get("enabled")), N…` | Lưu vào `source` kết quả của lời gọi `next((s for s in sources if s['id'] == source_id and s.get('enabled')), None)`. |
| [400](../ai-service/rag_app/main.py#L400) | `chunks = [c for c in store.load_index(include_vectors=False)[0] if c.source_id ==…` | Lưu vào `chunks` danh sách tạo từ giá trị `c` khi duyệt `c` trong `store.load_index(include_vectors=False)[0]` và chỉ lấy phần thỏa `c.source_id` bằng `source_id`. |
| [401](../ai-service/rag_app/main.py#L401) | `if source is None or not chunks:` | Chạy nhánh thụt vào bên dưới khi `source` chính là `None` hoặc `chunks` rỗng hoặc sai theo cách Python đánh giá. |
| [402](../ai-service/rag_app/main.py#L402) | `raise HTTPException(404, "Nguồn chưa được index hoặc không được duyệt")` | Dừng đường chạy bình thường và phát lỗi `HTTPException(404, 'Nguồn chưa được index hoặc không được duyệt')`. |
| [403](../ai-service/rag_app/main.py#L403) | `import re` | Nạp `re` để dùng trong file này. |

<a id="main-l404"></a>

### `create_app.document_preview.locator_order` ở dòng 404

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [404](../ai-service/rag_app/main.py#L404) | `def locator_order(chunk):` | Khai báo hàm `locator_order()`. Đầu vào gồm `chunk`. |
| [405–406](../ai-service/rag_app/main.py#L405) | `positions = [int(match.group()) for loc in chunk.locators` | Lưu vào `positions` danh sách tạo từ giá trị `int(match.group())` khi duyệt `loc` trong `chunk.locators` và chỉ lấy phần thỏa `(match := re.search('\\d+', loc))` khác giá trị `None`. |
| [407](../ai-service/rag_app/main.py#L407) | `return (min(positions, default=0), chunk.id)` | Kết thúc hàm và trả bộ giá trị `(min(positions, default=0), chunk.id)`. |
| [409](../ai-service/rag_app/main.py#L409) | `chunks.sort(key=locator_order)` | Gọi `chunks.sort(key=locator_order)`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [410–412](../ai-service/rag_app/main.py#L410) | `body = "".join(f'<section id="chunk-{escape(c.id)}"><h2>{escape(c.section)}</h2>'` | Lưu vào `body` kết quả nối các chuỗi bằng dấu phân cách đã chọn qua `''.join((f"""<section id="chunk-{escape(c.id)}"><h2>{escape(c.section)}</h2><p>Vị trí nguồn: {escap…`. |
| [413–414](../ai-service/rag_app/main.py#L413) | `original_link=(f'<p><a href="/api/documents/{escape(source_id,quote=True)}/origina…` | Lưu vào `original_link` `f'<p><a href="/api/documents/{escape(source_id, quote=True)}/original…` khi `source.get('original_raw_file')` cho kết quả đúng hoặc tìm được dữ liệu, ngược lại lấy `''`. |
| [415](../ai-service/rag_app/main.py#L415) | `return preview_html('<!doctype html><html lang="vi"><meta charset="utf-8"><meta na…` | Kết thúc hàm và trả kết quả của lời gọi `preview_html('<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="w…`. |
| [417](../ai-service/rag_app/main.py#L417) | `@app.get("/api/sessions")` | Lấy danh sách phiên theo chủ đã đăng nhập. Người dùng không truyền mã chủ tài khoản để đổi phạm vi. |

<a id="main-l418"></a>

### `create_app.sessions` ở dòng 418

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [418](../ai-service/rag_app/main.py#L418) | `def sessions(owner: str = Depends(current_owner)):` | Khai báo hàm `sessions()`. Đầu vào gồm `owner` là chủ tài khoản đã xác minh. |
| [419](../ai-service/rag_app/main.py#L419) | `return store.sessions(owner)` | Kết thúc hàm và trả kết quả của lời gọi `store.sessions(owner)`. |
| [421](../ai-service/rag_app/main.py#L421) | `@app.put("/api/sessions/{session_id}/messages/{message_id}/meal-confirmation", sta…` | Đường dẫn biên nhận chứa cả ID phiên lẫn ID tin. `confirm_meal()` kiểm biên nhận qua `ChatService.confirm_saved_meal()`. |

<a id="main-l422"></a>

### `create_app.confirm_meal` ở dòng 422

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [422–423](../ai-service/rag_app/main.py#L422) | `def confirm_meal(session_id: UUID, message_id: UUID, body: MealConfirmation, reque…` | Khai báo hàm `confirm_meal()`. Đầu vào gồm `session_id` là mã phiên chat, `message_id` là mã lượt trả lời, `body` là dữ liệu đầu vào đã được kiểm, `request` là yêu cầu đang xử lý, `owner` là chủ tài khoản đã xác minh. |
| [424](../ai-service/rag_app/main.py#L424) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [425](../ai-service/rag_app/main.py#L425) | `service.confirm_saved_meal(owner, str(session_id), str(message_id), body, meal_aut…` | Gọi `service.confirm_saved_meal(owner, str(session_id), str(message_id), body, meal_authorization(request))`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [426](../ai-service/rag_app/main.py#L426) | `except PermissionError as error:` | Đón lỗi `PermissionError` và gán lỗi vào `error`, rồi chạy phần xử lý bên dưới. |
| [427](../ai-service/rag_app/main.py#L427) | `raise HTTPException(404, str(error)) from error` | Dừng đường chạy bình thường và phát lỗi `HTTPException(404, str(error))`, giữ lỗi gốc `error` làm nguyên nhân. |
| [428](../ai-service/rag_app/main.py#L428) | `except ValueError as error:` | Đón lỗi `ValueError` và gán lỗi vào `error`, rồi chạy phần xử lý bên dưới. |
| [429](../ai-service/rag_app/main.py#L429) | `raise HTTPException(409, str(error)) from error` | Dừng đường chạy bình thường và phát lỗi `HTTPException(409, str(error))`, giữ lỗi gốc `error` làm nguyên nhân. |
| [430](../ai-service/rag_app/main.py#L430) | `return Response(status_code=204)` | Kết thúc hàm và trả đối tượng `Response(status_code=204)`. |
| [432](../ai-service/rag_app/main.py#L432) | `@app.get("/api/sessions/{session_id}")` | Đăng ký endpoint `GET` tại `'/api/sessions/{session_id}'`. FastAPI gọi hàm đặt ngay dưới khi nhận đúng phương thức và đường dẫn. |

<a id="main-l433"></a>

### `create_app.history` ở dòng 433

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [433](../ai-service/rag_app/main.py#L433) | `def history(session_id: UUID, owner: str = Depends(current_owner)):` | Khai báo hàm `history()`. Đầu vào gồm `session_id` là mã phiên chat, `owner` là chủ tài khoản đã xác minh. |
| [434](../ai-service/rag_app/main.py#L434) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [435](../ai-service/rag_app/main.py#L435) | `return store.history(owner, str(session_id))` | Kết thúc hàm và trả kết quả của lời gọi `store.history(owner, str(session_id))`. |
| [436](../ai-service/rag_app/main.py#L436) | `except PermissionError as error:` | Đón lỗi `PermissionError` và gán lỗi vào `error`, rồi chạy phần xử lý bên dưới. |
| [437](../ai-service/rag_app/main.py#L437) | `raise HTTPException(404, "Không tìm thấy cuộc trò chuyện") from error` | Dừng đường chạy bình thường và phát lỗi `HTTPException(404, 'Không tìm thấy cuộc trò chuyện')`, giữ lỗi gốc `error` làm nguyên nhân. |
| [439](../ai-service/rag_app/main.py#L439) | `@app.delete("/api/sessions/{session_id}", status_code=204)` | Xóa phiên theo người dùng hiện tại rồi làm sạch ngữ cảnh tạm tương ứng. Mã 204 nghĩa thao tác hoàn thành và không có nội dung phản hồi. |

<a id="main-l440"></a>

### `create_app.delete_history` ở dòng 440

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [440](../ai-service/rag_app/main.py#L440) | `def delete_history(session_id: UUID, owner: str = Depends(current_owner)):` | Khai báo hàm `delete_history()`. Đầu vào gồm `session_id` là mã phiên chat, `owner` là chủ tài khoản đã xác minh. |
| [441](../ai-service/rag_app/main.py#L441) | `if not store.delete_session(owner, str(session_id)):` | Chạy nhánh thụt vào bên dưới khi `store.delete_session(owner, str(session_id))` rỗng hoặc sai theo cách Python đánh giá. |
| [442](../ai-service/rag_app/main.py#L442) | `raise HTTPException(404, "Không tìm thấy cuộc trò chuyện")` | Dừng đường chạy bình thường và phát lỗi `HTTPException(404, 'Không tìm thấy cuộc trò chuyện')`. |
| [443](../ai-service/rag_app/main.py#L443) | `service.forget_session(owner, session_id)` | Gọi `service.forget_session(owner, session_id)`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [444](../ai-service/rag_app/main.py#L444) | `return Response(status_code=204)` | Kết thúc hàm và trả đối tượng `Response(status_code=204)`. |
| [446](../ai-service/rag_app/main.py#L446) | `@app.post("/api/feedback", status_code=204)` | Nhận đánh giá kèm ID tin. Tầng lưu trữ kiểm quyền sở hữu của tin trước khi ghi. |

<a id="main-l447"></a>

### `create_app.feedback` ở dòng 447

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [447](../ai-service/rag_app/main.py#L447) | `def feedback(body: FeedbackRequest, owner: str = Depends(current_owner)):` | Khai báo hàm `feedback()`. Đầu vào gồm `body` là dữ liệu đầu vào đã được kiểm, `owner` là chủ tài khoản đã xác minh. |
| [448](../ai-service/rag_app/main.py#L448) | `if not store.feedback(owner, str(body.message_id), body.rating):` | Chạy nhánh thụt vào bên dưới khi `store.feedback(owner, str(body.message_id), body.rating)` rỗng hoặc sai theo cách Python đánh giá. |
| [449](../ai-service/rag_app/main.py#L449) | `raise HTTPException(404, "Chỉ phản hồi câu trả lời đã lưu thuộc người dùng")` | Dừng đường chạy bình thường và phát lỗi `HTTPException(404, 'Chỉ phản hồi câu trả lời đã lưu thuộc người dùng')`. |
| [450](../ai-service/rag_app/main.py#L450) | `return Response(status_code=204)` | Kết thúc hàm và trả đối tượng `Response(status_code=204)`. |
| [452](../ai-service/rag_app/main.py#L452) | `@app.get("/")` | Đăng ký endpoint `GET` tại `'/'`. FastAPI gọi hàm đặt ngay dưới khi nhận đúng phương thức và đường dẫn. |

<a id="main-l453"></a>

### `create_app.index` ở dòng 453

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [453](../ai-service/rag_app/main.py#L453) | `def index():` | Khai báo hàm `index()`. |
| [454](../ai-service/rag_app/main.py#L454) | `return FileResponse(ROOT / "web" / "index.html")` | Kết thúc hàm và trả đối tượng `FileResponse(ROOT / 'web' / 'index.html')`. |
| [456](../ai-service/rag_app/main.py#L456) | `@app.get("/docs", include_in_schema=False)` | Đăng ký endpoint `GET` tại `'/docs'`. FastAPI gọi hàm đặt ngay dưới khi nhận đúng phương thức và đường dẫn. |

<a id="main-l457"></a>

### `create_app.api_docs` ở dòng 457

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [457](../ai-service/rag_app/main.py#L457) | `def api_docs():` | Khai báo hàm `api_docs()`. |
| [458](../ai-service/rag_app/main.py#L458) | `return FileResponse(ROOT / "web" / "api.html")` | Kết thúc hàm và trả đối tượng `FileResponse(ROOT / 'web' / 'api.html')`. |
| [460](../ai-service/rag_app/main.py#L460) | `app.mount("/static", StaticFiles(directory=ROOT / "web"), name="static")` | Gọi `app.mount('/static', StaticFiles(directory=ROOT / 'web'), name='static')`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [461](../ai-service/rag_app/main.py#L461) | `return app` | Kết thúc hàm và trả `app`. |

[Về tài liệu chính](../HUONG_DAN_BAO_VE_CHATBOT.md)

<a id="module-domain"></a>

## `domain.py`

Đây là hợp đồng Python cho câu hỏi, câu trả lời và đoạn bằng chứng. Khi đọc `tên: kiểu = mặc_định`, phần trước dấu hai chấm là tên trường. `| None` nghĩa có thể để trống. `Field(...)` thêm điều kiện mà Pydantic dùng để kiểm dữ liệu.

[Mở file gốc](../ai-service/rag_app/domain.py) · 143 dòng trong bản được đọc.

[`Chunk`](#domain-l20) · [`Hit`](#domain-l41) · [`Citation`](#domain-l48) · [`AnswerBlock`](#domain-l65) · [`GeneratedAnswer`](#domain-l71) · [`ChatRequest`](#domain-l83) · [`ChatRequest.nonblank`](#domain-l99) · [`ChatResponse`](#domain-l106) · [`FeedbackRequest`](#domain-l140)

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [1](../ai-service/rag_app/domain.py#L1) | `from datetime import date` | Lấy `date` từ `datetime` để các đoạn bên dưới gọi trực tiếp. |
| [2](../ai-service/rag_app/domain.py#L2) | `from typing import Literal` | Lấy `Literal` từ `typing` để các đoạn bên dưới gọi trực tiếp. |
| [3](../ai-service/rag_app/domain.py#L3) | `from uuid import UUID` | Lấy `UUID` từ `uuid` để các đoạn bên dưới gọi trực tiếp. |
| [5](../ai-service/rag_app/domain.py#L5) | `from pydantic import BaseModel, ConfigDict, Field, PrivateAttr, field_validator` | Lấy `BaseModel`, `ConfigDict`, `Field`, `PrivateAttr`, `field_validator` từ `pydantic` để các đoạn bên dưới gọi trực tiếp. |
| [7](../ai-service/rag_app/domain.py#L7) | `from rag_app.meal_models import MealContext` | Lấy `MealContext` từ [`meal_models.py`](../ai-service/rag_app/meal_models.py) để các đoạn bên dưới gọi trực tiếp. |
| [9–17](../ai-service/rag_app/domain.py#L9) | `Intent = Literal[ "knowledge",` | Lưu vào `Intent` phần tử có khóa hoặc chỉ số `('knowledge', 'food_lookup', 'menu_request', 'medication', 'emergency…` trong `Literal`. |

<a id="domain-l20"></a>

### `Chunk` ở dòng 20

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [20](../ai-service/rag_app/domain.py#L20) | `class Chunk(BaseModel):` | `Chunk` là một đoạn nguồn có văn bản và thông tin để mở lại đúng tài liệu, trang hoặc mục. Khai báo lớp `Chunk` kế thừa `BaseModel`. |
| [21](../ai-service/rag_app/domain.py#L21) | `id: str` | Khai báo trường `id` kiểu `str`. Dòng này chưa đặt giá trị mặc định. |
| [22](../ai-service/rag_app/domain.py#L22) | `source_id: str` | Khai báo trường `source_id` kiểu `str`. Dòng này chưa đặt giá trị mặc định. |
| [23](../ai-service/rag_app/domain.py#L23) | `title: str` | Khai báo trường `title` kiểu `str`. Dòng này chưa đặt giá trị mặc định. |
| [24](../ai-service/rag_app/domain.py#L24) | `text: str` | Khai báo trường `text` kiểu `str`. Dòng này chưa đặt giá trị mặc định. |
| [25](../ai-service/rag_app/domain.py#L25) | `section: str` | Khai báo trường `section` kiểu `str`. Dòng này chưa đặt giá trị mặc định. |
| [26](../ai-service/rag_app/domain.py#L26) | `pages: list[int]` | Khai báo trường `pages` kiểu `list[int]`. Dòng này chưa đặt giá trị mặc định. |
| [27](../ai-service/rag_app/domain.py#L27) | `printed_pages: list[int]` | Khai báo trường `printed_pages` kiểu `list[int]`. Dòng này chưa đặt giá trị mặc định. |
| [28](../ai-service/rag_app/domain.py#L28) | `filename: str` | Khai báo trường `filename` kiểu `str`. Dòng này chưa đặt giá trị mặc định. |
| [29](../ai-service/rag_app/domain.py#L29) | `source_url: str = ""` | Khai báo `source_url` kiểu `str`, đặt giá trị hoặc quy tắc mặc định từ `''`. |
| [30](../ai-service/rag_app/domain.py#L30) | `year: int` | Khai báo trường `year` kiểu `int`. Dòng này chưa đặt giá trị mặc định. |
| [31](../ai-service/rag_app/domain.py#L31) | `version: str` | Khai báo trường `version` kiểu `str`. Dòng này chưa đặt giá trị mặc định. |
| [32](../ai-service/rag_app/domain.py#L32) | `sha256: str` | Khai báo trường `sha256` kiểu `str`. Dòng này chưa đặt giá trị mặc định. |
| [33](../ai-service/rag_app/domain.py#L33) | `token_count: int` | Khai báo trường `token_count` kiểu `int`. Dòng này chưa đặt giá trị mặc định. |
| [34](../ai-service/rag_app/domain.py#L34) | `warnings: list[str] = Field(default_factory=list)` | Khai báo `warnings` kiểu `list[str]`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(default_factory=list)`. |
| [35](../ai-service/rag_app/domain.py#L35) | `language: Literal['vi', 'en'] = 'vi'` | Khai báo `language` kiểu `Literal['vi', 'en']`, đặt giá trị hoặc quy tắc mặc định từ `'vi'`. |
| [36](../ai-service/rag_app/domain.py#L36) | `related_sections: list[str] = Field(default_factory=list)` | Khai báo `related_sections` kiểu `list[str]`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(default_factory=list)`. |
| [37](../ai-service/rag_app/domain.py#L37) | `document_format: Literal["pdf", "docx", "structured", "curated"] = "pdf"` | Khai báo `document_format` kiểu `Literal['pdf', 'docx', 'structured', 'curated']`, đặt giá trị hoặc quy tắc mặc định từ `'pdf'`. |
| [38](../ai-service/rag_app/domain.py#L38) | `locators: list[str] = Field(default_factory=list)` | Khai báo `locators` kiểu `list[str]`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(default_factory=list)`. |

<a id="domain-l41"></a>

### `Hit` ở dòng 41

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [41](../ai-service/rag_app/domain.py#L41) | `class Hit(BaseModel):` | `Hit` là một `Chunk` kèm điểm. Retrieval có thể ghi riêng điểm từ khóa và độ gần vector để giải thích kết quả. Khai báo lớp `Hit` kế thừa `BaseModel`. |
| [42](../ai-service/rag_app/domain.py#L42) | `chunk: Chunk` | Khai báo trường `chunk` kiểu `Chunk`. Dòng này chưa đặt giá trị mặc định. |
| [43](../ai-service/rag_app/domain.py#L43) | `score: float` | Khai báo trường `score` kiểu `float`. Dòng này chưa đặt giá trị mặc định. |
| [44](../ai-service/rag_app/domain.py#L44) | `lexical_score: float = 0` | Khai báo `lexical_score` kiểu `float`, đặt giá trị hoặc quy tắc mặc định từ `0`. |
| [45](../ai-service/rag_app/domain.py#L45) | `dense_score: float \| None = None` | Khai báo `dense_score` kiểu `float \| None`, đặt giá trị hoặc quy tắc mặc định từ `None`, tức chưa có giá trị. |

<a id="domain-l48"></a>

### `Citation` ở dòng 48

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [48](../ai-service/rag_app/domain.py#L48) | `class Citation(BaseModel):` | `Citation` là dạng nguồn sẽ đưa ra ngoài. `id` là mã hiển thị như C1, còn `chunk_id` là mã dùng để tìm đúng đoạn trong kho. Khai báo lớp `Citation` kế thừa `BaseModel`. |
| [49](../ai-service/rag_app/domain.py#L49) | `id: str` | Khai báo trường `id` kiểu `str`. Dòng này chưa đặt giá trị mặc định. |
| [50](../ai-service/rag_app/domain.py#L50) | `chunk_id: str` | Khai báo trường `chunk_id` kiểu `str`. Dòng này chưa đặt giá trị mặc định. |
| [51](../ai-service/rag_app/domain.py#L51) | `source_id: str` | Khai báo trường `source_id` kiểu `str`. Dòng này chưa đặt giá trị mặc định. |
| [52](../ai-service/rag_app/domain.py#L52) | `title: str` | Khai báo trường `title` kiểu `str`. Dòng này chưa đặt giá trị mặc định. |
| [53](../ai-service/rag_app/domain.py#L53) | `section: str` | Khai báo trường `section` kiểu `str`. Dòng này chưa đặt giá trị mặc định. |
| [54](../ai-service/rag_app/domain.py#L54) | `pdf_pages: list[int]` | Khai báo trường `pdf_pages` kiểu `list[int]`. Dòng này chưa đặt giá trị mặc định. |
| [55](../ai-service/rag_app/domain.py#L55) | `printed_pages: list[int]` | Khai báo trường `printed_pages` kiểu `list[int]`. Dòng này chưa đặt giá trị mặc định. |
| [56](../ai-service/rag_app/domain.py#L56) | `quote: str` | Khai báo trường `quote` kiểu `str`. Dòng này chưa đặt giá trị mặc định. |
| [57](../ai-service/rag_app/domain.py#L57) | `source_url: str` | Khai báo trường `source_url` kiểu `str`. Dòng này chưa đặt giá trị mặc định. |
| [58](../ai-service/rag_app/domain.py#L58) | `document_url: str` | Khai báo trường `document_url` kiểu `str`. Dòng này chưa đặt giá trị mặc định. |
| [59](../ai-service/rag_app/domain.py#L59) | `year: int` | Khai báo trường `year` kiểu `int`. Dòng này chưa đặt giá trị mặc định. |
| [60](../ai-service/rag_app/domain.py#L60) | `version: str` | Khai báo trường `version` kiểu `str`. Dòng này chưa đặt giá trị mặc định. |
| [61](../ai-service/rag_app/domain.py#L61) | `document_format: Literal["pdf", "docx", "structured", "curated"] = "pdf"` | Khai báo `document_format` kiểu `Literal['pdf', 'docx', 'structured', 'curated']`, đặt giá trị hoặc quy tắc mặc định từ `'pdf'`. |
| [62](../ai-service/rag_app/domain.py#L62) | `locators: list[str] = Field(default_factory=list)` | Khai báo `locators` kiểu `list[str]`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(default_factory=list)`. |

<a id="domain-l65"></a>

### `AnswerBlock` ở dòng 65

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [65](../ai-service/rag_app/domain.py#L65) | `class AnswerBlock(BaseModel):` | `AnswerBlock` tách câu trả lời thành khối chữ và danh sách mã chứng minh. Review làm việc trên từng khối. Khai báo lớp `AnswerBlock` kế thừa `BaseModel`. |
| [66](../ai-service/rag_app/domain.py#L66) | `model_config = ConfigDict(extra="forbid")` | Lưu vào `model_config` đối tượng `ConfigDict(extra='forbid')`. |
| [67](../ai-service/rag_app/domain.py#L67) | `text: str` | Khai báo trường `text` kiểu `str`. Dòng này chưa đặt giá trị mặc định. |
| [68](../ai-service/rag_app/domain.py#L68) | `citation_ids: list[str]` | Khai báo trường `citation_ids` kiểu `list[str]`. Dòng này chưa đặt giá trị mặc định. |

<a id="domain-l71"></a>

### `GeneratedAnswer` ở dòng 71

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [71](../ai-service/rag_app/domain.py#L71) | `class GeneratedAnswer(BaseModel):` | `GeneratedAnswer` là cấu trúc trao đổi với provider. Trường `PrivateAttr` dùng trong Python để mang thông tin review, model hoặc lượt gọi. Khai báo lớp `GeneratedAnswer` kế thừa `BaseModel`. |
| [72](../ai-service/rag_app/domain.py#L72) | `model_config = ConfigDict(extra="forbid")` | Lưu vào `model_config` đối tượng `ConfigDict(extra='forbid')`. |
| [73](../ai-service/rag_app/domain.py#L73) | `supported: bool` | Khai báo trường `supported` kiểu `bool`. Dòng này chưa đặt giá trị mặc định. |
| [74](../ai-service/rag_app/domain.py#L74) | `blocks: list[AnswerBlock]` | Khai báo trường `blocks` kiểu `list[AnswerBlock]`. Dòng này chưa đặt giá trị mặc định. |
| [75](../ai-service/rag_app/domain.py#L75) | `uncertainty: str` | Khai báo trường `uncertainty` kiểu `str`. Dòng này chưa đặt giá trị mặc định. |
| [76](../ai-service/rag_app/domain.py#L76) | `_provider_model: str \| None = PrivateAttr(default=None)` | Khai báo `_provider_model` kiểu `str \| None`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `PrivateAttr(default=None)`. |
| [77](../ai-service/rag_app/domain.py#L77) | `_provider_name: str \| None = PrivateAttr(default=None)` | Khai báo `_provider_name` kiểu `str \| None`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `PrivateAttr(default=None)`. |
| [78](../ai-service/rag_app/domain.py#L78) | `_grounding_model: str \| None = PrivateAttr(default=None)` | Khai báo `_grounding_model` kiểu `str \| None`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `PrivateAttr(default=None)`. |
| [79](../ai-service/rag_app/domain.py#L79) | `_provider_response_ids: list[str] = PrivateAttr(default_factory=list)` | Khai báo `_provider_response_ids` kiểu `list[str]`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `PrivateAttr(default_factory=list)`. |
| [80](../ai-service/rag_app/domain.py#L80) | `_grounding_review: dict \| None = PrivateAttr(default=None)` | Khai báo `_grounding_review` kiểu `dict \| None`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `PrivateAttr(default=None)`. |

<a id="domain-l83"></a>

### `ChatRequest` ở dòng 83

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [83](../ai-service/rag_app/domain.py#L83) | `class ChatRequest(BaseModel):` | `ChatRequest` kiểm hình dạng request trước khi vào hàm API. Các trường không nằm trong hợp đồng bị chặn bằng `extra='forbid'`. Khai báo lớp `ChatRequest` kế thừa `BaseModel`. |
| [84](../ai-service/rag_app/domain.py#L84) | `model_config = ConfigDict(extra="forbid")` | Lưu vào `model_config` đối tượng `ConfigDict(extra='forbid')`. |
| [85](../ai-service/rag_app/domain.py#L85) | `_existing_saved_session: bool = PrivateAttr(default=False)` | Khai báo `_existing_saved_session` kiểu `bool`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `PrivateAttr(default=False)`. |
| [86](../ai-service/rag_app/domain.py#L86) | `message: str = Field(min_length=1, max_length=2000)` | `message` là bắt buộc, có độ dài 1 đến 2.000 ký tự theo `Field`. Dòng kiểm phía dưới còn loại chuỗi trống sau khi bỏ khoảng trắng. |
| [87](../ai-service/rag_app/domain.py#L87) | `session_id: UUID \| None = None` | Khai báo `session_id` kiểu `UUID \| None`, đặt giá trị hoặc quy tắc mặc định từ `None`, tức chưa có giá trị. |
| [88](../ai-service/rag_app/domain.py#L88) | `save_history: bool = False` | Khai báo `save_history` kiểu `bool`, đặt giá trị hoặc quy tắc mặc định từ `False`. |
| [89](../ai-service/rag_app/domain.py#L89) | `meal_context: MealContext \| None = None` | Khai báo `meal_context` kiểu `MealContext \| None`, đặt giá trị hoặc quy tắc mặc định từ `None`, tức chưa có giá trị. |
| [90](../ai-service/rag_app/domain.py#L90) | `local_date: date \| None = None` | Khai báo `local_date` kiểu `date \| None`, đặt giá trị hoặc quy tắc mặc định từ `None`, tức chưa có giá trị. |
| [91](../ai-service/rag_app/domain.py#L91) | `inline_meal_generation: bool = False` | Khai báo `inline_meal_generation` kiểu `bool`, đặt giá trị hoặc quy tắc mặc định từ `False`. |
| [92](../ai-service/rag_app/domain.py#L92) | `meal_action: Literal["show", "nutrition", "ingredients", "explain", "swap", "sourc…` | `meal_action` chỉ chấp nhận nhóm thao tác đã định nghĩa. Khi để `None`, Python tự đọc ý từ câu chữ và ngữ cảnh. |
| [93–94](../ai-service/rag_app/domain.py#L93) | `# Deprecated compatibility field. Chat always uses the configured real API;` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [95](../ai-service/rag_app/domain.py#L95) | `cloud_consent: bool \| None = None` | Khai báo `cloud_consent` kiểu `bool \| None`, đặt giá trị hoặc quy tắc mặc định từ `None`, tức chưa có giá trị. |
| [97](../ai-service/rag_app/domain.py#L97) | `@field_validator("message")` | Đăng ký hàm ngay dưới với Pydantic để nó chạy ở bước kiểm dữ liệu được khai báo. |
| [98](../ai-service/rag_app/domain.py#L98) | `@classmethod` | Hàm nhận lớp qua `cls`. Có thể gọi bằng tên lớp. |

<a id="domain-l99"></a>

### `ChatRequest.nonblank` ở dòng 99

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [99](../ai-service/rag_app/domain.py#L99) | `def nonblank(cls, value):` | Trả lại chuỗi đã cắt khoảng trắng hai đầu. Nếu còn rỗng hoặc có ký tự NUL thì báo giá trị không hợp lệ. Khai báo hàm `nonblank()`. Đầu vào gồm `value`. |
| [100](../ai-service/rag_app/domain.py#L100) | `value = value.strip()` | Lưu vào `value` kết quả bỏ khoảng trắng hai đầu theo mặc định qua `value.strip()`. |
| [101](../ai-service/rag_app/domain.py#L101) | `if not value or "\x00" in value:` | Chạy nhánh thụt vào bên dưới khi `value` rỗng hoặc sai theo cách Python đánh giá hoặc `'\x00'` nằm trong `value`. |
| [102](../ai-service/rag_app/domain.py#L102) | `raise ValueError("Câu hỏi không được trống hoặc chứa ký tự NUL")` | Dừng đường chạy bình thường và phát lỗi `ValueError('Câu hỏi không được trống hoặc chứa ký tự NUL')`. |
| [103](../ai-service/rag_app/domain.py#L103) | `return value` | Kết thúc hàm và trả `value`. |

<a id="domain-l106"></a>

### `ChatResponse` ở dòng 106

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [106](../ai-service/rag_app/domain.py#L106) | `class ChatResponse(BaseModel):` | `ChatResponse` là kết quả API. Phân biệt `intent` là nhóm câu hỏi, `status` là kết quả xử lý, `response_strategy` là đường đã dùng. Khai báo lớp `ChatResponse` kế thừa `BaseModel`. |
| [107](../ai-service/rag_app/domain.py#L107) | `session_id: UUID` | Khai báo trường `session_id` kiểu `UUID`. Dòng này chưa đặt giá trị mặc định. |
| [108](../ai-service/rag_app/domain.py#L108) | `message_id: UUID` | Khai báo trường `message_id` kiểu `UUID`. Dòng này chưa đặt giá trị mặc định. |
| [109](../ai-service/rag_app/domain.py#L109) | `intent: Intent` | Khai báo trường `intent` kiểu `Intent`. Dòng này chưa đặt giá trị mặc định. |
| [110–117](../ai-service/rag_app/domain.py#L110) | `status: Literal[ "answered",` | Khai báo trường `status` kiểu `Literal['answered', 'needs_clarification', 'insufficient_evidence', '…`. Dòng này chưa đặt giá trị mặc định. |
| [118](../ai-service/rag_app/domain.py#L118) | `answer: str` | Khai báo trường `answer` kiểu `str`. Dòng này chưa đặt giá trị mặc định. |
| [119](../ai-service/rag_app/domain.py#L119) | `response_strategy: Literal['direct_llm', 'practical_rag', 'evidence_rag', 'structu…` | Khai báo `response_strategy` kiểu `Literal['direct_llm', 'practical_rag', 'evidence_rag', 'structured_lo…`, đặt giá trị hoặc quy tắc mặc định từ `'policy'`. |
| [120](../ai-service/rag_app/domain.py#L120) | `citations: list[Citation] = Field(default_factory=list)` | Khai báo `citations` kiểu `list[Citation]`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(default_factory=list)`. |
| [121](../ai-service/rag_app/domain.py#L121) | `warnings: list[str] = Field(default_factory=list)` | Khai báo `warnings` kiểu `list[str]`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(default_factory=list)`. |
| [122](../ai-service/rag_app/domain.py#L122) | `mode: str` | Khai báo trường `mode` kiểu `str`. Dòng này chưa đặt giá trị mặc định. |
| [123](../ai-service/rag_app/domain.py#L123) | `answer_origin: Literal["static", "openai", "gemini", "custom_provider"] = "static"` | Khai báo `answer_origin` kiểu `Literal['static', 'openai', 'gemini', 'custom_provider']`, đặt giá trị hoặc quy tắc mặc định từ `'static'`. |
| [124](../ai-service/rag_app/domain.py#L124) | `model: str \| None = None` | Khai báo `model` kiểu `str \| None`, đặt giá trị hoặc quy tắc mặc định từ `None`, tức chưa có giá trị. |
| [125](../ai-service/rag_app/domain.py#L125) | `grounding_model: str \| None = None` | Khai báo `grounding_model` kiểu `str \| None`, đặt giá trị hoặc quy tắc mặc định từ `None`, tức chưa có giá trị. |
| [126](../ai-service/rag_app/domain.py#L126) | `provider_response_ids: list[str] = Field(default_factory=list)` | Khai báo `provider_response_ids` kiểu `list[str]`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(default_factory=list)`. |
| [127](../ai-service/rag_app/domain.py#L127) | `history_saved: bool = False` | Khai báo `history_saved` kiểu `bool`, đặt giá trị hoặc quy tắc mặc định từ `False`. |
| [128](../ai-service/rag_app/domain.py#L128) | `latency_ms: int = 0` | Khai báo `latency_ms` kiểu `int`, đặt giá trị hoặc quy tắc mặc định từ `0`. |
| [129](../ai-service/rag_app/domain.py#L129) | `timings_ms: dict[str, int] = Field(default_factory=dict)` | Khai báo `timings_ms` kiểu `dict[str, int]`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(default_factory=dict)`. |
| [130](../ai-service/rag_app/domain.py#L130) | `usage: dict[str, int] = Field(default_factory=dict)` | Khai báo `usage` kiểu `dict[str, int]`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(default_factory=dict)`. |
| [131](../ai-service/rag_app/domain.py#L131) | `food_result: dict \| None = None` | Khai báo `food_result` kiểu `dict \| None`, đặt giá trị hoặc quy tắc mặc định từ `None`, tức chưa có giá trị. |
| [132](../ai-service/rag_app/domain.py#L132) | `reference_result: dict \| None = None` | Khai báo `reference_result` kiểu `dict \| None`, đặt giá trị hoặc quy tắc mặc định từ `None`, tức chưa có giá trị. |
| [133](../ai-service/rag_app/domain.py#L133) | `meal_result: dict \| None = None` | Khai báo `meal_result` kiểu `dict \| None`, đặt giá trị hoặc quy tắc mặc định từ `None`, tức chưa có giá trị. |
| [134](../ai-service/rag_app/domain.py#L134) | `meal_edit_cancelled: bool = False` | Khai báo `meal_edit_cancelled` kiểu `bool`, đặt giá trị hoặc quy tắc mặc định từ `False`. |
| [135](../ai-service/rag_app/domain.py#L135) | `clarification_question: str \| None = None` | Khai báo `clarification_question` kiểu `str \| None`, đặt giá trị hoặc quy tắc mặc định từ `None`, tức chưa có giá trị. |
| [136](../ai-service/rag_app/domain.py#L136) | `scope_restriction: Literal["special_population"] \| None = None` | Khai báo `scope_restriction` kiểu `Literal['special_population'] \| None`, đặt giá trị hoặc quy tắc mặc định từ `None`, tức chưa có giá trị. |
| [137](../ai-service/rag_app/domain.py#L137) | `restriction_for_relative: bool = False` | Khai báo `restriction_for_relative` kiểu `bool`, đặt giá trị hoặc quy tắc mặc định từ `False`. |

<a id="domain-l140"></a>

### `FeedbackRequest` ở dòng 140

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [140](../ai-service/rag_app/domain.py#L140) | `class FeedbackRequest(BaseModel):` | Mô hình đánh giá gồm ID lượt trả lời và một trong hai giá trị cho phép `helpful` hoặc `not_helpful`. Khai báo lớp `FeedbackRequest` kế thừa `BaseModel`. |
| [141](../ai-service/rag_app/domain.py#L141) | `model_config = ConfigDict(extra="forbid")` | Lưu vào `model_config` đối tượng `ConfigDict(extra='forbid')`. |
| [142](../ai-service/rag_app/domain.py#L142) | `message_id: UUID` | Khai báo trường `message_id` kiểu `UUID`. Dòng này chưa đặt giá trị mặc định. |
| [143](../ai-service/rag_app/domain.py#L143) | `rating: Literal["helpful", "not_helpful"]` | Khai báo trường `rating` kiểu `Literal['helpful', 'not_helpful']`. Dòng này chưa đặt giá trị mặc định. |

[Về tài liệu chính](../HUONG_DAN_BAO_VE_CHATBOT.md)

<a id="module-config"></a>

## `config.py`

Mở cùng `.env.example` để tra tên biến môi trường. Đọc giá trị mặc định như giá trị dự phòng. Cấu hình thực của máy có thể ghi đè chúng.

[Mở file gốc](../ai-service/rag_app/config.py) · 133 dòng trong bản được đọc.

[`Settings`](#config-l10) · [`Settings.empty_key_path`](#config-l62) · [`Settings.validate_config`](#config-l68) · [`Settings.has_key`](#config-l117) · [`Settings.active_model`](#config-l122) · [`Settings.active_embedding_model`](#config-l126) · [`Settings.embedding_identity`](#config-l130)

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [1](../ai-service/rag_app/config.py#L1) | `from pathlib import Path` | Lấy `Path` từ `pathlib` để các đoạn bên dưới gọi trực tiếp. |
| [2](../ai-service/rag_app/config.py#L2) | `from typing import Literal` | Lấy `Literal` từ `typing` để các đoạn bên dưới gọi trực tiếp. |
| [4](../ai-service/rag_app/config.py#L4) | `from pydantic import Field, SecretStr, model_validator` | Lấy `Field`, `SecretStr`, `model_validator` từ `pydantic` để các đoạn bên dưới gọi trực tiếp. |
| [5](../ai-service/rag_app/config.py#L5) | `from pydantic_settings import BaseSettings, SettingsConfigDict` | Lấy `BaseSettings`, `SettingsConfigDict` từ `pydantic_settings` để các đoạn bên dưới gọi trực tiếp. |
| [7](../ai-service/rag_app/config.py#L7) | `ROOT = Path(__file__).resolve().parent.parent` | Gán `ROOT` bằng `Path(__file__).resolve().parent.parent`. |

<a id="config-l10"></a>

### `Settings` ở dòng 10

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [10](../ai-service/rag_app/config.py#L10) | `class Settings(BaseSettings):` | Pydantic `BaseSettings` đọc biến môi trường và file cấu hình được chọn. Nhờ đó các file khác dùng `settings.xxx` dưới dạng đã kiểm kiểu. Khai báo lớp `Settings` kế thừa `BaseSettings`. |
| [11–13](../ai-service/rag_app/config.py#L11) | `model_config = SettingsConfigDict( env_file=ROOT / ".env", env_file_encoding="utf-…` | Lưu vào `model_config` đối tượng `SettingsConfigDict(env_file=ROOT / '.env', env_file_encoding='utf-8', extra='ignore')`. |
| [14](../ai-service/rag_app/config.py#L14) | `app_env: Literal["development", "production"] = "development"` | Khai báo `app_env` kiểu `Literal['development', 'production']`, đặt giá trị hoặc quy tắc mặc định từ `'development'`. |
| [15](../ai-service/rag_app/config.py#L15) | `openai_api_key: SecretStr = SecretStr("")` | Khai báo `openai_api_key` kiểu `SecretStr`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `SecretStr('')`. |
| [16](../ai-service/rag_app/config.py#L16) | `gemini_api_key: SecretStr = SecretStr("")` | Khai báo `gemini_api_key` kiểu `SecretStr`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `SecretStr('')`. |
| [17](../ai-service/rag_app/config.py#L17) | `groq_api_key: SecretStr = SecretStr("")` | Khai báo `groq_api_key` kiểu `SecretStr`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `SecretStr('')`. |
| [18](../ai-service/rag_app/config.py#L18) | `groq_base_url: str = "https://api.groq.com/openai/v1"` | Khai báo `groq_base_url` kiểu `str`, đặt giá trị hoặc quy tắc mặc định từ `'https://api.groq.com/openai/v1'`. |
| [19](../ai-service/rag_app/config.py#L19) | `groq_model: str = "qwen/qwen3.8-27b"` | Khai báo `groq_model` kiểu `str`, đặt giá trị hoặc quy tắc mặc định từ `'qwen/qwen3.8-27b'`. |
| [20](../ai-service/rag_app/config.py#L20) | `deepseek_api_key: SecretStr = SecretStr("")` | Khai báo `deepseek_api_key` kiểu `SecretStr`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `SecretStr('')`. |
| [21](../ai-service/rag_app/config.py#L21) | `deepseek_base_url: str = "https://api.deepseek.com"` | Khai báo `deepseek_base_url` kiểu `str`, đặt giá trị hoặc quy tắc mặc định từ `'https://api.deepseek.com'`. |
| [22](../ai-service/rag_app/config.py#L22) | `deepseek_model: str = ""` | Khai báo `deepseek_model` kiểu `str`, đặt giá trị hoặc quy tắc mặc định từ `''`. |
| [23](../ai-service/rag_app/config.py#L23) | `gemini_model: str = "gemini-3.1-flash-lite"` | Khai báo `gemini_model` kiểu `str`, đặt giá trị hoặc quy tắc mặc định từ `'gemini-3.1-flash-lite'`. |
| [24](../ai-service/rag_app/config.py#L24) | `gemini_grounding_model: str = "gemini-3.1-flash-lite"` | Khai báo `gemini_grounding_model` kiểu `str`, đặt giá trị hoặc quy tắc mặc định từ `'gemini-3.1-flash-lite'`. |
| [25](../ai-service/rag_app/config.py#L25) | `gemini_embedding_model: str = "gemini-embedding-2"` | Khai báo `gemini_embedding_model` kiểu `str`, đặt giá trị hoặc quy tắc mặc định từ `'gemini-embedding-2'`. |
| [26](../ai-service/rag_app/config.py#L26) | `gemini_embedding_dimensions: int = Field(default=768, ge=128, le=3072)` | Khai báo `gemini_embedding_dimensions` kiểu `int`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(default=768, ge=128, le=3072)`. |
| [27](../ai-service/rag_app/config.py#L27) | `gemini_timeout: float = Field(default=45, ge=5, le=120)` | Khai báo `gemini_timeout` kiểu `float`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(default=45, ge=5, le=120)`. |
| [28](../ai-service/rag_app/config.py#L28) | `gemini_request_interval: float = Field(default=6.1, ge=0, le=15)` | Khai báo `gemini_request_interval` kiểu `float`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(default=6.1, ge=0, le=15)`. |
| [29](../ai-service/rag_app/config.py#L29) | `gemini_burst_requests: int = Field(default=3, ge=1, le=10)` | Khai báo `gemini_burst_requests` kiểu `int`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(default=3, ge=1, le=10)`. |
| [30](../ai-service/rag_app/config.py#L30) | `openai_base_url: str = ""` | Khai báo `openai_base_url` kiểu `str`, đặt giá trị hoặc quy tắc mặc định từ `''`. |
| [31](../ai-service/rag_app/config.py#L31) | `openai_model: str = "gpt-4.1-mini"` | Khai báo `openai_model` kiểu `str`, đặt giá trị hoặc quy tắc mặc định từ `'gpt-4.1-mini'`. |
| [32](../ai-service/rag_app/config.py#L32) | `grounding_model: str = ""` | Khai báo `grounding_model` kiểu `str`, đặt giá trị hoặc quy tắc mặc định từ `''`. |
| [33](../ai-service/rag_app/config.py#L33) | `embedding_model: str = "text-embedding-3-small"` | Khai báo `embedding_model` kiểu `str`, đặt giá trị hoặc quy tắc mặc định từ `'text-embedding-3-small'`. |
| [34](../ai-service/rag_app/config.py#L34) | `embedding_mode: Literal["gemini", "openai"] = "gemini"` | Khai báo `embedding_mode` kiểu `Literal['gemini', 'openai']`, đặt giá trị hoặc quy tắc mặc định từ `'gemini'`. |
| [35](../ai-service/rag_app/config.py#L35) | `answer_mode: Literal["gemini", "openai"] = "gemini"` | Khai báo `answer_mode` kiểu `Literal['gemini', 'openai']`, đặt giá trị hoặc quy tắc mặc định từ `'gemini'`. |
| [36](../ai-service/rag_app/config.py#L36) | `storage_dir: Path = ROOT / "storage"` | Khai báo `storage_dir` kiểu `Path`, đặt giá trị hoặc quy tắc mặc định từ `ROOT` chia cho `'storage'`. |
| [37](../ai-service/rag_app/config.py#L37) | `vector_backend: Literal["chroma"] = "chroma"` | Khai báo `vector_backend` kiểu `Literal['chroma']`, đặt giá trị hoặc quy tắc mặc định từ `'chroma'`. |
| [38](../ai-service/rag_app/config.py#L38) | `postgres_dsn: SecretStr = SecretStr("")` | Khai báo `postgres_dsn` kiểu `SecretStr`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `SecretStr('')`. |
| [39](../ai-service/rag_app/config.py#L39) | `postgres_schema: str = Field(default="chatbot", pattern=r"^[a-z_][a-z0-9_]{0,62}$")` | Khai báo `postgres_schema` kiểu `str`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(default='chatbot', pattern='^[a-z_][a-z0-9_]{0,62}$')`. |
| [40](../ai-service/rag_app/config.py#L40) | `source_manifest: Path = ROOT / "config" / "sources.json"` | Khai báo `source_manifest` kiểu `Path`, đặt giá trị hoặc quy tắc mặc định từ `ROOT / 'config'` chia cho `'sources.json'`. |
| [41](../ai-service/rag_app/config.py#L41) | `top_k: int = Field(default=5, ge=1, le=10)` | Khai báo `top_k` kiểu `int`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(default=5, ge=1, le=10)`. |
| [42](../ai-service/rag_app/config.py#L42) | `chunk_tokens: int = Field(default=420, ge=100, le=1000)` | Khai báo `chunk_tokens` kiểu `int`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(default=420, ge=100, le=1000)`. |
| [43](../ai-service/rag_app/config.py#L43) | `chunk_overlap: int = Field(default=60, ge=0)` | Khai báo `chunk_overlap` kiểu `int`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(default=60, ge=0)`. |
| [44](../ai-service/rag_app/config.py#L44) | `openai_timeout: float = Field(default=45, ge=5, le=120)` | Khai báo `openai_timeout` kiểu `float`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(default=45, ge=5, le=120)`. |
| [45](../ai-service/rag_app/config.py#L45) | `openai_max_retries: int = Field(default=1, ge=0, le=3)` | Khai báo `openai_max_retries` kiểu `int`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(default=1, ge=0, le=3)`. |
| [46](../ai-service/rag_app/config.py#L46) | `rate_limit_per_minute: int = Field(default=20, ge=1, le=300)` | Khai báo `rate_limit_per_minute` kiểu `int`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(default=20, ge=1, le=300)`. |
| [47](../ai-service/rag_app/config.py#L47) | `history_retention_days: int = Field(default=7, ge=1, le=30)` | Khai báo `history_retention_days` kiểu `int`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(default=7, ge=1, le=30)`. |
| [48](../ai-service/rag_app/config.py#L48) | `min_dense_score: float = Field(default=0.3, ge=0, le=1)` | Khai báo `min_dense_score` kiểu `float`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(default=0.3, ge=0, le=1)`. |
| [49](../ai-service/rag_app/config.py#L49) | `jwt_public_key_path: Path \| None = None` | Khai báo `jwt_public_key_path` kiểu `Path \| None`, đặt giá trị hoặc quy tắc mặc định từ `None`, tức chưa có giá trị. |
| [50](../ai-service/rag_app/config.py#L50) | `jwt_issuer: str = ""` | Khai báo `jwt_issuer` kiểu `str`, đặt giá trị hoặc quy tắc mặc định từ `''`. |
| [51](../ai-service/rag_app/config.py#L51) | `jwt_audience: str = ""` | Khai báo `jwt_audience` kiểu `str`, đặt giá trị hoặc quy tắc mặc định từ `''`. |
| [52](../ai-service/rag_app/config.py#L52) | `food_api_base_url: str = ""` | Khai báo `food_api_base_url` kiểu `str`, đặt giá trị hoặc quy tắc mặc định từ `''`. |
| [53](../ai-service/rag_app/config.py#L53) | `meal_service_mode: Literal["disabled", "mock", "http"] = "disabled"` | Khai báo `meal_service_mode` kiểu `Literal['disabled', 'mock', 'http']`, đặt giá trị hoặc quy tắc mặc định từ `'disabled'`. |
| [54](../ai-service/rag_app/config.py#L54) | `meal_demo_dataset: Literal["mathematical", "named"] = "mathematical"` | Khai báo `meal_demo_dataset` kiểu `Literal['mathematical', 'named']`, đặt giá trị hoặc quy tắc mặc định từ `'mathematical'`. |
| [55](../ai-service/rag_app/config.py#L55) | `meal_api_base_url: str = ""` | Khai báo `meal_api_base_url` kiểu `str`, đặt giá trị hoặc quy tắc mặc định từ `''`. |
| [56](../ai-service/rag_app/config.py#L56) | `meal_api_timeout: float = Field(default=8, ge=1, le=30)` | Khai báo `meal_api_timeout` kiểu `float`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(default=8, ge=1, le=30)`. |
| [57](../ai-service/rag_app/config.py#L57) | `gateway_auth_url: str = ''` | Khai báo `gateway_auth_url` kiểu `str`, đặt giá trị hoặc quy tắc mặc định từ `''`. |
| [58](../ai-service/rag_app/config.py#L58) | `public_api_prefix: str = Field(default='', pattern=r'^(?:/[a-zA-Z0-9_-]+)*$')` | Khai báo `public_api_prefix` kiểu `str`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(default='', pattern='^(?:/[a-zA-Z0-9_-]+)*$')`. |
| [60](../ai-service/rag_app/config.py#L60) | `@model_validator(mode="before")` | Đăng ký hàm ngay dưới với Pydantic để nó chạy ở bước kiểm dữ liệu được khai báo. |
| [61](../ai-service/rag_app/config.py#L61) | `@classmethod` | Hàm nhận lớp qua `cls`. Có thể gọi bằng tên lớp. |

<a id="config-l62"></a>

### `Settings.empty_key_path` ở dòng 62

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [62](../ai-service/rag_app/config.py#L62) | `def empty_key_path(cls, values):` | Chuẩn hóa đường dẫn khóa là chuỗi rỗng về `None` trước bước kiểm kiểu. Điều này tránh coi một ô cấu hình chưa điền là đường dẫn thực. Khai báo hàm `empty_key_path()`. Đầu vào gồm `values`. |
| [63](../ai-service/rag_app/config.py#L63) | `if isinstance(values, dict) and values.get("jwt_public_key_path") == "":` | Chạy nhánh thụt vào bên dưới khi `isinstance(values, dict)` cho kết quả đúng hoặc tìm được dữ liệu và `values.get('jwt_public_key_path')` bằng `''`. |
| [64](../ai-service/rag_app/config.py#L64) | `values["jwt_public_key_path"] = None` | Lưu vào `values['jwt_public_key_path']` `None`, tức chưa có giá trị. |
| [65](../ai-service/rag_app/config.py#L65) | `return values` | Kết thúc hàm và trả `values`. |
| [67](../ai-service/rag_app/config.py#L67) | `@model_validator(mode="after")` | Đăng ký hàm ngay dưới với Pydantic để nó chạy ở bước kiểm dữ liệu được khai báo. |

<a id="config-l68"></a>

### `Settings.validate_config` ở dòng 68

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [68](../ai-service/rag_app/config.py#L68) | `def validate_config(self):` | Kiểm quy tắc giữa các trường sau khi Pydantic kiểm từng trường. Ví dụ phần chồng lấn phải nhỏ hơn độ dài đoạn. Khai báo hàm `validate_config()`. |
| [69](../ai-service/rag_app/config.py#L69) | `if self.chunk_overlap >= self.chunk_tokens:` | Chạy nhánh thụt vào bên dưới khi `self.chunk_overlap` lớn hơn hoặc bằng `self.chunk_tokens`. |
| [70](../ai-service/rag_app/config.py#L70) | `raise ValueError("CHUNK_OVERLAP phải nhỏ hơn CHUNK_TOKENS")` | Dừng đường chạy bình thường và phát lỗi `ValueError('CHUNK_OVERLAP phải nhỏ hơn CHUNK_TOKENS')`. |
| [71](../ai-service/rag_app/config.py#L71) | `for field in ("storage_dir", "source_manifest"):` | Lần lượt lấy `field` từ `('storage_dir', 'source_manifest')` và chạy cùng khối lệnh cho mỗi lượt. |
| [72](../ai-service/rag_app/config.py#L72) | `path = getattr(self, field)` | Lưu vào `path` kết quả đọc thuộc tính theo tên và có thể trả giá trị mặc định qua `getattr(self, field)`. |
| [73](../ai-service/rag_app/config.py#L73) | `if not path.is_absolute():` | Chạy nhánh thụt vào bên dưới khi `path.is_absolute()` rỗng hoặc sai theo cách Python đánh giá. |
| [74](../ai-service/rag_app/config.py#L74) | `setattr(self, field, ROOT / path)` | Gọi `setattr(self, field, ROOT / path)`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [75](../ai-service/rag_app/config.py#L75) | `if self.jwt_public_key_path and not self.jwt_public_key_path.is_absolute():` | Chạy nhánh thụt vào bên dưới khi `self.jwt_public_key_path` có giá trị được Python coi là đúng và `self.jwt_public_key_path.is_absolute()` rỗng hoặc sai theo cách Python đánh giá. |
| [76](../ai-service/rag_app/config.py#L76) | `self.jwt_public_key_path = ROOT / self.jwt_public_key_path` | Lưu vào `self.jwt_public_key_path` `ROOT` chia cho `self.jwt_public_key_path`. |
| [77–82](../ai-service/rag_app/config.py#L77) | `if self.app_env == "production" and not self.gateway_auth_url and not (` | Chạy nhánh thụt vào bên dưới khi `self.app_env` bằng `'production'` và `self.gateway_auth_url` rỗng hoặc sai theo cách Python đánh giá và `self.jwt_public_key_path and self.jwt_public_key_path.is_file() and s…` rỗng hoặc sai theo cách Python đánh giá. |
| [83](../ai-service/rag_app/config.py#L83) | `raise ValueError("Production cần JWT_PUBLIC_KEY_PATH, JWT_ISSUER, JWT_AUDIENCE từ…` | Dừng đường chạy bình thường và phát lỗi `ValueError('Production cần JWT_PUBLIC_KEY_PATH, JWT_ISSUER, JWT_AUDIENCE từ TV1')`. |
| [84](../ai-service/rag_app/config.py#L84) | `if self.food_api_base_url:` | Chạy nhánh thụt vào bên dưới khi `self.food_api_base_url` có giá trị được Python coi là đúng. |
| [85](../ai-service/rag_app/config.py#L85) | `from urllib.parse import urlparse` | Lấy `urlparse` từ `urllib.parse` để các đoạn bên dưới gọi trực tiếp. |
| [87](../ai-service/rag_app/config.py#L87) | `url = urlparse(self.food_api_base_url)` | Lưu vào `url` kết quả của lời gọi `urlparse(self.food_api_base_url)`. |
| [88–93](../ai-service/rag_app/config.py#L88) | `if ( url.scheme not in {"http", "https"}` | Chạy nhánh thụt vào bên dưới khi `url.scheme` không nằm trong `{'http', 'https'}` hoặc `url.netloc` rỗng hoặc sai theo cách Python đánh giá hoặc `url.username` có giá trị được Python coi là đúng hoặc `url.password` có giá trị được Python coi là đúng. |
| [94](../ai-service/rag_app/config.py#L94) | `raise ValueError("FOOD_API_BASE_URL không hợp lệ")` | Dừng đường chạy bình thường và phát lỗi `ValueError('FOOD_API_BASE_URL không hợp lệ')`. |
| [95](../ai-service/rag_app/config.py#L95) | `if self.meal_service_mode == "mock" and self.app_env != "development":` | Chạy nhánh thụt vào bên dưới khi `self.meal_service_mode` bằng `'mock'` và `self.app_env` khác `'development'`. |
| [96](../ai-service/rag_app/config.py#L96) | `raise ValueError("Dữ liệu thực đơn mẫu chỉ dùng ở development")` | Dừng đường chạy bình thường và phát lỗi `ValueError('Dữ liệu thực đơn mẫu chỉ dùng ở development')`. |
| [97](../ai-service/rag_app/config.py#L97) | `if self.gateway_auth_url:` | Chạy nhánh thụt vào bên dưới khi `self.gateway_auth_url` có giá trị được Python coi là đúng. |
| [98](../ai-service/rag_app/config.py#L98) | `from urllib.parse import urlparse` | Lấy `urlparse` từ `urllib.parse` để các đoạn bên dưới gọi trực tiếp. |
| [99](../ai-service/rag_app/config.py#L99) | `url = urlparse(self.gateway_auth_url)` | Lưu vào `url` kết quả của lời gọi `urlparse(self.gateway_auth_url)`. |
| [100–101](../ai-service/rag_app/config.py#L100) | `if (url.scheme not in {'http', 'https'} or not url.netloc or url.username or url.p…` | Chạy nhánh thụt vào bên dưới khi `url.scheme` không nằm trong `{'http', 'https'}` hoặc `url.netloc` rỗng hoặc sai theo cách Python đánh giá hoặc `url.username` có giá trị được Python coi là đúng hoặc `url.password` có giá trị được Python coi là đúng hoặc `url.query` có giá trị được Python coi là đúng hoặc `url.fragment` có giá trị được Python coi là đúng. |
| [102](../ai-service/rag_app/config.py#L102) | `raise ValueError('Identity URL is invalid')` | Dừng đường chạy bình thường và phát lỗi `ValueError('Identity URL is invalid')`. |
| [103](../ai-service/rag_app/config.py#L103) | `if self.app_env == 'production' and url.scheme != 'https':` | Chạy nhánh thụt vào bên dưới khi `self.app_env` bằng `'production'` và `url.scheme` khác `'https'`. |
| [104](../ai-service/rag_app/config.py#L104) | `raise ValueError('Production identity introspection requires HTTPS')` | Dừng đường chạy bình thường và phát lỗi `ValueError('Production identity introspection requires HTTPS')`. |
| [105](../ai-service/rag_app/config.py#L105) | `if self.meal_service_mode == "http":` | Chạy nhánh thụt vào bên dưới khi `self.meal_service_mode` bằng `'http'`. |
| [106](../ai-service/rag_app/config.py#L106) | `from urllib.parse import urlparse` | Lấy `urlparse` từ `urllib.parse` để các đoạn bên dưới gọi trực tiếp. |
| [108](../ai-service/rag_app/config.py#L108) | `url = urlparse(self.meal_api_base_url)` | Lưu vào `url` kết quả của lời gọi `urlparse(self.meal_api_base_url)`. |
| [109–110](../ai-service/rag_app/config.py#L109) | `if (url.scheme not in {"http", "https"} or not url.netloc or url.username` | Chạy nhánh thụt vào bên dưới khi `url.scheme` không nằm trong `{'http', 'https'}` hoặc `url.netloc` rỗng hoặc sai theo cách Python đánh giá hoặc `url.username` có giá trị được Python coi là đúng hoặc `url.password` có giá trị được Python coi là đúng hoặc `url.query` có giá trị được Python coi là đúng hoặc `url.fragment` có giá trị được Python coi là đúng. |
| [111](../ai-service/rag_app/config.py#L111) | `raise ValueError("MEAL_API_BASE_URL cần là địa chỉ backend cố định, không kèm quer…` | Dừng đường chạy bình thường và phát lỗi `ValueError('MEAL_API_BASE_URL cần là địa chỉ backend cố định, không kèm query/token')`. |
| [112](../ai-service/rag_app/config.py#L112) | `if self.app_env == "production" and url.scheme != "https":` | Chạy nhánh thụt vào bên dưới khi `self.app_env` bằng `'production'` và `url.scheme` khác `'https'`. |
| [113](../ai-service/rag_app/config.py#L113) | `raise ValueError("Kết nối hồ sơ/thực đơn production cần HTTPS")` | Dừng đường chạy bình thường và phát lỗi `ValueError('Kết nối hồ sơ/thực đơn production cần HTTPS')`. |
| [114](../ai-service/rag_app/config.py#L114) | `return self` | Kết thúc hàm và trả `self`. |
| [116](../ai-service/rag_app/config.py#L116) | `@property` | Cho phép đọc kết quả hàm như một thuộc tính, chẳng hạn `obj.gia_tri`. |

<a id="config-l117"></a>

### `Settings.has_key` ở dòng 117

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [117](../ai-service/rag_app/config.py#L117) | `def has_key(self) -> bool:` | Chọn khóa theo `answer_mode` và bỏ qua khóa trống hoặc chuỗi giữ chỗ. `create_app()` dùng kết quả để quyết định có tự tạo provider. Khai báo hàm `has_key()`. |
| [118](../ai-service/rag_app/config.py#L118) | `key = (self.gemini_api_key if self.answer_mode == 'gemini' else self.openai_api_ke…` | Lưu vào `key` kết quả bỏ khoảng trắng hai đầu theo mặc định qua `(self.gemini_api_key if self.answer_mode == 'gemini' else self.openai_api_key).get_secret_value().s…`. |
| [119](../ai-service/rag_app/config.py#L119) | `return bool(key) and key not in {"your_key_here", "key_cua_ban"}` | Kết thúc hàm và trả kết quả của `bool(key)`, `key not in {'your_key_here', 'key_cua_ban'}` theo thứ tự, dừng khi gặp vế rỗng hoặc sai. |
| [121](../ai-service/rag_app/config.py#L121) | `@property` | Cho phép đọc kết quả hàm như một thuộc tính, chẳng hạn `obj.gia_tri`. |

<a id="config-l122"></a>

### `Settings.active_model` ở dòng 122

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [122](../ai-service/rag_app/config.py#L122) | `def active_model(self) -> str:` | Khai báo hàm `active_model()`. |
| [123](../ai-service/rag_app/config.py#L123) | `return self.gemini_model if self.answer_mode == 'gemini' else self.openai_model` | Kết thúc hàm và trả `self.gemini_model` khi `self.answer_mode` bằng `'gemini'`, ngược lại lấy `self.openai_model`. |
| [125](../ai-service/rag_app/config.py#L125) | `@property` | Cho phép đọc kết quả hàm như một thuộc tính, chẳng hạn `obj.gia_tri`. |

<a id="config-l126"></a>

### `Settings.active_embedding_model` ở dòng 126

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [126](../ai-service/rag_app/config.py#L126) | `def active_embedding_model(self) -> str:` | Khai báo hàm `active_embedding_model()`. |
| [127](../ai-service/rag_app/config.py#L127) | `return self.gemini_embedding_model if self.embedding_mode == 'gemini' else self.em…` | Kết thúc hàm và trả `self.gemini_embedding_model` khi `self.embedding_mode` bằng `'gemini'`, ngược lại lấy `self.embedding_model`. |
| [129](../ai-service/rag_app/config.py#L129) | `@property` | Cho phép đọc kết quả hàm như một thuộc tính, chẳng hạn `obj.gia_tri`. |

<a id="config-l130"></a>

### `Settings.embedding_identity` ở dòng 130

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [130](../ai-service/rag_app/config.py#L130) | `def embedding_identity(self) -> str:` | Gắn định danh embedding với nhà cung cấp, tên model và với Gemini còn có số chiều và phiên bản kiểu truy xuất. `ChatService.chat()` so nó với index đã lưu. Khai báo hàm `embedding_identity()`. |
| [131](../ai-service/rag_app/config.py#L131) | `if self.embedding_mode == 'gemini':` | Chạy nhánh thụt vào bên dưới khi `self.embedding_mode` bằng `'gemini'`. |
| [132](../ai-service/rag_app/config.py#L132) | `return f'gemini:{self.gemini_embedding_model}:dims={self.gemini_embedding_dimensio…` | Kết thúc hàm và trả chuỗi định dạng `f'gemini:{self.gemini_embedding_model}:dims={self.gemini_embedding_dimensions}:retrieval-v1'` có chèn `self.gemini_embedding_model`, `self.gemini_embedding_dimensions`. |
| [133](../ai-service/rag_app/config.py#L133) | `return self.embedding_model` | Kết thúc hàm và trả `self.embedding_model`. |

[Về tài liệu chính](../HUONG_DAN_BAO_VE_CHATBOT.md)
