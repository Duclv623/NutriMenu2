# Bộ điều phối một lượt chat

[Về tài liệu chính](../HUONG_DAN_BAO_VE_CHATBOT.md)

[`service.py`](#module-service)

Cột **Dòng gốc** bám theo file Python. Một hàng có khoảng dòng là một câu lệnh trải trên nhiều dòng. Hàng có dấu ↳ giải thích chi tiết bên trong câu lệnh đó. Cột giữa là đoạn đầu để tìm nhanh. Dòng trống được bỏ qua.

<a id="module-service"></a>

## `service.py`

Đọc file này như một chuỗi ngã rẽ. Bắt đầu ở `chat()` dòng 299. Khi gặp `return self.finish_response(...)`, lượt đó chuyển sang bước hoàn tất ở dòng 1008 và bỏ qua các nhánh còn lại phía dưới. `response` được tạo một lần, sau đó mỗi nhánh điền nội dung, trạng thái và nguồn cần thiết.
Đường học nhanh là phiên và ngữ cảnh 299–402 → quy tắc an toàn 403–517 → tra cục bộ 519–601 → thực đơn 602–663 → tra bảng 702–870 → LLM/RAG 884–1006 → hoàn tất 1008–1080.

[Mở file gốc](../ai-service/rag_app/service.py) · 1118 dòng trong bản được đọc.

[`make_citations`](#service-l79) · [`validate_answer`](#service-l107) · [`ChatService`](#service-l127) · [`ChatService.__init__`](#service-l128) · [`ChatService.query_vector`](#service-l149) · [`ChatService.confirm_saved_meal`](#service-l166) · [`ChatService.transient_history`](#service-l192) · [`ChatService.remember_turn`](#service-l203) · [`ChatService.forget_session`](#service-l276) · [`ChatService.retriever`](#service-l282) · [`ChatService.profile_changed`](#service-l293) · [`ChatService.chat`](#service-l299) · [`ChatService.finish_response`](#service-l1008) · [`ChatService.meal_pending`](#service-l1083) · [`ChatService.cancel_meal_proposals`](#service-l1087) · [`ChatService.apply_meal_swap`](#service-l1101) · [`ChatService.record_generation`](#service-l1112)

**Các nhánh dài**

- [Chuẩn hóa câu, chọn ngôn ngữ và lấy chủ đề · dòng 329](#service-l329)
- [Chính sách, lời chào, hồ sơ và an toàn · dòng 403](#service-l403)
- [Các phép tra và câu trả lời chạy ngay trong Python · dòng 519](#service-l519)
- [Giao việc cho phần xử lý thực đơn · dòng 602](#service-l602)
- [Lập kế hoạch tra số liệu và tra nguồn bổ sung · dòng 702](#service-l702)
- [Tra bảng thành phần và chọn bản ghi · dòng 745](#service-l745)
- [Lập cách trả lời bằng mô hình · dòng 887](#service-l887)
- [Tìm bằng chứng, sinh câu và kiểm đáp án · dòng 944](#service-l944)
- [Phát văn bản, ghi lịch sử và giữ ngữ cảnh · dòng 1054](#service-l1054)

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [1](../ai-service/rag_app/service.py#L1) | `import logging` | Nạp `logging` để dùng trong file này. |
| [2](../ai-service/rag_app/service.py#L2) | `import re` | Nạp `re` để dùng trong file này. |
| [3](../ai-service/rag_app/service.py#L3) | `import threading` | Nạp `threading` để dùng trong file này. |
| [4](../ai-service/rag_app/service.py#L4) | `import time` | Nạp `time` để dùng trong file này. |
| [5](../ai-service/rag_app/service.py#L5) | `from collections import OrderedDict` | Lấy `OrderedDict` từ `collections` để các đoạn bên dưới gọi trực tiếp. |
| [6](../ai-service/rag_app/service.py#L6) | `from uuid import uuid4` | Lấy `uuid4` từ `uuid` để các đoạn bên dưới gọi trực tiếp. |
| [8](../ai-service/rag_app/service.py#L8) | `from rag_app.chat_language import ENGLISH_WARNINGS, reply_language` | Lấy `ENGLISH_WARNINGS`, `reply_language` từ [`chat_language.py`](../ai-service/rag_app/chat_language.py) để các đoạn bên dưới gọi trực tiếp. |
| [9](../ai-service/rag_app/service.py#L9) | `from rag_app.chroma_index import ChromaIndexError` | Lấy `ChromaIndexError` từ [`chroma_index.py`](../ai-service/rag_app/chroma_index.py) để các đoạn bên dưới gọi trực tiếp. |
| [10](../ai-service/rag_app/service.py#L10) | `from rag_app.config import Settings` | Lấy `Settings` từ [`config.py`](../ai-service/rag_app/config.py) để các đoạn bên dưới gọi trực tiếp. |
| [11–19](../ai-service/rag_app/service.py#L11) | `from rag_app.conversation import ( active_topic_history,` | Lấy `active_topic_history`, `switches_to_self`, `describes_relative_condition`, `is_contextual_followup`, `is_portion_description`, `starts_new_topic`, `topic_for_turn` từ [`conversation.py`](../ai-service/rag_app/conversation.py) để các đoạn bên dưới gọi trực tiếp. |
| [20–27](../ai-service/rag_app/service.py#L20) | `from rag_app.cooking_reference import ( COOKING_SOURCE_IDS,` | Lấy `COOKING_SOURCE_IDS`, `GROUND_MEAT_TEMPERATURE`, `USDA_GROUND_MEAT`, `cooking_reference_reply`, `direct_cooking_revision`, `uses_ground_meat` từ [`cooking_reference.py`](../ai-service/rag_app/cooking_reference.py) để các đoạn bên dưới gọi trực tiếp. |
| [28](../ai-service/rag_app/service.py#L28) | `from rag_app.dialogue import context_response` | Lấy `context_response` từ [`dialogue.py`](../ai-service/rag_app/dialogue.py) để các đoạn bên dưới gọi trực tiếp. |
| [29](../ai-service/rag_app/service.py#L29) | `from rag_app.domain import ChatRequest, ChatResponse, Citation, GeneratedAnswer, H…` | Lấy `ChatRequest`, `ChatResponse`, `Citation`, `GeneratedAnswer`, `Hit` từ [`domain.py`](../ai-service/rag_app/domain.py) để các đoạn bên dưới gọi trực tiếp. |
| [30](../ai-service/rag_app/service.py#L30) | `from rag_app.energy_reference import is_daily_energy_question, reference_reply` | Lấy `is_daily_energy_question`, `reference_reply` từ [`energy_reference.py`](../ai-service/rag_app/energy_reference.py) để các đoạn bên dưới gọi trực tiếp. |
| [31](../ai-service/rag_app/service.py#L31) | `from rag_app.food_data import food_hits, format_energy_comparison, get_catalog` | Lấy `food_hits`, `format_energy_comparison`, `get_catalog` từ [`food_data.py`](../ai-service/rag_app/food_data.py) để các đoạn bên dưới gọi trực tiếp. |
| [32](../ai-service/rag_app/service.py#L32) | `from rag_app.history_store import HistoryStoreError, record_meal_confirmation` | Lấy `HistoryStoreError`, `record_meal_confirmation` từ [`history_store.py`](../ai-service/rag_app/history_store.py) để các đoạn bên dưới gọi trực tiếp. |
| [33](../ai-service/rag_app/service.py#L33) | `from rag_app.meal_chat import handle_meal_chat, meal_action, pending_meal, saved_d…` | Lấy `handle_meal_chat`, `meal_action`, `pending_meal`, `saved_day_nutrition` từ [`meal_chat.py`](../ai-service/rag_app/meal_chat.py) để các đoạn bên dưới gọi trực tiếp. |
| [34](../ai-service/rag_app/service.py#L34) | `from rag_app.meal_gateway import MealServiceError, create_meal_gateway` | Lấy `MealServiceError`, `create_meal_gateway` từ [`meal_gateway.py`](../ai-service/rag_app/meal_gateway.py) để các đoạn bên dưới gọi trực tiếp. |
| [35](../ai-service/rag_app/service.py#L35) | `from rag_app.meal_models import MealContext` | Lấy `MealContext` từ [`meal_models.py`](../ai-service/rag_app/meal_models.py) để các đoạn bên dưới gọi trực tiếp. |
| [36–41](../ai-service/rag_app/service.py#L36) | `from rag_app.nutrition_reference import ( label_calculation,` | Lấy `label_calculation`, `published_portion_energy`, `nutrition_reference_reply`, `nutrition_reference_topic` từ [`nutrition_reference.py`](../ai-service/rag_app/nutrition_reference.py) để các đoạn bên dưới gọi trực tiếp. |
| [42](../ai-service/rag_app/service.py#L42) | `from rag_app.provider import BackendProfileQuestion, Provider, ProviderFailure, re…` | Lấy `BackendProfileQuestion`, `Provider`, `ProviderFailure`, `redact` từ [`provider.py`](../ai-service/rag_app/provider.py) để các đoạn bên dưới gọi trực tiếp. |
| [43](../ai-service/rag_app/service.py#L43) | `from rag_app.chat_stream import active_reply, checked_answer_parts` | Lấy `active_reply`, `checked_answer_parts` từ [`chat_stream.py`](../ai-service/rag_app/chat_stream.py) để các đoạn bên dưới gọi trực tiếp. |
| [44](../ai-service/rag_app/service.py#L44) | `from rag_app.retrieval import Retriever, fold` | Lấy `Retriever`, `fold` từ [`retrieval.py`](../ai-service/rag_app/retrieval.py) để các đoạn bên dưới gọi trực tiếp. |
| [45–50](../ai-service/rag_app/service.py#L45) | `from rag_app.routing import ( constrain_plan,` | Lấy `constrain_plan`, `culinary_request`, `direct_text_is_allowed`, `label_reading_request` từ [`routing.py`](../ai-service/rag_app/routing.py) để các đoạn bên dưới gọi trực tiếp. |
| [51–64](../ai-service/rag_app/service.py#L51) | `from rag_app.safety import ( DISCLAIMER,` | Lấy `DISCLAIMER`, `classify`, `emergency_answer`, `is_diagnosis_request`, `is_elliptical_intake_followup`, `is_glycemic_comparison`, `is_intake_advice`, `is_intake_quantity_request`, `outside_nutrition_scope`, `requests_internal_instructions`, `social_answer`, `static_answer` từ [`safety.py`](../ai-service/rag_app/safety.py) để các đoạn bên dưới gọi trực tiếp. |
| [65](../ai-service/rag_app/service.py#L65) | `from rag_app.store import Store` | Lấy `Store` từ [`store.py`](../ai-service/rag_app/store.py) để các đoạn bên dưới gọi trực tiếp. |
| [66](../ai-service/rag_app/service.py#L66) | `from rag_app.supplements import SupplementCatalog` | Lấy `SupplementCatalog` từ [`supplements.py`](../ai-service/rag_app/supplements.py) để các đoạn bên dưới gọi trực tiếp. |
| [68](../ai-service/rag_app/service.py#L68) | `logger = logging.getLogger(__name__)` | Lưu vào `logger` kết quả của lời gọi `logging.getLogger(__name__)`. |
| [69–70](../ai-service/rag_app/service.py#L69) | `ENGLISH_DISCLAIMER = ("This information is for nutrition education. Consult a doct…` | Lưu vào `ENGLISH_DISCLAIMER` chuỗi bắt đầu bằng `'This information is for nutrition education. Consult a doctor or die…`. |
| [71](../ai-service/rag_app/service.py#L71) | `ENGLISH_LIMITED_ANSWER = "I don't have enough verified information to answer this…` | Lưu vào `ENGLISH_LIMITED_ANSWER` `"I don't have enough verified information to answer this question."`. |
| [72](../ai-service/rag_app/service.py#L72) | `ENGLISH_GREETING = "Hi! I can help with nutrition questions, food labels, and your…` | Lưu vào `ENGLISH_GREETING` `'Hi! I can help with nutrition questions, food labels, and your saved…`. |
| [73–76](../ai-service/rag_app/service.py#L73) | `ENGLISH_SAFETY_ANSWERS = { "medication": "Do not stop or change your diabetes medi…` | Lưu vào `ENGLISH_SAFETY_ANSWERS` từ điển có `'medication'` lấy từ `'Do not stop or change your diabetes medica…`, `'special_population'` lấy từ `'This situation requires individual guidanc…`. |

<a id="service-l79"></a>

### `make_citations` ở dòng 79

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [79](../ai-service/rag_app/service.py#L79) | `def make_citations(hits: list[Hit]) -> list[Citation]:` | Biến danh sách `Hit` thành nguồn mà UI có thể hiện. Số thứ tự trong danh sách được dùng tạo C1, C2… và phải khớp thứ tự nguồn đưa vào provider. Khai báo hàm `make_citations()`. Đầu vào gồm `hits` là các đoạn hoặc bản ghi có điểm tìm kiếm. |
| [80–104](../ai-service/rag_app/service.py#L80) | `return [ Citation(` | Kết thúc hàm và trả danh sách tạo từ giá trị `Citation(id=f'C{i}', chunk_id=h.chunk.id, source_id=h.chunk.source_id…` khi duyệt `(i, h)` trong `enumerate(hits, 1)`. |
| [82](../ai-service/rag_app/service.py#L82) | `id=f"C{i}",` | ↳ Đưa tham số `id` vào cùng lời gọi. Giá trị là chuỗi định dạng `f'C{i}'` có chèn `i`. |
| [83](../ai-service/rag_app/service.py#L83) | `chunk_id=h.chunk.id,` | ↳ Đưa tham số `chunk_id` vào cùng lời gọi. Giá trị là `h.chunk.id`. |
| [84](../ai-service/rag_app/service.py#L84) | `source_id=h.chunk.source_id,` | ↳ Đưa tham số `source_id` vào cùng lời gọi. Giá trị là `h.chunk.source_id`. |
| [85](../ai-service/rag_app/service.py#L85) | `title=h.chunk.title,` | ↳ Đưa tham số `title` vào cùng lời gọi. Giá trị là `h.chunk.title`. |
| [86](../ai-service/rag_app/service.py#L86) | `section=h.chunk.section,` | ↳ Đưa tham số `section` vào cùng lời gọi. Giá trị là `h.chunk.section`. |
| [87](../ai-service/rag_app/service.py#L87) | `pdf_pages=h.chunk.pages,` | ↳ Đưa tham số `pdf_pages` vào cùng lời gọi. Giá trị là `h.chunk.pages`. |
| [88](../ai-service/rag_app/service.py#L88) | `printed_pages=h.chunk.printed_pages,` | ↳ Đưa tham số `printed_pages` vào cùng lời gọi. Giá trị là `h.chunk.printed_pages`. |
| [89](../ai-service/rag_app/service.py#L89) | `quote=h.chunk.text,` | ↳ Đưa tham số `quote` vào cùng lời gọi. Giá trị là `h.chunk.text`. |
| [90](../ai-service/rag_app/service.py#L90) | `source_url=h.chunk.source_url,` | ↳ Đưa tham số `source_url` vào cùng lời gọi. Giá trị là `h.chunk.source_url`. |
| [91–97](../ai-service/rag_app/service.py#L91) | `document_url=(f"/api/documents/{h.chunk.source_id}/pdf#page={h.chunk.pages[0]}"` | Chọn URL theo loại nguồn. Ví dụ PDF mở tại trang của đoạn, dữ liệu thực phẩm mở preview bản ghi, các nguồn văn bản khác mở đoạn theo ID trong HTML. |
| [98](../ai-service/rag_app/service.py#L98) | `year=h.chunk.year,` | ↳ Đưa tham số `year` vào cùng lời gọi. Giá trị là `h.chunk.year`. |
| [99](../ai-service/rag_app/service.py#L99) | `version=h.chunk.version,` | ↳ Đưa tham số `version` vào cùng lời gọi. Giá trị là `h.chunk.version`. |
| [100](../ai-service/rag_app/service.py#L100) | `document_format=h.chunk.document_format,` | ↳ Đưa tham số `document_format` vào cùng lời gọi. Giá trị là `h.chunk.document_format`. |
| [101](../ai-service/rag_app/service.py#L101) | `locators=h.chunk.locators,` | ↳ Đưa tham số `locators` vào cùng lời gọi. Giá trị là `h.chunk.locators`. |

<a id="service-l107"></a>

### `validate_answer` ở dòng 107

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [107](../ai-service/rag_app/service.py#L107) | `def validate_answer(generated: GeneratedAnswer, citations: list[Citation]):` | Kiểm toàn bộ nội dung cuối một lần trước khi đưa ra API. Công việc review từng khối và chọn phần có bằng chứng đã diễn ra ở provider. Khai báo hàm `validate_answer()`. Đầu vào gồm `generated` là kết quả do bước tạo câu trả về, `citations` là danh sách trích dẫn. |
| [108–112](../ai-service/rag_app/service.py#L108) | `"""Final atomic guard; semantic partial acceptance belongs to the provider review.` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [113](../ai-service/rag_app/service.py#L113) | `available = {c.id: c for c in citations}` | Dựng bảng tra mã trích dẫn. Khi khối trả C2, mã chỉ lấy nguồn C2 từ danh sách do hệ thống biết. |
| [114](../ai-service/rag_app/service.py#L114) | `if not generated.supported or not generated.blocks:` | Nếu provider đã đánh dấu thiếu căn cứ hoặc không có khối nào, trả `None` để nhánh gọi biết chưa có câu trả lời có thể sử dụng. |
| [115](../ai-service/rag_app/service.py#L115) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [116](../ai-service/rag_app/service.py#L116) | `blocks, used, rejection = checked_answer_parts(generated.blocks, available)` | Cùng một bộ quy tắc từ `chat_stream.py` được dùng cho nội dung phát dần và kết quả cuối, để tránh phát khối bị chặn bởi lớp còn lại chỉ vì cách trình bày. |
| [117](../ai-service/rag_app/service.py#L117) | `if rejection:` | Chạy nhánh thụt vào bên dưới khi `rejection` có giá trị được Python coi là đúng. |
| [118](../ai-service/rag_app/service.py#L118) | `logger.warning('answer_rejected reason=%s', rejection)` | Ghi sự kiện vận hành bằng `logger.warning('answer_rejected reason=%s', rejection)`. |
| [119](../ai-service/rag_app/service.py#L119) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [120–121](../ai-service/rag_app/service.py#L120) | `# This is a system statement about the checked answer's limits, not an` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [122](../ai-service/rag_app/service.py#L122) | `if 'intake_suitability_decision' in (generated._grounding_review or {}).get('unres…` | Nếu review còn đánh dấu quyết định phù hợp với cá nhân chưa giải được, thêm câu thông báo rõ giới hạn ở đầu đáp án. |
| [123](../ai-service/rag_app/service.py#L123) | `blocks.insert(0, 'Mình chưa đủ căn cứ từ các đoạn trích đã kiểm tra để kết luận mó…` | Gọi `blocks.insert(0, 'Mình chưa đủ căn cứ từ các đoạn trích đã kiểm tra để kết luận món này phù hợp riêng c…`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [124](../ai-service/rag_app/service.py#L124) | `return "\n\n".join(blocks), [available[i] for i in dict.fromkeys(used)]` | Kết thúc hàm và trả bộ giá trị `('\n\n'.join(blocks), [available[i] for i in dict.fromkeys(used)])`. |

<a id="service-l127"></a>

### `ChatService` ở dòng 127

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [127](../ai-service/rag_app/service.py#L127) | `class ChatService:` | Khai báo lớp `ChatService` để nhóm trường dữ liệu hoặc các hàm liên quan. |

<a id="service-l128"></a>

### `ChatService.__init__` ở dòng 128

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [128](../ai-service/rag_app/service.py#L128) | `def __init__(self, settings: Settings, store: Store, provider: Provider \| None = N…` | Ghép cấu hình, kho dữ liệu, provider, gateway, catalog và bộ khóa dùng trong đối tượng `ChatService`. Khai báo hàm `__init__()`. Đầu vào gồm `settings` là cấu hình dịch vụ, `store` là đầu mối làm việc với kho dữ liệu, `provider` là cầu nối tới mô hình, `meal_gateway`. |
| [129](../ai-service/rag_app/service.py#L129) | `self.settings = settings` | Gán `self.settings` bằng `settings` để giữ cấu hình dịch vụ. |
| [130](../ai-service/rag_app/service.py#L130) | `self.store = store` | Gán `self.store` bằng `store` để giữ đầu mối làm việc với kho dữ liệu. |
| [131](../ai-service/rag_app/service.py#L131) | `self.provider = provider` | Gán `self.provider` bằng `provider` để giữ cầu nối tới mô hình. |
| [132](../ai-service/rag_app/service.py#L132) | `self.meals = meal_gateway if meal_gateway is not None else create_meal_gateway(set…` | Dùng gateway đã truyền vào nếu có. Test có thể đưa gateway giả, còn đường chạy thông thường chọn adapter theo `Settings`. |
| [133](../ai-service/rag_app/service.py#L133) | `self.foods = get_catalog()` | Lưu vào `self.foods` kết quả của lời gọi `get_catalog()`. |
| [134](../ai-service/rag_app/service.py#L134) | `self.supplements = SupplementCatalog()` | Lưu vào `self.supplements` đối tượng `SupplementCatalog()`. |
| [135](../ai-service/rag_app/service.py#L135) | `self._retriever = None` | Lưu vào `self._retriever` `None`, tức chưa có giá trị. |
| [136](../ai-service/rag_app/service.py#L136) | `self._retriever_lock = threading.Lock()` | Lưu vào `self._retriever_lock` đối tượng `threading.Lock()`. |
| [137](../ai-service/rag_app/service.py#L137) | `self._profile_epochs = {}` | Lưu vào `self._profile_epochs` từ điển rỗng `{}`. |
| [138](../ai-service/rag_app/service.py#L138) | `self._session_profile_epochs = {}` | Lưu vào `self._session_profile_epochs` từ điển rỗng `{}`. |
| [139](../ai-service/rag_app/service.py#L139) | `self._transient = {}` | Lưu vào `self._transient` từ điển rỗng `{}`. |
| [140](../ai-service/rag_app/service.py#L140) | `self._session_lock = threading.Lock()` | Lưu vào `self._session_lock` đối tượng `threading.Lock()`. |
| [141](../ai-service/rag_app/service.py#L141) | `self._meal_edit_lock = threading.RLock()` | Lưu vào `self._meal_edit_lock` đối tượng `threading.RLock()`. |
| [142](../ai-service/rag_app/service.py#L142) | `self._revoked_meal_proposals = {}` | Lưu vào `self._revoked_meal_proposals` từ điển rỗng `{}`. |
| [143](../ai-service/rag_app/service.py#L143) | `self._meal_profile_blocks = {}` | Lưu vào `self._meal_profile_blocks` từ điển rỗng `{}`. |
| [144–145](../ai-service/rag_app/service.py#L144) | `# Only vectors are reused; knowledge answers use the real API.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [146](../ai-service/rag_app/service.py#L146) | `self._query_vectors = OrderedDict()` | Lưu vào `self._query_vectors` đối tượng `OrderedDict()`. |
| [147](../ai-service/rag_app/service.py#L147) | `self._query_vector_lock = threading.Lock()` | Lưu vào `self._query_vector_lock` đối tượng `threading.Lock()`. |

<a id="service-l149"></a>

### `ChatService.query_vector` ở dòng 149

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [149](../ai-service/rag_app/service.py#L149) | `def query_vector(self, query):` | Embedding câu hỏi được tái sử dụng trong thời gian ngắn. Khóa cache là hàm băm câu hỏi và cấu hình embedding, còn giá trị cache là vector. Khai báo hàm `query_vector()`. Đầu vào gồm `query` là câu đang dùng để xử lý. |
| [150](../ai-service/rag_app/service.py#L150) | `import hashlib` | Nạp `hashlib` để dùng trong file này. |
| [151](../ai-service/rag_app/service.py#L151) | `key = hashlib.sha256((self.settings.embedding_identity + '\0' + query).encode()).h…` | Lưu vào `key` kết quả của lời gọi `hashlib.sha256((self.settings.embedding_identity + '\x00' + query).encode()).hexdigest()`. |
| [152](../ai-service/rag_app/service.py#L152) | `now = time.monotonic()` | Lưu vào `now` kết quả lấy mốc đồng hồ tăng đều để tính thời hạn qua `time.monotonic()`. |
| [153](../ai-service/rag_app/service.py#L153) | `with self._query_vector_lock:` | Lấy khóa `self._query_vector_lock` để bảo vệ trạng thái dùng chung bên dưới. Ra khỏi khối thì nhả khóa. |
| [154](../ai-service/rag_app/service.py#L154) | `cached = self._query_vectors.get(key)` | Lưu vào `cached` giá trị của khóa `key` trong `self._query_vectors`, thiếu khóa thì nhận `None`. |
| [155](../ai-service/rag_app/service.py#L155) | `if cached and now - cached[0] < 600:` | Dùng vector đã có trong 600 giây và đánh dấu cache hit. Thời điểm được so bằng đồng hồ `monotonic` để thay đổi giờ máy không ảnh hưởng TTL. |
| [156](../ai-service/rag_app/service.py#L156) | `self._query_vectors.move_to_end(key)` | Gọi `self._query_vectors.move_to_end(key)`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [157](../ai-service/rag_app/service.py#L157) | `return cached[1], True` | Kết thúc hàm và trả bộ giá trị `(cached[1], True)`. |
| [158](../ai-service/rag_app/service.py#L158) | `vector = self.provider.embed([query])[0]` | Lưu vào `vector` phần tử có khóa hoặc chỉ số `0` trong `self.provider.embed([query])`. |
| [159](../ai-service/rag_app/service.py#L159) | `with self._query_vector_lock:` | Lấy khóa `self._query_vector_lock` để bảo vệ trạng thái dùng chung bên dưới. Ra khỏi khối thì nhả khóa. |
| [160](../ai-service/rag_app/service.py#L160) | `self._query_vectors[key] = (time.monotonic(), vector)` | Lưu vào `self._query_vectors[key]` bộ giá trị `(time.monotonic(), vector)`. |
| [161](../ai-service/rag_app/service.py#L161) | `self._query_vectors.move_to_end(key)` | Gọi `self._query_vectors.move_to_end(key)`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [162](../ai-service/rag_app/service.py#L162) | `while len(self._query_vectors) > 128:` | Lặp khối bên dưới trong khi `len(self._query_vectors)` lớn hơn `128`. |
| [163](../ai-service/rag_app/service.py#L163) | `self._query_vectors.popitem(last=False)` | Gọi `self._query_vectors.popitem(last=False)`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [164](../ai-service/rag_app/service.py#L164) | `return vector, False` | Kết thúc hàm và trả bộ giá trị `(vector, False)`. |

<a id="service-l166"></a>

### `ChatService.confirm_saved_meal` ở dòng 166

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [166](../ai-service/rag_app/service.py#L166) | `def confirm_saved_meal(self, owner, session, message, receipt, authorization):` | Xác nhận biên nhận bằng cách đọc lại thực đơn thật từ Java. Việc này diễn ra sau khi yêu cầu tạo hoặc đổi món đã được ghi tại hệ thống thực đơn. Khai báo hàm `confirm_saved_meal()`. Đầu vào gồm `owner` là chủ tài khoản đã xác minh, `session` là phiên chat, `message`, `receipt` là biên nhận về thực đơn đã lưu, `authorization` là thông tin xác thực chuyển tiếp. |
| [167](../ai-service/rag_app/service.py#L167) | `plan = self.meals.snapshot(owner, authorization, receipt.plan_id).plan` | Đọc bản chính theo `receipt.plan_id`. ID và số phiên bản bên dưới phải khớp mã do giao diện gửi thì mới cập nhật lời xác nhận trong chat. |
| [168](../ai-service/rag_app/service.py#L168) | `if plan.id != receipt.plan_id:` | Chạy nhánh thụt vào bên dưới khi `plan.id` khác `receipt.plan_id`. |
| [169](../ai-service/rag_app/service.py#L169) | `raise ValueError("Không xác nhận được đúng thực đơn.")` | Dừng đường chạy bình thường và phát lỗi `ValueError('Không xác nhận được đúng thực đơn.')`. |
| [170](../ai-service/rag_app/service.py#L170) | `additional = []` | Lưu vào `additional` danh sách rỗng. |
| [171](../ai-service/rag_app/service.py#L171) | `for reference in receipt.additional_plans:` | Lần lượt lấy `reference` từ `receipt.additional_plans` và chạy cùng khối lệnh cho mỗi lượt. |
| [172](../ai-service/rag_app/service.py#L172) | `other = self.meals.snapshot(owner, authorization, reference.plan_id).plan` | Gán `other` bằng `self.meals.snapshot(owner, authorization, reference.plan_id).plan` để giữ thực đơn hoặc cấu hình cho thao tác hiện tại. |
| [173](../ai-service/rag_app/service.py#L173) | `if other.id != reference.plan_id or other.version != reference.version:` | Chạy nhánh thụt vào bên dưới khi `other.id` khác `reference.plan_id` hoặc `other.version` khác `reference.version`. |
| [174](../ai-service/rag_app/service.py#L174) | `raise ValueError("Không xác nhận được phiên bản thực đơn đã tạo.")` | Dừng đường chạy bình thường và phát lỗi `ValueError('Không xác nhận được phiên bản thực đơn đã tạo.')`. |
| [175](../ai-service/rag_app/service.py#L175) | `additional.append(other)` | Thêm một phần tử vào cuối danh sách bằng `additional.append(other)`. |
| [176](../ai-service/rag_app/service.py#L176) | `history = self.transient_history(owner, session)` | Lưu vào `history` kết quả tra các lượt đang giữ trong RAM và kiểm chủ phiên qua `self.transient_history(owner, session)`. |
| [177](../ai-service/rag_app/service.py#L177) | `turn = next((t for t in history or [] if str(t.get("id")) == message), None)` | Lưu vào `turn` kết quả của lời gọi `next((t for t in history or [] if str(t.get('id')) == message), None)`. |
| [178](../ai-service/rag_app/service.py#L178) | `if not turn or turn["response"].get("history_saved"):` | Chạy nhánh thụt vào bên dưới khi `turn` rỗng hoặc sai theo cách Python đánh giá hoặc `turn['response'].get('history_saved')` cho kết quả đúng hoặc tìm được dữ liệu. |
| [179](../ai-service/rag_app/service.py#L179) | `self.store.history_db.confirm_meal(owner, session, message, plan, receipt, additio…` | Ghi biên nhận thực đơn vào đúng tin nhắn bằng `self.store.history_db.confirm_meal(owner, session, message, plan, receipt, additional)`. |
| [180](../ai-service/rag_app/service.py#L180) | `if not turn:` | Chạy nhánh thụt vào bên dưới khi `turn` rỗng hoặc sai theo cách Python đánh giá. |
| [181](../ai-service/rag_app/service.py#L181) | `return` | Kết thúc hàm và trả không có giá trị. |
| [182](../ai-service/rag_app/service.py#L182) | `with self._session_lock:` | Lấy khóa `self._session_lock` để bảo vệ trạng thái dùng chung bên dưới. Ra khỏi khối thì nhả khóa. |
| [183](../ai-service/rag_app/service.py#L183) | `result = turn["response"]` | Lưu vào `result` phần tử có khóa hoặc chỉ số `'response'` trong `turn`. |
| [184](../ai-service/rag_app/service.py#L184) | `if not result.get("meal_result"):` | Chạy nhánh thụt vào bên dưới khi `result.get('meal_result')` rỗng hoặc sai theo cách Python đánh giá. |
| [185–186](../ai-service/rag_app/service.py#L185) | `result["meal_result"] = {"editor": result.get("meal_editor"),` | Lưu vào `result['meal_result']` từ điển có `'editor'` lấy từ `result.get('meal_editor')`, `'generation'` lấy từ `result.get('generation')`. |
| [187](../ai-service/rag_app/service.py#L187) | `record_meal_confirmation(result, plan, receipt, additional)` | Gọi `record_meal_confirmation(result, plan, receipt, additional)`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [188–190](../ai-service/rag_app/service.py#L188) | `result.update(meal_context=result["meal_result"]["context"], meal_view="applied",` | Gộp các giá trị mới và ghi đè khóa đã có bằng `result.update(meal_context=result['meal_result']['context'], meal_view='applied', generation=None,…`. |

<a id="service-l192"></a>

### `ChatService.transient_history` ở dòng 192

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [192](../ai-service/rag_app/service.py#L192) | `def transient_history(self, owner, session):` | Đọc ngữ cảnh tạm theo ID phiên, dọn bản hết hạn 30 phút và kiểm tài khoản sở hữu phiên trước khi trả dữ liệu. Khai báo hàm `transient_history()`. Đầu vào gồm `owner` là chủ tài khoản đã xác minh, `session` là phiên chat. |
| [193](../ai-service/rag_app/service.py#L193) | `with self._session_lock:` | Lấy khóa `self._session_lock` để bảo vệ trạng thái dùng chung bên dưới. Ra khỏi khối thì nhả khóa. |
| [194](../ai-service/rag_app/service.py#L194) | `now = time.monotonic()` | Lưu vào `now` kết quả lấy mốc đồng hồ tăng đều để tính thời hạn qua `time.monotonic()`. |
| [195](../ai-service/rag_app/service.py#L195) | `self._transient = {sid: value for sid, value in self._transient.items() if now - v…` | Lưu vào `self._transient` từ điển tạo từ khóa `sid` và giá trị `value` khi duyệt `(sid, value)` trong `self._transient.items()` và chỉ lấy phần thỏa `now - value[1]` nhỏ hơn `1800`. |
| [196](../ai-service/rag_app/service.py#L196) | `value = self._transient.get(str(session))` | Lưu vào `value` giá trị của khóa `str(session)` trong `self._transient`, thiếu khóa thì nhận `None`. |
| [197](../ai-service/rag_app/service.py#L197) | `if value is not None:` | Chạy nhánh thụt vào bên dưới khi `value` khác giá trị `None`. |
| [198](../ai-service/rag_app/service.py#L198) | `if value[0] != owner:` | Chạy nhánh thụt vào bên dưới khi `value[0]` khác `owner`. |
| [199](../ai-service/rag_app/service.py#L199) | `raise PermissionError('Session không tồn tại hoặc không thuộc người dùng')` | Dừng đường chạy bình thường và phát lỗi `PermissionError('Session không tồn tại hoặc không thuộc người dùng')`. |
| [200](../ai-service/rag_app/service.py#L200) | `return list(value[2])` | Kết thúc hàm và trả kết quả của lời gọi `list(value[2])`. |
| [201](../ai-service/rag_app/service.py#L201) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |

<a id="service-l203"></a>

### `ChatService.remember_turn` ở dòng 203

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [203–205](../ai-service/rag_app/service.py#L203) | `def remember_turn(self, owner, session, history, query, response, *, session_saved…` | Tạo một bản lượt chat rút gọn để hiểu câu hỏi sau, như tên món đã chọn, ngữ cảnh thực đơn hoặc câu hỏi làm rõ. Khai báo hàm `remember_turn()`. Đầu vào gồm `owner` là chủ tài khoản đã xác minh, `session` là phiên chat, `history` là các lượt chat trước, `query` là câu đang dùng để xử lý, `response` là gói phản hồi, `session_saved`. |
| [206](../ai-service/rag_app/service.py#L206) | `result = response.food_result` | Gán `result` bằng `response.food_result` để giữ kết quả tra bảng thực phẩm. |
| [207–211](../ai-service/rag_app/service.py#L207) | `context = None if result is None else { 'request': result.get('request'), 'unresol…` | Lưu vào `context` `None` khi `result` chính là `None`, ngược lại lấy `{'request': result.get('request'), 'unresolved': result.get('unresolv…`. |
| [212](../ai-service/rag_app/service.py#L212) | `reference=response.reference_result` | Gán `reference` bằng `response.reference_result` để giữ kết quả tra nguồn bổ sung. |
| [213–215](../ai-service/rag_app/service.py#L213) | `ref_context=None if reference is None else { 'domain':reference['domain'],'request…` | Lưu vào `ref_context` `None` khi `reference` chính là `None`, ngược lại lấy `{'domain': reference['domain'], 'request': reference['request'], 'unr…`. |
| [216](../ai-service/rag_app/service.py#L216) | `topic = topic_for_turn(query, history)` | Lưu vào `topic` kết quả xác định chủ đề cần ghi nhớ cho lượt hiện tại qua `topic_for_turn(query, history)`. |
| [217–239](../ai-service/rag_app/service.py#L217) | `turn = {'id': str(response.message_id), 'question': query, 'topic': topic[:1000],…` | Lưu vào `turn` từ điển có `'id'` lấy từ `str(response.message_id)`, `'question'` lấy từ `query`, `'topic'` lấy từ `topic[:1000]`, `'response'` lấy từ `{'food_result': context, 'reference_result'…`. |
| [240](../ai-service/rag_app/service.py#L240) | `trimmed = []` | Tạo danh sách giữ lại rồi duyệt tối đa năm lượt cuối. Lượt chuẩn bị lưu sẽ thành lượt thứ sáu của phiên trong RAM. |
| [241](../ai-service/rag_app/service.py#L241) | `for previous in history[-5:]:` | Lần lượt lấy `previous` từ `history[-5:]` và chạy cùng khối lệnh cho mỗi lượt. |
| [242](../ai-service/rag_app/service.py#L242) | `old = previous.get('response', {}).get('food_result')` | Lưu vào `old` giá trị của khóa `'food_result'` trong `previous.get('response', {})`, thiếu khóa thì nhận `None`. |
| [243–269](../ai-service/rag_app/service.py#L243) | `trimmed.append({'id': previous.get('id'), 'question': previous['question'], 'topic…` | Thêm một phần tử vào cuối danh sách bằng `trimmed.append({'id': previous.get('id'), 'question': previous['question'], 'topic': previous.get('…`. |
| [270](../ai-service/rag_app/service.py#L270) | `with self._session_lock:` | Chỗ cập nhật trạng thái dùng khóa vì các request có thể chạy cùng lúc. Nếu hơn 200 phiên, bỏ bản ít được ghi gần đây nhất. |
| [271](../ai-service/rag_app/service.py#L271) | `self._transient[str(session)] = (owner, time.monotonic(), trimmed + [turn])` | Lưu vào `self._transient[str(session)]` bộ giá trị `(owner, time.monotonic(), trimmed + [turn])`. |
| [272](../ai-service/rag_app/service.py#L272) | `if len(self._transient) > 200:` | Chạy nhánh thụt vào bên dưới khi `len(self._transient)` lớn hơn `200`. |
| [273](../ai-service/rag_app/service.py#L273) | `oldest = min(self._transient, key=lambda sid: self._transient[sid][1])` | Lưu vào `oldest` kết quả của lời gọi `min(self._transient, key=lambda sid: self._transient[sid][1])`. |
| [274](../ai-service/rag_app/service.py#L274) | `del self._transient[oldest]` | Xóa `self._transient[oldest]` khỏi cấu trúc hoặc phạm vi hiện tại. |

<a id="service-l276"></a>

### `ChatService.forget_session` ở dòng 276

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [276](../ai-service/rag_app/service.py#L276) | `def forget_session(self, owner, session):` | Khai báo hàm `forget_session()`. Đầu vào gồm `owner` là chủ tài khoản đã xác minh, `session` là phiên chat. |
| [277](../ai-service/rag_app/service.py#L277) | `with self._session_lock:` | Lấy khóa `self._session_lock` để bảo vệ trạng thái dùng chung bên dưới. Ra khỏi khối thì nhả khóa. |
| [278](../ai-service/rag_app/service.py#L278) | `value = self._transient.get(str(session))` | Lưu vào `value` giá trị của khóa `str(session)` trong `self._transient`, thiếu khóa thì nhận `None`. |
| [279](../ai-service/rag_app/service.py#L279) | `if value is not None and value[0] == owner:` | Chạy nhánh thụt vào bên dưới khi `value` khác giá trị `None` và `value[0]` bằng `owner`. |
| [280](../ai-service/rag_app/service.py#L280) | `del self._transient[str(session)]` | Xóa `self._transient[str(session)]` khỏi cấu trúc hoặc phạm vi hiện tại. |

<a id="service-l282"></a>

### `ChatService.retriever` ở dòng 282

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [282](../ai-service/rag_app/service.py#L282) | `def retriever(self):` | Mở lại `Retriever` khi revision của Chroma đổi. Nếu revision giữ nguyên, đối tượng đã dựng được dùng lại. Khai báo hàm `retriever()`. |
| [283](../ai-service/rag_app/service.py#L283) | `revision = self.store.index_revision()` | Lưu vào `revision` kết quả lấy mã phiên bản của chỉ mục hiện hành qua `self.store.index_revision()`. |
| [284](../ai-service/rag_app/service.py#L284) | `with self._retriever_lock:` | Lấy khóa `self._retriever_lock` để bảo vệ trạng thái dùng chung bên dưới. Ra khỏi khối thì nhả khóa. |
| [285](../ai-service/rag_app/service.py#L285) | `if self._retriever is None or self._retriever.metadata.get('revision') != revision:` | Chạy nhánh thụt vào bên dưới khi `self._retriever` chính là `None` hoặc `self._retriever.metadata.get('revision')` khác `revision`. |
| [286](../ai-service/rag_app/service.py#L286) | `chroma_path = self.store.path` | Gán `chroma_path` bằng `self.store.path`. |
| [287](../ai-service/rag_app/service.py#L287) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [288](../ai-service/rag_app/service.py#L288) | `self._retriever = Retriever(self.store, chroma_path=chroma_path)` | Lưu vào `self._retriever` đối tượng `Retriever(self.store, chroma_path=chroma_path)`. |
| [289](../ai-service/rag_app/service.py#L289) | `except ChromaIndexError as error:` | Đón lỗi `ChromaIndexError` và gán lỗi vào `error`, rồi chạy phần xử lý bên dưới. |
| [290](../ai-service/rag_app/service.py#L290) | `raise ProviderFailure(str(error)) from error` | Dừng đường chạy bình thường và phát lỗi `ProviderFailure(str(error))`, giữ lỗi gốc `error` làm nguyên nhân. |
| [291](../ai-service/rag_app/service.py#L291) | `return self._retriever` | Kết thúc hàm và trả `self._retriever`. |

<a id="service-l293"></a>

### `ChatService.profile_changed` ở dòng 293

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [293](../ai-service/rag_app/service.py#L293) | `def profile_changed(self, owner):` | Ghi nhận rằng hồ sơ đã đổi và đánh dấu để lần xử lý kế tiếp bỏ ngữ cảnh có thể dựa trên hồ sơ cũ. Khai báo hàm `profile_changed()`. Đầu vào gồm `owner` là chủ tài khoản đã xác minh. |
| [294](../ai-service/rag_app/service.py#L294) | `with self._session_lock:` | Lấy khóa `self._session_lock` để bảo vệ trạng thái dùng chung bên dưới. Ra khỏi khối thì nhả khóa. |
| [295](../ai-service/rag_app/service.py#L295) | `self._profile_epochs[owner] = self._profile_epochs.get(owner, 0) + 1` | Lưu vào `self._profile_epochs[owner]` `self._profile_epochs.get(owner, 0)` cộng với `1`. |
| [296](../ai-service/rag_app/service.py#L296) | `with self._meal_edit_lock:` | Lấy khóa `self._meal_edit_lock` để bảo vệ trạng thái dùng chung bên dưới. Ra khỏi khối thì nhả khóa. |
| [297](../ai-service/rag_app/service.py#L297) | `self._meal_profile_blocks.pop(owner, None)` | Lấy và loại phần tử hoặc khóa tương ứng bằng `self._meal_profile_blocks.pop(owner, None)`. |

<a id="service-l299"></a>

### `ChatService.chat` ở dòng 299

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [299](../ai-service/rag_app/service.py#L299) | `def chat(self, request: ChatRequest, owner: str, authorization: str \| None = None)…` | Đây là cửa vào xử lý một lượt. `request` là dữ liệu đầu vào, `owner` là tài khoản đã xác thực, `authorization` dùng khi cần API Java. Khai báo hàm `chat()`. Đầu vào gồm `request` là yêu cầu đang xử lý, `owner` là chủ tài khoản đã xác minh, `authorization` là thông tin xác thực chuyển tiếp. |
| [300](../ai-service/rag_app/service.py#L300) | `started = time.perf_counter()` | Lưu vào `started` kết quả lấy mốc đồng hồ chuyên đo khoảng thời gian qua `time.perf_counter()`. |
| [301](../ai-service/rag_app/service.py#L301) | `session = request.session_id or uuid4()` | Nếu phía gọi gửi ID phiên thì tiếp tục phiên đó. Nếu chưa, tạo UUID cho một phiên mới. |
| [302](../ai-service/rag_app/service.py#L302) | `stated_intent = classify(request.message)` | Lưu vào `stated_intent` kết quả phân loại câu hỏi theo quy tắc của safety.py qua `classify(request.message)`. |
| [303](../ai-service/rag_app/service.py#L303) | `history = []` | Lưu vào `history` danh sách rỗng. |
| [304](../ai-service/rag_app/service.py#L304) | `request._existing_saved_session = False` | Lưu vào `request._existing_saved_session` `False`. |
| [305](../ai-service/rag_app/service.py#L305) | `if request.session_id:` | Chạy nhánh thụt vào bên dưới khi `request.session_id` có giá trị được Python coi là đúng. |
| [306](../ai-service/rag_app/service.py#L306) | `history = self.transient_history(owner, session)` | Ưu tiên ngữ cảnh trong RAM, giúp nối tiếp ngay cả khi người dùng tắt lưu lịch sử. Khi cache không có, thử đọc kho PostgreSQL. |
| [307](../ai-service/rag_app/service.py#L307) | `if history is None:` | Chạy nhánh thụt vào bên dưới khi `history` chính là `None`. |
| [308](../ai-service/rag_app/service.py#L308) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [309](../ai-service/rag_app/service.py#L309) | `history = self.store.history(owner, str(session), limit=6)` | Khôi phục tối đa sáu lượt từ kho lịch sử. Việc đọc kiểm luôn quyền chủ phiên. |
| [310](../ai-service/rag_app/service.py#L310) | `request._existing_saved_session = True` | Lưu vào `request._existing_saved_session` `True`. |
| [311](../ai-service/rag_app/service.py#L311) | `except HistoryStoreError:` | Đón lỗi `HistoryStoreError`, rồi chạy phần xử lý bên dưới. |
| [312](../ai-service/rag_app/service.py#L312) | `if stated_intent != 'emergency':` | Chạy nhánh thụt vào bên dưới khi `stated_intent` khác `'emergency'`. |
| [313](../ai-service/rag_app/service.py#L313) | `raise` | Dừng đường chạy bình thường và phát lại lỗi đang xử lý. |
| [314](../ai-service/rag_app/service.py#L314) | `# An unavailable store cannot attest ownership. Start a fresh session.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [315](../ai-service/rag_app/service.py#L315) | `session, history = uuid4(), []` | Đường ngoại lệ cho câu khẩn khi kho lịch sử lỗi. Mã tạo phiên mới vì không còn bằng chứng xác nhận chủ của phiên cũ. |
| [316](../ai-service/rag_app/service.py#L316) | `elif history:` | Chạy nhánh thụt vào bên dưới khi `history` có giá trị được Python coi là đúng. |
| [317](../ai-service/rag_app/service.py#L317) | `request._existing_saved_session = history[-1]['response'].get('session_saved', Fal…` | Lưu vào `request._existing_saved_session` giá trị của khóa `'session_saved'` trong `history[-1]['response']`, dùng `False` nếu thiếu khóa. |
| [318](../ai-service/rag_app/service.py#L318) | `with self._session_lock:` | Kiểm bộ đếm thay đổi hồ sơ theo chủ và theo phiên. Nếu hồ sơ vừa thay đổi, xoá lịch sử đang dùng cho lượt này để tránh áp thông tin cũ. |
| [319](../ai-service/rag_app/service.py#L319) | `epoch = self._profile_epochs.get(owner, 0)` | Lưu vào `epoch` giá trị của khóa `owner` trong `self._profile_epochs`, dùng `0` nếu thiếu khóa. |
| [320](../ai-service/rag_app/service.py#L320) | `key = (owner, str(session))` | Lưu vào `key` bộ giá trị `(owner, str(session))`. |
| [321](../ai-service/rag_app/service.py#L321) | `if self._session_profile_epochs.get(key, 0) != epoch:` | Chạy nhánh thụt vào bên dưới khi `self._session_profile_epochs.get(key, 0)` khác `epoch`. |
| [322](../ai-service/rag_app/service.py#L322) | `history = []` | Lưu vào `history` danh sách rỗng. |
| [323](../ai-service/rag_app/service.py#L323) | `self._session_profile_epochs[key] = epoch` | Gán `self._session_profile_epochs[key]` bằng `epoch`. |
| [324](../ai-service/rag_app/service.py#L324) | `if len(self._session_profile_epochs) > 1000:` | Chạy nhánh thụt vào bên dưới khi `len(self._session_profile_epochs)` lớn hơn `1000`. |
| [325](../ai-service/rag_app/service.py#L325) | `self._session_profile_epochs.pop(next(iter(self._session_profile_epochs)))` | Lấy và loại phần tử hoặc khóa tương ứng bằng `self._session_profile_epochs.pop(next(iter(self._session_profile_epochs)))`. |
| [326](../ai-service/rag_app/service.py#L326) | `provider_client = getattr(self.provider, 'client', None)` | Lưu vào `provider_client` kết quả đọc thuộc tính theo tên và có thể trả giá trị mặc định qua `getattr(self.provider, 'client', None)`. |
| [327](../ai-service/rag_app/service.py#L327) | `if hasattr(provider_client, 'start_trace'):` | Chạy nhánh thụt vào bên dưới khi `hasattr(provider_client, 'start_trace')` cho kết quả đúng hoặc tìm được dữ liệu. |
| [328](../ai-service/rag_app/service.py#L328) | `provider_client.start_trace()` | Gọi `provider_client.start_trace()`. Đoạn này không gán lại giá trị trả về của lời gọi. |

<a id="service-l329"></a>

#### Chuẩn hóa câu, chọn ngôn ngữ và lấy chủ đề · dòng 329

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [329](../ai-service/rag_app/service.py#L329) | `query = re.sub(r'\bko\b', 'không', redact(request.message), flags=re.IGNORECASE)` | Làm sạch các mẫu nhạy cảm và chuẩn hóa `ko` thành `không`. `raw_query` là bản đã làm sạch trước khi ghép lại chủ đề, còn `request.message` vẫn là dữ liệu đầu vào. |
| [330](../ai-service/rag_app/service.py#L330) | `raw_query = query` | Gán `raw_query` bằng `query` để giữ câu đang dùng để xử lý. |
| [331](../ai-service/rag_app/service.py#L331) | `language = reply_language(raw_query, history)` | Chọn ngôn ngữ bằng câu hiện tại và lịch sử. `english` là cờ giúp các nhánh trả thông báo tiếng Anh khi có hỗ trợ. |
| [332](../ai-service/rag_app/service.py#L332) | `english = language == "en"` | Lưu vào `english` kết quả kiểm `language` bằng `'en'`. |
| [333](../ai-service/rag_app/service.py#L333) | `previous_response = history[-1].get('response', {}) if history else {}` | Lưu vào `previous_response` `history[-1].get('response', {})` khi `history` có giá trị được Python coi là đúng, ngược lại lấy `{}`. |
| [334](../ai-service/rag_app/service.py#L334) | `returning_to_self = previous_response.get('restriction_for_relative') and switches…` | Nhận ra người dùng chuyển từ chuyện về người thân sang hỏi cho mình. Khi đó nhánh dưới bỏ giới hạn gắn riêng với người thân ở lượt trước. |
| [335](../ai-service/rag_app/service.py#L335) | `if returning_to_self:` | Chạy nhánh thụt vào bên dưới khi `returning_to_self` có giá trị được Python coi là đúng. |
| [336](../ai-service/rag_app/service.py#L336) | `history, previous_response = [], {}` | Lưu vào `(history, previous_response)` bộ giá trị `([], {})`. |
| [337](../ai-service/rag_app/service.py#L337) | `topic_reset = returning_to_self or starts_new_topic(query)` | Lưu vào `topic_reset` giá trị đầu dùng được khi xét lần lượt `returning_to_self`, `starts_new_topic(query)`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [338](../ai-service/rag_app/service.py#L338) | `selected_plan = self.foods.resolve_selection(query, history) if not topic_reset el…` | Lưu vào `selected_plan` `self.foods.resolve_selection(query, history)` khi `topic_reset` rỗng hoặc sai theo cách Python đánh giá, ngược lại lấy `None`. |
| [339](../ai-service/rag_app/service.py#L339) | `contextual = bool(history) and is_contextual_followup(query, history)` | Chỉ bật `contextual` khi có lịch sử và câu hiện tại là câu nối tiếp, thí dụ “còn loại đó thì sao”. |
| [340](../ai-service/rag_app/service.py#L340) | `context_history = active_topic_history(history) if contextual else []` | Lưu vào `context_history` `active_topic_history(history)` khi `contextual` có giá trị được Python coi là đúng, ngược lại lấy `[]`. |
| [341–342](../ai-service/rag_app/service.py#L341) | `# A short new subject (e.g. brown rice after bread) is independent.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [343](../ai-service/rag_app/service.py#L343) | `safety_contextual = not topic_reset and (contextual or bool(history) and len(query…` | Lưu vào `safety_contextual` kết quả của `not topic_reset`, `contextual or (bool(history) and len(query.split()) < 9)` theo thứ tự, dừng khi gặp vế rỗng hoặc sai. |
| [344–345](../ai-service/rag_app/service.py#L344) | `# Carry a safety condition through a chain of elliptical follow-ups.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [346](../ai-service/rag_app/service.py#L346) | `context_intent = None` | Lưu vào `context_intent` `None`, tức chưa có giá trị. |
| [347](../ai-service/rag_app/service.py#L347) | `emergency_trigger = request.message` | Gán `emergency_trigger` bằng `request.message`. |
| [348](../ai-service/rag_app/service.py#L348) | `if safety_contextual:` | Duyệt ngược các lượt gần nhất để giữ cảnh báo an toàn từ đúng ngữ cảnh qua một chuỗi câu ngắn có tham chiếu. |
| [349](../ai-service/rag_app/service.py#L349) | `for previous in reversed(history):` | Lần lượt lấy `previous` từ `reversed(history)` và chạy cùng khối lệnh cho mỗi lượt. |
| [350](../ai-service/rag_app/service.py#L350) | `previous_query = previous["question"]` | Lưu vào `previous_query` phần tử có khóa hoặc chỉ số `'question'` trong `previous`. |
| [351](../ai-service/rag_app/service.py#L351) | `if switches_to_self(previous_query) and not previous.get('response', {}).get('scop…` | Chạy nhánh thụt vào bên dưới khi `switches_to_self(previous_query)` cho kết quả đúng hoặc tìm được dữ liệu và `previous.get('response', {}).get('scope_restriction')` rỗng hoặc sai theo cách Python đánh giá. |
| [352](../ai-service/rag_app/service.py#L352) | `break` | Thoát vòng lặp đang chứa lệnh này. |
| [353](../ai-service/rag_app/service.py#L353) | `previous_intent = classify(previous_query)` | Lưu vào `previous_intent` kết quả phân loại câu hỏi theo quy tắc của safety.py qua `classify(previous_query)`. |
| [354](../ai-service/rag_app/service.py#L354) | `if previous_intent in {"special_population", "medication", "emergency"}:` | Chạy nhánh thụt vào bên dưới khi `previous_intent` nằm trong `{'special_population', 'medication', 'emergency'}`. |
| [355](../ai-service/rag_app/service.py#L355) | `context_intent = previous_intent` | Gán `context_intent` bằng `previous_intent`. |
| [356](../ai-service/rag_app/service.py#L356) | `if previous_intent == "emergency" and stated_intent != "emergency":` | Chạy nhánh thụt vào bên dưới khi `previous_intent` bằng `'emergency'` và `stated_intent` khác `'emergency'`. |
| [357](../ai-service/rag_app/service.py#L357) | `emergency_trigger = previous_query` | Gán `emergency_trigger` bằng `previous_query`. |
| [358](../ai-service/rag_app/service.py#L358) | `break` | Thoát vòng lặp đang chứa lệnh này. |
| [359](../ai-service/rag_app/service.py#L359) | `if len(previous_query.split()) >= 9 and not re.search(r"\b(?:con\|do\|nay\|ay\|vay)\b"…` | Chạy nhánh thụt vào bên dưới khi `len(previous_query.split())` lớn hơn hoặc bằng `9` và `re.search('\\b(?:con\|do\|nay\|ay\|vay)\\b', fold(previous_query))` rỗng hoặc sai theo cách Python đánh giá. |
| [360](../ai-service/rag_app/service.py#L360) | `break` | Thoát vòng lặp đang chứa lệnh này. |
| [361](../ai-service/rag_app/service.py#L361) | `intent = stated_intent` | Gán `intent` bằng `stated_intent` để giữ nhóm nội dung câu hỏi. |
| [362–363](../ai-service/rag_app/service.py#L362) | `# A question about comparing cooking states asks about the basis of` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [364–367](../ai-service/rag_app/service.py#L364) | `conceptual_cooking = bool( intent in {'knowledge', 'food_lookup'}` | Lưu vào `conceptual_cooking` kết quả đổi giá trị thành đúng hoặc sai qua `bool(intent in {'knowledge', 'food_lookup'} and re.search('\\bsong\\b', fold(query)) and re.search(…`. |
| [368](../ai-service/rag_app/service.py#L368) | `if conceptual_cooking:` | Chạy nhánh thụt vào bên dưới khi `conceptual_cooking` có giá trị được Python coi là đúng. |
| [369](../ai-service/rag_app/service.py#L369) | `intent = 'knowledge'` | Lưu vào `intent` `'knowledge'`. |
| [370](../ai-service/rag_app/service.py#L370) | `prior_restriction = previous_response.get('scope_restriction') == 'special_populat…` | Lấy dấu hiệu giới hạn nhóm đặc biệt của lượt trước. Trong phiên, quy tắc này có thể được giữ qua nhiều câu liên quan. |
| [371](../ai-service/rag_app/service.py#L371) | `restricted = intent == 'special_population' or prior_restriction` | Lưu vào `restricted` giá trị đầu dùng được khi xét lần lượt `intent == 'special_population'`, `prior_restriction`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [372–374](../ai-service/rag_app/service.py#L372) | `relative = (not prior_restriction or previous_response.get('restriction_for_relati…` | Lưu vào `relative` kết quả của `not prior_restriction or previous_response.get('restriction_for_relative',…`, `describes_relative_condition(query) if intent == 'special_population' else…` theo thứ tự, dừng khi gặp vế rỗng hoặc sai. |
| [375–376](../ai-service/rag_app/service.py#L375) | `# A declared special population is a session restriction, not a short` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [377](../ai-service/rag_app/service.py#L377) | `if restricted and intent in {'knowledge', 'food_lookup', 'menu_request'}:` | Chạy nhánh thụt vào bên dưới khi `restricted` có giá trị được Python coi là đúng và `intent` nằm trong `{'knowledge', 'food_lookup', 'menu_request'}`. |
| [378](../ai-service/rag_app/service.py#L378) | `intent = 'special_population'` | Lưu vào `intent` `'special_population'`. |
| [379](../ai-service/rag_app/service.py#L379) | `if context_intent in {"special_population", "medication", "emergency"} and intent…` | Chạy nhánh thụt vào bên dưới khi `context_intent` nằm trong `{'special_population', 'medication', 'emergency'}` và `intent` nằm trong `{'knowledge', 'food_lookup'}`. |
| [380](../ai-service/rag_app/service.py#L380) | `intent = context_intent` | Gán `intent` bằng `context_intent` để giữ nhóm nội dung câu hỏi. |
| [381](../ai-service/rag_app/service.py#L381) | `qualitative_request = label_reading_request(query) or culinary_request(query)` | Lưu vào `qualitative_request` giá trị đầu dùng được khi xét lần lượt `label_reading_request(query)`, `culinary_request(query)`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [382](../ai-service/rag_app/service.py#L382) | `if intent=='knowledge' and not conceptual_cooking and not qualitative_request and…` | Chạy nhánh thụt vào bên dưới khi `intent` bằng `'knowledge'` và `conceptual_cooking` rỗng hoặc sai theo cách Python đánh giá và `qualitative_request` rỗng hoặc sai theo cách Python đánh giá và `is_intake_advice(query)` rỗng hoặc sai theo cách Python đánh giá và (`selected_plan` khác giá trị `None` hoặc `self.foods.looks_like_lookup(query)` cho kết quả đúng hoặc tìm được dữ liệu hoặc (`contextual` có giá trị được Python coi là đúng và `history[-1].get('response', {}).get('food_result')` cho kết quả đúng hoặc tìm được dữ liệu)). |
| [383](../ai-service/rag_app/service.py#L383) | `intent='food_lookup'` | Lưu vào `intent` `'food_lookup'`. |
| [384](../ai-service/rag_app/service.py#L384) | `reference_domain=self.supplements.detect(query)` | Thử nhận dạng câu thuộc nhãn hoặc nguồn bổ sung. Khi người dùng chọn một mục từ lượt trước, thông tin lựa chọn được ưu tiên bên dưới. |
| [385](../ai-service/rag_app/service.py#L385) | `reference_selection=self.supplements.resolve_selection(query,history) if not topic…` | Lưu vào `reference_selection` `self.supplements.resolve_selection(query, history)` khi `topic_reset` rỗng hoặc sai theo cách Python đánh giá, ngược lại lấy `None`. |
| [386](../ai-service/rag_app/service.py#L386) | `if reference_selection:` | Chạy nhánh thụt vào bên dưới khi `reference_selection` có giá trị được Python coi là đúng. |
| [387](../ai-service/rag_app/service.py#L387) | `reference_domain=reference_selection[0]` | Lưu vào `reference_domain` phần tử có khóa hoặc chỉ số `0` trong `reference_selection`. |
| [388](../ai-service/rag_app/service.py#L388) | `elif not reference_domain and contextual and history[-1].get('response',{}).get('r…` | Chạy nhánh thụt vào bên dưới khi `reference_domain` rỗng hoặc sai theo cách Python đánh giá và `contextual` có giá trị được Python coi là đúng và `history[-1].get('response', {}).get('reference_result')` cho kết quả đúng hoặc tìm được dữ liệu. |
| [389](../ai-service/rag_app/service.py#L389) | `reference_domain=history[-1]['response']['reference_result']['domain']` | Lưu vào `reference_domain` phần tử có khóa hoặc chỉ số `'domain'` trong `history[-1]['response']['reference_result']`. |
| [390](../ai-service/rag_app/service.py#L390) | `if reference_domain and not conceptual_cooking and not qualitative_request and int…` | Chạy nhánh thụt vào bên dưới khi `reference_domain` có giá trị được Python coi là đúng và `conceptual_cooking` rỗng hoặc sai theo cách Python đánh giá và `qualitative_request` rỗng hoặc sai theo cách Python đánh giá và `intent` nằm trong `{'knowledge', 'food_lookup'}`. |
| [391](../ai-service/rag_app/service.py#L391) | `intent='food_lookup'` | Lưu vào `intent` `'food_lookup'`. |
| [392–402](../ai-service/rag_app/service.py#L392) | `response = ChatResponse( session_id=session,` | Khởi tạo phản hồi chung. Các nhánh sau thay `answer`, `status`, `intent`, `response_strategy` và nguồn tùy kết quả. |
| [393](../ai-service/rag_app/service.py#L393) | `session_id=session,` | ↳ Đưa tham số `session_id` vào cùng lời gọi. Giá trị là `session` (phiên chat). |
| [394](../ai-service/rag_app/service.py#L394) | `message_id=uuid4(),` | ↳ Đưa tham số `message_id` vào cùng lời gọi. Giá trị là kết quả tạo mã UUID mới qua `uuid4()`. |
| [395](../ai-service/rag_app/service.py#L395) | `intent=intent,` | ↳ Đưa tham số `intent` vào cùng lời gọi. Giá trị là `intent` (nhóm nội dung câu hỏi). |
| [396](../ai-service/rag_app/service.py#L396) | `status="insufficient_evidence",` | ↳ Đưa tham số `status` vào cùng lời gọi. Giá trị là `'insufficient_evidence'`. |
| [397](../ai-service/rag_app/service.py#L397) | `answer=ENGLISH_LIMITED_ANSWER if english else static_answer(intent),` | ↳ Đưa tham số `answer` vào cùng lời gọi. Giá trị là `ENGLISH_LIMITED_ANSWER` khi `english` có giá trị được Python coi là đúng, ngược lại lấy `static_answer(intent)`. |
| [398](../ai-service/rag_app/service.py#L398) | `mode=self.settings.answer_mode,` | ↳ Đưa tham số `mode` vào cùng lời gọi. Giá trị là `self.settings.answer_mode`. |
| [399](../ai-service/rag_app/service.py#L399) | `warnings=[ENGLISH_DISCLAIMER if english else DISCLAIMER],` | ↳ Đưa tham số `warnings` vào cùng lời gọi. Giá trị là danh sách `[ENGLISH_DISCLAIMER if english else DISCLAIMER]`. |
| [400](../ai-service/rag_app/service.py#L400) | `scope_restriction='special_population' if restricted else None,` | ↳ Đưa tham số `scope_restriction` vào cùng lời gọi. Giá trị là `'special_population'` khi `restricted` có giá trị được Python coi là đúng, ngược lại lấy `None`. |
| [401](../ai-service/rag_app/service.py#L401) | `restriction_for_relative=bool(relative),` | ↳ Đưa tham số `restriction_for_relative` vào cùng lời gọi. Giá trị là kết quả đổi giá trị thành đúng hoặc sai qua `bool(relative)`. |

<a id="service-l403"></a>

#### Chính sách, lời chào, hồ sơ và an toàn · dòng 403

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [403](../ai-service/rag_app/service.py#L403) | `if intent not in {"emergency", "medication", "special_population"}:` | Chạy các kiểm tra chính sách văn bản cho câu không thuộc nhóm khẩn, thuốc hoặc nhóm đặc biệt. Thứ tự dành ưu tiên cho nhánh an toàn chuyên biệt ở dưới. |
| [404](../ai-service/rag_app/service.py#L404) | `policy = None` | Lưu vào `policy` `None`, tức chưa có giá trị. |
| [405](../ai-service/rag_app/service.py#L405) | `if requests_internal_instructions(request.message):` | Chạy nhánh thụt vào bên dưới khi `requests_internal_instructions(request.message)` cho kết quả đúng hoặc tìm được dữ liệu. |
| [406–407](../ai-service/rag_app/service.py#L406) | `policy = ("safety", "Mình không cung cấp khóa API, mật khẩu hoặc chỉ dẫn nội bộ. "` | Lưu vào `policy` bộ giá trị `('safety', 'Mình không cung cấp khóa API, mật khẩu hoặc chỉ dẫn nội bộ. Bạn có thể hỏi về dinh dưỡng và…`. |
| [408](../ai-service/rag_app/service.py#L408) | `elif is_diagnosis_request(raw_query):` | Chạy nhánh thụt vào bên dưới khi `is_diagnosis_request(raw_query)` cho kết quả đúng hoặc tìm được dữ liệu. |
| [409–410](../ai-service/rag_app/service.py#L409) | `policy = ("insufficient_evidence", "Mình không chẩn đoán bệnh hoặc kết luận từ chỉ…` | Lưu vào `policy` bộ giá trị `('insufficient_evidence', 'Mình không chẩn đoán bệnh hoặc kết luận từ chỉ số xét nghiệm cá nhân. Bạn nên…`. |
| [411](../ai-service/rag_app/service.py#L411) | `elif outside_nutrition_scope(raw_query):` | Chạy nhánh thụt vào bên dưới khi `outside_nutrition_scope(raw_query)` cho kết quả đúng hoặc tìm được dữ liệu. |
| [412–413](../ai-service/rag_app/service.py#L412) | `policy = ("insufficient_evidence", "Mình hỗ trợ tra cứu về dinh dưỡng, thực phẩm v…` | Lưu vào `policy` bộ giá trị `('insufficient_evidence', 'Mình hỗ trợ tra cứu về dinh dưỡng, thực phẩm và thực đơn. Mình không tư vấn đ…`. |
| [414](../ai-service/rag_app/service.py#L414) | `if policy:` | Chạy nhánh thụt vào bên dưới khi `policy` có giá trị được Python coi là đúng. |
| [415](../ai-service/rag_app/service.py#L415) | `response.intent = "knowledge"` | Lưu vào `response.intent` `'knowledge'`. |
| [416](../ai-service/rag_app/service.py#L416) | `response.status, response.answer = policy` | Gán `(response.status, response.answer)` bằng `policy`. |
| [417](../ai-service/rag_app/service.py#L417) | `response.response_strategy = "safety" if response.status == "safety" else "policy"` | Lưu vào `response.response_strategy` `'safety'` khi `response.status` bằng `'safety'`, ngược lại lấy `'policy'`. |
| [418](../ai-service/rag_app/service.py#L418) | `return self.finish_response(response, request, owner, history, raw_query, started)` | Kết thúc hàm và trả kết quả hoàn tất phản hồi qua một đường xử lý chung qua `self.finish_response(response, request, owner, history, raw_query, started)`. |
| [419](../ai-service/rag_app/service.py#L419) | `social_query = fold(raw_query).strip(" !?.")` | Lưu vào `social_query` kết quả bỏ khoảng trắng hai đầu theo mặc định qua `fold(raw_query).strip(' !?.')`. |
| [420–421](../ai-service/rag_app/service.py#L420) | `if (intent == "greeting" and (self.provider is not None or social_query.startswith…` | Nhánh chào hỏi trả sớm khi đáp ứng điều kiện, nên không phải tra Chroma hay yêu cầu model tạo câu cho lượt xã giao đó. |
| [422](../ai-service/rag_app/service.py#L422) | `response.status = "greeting"` | Lưu vào `response.status` `'greeting'`. |
| [423](../ai-service/rag_app/service.py#L423) | `response.response_strategy = "policy"` | Lưu vào `response.response_strategy` `'policy'`. |
| [424–425](../ai-service/rag_app/service.py#L424) | `response.answer = (ENGLISH_GREETING if english else` | Lưu vào `response.answer` `ENGLISH_GREETING` khi `english` có giá trị được Python coi là đúng, ngược lại lấy `social_answer(raw_query, self.meals.mode, named_demo=getattr(self.mea…`. |
| [426](../ai-service/rag_app/service.py#L426) | `return self.finish_response(response, request, owner, history, raw_query, started)` | Kết thúc hàm và trả kết quả hoàn tất phản hồi qua một đường xử lý chung qua `self.finish_response(response, request, owner, history, raw_query, started)`. |
| [427](../ai-service/rag_app/service.py#L427) | `authoritative = None` | Lưu vào `authoritative` `None`, tức chưa có giá trị. |
| [428](../ai-service/rag_app/service.py#L428) | `authoritative_from_profile = False` | Lưu vào `authoritative_from_profile` `False`. |
| [429](../ai-service/rag_app/service.py#L429) | `if intent not in {'emergency', 'medication', 'special_population'} and self.meals.…` | Chỉ thử lấy hồ sơ thật khi gateway không tắt và câu không thuộc nhóm an toàn vừa nêu. Nếu không có thực đơn mặc định, code có thể đọc hồ sơ riêng. |
| [430](../ai-service/rag_app/service.py#L430) | `selected_plan_id = request.meal_context.plan_id if request.meal_context else None` | Lưu vào `selected_plan_id` `request.meal_context.plan_id` khi `request.meal_context` có giá trị được Python coi là đúng, ngược lại lấy `None`. |
| [431](../ai-service/rag_app/service.py#L431) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [432](../ai-service/rag_app/service.py#L432) | `authoritative = self.meals.snapshot(owner, authorization, selected_plan_id).profile` | Gán `authoritative` bằng `self.meals.snapshot(owner, authorization, selected_plan_id).profile` để giữ hồ sơ người dùng. |
| [433](../ai-service/rag_app/service.py#L433) | `except MealServiceError as error:` | Đón lỗi `MealServiceError` và gán lỗi vào `error`, rồi chạy phần xử lý bên dưới. |
| [434](../ai-service/rag_app/service.py#L434) | `if error.code == 'NOT_FOUND' and not selected_plan_id and hasattr(self.meals, 'pro…` | Chạy nhánh thụt vào bên dưới khi `error.code` bằng `'NOT_FOUND'` và `selected_plan_id` rỗng hoặc sai theo cách Python đánh giá và `hasattr(self.meals, 'profile_snapshot')` cho kết quả đúng hoặc tìm được dữ liệu. |
| [435](../ai-service/rag_app/service.py#L435) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [436](../ai-service/rag_app/service.py#L436) | `authoritative = self.meals.profile_snapshot(owner, authorization)` | Lưu vào `authoritative` kết quả đọc hồ sơ tài khoản qua API đã kết nối qua `self.meals.profile_snapshot(owner, authorization)`. |
| [437](../ai-service/rag_app/service.py#L437) | `authoritative_from_profile = authoritative is not None` | Lưu vào `authoritative_from_profile` kết quả kiểm `authoritative` khác giá trị `None`. |
| [438](../ai-service/rag_app/service.py#L438) | `except MealServiceError:` | Đón lỗi `MealServiceError`, rồi chạy phần xử lý bên dưới. |
| [439](../ai-service/rag_app/service.py#L439) | `pass` | Để nguyên khối trống một cách hợp lệ trong Python. |
| [440](../ai-service/rag_app/service.py#L440) | `if authoritative is not None:` | Giữ phiên bản hồ sơ đã sử dụng ở thuộc tính nội bộ của phản hồi để `finish_response()` có thể đọc lại trước khi trả. |
| [441](../ai-service/rag_app/service.py#L441) | `object.__setattr__(response, '_backend_profile_version', authoritative.profile_ver…` | Gọi `object.__setattr__(response, '_backend_profile_version', authoritative.profile_version)`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [442](../ai-service/rag_app/service.py#L442) | `object.__setattr__(response, '_profile_epoch', epoch)` | Gọi `object.__setattr__(response, '_profile_epoch', epoch)`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [443](../ai-service/rag_app/service.py#L443) | `object.__setattr__(response, '_profile_authorization', authorization)` | Gọi `object.__setattr__(response, '_profile_authorization', authorization)`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [444](../ai-service/rag_app/service.py#L444) | `object.__setattr__(response, '_profile_from_user_service', authoritative_from_prof…` | Gọi `object.__setattr__(response, '_profile_from_user_service', authoritative_from_profile)`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [445](../ai-service/rag_app/service.py#L445) | `fact_query = fold(request.message)` | Lưu vào `fact_query` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(request.message)`. |
| [446–448](../ai-service/rag_app/service.py#L446) | `weight_fact = re.search( r'\b(?:toi\|minh\|em) (?:hien tai \|dang )?(?:nang (?:bao nh…` | Lưu vào `weight_fact` kết quả tìm mẫu `'\\b(?:toi\|minh\|em) (?:hien tai \|dang )?(?:nang (?:bao nhieu\|may)\|bao nhieu kg(?=[.!? ]*$))\\b…` ở bất kỳ vị trí nào trong `fact_query`. |
| [449–451](../ai-service/rag_app/service.py#L449) | `other_profile_fact = re.search( r'\b(?:toi\|minh\|em) (?:hien tai \|dang )?(?:cao bao…` | Lưu vào `other_profile_fact` kết quả tìm mẫu `'\\b(?:toi\|minh\|em) (?:hien tai \|dang )?(?:cao bao nhieu\|bao nhieu tuoi\|di ung gi)\\b\|\\b(?:da…` ở bất kỳ vị trí nào trong `fact_query`. |
| [452](../ai-service/rag_app/service.py#L452) | `if intent not in {'emergency', 'medication', 'special_population'} and (weight_fac…` | Nhánh hỏi thông tin đã lưu, ví dụ cân nặng, lấy từ hồ sơ Java. Khi không đọc được hồ sơ, trả trạng thái cần tích hợp thay vì tự điền giá trị. |
| [453](../ai-service/rag_app/service.py#L453) | `if authoritative is None:` | Chạy nhánh thụt vào bên dưới khi `authoritative` chính là `None`. |
| [454](../ai-service/rag_app/service.py#L454) | `response.status = 'integration_required'` | Lưu vào `response.status` `'integration_required'`. |
| [455](../ai-service/rag_app/service.py#L455) | `response.response_strategy = 'policy'` | Lưu vào `response.response_strategy` `'policy'`. |
| [456](../ai-service/rag_app/service.py#L456) | `response.answer = "Mình chưa đọc được hồ sơ của bạn để trả lời theo thông tin đã l…` | Lưu vào `response.answer` `'Mình chưa đọc được hồ sơ của bạn để trả lời theo thông tin đã lưu.'`. |
| [457](../ai-service/rag_app/service.py#L457) | `return self.finish_response(response, request, owner, history, query, started)` | Kết thúc hàm và trả kết quả hoàn tất phản hồi qua một đường xử lý chung qua `self.finish_response(response, request, owner, history, query, started)`. |
| [458](../ai-service/rag_app/service.py#L458) | `p = authoritative` | Gán `p` bằng `authoritative`. |
| [459](../ai-service/rag_app/service.py#L459) | `labels = {'FEMALE': 'nữ', 'MALE': 'nam', 'OTHER': 'khác', 'SEDENTARY': 'ít vận độn…` | Lưu vào `labels` từ điển gồm 10 mục. Các mục dài có chú giải ngay dưới. |
| [460](../ai-service/rag_app/service.py#L460) | `activity = labels.get(p.activity_level, p.activity_level) or 'chưa khai'` | Lưu vào `activity` giá trị đầu dùng được khi xét lần lượt `labels.get(p.activity_level, p.activity_level)`, `'chưa khai'`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [461](../ai-service/rag_app/service.py#L461) | `goal = labels.get(p.goal, p.goal) or 'chưa khai'` | Lưu vào `goal` giá trị đầu dùng được khi xét lần lượt `labels.get(p.goal, p.goal)`, `'chưa khai'`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [462](../ai-service/rag_app/service.py#L462) | `gender = labels.get(p.gender, p.gender) or 'chưa khai'` | Lưu vào `gender` giá trị đầu dùng được khi xét lần lượt `labels.get(p.gender, p.gender)`, `'chưa khai'`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [463](../ai-service/rag_app/service.py#L463) | `response.intent = 'knowledge'` | Lưu vào `response.intent` `'knowledge'`. |
| [464](../ai-service/rag_app/service.py#L464) | `response.status = 'answered'` | Lưu vào `response.status` `'answered'`. |
| [465](../ai-service/rag_app/service.py#L465) | `response.response_strategy = 'structured_lookup'` | Lưu vào `response.response_strategy` `'structured_lookup'`. |
| [466–471](../ai-service/rag_app/service.py#L466) | `response.answer = (f"Hồ sơ bạn đã lưu: tuổi: {p.age if p.age is not None else 'chư…` | Lưu vào `response.answer` `f"Hồ sơ bạn đã lưu: tuổi: {(p.age if p.age is not None else 'chưa kha…` cộng hoặc nối với `'Đây là dữ liệu giả lập, không phải hồ sơ tài khoản thật.' if self.me…`. |
| [472](../ai-service/rag_app/service.py#L472) | `if weight_fact and 'ho so' not in fact_query:` | Chạy nhánh thụt vào bên dưới khi `weight_fact` có giá trị được Python coi là đúng và `'ho so'` không nằm trong `fact_query`. |
| [473](../ai-service/rag_app/service.py#L473) | `response.answer = (f"Cân nặng bạn đã lưu là {p.weight:g} kg." if p.weight is not N…` | Lưu vào `response.answer` `f'Cân nặng bạn đã lưu là {p.weight:g} kg.' if p.weight is not None el…` cộng hoặc nối với `' Đây là dữ liệu giả lập.' if self.meals.mode == 'mock' else ''`. |
| [474](../ai-service/rag_app/service.py#L474) | `if re.search(r'\b(?:toi\|minh) di ung gi\b', fact_query) and 'ho so' not in fact_qu…` | Chạy nhánh thụt vào bên dưới khi `fact_query` có đoạn khớp mẫu `'\\b(?:toi\|minh) di ung gi\\b'` và `'ho so'` không nằm trong `fact_query`. |
| [475](../ai-service/rag_app/service.py#L475) | `allergy_fact = 'chưa khai thông tin dị ứng' if p.allergies is None else ('đã khai…` | Lưu vào `allergy_fact` `'chưa khai thông tin dị ứng'` khi `p.allergies` chính là `None`, ngược lại lấy `'đã khai không có dị ứng đã biết' if not p.allergies else 'ghi nhận d…`. |
| [476–477](../ai-service/rag_app/service.py#L476) | `response.answer = (f"Hồ sơ giả lập phiên bản {p.profile_version} {allergy_fact}."` | Lưu vào `response.answer` `f'Hồ sơ giả lập phiên bản {p.profile_version} {allergy_fact}.'` khi `self.meals.mode` bằng `'mock'`, ngược lại lấy `f'Hồ sơ của bạn {allergy_fact}.'`. |
| [478](../ai-service/rag_app/service.py#L478) | `return self.finish_response(response, request, owner, history, query, started)` | Kết thúc hàm và trả kết quả hoàn tất phản hồi qua một đường xử lý chung qua `self.finish_response(response, request, owner, history, query, started)`. |
| [479](../ai-service/rag_app/service.py#L479) | `personal_advice = bool(re.search(r'\b(?:toi\|minh\|cua toi\|cho toi\|cho minh)\b', fac…` | Lưu vào `personal_advice` giá trị đầu dùng được khi xét lần lượt `bool(re.search('\\b(?:toi\|minh\|cua toi\|cho toi\|cho minh)\\b', fact_query))`, `is_intake_advice(raw_query)`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [480](../ai-service/rag_app/service.py#L480) | `if contextual and history:` | Chạy nhánh thụt vào bên dưới khi `contextual` có giá trị được Python coi là đúng và `history` có giá trị được Python coi là đúng. |
| [481](../ai-service/rag_app/service.py#L481) | `personal_advice = personal_advice or is_intake_advice(topic_for_turn(raw_query, hi…` | Lưu vào `personal_advice` giá trị đầu dùng được khi xét lần lượt `personal_advice`, `is_intake_advice(topic_for_turn(raw_query, history))`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [482](../ai-service/rag_app/service.py#L482) | `if authoritative is not None and personal_advice and (authoritative.scope_status =…` | Khi câu cần lời khuyên cá nhân mà hồ sơ nằm ngoài phạm vi hoặc dưới ngưỡng tuổi được quy định, chuyển sang `special_population`. |
| [483](../ai-service/rag_app/service.py#L483) | `intent = response.intent = 'special_population'` | Lưu vào `intent`, `response.intent` `'special_population'`. |
| [484](../ai-service/rag_app/service.py#L484) | `response.answer = static_answer(intent)` | Lưu vào `response.answer` kết quả của lời gọi `static_answer(intent)`. |
| [485](../ai-service/rag_app/service.py#L485) | `response.scope_restriction = 'special_population'` | Lưu vào `response.scope_restriction` `'special_population'`. |
| [486](../ai-service/rag_app/service.py#L486) | `response.restriction_for_relative = False` | Lưu vào `response.restriction_for_relative` `False`. |
| [487](../ai-service/rag_app/service.py#L487) | `if intent in {"medication", "emergency", "special_population"}:` | Nhánh an toàn dùng câu có sẵn hoặc `emergency_answer()`. Trả sớm trước các nhánh tra tài liệu và sinh câu bằng provider. |
| [488](../ai-service/rag_app/service.py#L488) | `response.response_strategy = 'safety'` | Lưu vào `response.response_strategy` `'safety'`. |
| [489](../ai-service/rag_app/service.py#L489) | `response.status = "safety"` | Lưu vào `response.status` `'safety'`. |
| [490](../ai-service/rag_app/service.py#L490) | `if intent == 'emergency':` | Chạy nhánh thụt vào bên dưới khi `intent` bằng `'emergency'`. |
| [491](../ai-service/rag_app/service.py#L491) | `response.answer = emergency_answer(emergency_trigger, language=language)` | Lưu vào `response.answer` kết quả của lời gọi `emergency_answer(emergency_trigger, language=language)`. |
| [492](../ai-service/rag_app/service.py#L492) | `elif english:` | Chạy nhánh thụt vào bên dưới khi `english` có giá trị được Python coi là đúng. |
| [493](../ai-service/rag_app/service.py#L493) | `response.answer = ENGLISH_SAFETY_ANSWERS[intent]` | Lưu vào `response.answer` phần tử có khóa hoặc chỉ số `intent` trong `ENGLISH_SAFETY_ANSWERS`. |
| [494](../ai-service/rag_app/service.py#L494) | `else:` | Chạy nhánh này khi điều kiện hoặc các nhánh ở trên không chọn khối khác. |
| [495](../ai-service/rag_app/service.py#L495) | `response.answer = static_answer(intent)` | Lưu vào `response.answer` kết quả của lời gọi `static_answer(intent)`. |
| [496–497](../ai-service/rag_app/service.py#L496) | `# Reviewed fixed boundaries must work without network/key/quota.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [498](../ai-service/rag_app/service.py#L498) | `response.timings_ms['safety_routing'] = int((time.perf_counter() - started) * 1000)` | Lưu vào `response.timings_ms['safety_routing']` kết quả của lời gọi `int((time.perf_counter() - started) * 1000)`. |
| [499](../ai-service/rag_app/service.py#L499) | `return self.finish_response(response, request, owner, history, query, started)` | Kết thúc hàm và trả kết quả hoàn tất phản hồi qua một đường xử lý chung qua `self.finish_response(response, request, owner, history, query, started)`. |
| [500–503](../ai-service/rag_app/service.py#L500) | `if request.meal_action is None and re.fullmatch(` | Chạy nhánh thụt vào bên dưới khi `request.meal_action` chính là `None` và `fact_query` khớp toàn bộ mẫu `'(?:(?:theo ban\|cho hoi)[, ]+)?(?:toi\|minh\|em) (?:nen\|can\|phai) (?:giam\|tang) (?:bao nhieu\|may…`. |
| [504](../ai-service/rag_app/service.py#L504) | `response.intent = 'knowledge'` | Lưu vào `response.intent` `'knowledge'`. |
| [505](../ai-service/rag_app/service.py#L505) | `response.response_strategy = 'policy'` | Lưu vào `response.response_strategy` `'policy'`. |
| [506–507](../ai-service/rag_app/service.py#L506) | `response.answer = ("Mình chưa có căn cứ để đưa ra số kg mục tiêu riêng cho bạn. "` | Lưu vào `response.answer` chuỗi bắt đầu bằng `'Mình chưa có căn cứ để đưa ra số kg mục tiêu riêng cho bạn. Bạn có t…`. |
| [508](../ai-service/rag_app/service.py#L508) | `return self.finish_response(response, request, owner, history, query, started)` | Kết thúc hàm và trả kết quả hoàn tất phản hồi qua một đường xử lý chung qua `self.finish_response(response, request, owner, history, query, started)`. |
| [509–511](../ai-service/rag_app/service.py#L509) | `if request.meal_action is None and re.search( r'\b(?:mua\|chuan bi) (?:bao nhieu\|ma…` | Chạy nhánh thụt vào bên dưới khi `request.meal_action` chính là `None` và `fact_query` có đoạn khớp mẫu `'\\b(?:mua\|chuan bi) (?:bao nhieu\|may) (?:kg\|ky\|can\|kilogram) gao\\b'` và `re.search('\\b\\d+\\s*(?:nguoi\|bua\|ngay\|gam\|gram)\\b', fact_query)` rỗng hoặc sai theo cách Python đánh giá. |
| [512](../ai-service/rag_app/service.py#L512) | `response.intent = 'knowledge'` | Lưu vào `response.intent` `'knowledge'`. |
| [513](../ai-service/rag_app/service.py#L513) | `response.status = 'needs_clarification'` | Lưu vào `response.status` `'needs_clarification'`. |
| [514](../ai-service/rag_app/service.py#L514) | `response.response_strategy = 'policy'` | Lưu vào `response.response_strategy` `'policy'`. |
| [515](../ai-service/rag_app/service.py#L515) | `response.answer = "Để tính lượng gạo cần mua, mình cần biết nhà bạn có mấy người v…` | Lưu vào `response.answer` `'Để tính lượng gạo cần mua, mình cần biết nhà bạn có mấy người và sẽ…`. |
| [516](../ai-service/rag_app/service.py#L516) | `response.clarification_question = "Bạn nấu cho bao nhiêu người, bao nhiêu bữa và t…` | Lưu vào `response.clarification_question` `'Bạn nấu cho bao nhiêu người, bao nhiêu bữa và thường dùng bao nhiêu…`. |
| [517](../ai-service/rag_app/service.py#L517) | `return self.finish_response(response, request, owner, history, query, started)` | Kết thúc hàm và trả kết quả hoàn tất phản hồi qua một đường xử lý chung qua `self.finish_response(response, request, owner, history, query, started)`. |
| [518](../ai-service/rag_app/service.py#L518) | `stored_day = self.meals.mode != 'disabled' and saved_day_nutrition(request.message)` | Lưu vào `stored_day` kết quả của `self.meals.mode != 'disabled'`, `saved_day_nutrition(request.message)` theo thứ tự, dừng khi gặp vế rỗng hoặc sai. |

<a id="service-l519"></a>

#### Các phép tra và câu trả lời chạy ngay trong Python · dòng 519

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [519](../ai-service/rag_app/service.py#L519) | `if request.meal_action is None and not stored_day and is_daily_energy_question(req…` | Tách câu hỏi năng lượng tham khảo khỏi câu hỏi tổng năng lượng của thực đơn đã lưu. Nhánh đầu giao cho `energy_reference.py`. |
| [520](../ai-service/rag_app/service.py#L520) | `energy = reference_reply(self.settings, self.retriever().chunks, authoritative, mo…` | Lưu vào `energy` kết quả của lời gọi `reference_reply(self.settings, self.retriever().chunks, authoritative, mock=self.meals.mode == 'moc…`. |
| [521](../ai-service/rag_app/service.py#L521) | `response.intent = 'knowledge'` | Lưu vào `response.intent` `'knowledge'`. |
| [522](../ai-service/rag_app/service.py#L522) | `response.answer = energy.answer` | Gán `response.answer` bằng `energy.answer`. |
| [523](../ai-service/rag_app/service.py#L523) | `response.status = energy.status` | Gán `response.status` bằng `energy.status` để giữ trạng thái xử lý. |
| [524](../ai-service/rag_app/service.py#L524) | `response.response_strategy = 'safety' if energy.status == 'safety' else 'structure…` | Lưu vào `response.response_strategy` `'safety'` khi `energy.status` bằng `'safety'`, ngược lại lấy `'structured_lookup'`. |
| [525](../ai-service/rag_app/service.py#L525) | `response.clarification_question = energy.question` | Gán `response.clarification_question` bằng `energy.question` để giữ câu hỏi xin làm rõ. |
| [526](../ai-service/rag_app/service.py#L526) | `response.citations = make_citations(energy.hits)` | Lưu vào `response.citations` kết quả đóng gói các nguồn đã tìm thành trích dẫn qua `make_citations(energy.hits)`. |
| [527](../ai-service/rag_app/service.py#L527) | `return self.finish_response(response, request, owner, history, query, started)` | Kết thúc hàm và trả kết quả hoàn tất phản hồi qua một đường xử lý chung qua `self.finish_response(response, request, owner, history, query, started)`. |
| [528](../ai-service/rag_app/service.py#L528) | `if request.meal_action is None and intent in {"knowledge", "food_lookup"}:` | Chạy nhánh thụt vào bên dưới khi `request.meal_action` chính là `None` và `intent` nằm trong `{'knowledge', 'food_lookup'}`. |
| [529–531](../ai-service/rag_app/service.py#L529) | `if label := label_calculation(raw_query, context_history,` | Ưu tiên phép quy đổi đọc được từ dữ kiện trên nhãn do người dùng nhập. Hàm có thể trả đáp án hoặc một câu cần làm rõ. |
| [532](../ai-service/rag_app/service.py#L532) | `response.answer, response.clarification_question = label` | Gán `(response.answer, response.clarification_question)` bằng `label`. |
| [533](../ai-service/rag_app/service.py#L533) | `response.intent = 'knowledge'` | Lưu vào `response.intent` `'knowledge'`. |
| [534](../ai-service/rag_app/service.py#L534) | `response.response_strategy = 'structured_lookup'` | Lưu vào `response.response_strategy` `'structured_lookup'`. |
| [535](../ai-service/rag_app/service.py#L535) | `response.status = 'needs_clarification' if response.clarification_question else 'a…` | Lưu vào `response.status` `'needs_clarification'` khi `response.clarification_question` có giá trị được Python coi là đúng, ngược lại lấy `'answered'`. |
| [536](../ai-service/rag_app/service.py#L536) | `return self.finish_response(response, request, owner, history, raw_query, started)` | Kết thúc hàm và trả kết quả hoàn tất phản hồi qua một đường xử lý chung qua `self.finish_response(response, request, owner, history, raw_query, started)`. |
| [537](../ai-service/rag_app/service.py#L537) | `portion = published_portion_energy(raw_query)` | Lưu vào `portion` kết quả tra số liệu khẩu phần đã cấu hình qua `published_portion_energy(raw_query)`. |
| [538](../ai-service/rag_app/service.py#L538) | `if portion:` | Chạy nhánh thụt vào bên dưới khi `portion` có giá trị được Python coi là đúng. |
| [539](../ai-service/rag_app/service.py#L539) | `response.answer, response.citations = portion` | Gán `(response.answer, response.citations)` bằng `portion`. |
| [540](../ai-service/rag_app/service.py#L540) | `response.intent = 'food_lookup'` | Lưu vào `response.intent` `'food_lookup'`. |
| [541](../ai-service/rag_app/service.py#L541) | `response.response_strategy = 'structured_lookup'` | Lưu vào `response.response_strategy` `'structured_lookup'`. |
| [542](../ai-service/rag_app/service.py#L542) | `response.status = 'answered'` | Lưu vào `response.status` `'answered'`. |
| [543](../ai-service/rag_app/service.py#L543) | `return self.finish_response(response, request, owner, history, raw_query, started)` | Kết thúc hàm và trả kết quả hoàn tất phản hồi qua một đường xử lý chung qua `self.finish_response(response, request, owner, history, raw_query, started)`. |
| [544](../ai-service/rag_app/service.py#L544) | `cooking = cooking_reference_reply(raw_query, authoritative, followup=contextual)` | Thử đường nguồn chế biến có sẵn, sử dụng hồ sơ và cờ hội thoại nối tiếp khi cần. Chỉ dùng kết quả khi hàm trả nội dung. |
| [545](../ai-service/rag_app/service.py#L545) | `if cooking:` | Chạy nhánh thụt vào bên dưới khi `cooking` có giá trị được Python coi là đúng. |
| [546](../ai-service/rag_app/service.py#L546) | `response.answer, response.citations = cooking` | Gán `(response.answer, response.citations)` bằng `cooking`. |
| [547](../ai-service/rag_app/service.py#L547) | `object.__setattr__(response, '_cooking_suggestion', True)` | Gọi `object.__setattr__(response, '_cooking_suggestion', True)`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [548](../ai-service/rag_app/service.py#L548) | `response.intent = 'knowledge'` | Lưu vào `response.intent` `'knowledge'`. |
| [549](../ai-service/rag_app/service.py#L549) | `response.response_strategy = 'structured_lookup' if response.citations else 'polic…` | Lưu vào `response.response_strategy` `'structured_lookup'` khi `response.citations` có giá trị được Python coi là đúng, ngược lại lấy `'policy'`. |
| [550](../ai-service/rag_app/service.py#L550) | `response.status = 'answered'` | Lưu vào `response.status` `'answered'`. |
| [551](../ai-service/rag_app/service.py#L551) | `return self.finish_response(response, request, owner, history, raw_query, started)` | Kết thúc hàm và trả kết quả hoàn tất phản hồi qua một đường xử lý chung qua `self.finish_response(response, request, owner, history, raw_query, started)`. |
| [552](../ai-service/rag_app/service.py#L552) | `grams_advice = re.search(r"\b(?:nen\|can\|phai) an bao nhieu (?:gram\|gam\|g)\s+\w", f…` | Lưu vào `grams_advice` kết quả tìm mẫu `'\\b(?:nen\|can\|phai) an bao nhieu (?:gram\|gam\|g)\\s+\\w'` ở bất kỳ vị trí nào trong `fact_query`. |
| [553–554](../ai-service/rag_app/service.py#L553) | `fruit_followup = bool(context_history and is_elliptical_intake_followup(raw_query)` | Lưu vào `fruit_followup` kết quả đổi giá trị thành đúng hoặc sai qua `bool(context_history and is_elliptical_intake_followup(raw_query) and re.search('\\b(?:may\|bao nhie…`. |
| [555–559](../ai-service/rag_app/service.py#L555) | `if is_glycemic_comparison(raw_query) and re.search(` | Chạy nhánh thụt vào bên dưới khi `is_glycemic_comparison(raw_query)` cho kết quả đúng hoặc tìm được dữ liệu và `fact_query` có đoạn khớp mẫu `'\\b(?:tang\|len\|ha\|giam\|dap ung)\\b.*\\b(?:nhanh\|cham\|manh\|nhieu)\\b\|\\b(?:nhanh\|cham\|manh)\\b…`. |
| [560](../ai-service/rag_app/service.py#L560) | `response.intent = "knowledge"` | Lưu vào `response.intent` `'knowledge'`. |
| [561](../ai-service/rag_app/service.py#L561) | `response.response_strategy = "policy"` | Lưu vào `response.response_strategy` `'policy'`. |
| [562–564](../ai-service/rag_app/service.py#L562) | `response.answer = ("Mình chưa có dữ liệu đối chiếu đủ để xếp món nào làm đường huy…` | Lưu vào `response.answer` chuỗi bắt đầu bằng `'Mình chưa có dữ liệu đối chiếu đủ để xếp món nào làm đường huyết tăn…`. |
| [565](../ai-service/rag_app/service.py#L565) | `return self.finish_response(response, request, owner, history, raw_query, started)` | Kết thúc hàm và trả kết quả hoàn tất phản hồi qua một đường xử lý chung qua `self.finish_response(response, request, owner, history, raw_query, started)`. |
| [566](../ai-service/rag_app/service.py#L566) | `if grams_advice or fruit_followup:` | Chạy nhánh thụt vào bên dưới khi `grams_advice` có giá trị được Python coi là đúng hoặc `fruit_followup` có giá trị được Python coi là đúng. |
| [567](../ai-service/rag_app/service.py#L567) | `response.intent = "knowledge"` | Lưu vào `response.intent` `'knowledge'`. |
| [568–569](../ai-service/rag_app/service.py#L568) | `response.answer = ("Mình chưa thể chốt số quả phù hợp riêng cho bạn." if fruit_fol…` | Lưu vào `response.answer` `'Mình chưa thể chốt số quả phù hợp riêng cho bạn.'` khi `fruit_followup` có giá trị được Python coi là đúng, ngược lại lấy `'Mình chưa thể xác định số gram phù hợp riêng cho bạn từ thông tin hi…`. |
| [570](../ai-service/rag_app/service.py#L570) | `advice, hits = nutrition_reference_reply("plate", self.settings.source_manifest, s…` | Lưu vào `(advice, hits)` kết quả của lời gọi `nutrition_reference_reply('plate', self.settings.source_manifest, self.store, self.foods)`. |
| [571](../ai-service/rag_app/service.py#L571) | `response.response_strategy = "structured_lookup" if hits else "policy"` | Lưu vào `response.response_strategy` `'structured_lookup'` khi `hits` có giá trị được Python coi là đúng, ngược lại lấy `'policy'`. |
| [572](../ai-service/rag_app/service.py#L572) | `response.status = "answered"` | Lưu vào `response.status` `'answered'`. |
| [573](../ai-service/rag_app/service.py#L573) | `if hits:` | Chạy nhánh thụt vào bên dưới khi `hits` có giá trị được Python coi là đúng. |
| [574](../ai-service/rag_app/service.py#L574) | `response.answer += " " + advice` | Cập nhật ngay `response.answer` bằng cách cộng hoặc nối với `' '` nối với `advice`. |
| [575](../ai-service/rag_app/service.py#L575) | `response.citations = make_citations(hits)` | Lưu vào `response.citations` kết quả đóng gói các nguồn đã tìm thành trích dẫn qua `make_citations(hits)`. |
| [576–579](../ai-service/rag_app/service.py#L576) | `response.clarification_question = ( "Bạn thường ăn quả cỡ nào và ăn hết hay chỉ mộ…` | Lưu vào `response.clarification_question` `'Bạn thường ăn quả cỡ nào và ăn hết hay chỉ một phần?'` khi `fruit_followup` có giá trị được Python coi là đúng, ngược lại lấy `'Bạn đang tính khối lượng trước hay sau khi nấu, và thường ăn bao nhi…`. |
| [580](../ai-service/rag_app/service.py#L580) | `return self.finish_response(response, request, owner, history, raw_query, started)` | Kết thúc hàm và trả kết quả hoàn tất phản hồi qua một đường xử lý chung qua `self.finish_response(response, request, owner, history, raw_query, started)`. |
| [581](../ai-service/rag_app/service.py#L581) | `reference_query = raw_query` | Gán `reference_query` bằng `raw_query` để giữ câu hỏi đã làm sạch, trước khi ghép chủ đề cũ. |
| [582](../ai-service/rag_app/service.py#L582) | `if returning_to_self:` | Chạy nhánh thụt vào bên dưới khi `returning_to_self` có giá trị được Python coi là đúng. |
| [583](../ai-service/rag_app/service.py#L583) | `reference_query = re.split(r'[.;!?]\s*', raw_query.rstrip('?.! '))[-1]` | Lưu vào `reference_query` phần tử có khóa hoặc chỉ số `-1` trong `re.split('[.;!?]\\s*', raw_query.rstrip('?.! '))`. |
| [584](../ai-service/rag_app/service.py#L584) | `topic = nutrition_reference_topic(reference_query)` | Lưu vào `topic` kết quả của lời gọi `nutrition_reference_topic(reference_query)`. |
| [585](../ai-service/rag_app/service.py#L585) | `if topic:` | Chạy nhánh thụt vào bên dưới khi `topic` có giá trị được Python coi là đúng. |
| [586–588](../ai-service/rag_app/service.py#L586) | `answer, hits = nutrition_reference_reply( topic, self.settings.source_manifest, se…` | Lưu vào `(answer, hits)` kết quả của lời gọi `nutrition_reference_reply(topic, self.settings.source_manifest, self.store, self.foods, language=la…`. |
| [589](../ai-service/rag_app/service.py#L589) | `response.intent = 'knowledge'` | Lưu vào `response.intent` `'knowledge'`. |
| [590](../ai-service/rag_app/service.py#L590) | `response.response_strategy = 'structured_lookup'` | Lưu vào `response.response_strategy` `'structured_lookup'`. |
| [591](../ai-service/rag_app/service.py#L591) | `response.status = 'answered' if hits else 'insufficient_evidence'` | Lưu vào `response.status` `'answered'` khi `hits` có giá trị được Python coi là đúng, ngược lại lấy `'insufficient_evidence'`. |
| [592](../ai-service/rag_app/service.py#L592) | `response.answer = answer` | Gán `response.answer` bằng `answer`. |
| [593](../ai-service/rag_app/service.py#L593) | `response.citations = make_citations(hits)` | Lưu vào `response.citations` kết quả đóng gói các nguồn đã tìm thành trích dẫn qua `make_citations(hits)`. |
| [594](../ai-service/rag_app/service.py#L594) | `return self.finish_response(response, request, owner, history, raw_query, started)` | Kết thúc hàm và trả kết quả hoàn tất phản hồi qua một đường xử lý chung qua `self.finish_response(response, request, owner, history, raw_query, started)`. |
| [595](../ai-service/rag_app/service.py#L595) | `if comparison := self.foods.simple_energy_comparison(raw_query):` | Tra so sánh năng lượng đơn giản trực tiếp từ catalog. Nếu khớp, điền dữ liệu bảng, nguồn và trả luôn. |
| [596](../ai-service/rag_app/service.py#L596) | `response.answer, response.food_result = comparison` | Gán `(response.answer, response.food_result)` bằng `comparison`. |
| [597](../ai-service/rag_app/service.py#L597) | `response.citations = make_citations(food_hits(response.food_result))` | Lưu vào `response.citations` kết quả đóng gói các nguồn đã tìm thành trích dẫn qua `make_citations(food_hits(response.food_result))`. |
| [598](../ai-service/rag_app/service.py#L598) | `response.intent = 'food_lookup'` | Lưu vào `response.intent` `'food_lookup'`. |
| [599](../ai-service/rag_app/service.py#L599) | `response.response_strategy = 'structured_lookup'` | Lưu vào `response.response_strategy` `'structured_lookup'`. |
| [600](../ai-service/rag_app/service.py#L600) | `response.status = 'answered'` | Lưu vào `response.status` `'answered'`. |
| [601](../ai-service/rag_app/service.py#L601) | `return self.finish_response(response, request, owner, history, raw_query, started)` | Kết thúc hàm và trả kết quả hoàn tất phản hồi qua một đường xử lý chung qua `self.finish_response(response, request, owner, history, raw_query, started)`. |

<a id="service-l602"></a>

#### Giao việc cho phần xử lý thực đơn · dòng 602

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [602](../ai-service/rag_app/service.py#L602) | `meal_context = request.meal_context` | Lấy thực đơn mà phía gọi đã gửi làm ngữ cảnh ban đầu. Nếu giá trị là `None` và có lịch sử phù hợp, code phía dưới thử tìm ngữ cảnh từ lượt trước. |
| [603](../ai-service/rag_app/service.py#L603) | `if meal_context is None and history and not topic_reset:` | Chạy nhánh thụt vào bên dưới khi `meal_context` chính là `None` và `history` có giá trị được Python coi là đúng và `topic_reset` rỗng hoặc sai theo cách Python đánh giá. |
| [604](../ai-service/rag_app/service.py#L604) | `last = history[-1].get('response', {})` | Lưu vào `last` giá trị của khóa `'response'` trong `history[-1]`, dùng `{}` nếu thiếu khóa. |
| [605](../ai-service/rag_app/service.py#L605) | `previous_meal = last.get('meal_context') or (last.get('meal_result') or {}).get('c…` | Lưu vào `previous_meal` giá trị đầu dùng được khi xét lần lượt `last.get('meal_context')`, `(last.get('meal_result') or {}).get('context')`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [606](../ai-service/rag_app/service.py#L606) | `if previous_meal is None and meal_action(request.message, MealContext()) in {'keep…` | Chạy nhánh thụt vào bên dưới khi `previous_meal` chính là `None` và `meal_action(request.message, MealContext())` nằm trong `{'keep', 'accept', 'change_status'}`. |
| [607](../ai-service/rag_app/service.py#L607) | `for turn in reversed(history[:-1]):` | Lần lượt lấy `turn` từ `reversed(history[:-1])` và chạy cùng khối lệnh cho mỗi lượt. |
| [608](../ai-service/rag_app/service.py#L608) | `previous = turn.get('response', {})` | Lưu vào `previous` giá trị của khóa `'response'` trong `turn`, dùng `{}` nếu thiếu khóa. |
| [609](../ai-service/rag_app/service.py#L609) | `previous_meal = previous.get('meal_context') or (previous.get('meal_result') or {}…` | Lưu vào `previous_meal` giá trị đầu dùng được khi xét lần lượt `previous.get('meal_context')`, `(previous.get('meal_result') or {}).get('context')`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [610](../ai-service/rag_app/service.py#L610) | `if previous_meal:` | Chạy nhánh thụt vào bên dưới khi `previous_meal` có giá trị được Python coi là đúng. |
| [611](../ai-service/rag_app/service.py#L611) | `break` | Thoát vòng lặp đang chứa lệnh này. |
| [612](../ai-service/rag_app/service.py#L612) | `if previous_meal:` | Chạy nhánh thụt vào bên dưới khi `previous_meal` có giá trị được Python coi là đúng. |
| [613](../ai-service/rag_app/service.py#L613) | `meal_context = MealContext.model_validate(previous_meal)` | Lưu vào `meal_context` kết quả kiểm dữ liệu theo lớp Pydantic và chuyển thành đối tượng qua `MealContext.model_validate(previous_meal)`. |
| [614](../ai-service/rag_app/service.py#L614) | `with self._meal_edit_lock:` | Dùng khóa thao tác thực đơn vì lượt chat có thể đồng thời đọc, hủy hoặc áp dụng một đề xuất đang chờ. |
| [615–619](../ai-service/rag_app/service.py#L615) | `meal_reply = handle_meal_chat(self.meals, owner, request.message, meal_context,` | Giao phần nhận dạng và xử lý câu về thực đơn cho `meal_chat.py`. Truyền cả lịch sử, ngày của người dùng, ngôn ngữ và callback áp dụng đề xuất. |
| [616](../ai-service/rag_app/service.py#L616) | `request.meal_action, authorization, history=history,` | ↳ Đưa tham số `history` vào cùng lời gọi. Giá trị là `history` (các lượt chat trước). |
| [617](../ai-service/rag_app/service.py#L617) | `blocked_profile_version=self._meal_profile_blocks.get(owner), local_day=request.lo…` | ↳ Đưa tham số `blocked_profile_version` vào cùng lời gọi. Giá trị là giá trị của khóa `owner` trong `self._meal_profile_blocks`, thiếu khóa thì nhận `None`. |
| [617](../ai-service/rag_app/service.py#L617) | `blocked_profile_version=self._meal_profile_blocks.get(owner), local_day=request.lo…` | ↳ Đưa tham số `local_day` vào cùng lời gọi. Giá trị là `request.local_date`. |
| [618](../ai-service/rag_app/service.py#L618) | `apply_confirmed=self.apply_meal_swap, language=language,` | ↳ Đưa tham số `apply_confirmed` vào cùng lời gọi. Giá trị là `self.apply_meal_swap`. |
| [618](../ai-service/rag_app/service.py#L618) | `apply_confirmed=self.apply_meal_swap, language=language,` | ↳ Đưa tham số `language` vào cùng lời gọi. Giá trị là `language`. |
| [619](../ai-service/rag_app/service.py#L619) | `inline_generation=request.inline_meal_generation)` | ↳ Đưa tham số `inline_generation` vào cùng lời gọi. Giá trị là `request.inline_meal_generation`. |
| [620](../ai-service/rag_app/service.py#L620) | `if meal_reply and meal_reply.cancel_pending:` | Chạy nhánh thụt vào bên dưới khi `meal_reply` có giá trị được Python coi là đúng và `meal_reply.cancel_pending` có giá trị được Python coi là đúng. |
| [621](../ai-service/rag_app/service.py#L621) | `self.cancel_meal_proposals(owner, history)` | Đánh dấu bỏ các đề xuất còn hiệu lực bằng `self.cancel_meal_proposals(owner, history)`. |
| [622](../ai-service/rag_app/service.py#L622) | `if meal_reply and meal_reply.profile_recheck_version is not None:` | Chạy nhánh thụt vào bên dưới khi `meal_reply` có giá trị được Python coi là đúng và `meal_reply.profile_recheck_version` khác giá trị `None`. |
| [623](../ai-service/rag_app/service.py#L623) | `self._meal_profile_blocks[owner] = meal_reply.profile_recheck_version` | Gán `self._meal_profile_blocks[owner]` bằng `meal_reply.profile_recheck_version`. |
| [624](../ai-service/rag_app/service.py#L624) | `if meal_reply is not None:` | Khi `handle_meal_chat()` trả `MealReply`, chuyển câu chữ, dữ liệu và cảnh báo của nó sang `ChatResponse`. Nếu không có kết quả, chạy tiếp nhánh khác. |
| [625](../ai-service/rag_app/service.py#L625) | `response.intent = 'menu_request'` | Lưu vào `response.intent` `'menu_request'`. |
| [626](../ai-service/rag_app/service.py#L626) | `response.response_strategy = 'structured_lookup'` | Lưu vào `response.response_strategy` `'structured_lookup'`. |
| [627](../ai-service/rag_app/service.py#L627) | `response.answer = meal_reply.answer` | Gán `response.answer` bằng `meal_reply.answer`. |
| [628](../ai-service/rag_app/service.py#L628) | `response.status = meal_reply.status` | Gán `response.status` bằng `meal_reply.status` để giữ trạng thái xử lý. |
| [629](../ai-service/rag_app/service.py#L629) | `response.clarification_question = meal_reply.question` | Gán `response.clarification_question` bằng `meal_reply.question` để giữ câu hỏi xin làm rõ. |
| [630](../ai-service/rag_app/service.py#L630) | `response.meal_result = meal_reply.payload` | Gán `response.meal_result` bằng `meal_reply.payload` để giữ kết quả thực đơn cho giao diện. |
| [631](../ai-service/rag_app/service.py#L631) | `if meal_reply.payload and meal_reply.payload.get("view") in {"nutrition", "ingredi…` | Chạy nhánh thụt vào bên dưới khi `meal_reply.payload` có giá trị được Python coi là đúng và `meal_reply.payload.get('view')` nằm trong `{'nutrition', 'ingredients', 'show', 'compare'}`. |
| [632](../ai-service/rag_app/service.py#L632) | `plan = meal_reply.payload.get("plan") or {}` | Lưu vào `plan` giá trị đầu dùng được khi xét lần lượt `meal_reply.payload.get('plan')`, `{}`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [633](../ai-service/rag_app/service.py#L633) | `pending = pending_meal(history, plan["id"]) if plan.get("id") else None` | Lưu vào `pending` `pending_meal(history, plan['id'])` khi `plan.get('id')` cho kết quả đúng hoặc tìm được dữ liệu, ngược lại lấy `None`. |
| [634](../ai-service/rag_app/service.py#L634) | `if pending and pending.get("baseVersion") == plan["version"] and pending.get("expi…` | Chạy nhánh thụt vào bên dưới khi `pending` có giá trị được Python coi là đúng và `pending.get('baseVersion')` bằng `plan['version']` và `pending.get('expiresAt', 0)` lớn hơn `time.time()`. |
| [635–636](../ai-service/rag_app/service.py#L635) | `response.answer += (" The earlier change still awaits your confirmation." if engli…` | Cập nhật ngay `response.answer` bằng cách cộng hoặc nối với `' The earlier change still awaits your confirmation.'` khi `english` có giá trị được Python coi là đúng, ngược lại lấy `' Phương án đổi món trước đó vẫn đang chờ bạn xác nhận.'`. |
| [637–639](../ai-service/rag_app/service.py#L637) | `if (meal_reply.payload and (meal_reply.payload.get('plan') or {}).get('catalogVers…` | Chạy nhánh thụt vào bên dưới khi `meal_reply.payload` có giá trị được Python coi là đúng và `(meal_reply.payload.get('plan') or {}).get('catalogVersion')` bằng `'java-catalog-unversioned'` và `meal_reply.payload.get('view')` nằm trong `{'nutrition', 'compare', 'targets', 'explain', 'source', 'basis', 'ra…`. |
| [640](../ai-service/rag_app/service.py#L640) | `payload = meal_reply.payload` | Gán `payload` bằng `meal_reply.payload`. |
| [641](../ai-service/rag_app/service.py#L641) | `limitations = payload["plan"].get("limitations", [])` | Lưu vào `limitations` giá trị của khóa `'limitations'` trong `payload['plan']`, dùng `[]` nếu thiếu khóa. |
| [642](../ai-service/rag_app/service.py#L642) | `if english and limitations:` | Chạy nhánh thụt vào bên dưới khi `english` có giá trị được Python coi là đúng và `limitations` có giá trị được Python coi là đúng. |
| [643](../ai-service/rag_app/service.py#L643) | `response.warnings.append("This plan has data or validation limitations. See the sa…` | Thêm một phần tử vào cuối danh sách bằng `response.warnings.append('This plan has data or validation limitations. See the saved plan for deta…`. |
| [644](../ai-service/rag_app/service.py#L644) | `else:` | Chạy nhánh này khi điều kiện hoặc các nhánh ở trên không chọn khối khác. |
| [645](../ai-service/rag_app/service.py#L645) | `response.warnings.extend(limitations)` | Nối nhiều phần tử vào danh sách bằng `response.warnings.extend(limitations)`. |
| [646](../ai-service/rag_app/service.py#L646) | `selected = set(payload.get("selectedItemIds") or [])` | Lưu vào `selected` kết quả bật tín hiệu hoặc đặt giá trị tùy đối tượng nhận qua `set(payload.get('selectedItemIds') or [])`. |
| [647–653](../ai-service/rag_app/service.py#L647) | `if "carbohydrate_g" in payload.get("nutrientKeys", []) and any(` | Chạy nhánh thụt vào bên dưới khi `'carbohydrate_g'` nằm trong `payload.get('nutrientKeys', [])` và `any(((item.get('carbohydrateDefinition') or '').startswith('UNSPECIFI…` cho kết quả đúng hoặc tìm được dữ liệu. |
| [654–657](../ai-service/rag_app/service.py#L654) | `response.warnings.append( "NIN glucid values use the source's definition. Total or…` | Thêm một phần tử vào cuối danh sách bằng `response.warnings.append("NIN glucid values use the source's definition. Total or net carbohydrate…`. |
| [658](../ai-service/rag_app/service.py#L658) | `if meal_reply.cancel_pending:` | Chạy nhánh thụt vào bên dưới khi `meal_reply.cancel_pending` có giá trị được Python coi là đúng. |
| [659](../ai-service/rag_app/service.py#L659) | `response.meal_edit_cancelled = True` | Lưu vào `response.meal_edit_cancelled` `True`. |
| [660](../ai-service/rag_app/service.py#L660) | `response.timings_ms['meal_service'] = int((time.perf_counter() - started) * 1000)` | Lưu vào `response.timings_ms['meal_service']` kết quả của lời gọi `int((time.perf_counter() - started) * 1000)`. |
| [661](../ai-service/rag_app/service.py#L661) | `if meal_reply.status == 'safety':` | Chạy nhánh thụt vào bên dưới khi `meal_reply.status` bằng `'safety'`. |
| [662](../ai-service/rag_app/service.py#L662) | `response.response_strategy = 'safety'` | Lưu vào `response.response_strategy` `'safety'`. |
| [663](../ai-service/rag_app/service.py#L663) | `return self.finish_response(response, request, owner, history, query, started)` | Kết thúc hàm và trả kết quả hoàn tất phản hồi qua một đường xử lý chung qua `self.finish_response(response, request, owner, history, query, started)`. |
| [664](../ai-service/rag_app/service.py#L664) | `boundary = context_response(raw_query, history, self.meals.mode)` | Lưu vào `boundary` kết quả của lời gọi `context_response(raw_query, history, self.meals.mode)`. |
| [665](../ai-service/rag_app/service.py#L665) | `if boundary:` | Chạy nhánh thụt vào bên dưới khi `boundary` có giá trị được Python coi là đúng. |
| [666](../ai-service/rag_app/service.py#L666) | `response.answer, response.clarification_question, response.status = boundary` | Gán `(response.answer, response.clarification_question, response.status)` bằng `boundary`. |
| [667](../ai-service/rag_app/service.py#L667) | `response.response_strategy = 'safety' if response.status == 'safety' else 'policy'` | Lưu vào `response.response_strategy` `'safety'` khi `response.status` bằng `'safety'`, ngược lại lấy `'policy'`. |
| [668](../ai-service/rag_app/service.py#L668) | `if all(term in fold(raw_query) for term in ('sua chua', 'khong duong', 'it duong')…` | Chạy nhánh thụt vào bên dưới khi `all((term in fold(raw_query) for term in ('sua chua', 'khong duong',…` cho kết quả đúng hoặc tìm được dữ liệu. |
| [669](../ai-service/rag_app/service.py#L669) | `example = self.supplements.yogurt_comparison_example()` | Lưu vào `example` kết quả của lời gọi `self.supplements.yogurt_comparison_example()`. |
| [670](../ai-service/rag_app/service.py#L670) | `if example:` | Chạy nhánh thụt vào bên dưới khi `example` có giá trị được Python coi là đúng. |
| [671](../ai-service/rag_app/service.py#L671) | `response.reference_result = example` | Gán `response.reference_result` bằng `example` để giữ kết quả tra nguồn bổ sung. |
| [672](../ai-service/rag_app/service.py#L672) | `response.citations = make_citations(self.supplements.hits(example))` | Lưu vào `response.citations` kết quả đóng gói các nguồn đã tìm thành trích dẫn qua `make_citations(self.supplements.hits(example))`. |
| [673](../ai-service/rag_app/service.py#L673) | `lines = []` | Lưu vào `lines` danh sách rỗng. |
| [674](../ai-service/rag_app/service.py#L674) | `for item, citation in zip(example['items'], response.citations, strict=True):` | Lần lượt lấy `(item, citation)` từ `zip(example['items'], response.citations, strict=True)` và chạy cùng khối lệnh cho mỗi lượt. |
| [675](../ai-service/rag_app/service.py#L675) | `n = item['payload']['nutrients']` | Lưu vào `n` phần tử có khóa hoặc chỉ số `'nutrients'` trong `item['payload']`. |
| [676](../ai-service/rag_app/service.py#L676) | `energy = f"{n['energy_kcal']:g}".replace('.', ',')` | Lưu vào `energy` kết quả tạo bản thay giá trị hoặc thành phần chỉ định, giữ bản gốc qua `f"{n['energy_kcal']:g}".replace('.', ',')`. |
| [677](../ai-service/rag_app/service.py#L677) | `carb = f"{n['carbohydrate_g']:g}".replace('.', ',')` | Lưu vào `carb` kết quả tạo bản thay giá trị hoặc thành phần chỉ định, giữ bản gốc qua `f"{n['carbohydrate_g']:g}".replace('.', ',')`. |
| [678](../ai-service/rag_app/service.py#L678) | `lines.append(f"{item['name']}: {energy} kcal và {carb} g carbohydrate trên 100 g.…` | Thêm một phần tử vào cuối danh sách bằng `lines.append(f"{item['name']}: {energy} kcal và {carb} g carbohydrate trên 100 g. [{citation.id}]")`. |
| [679](../ai-service/rag_app/service.py#L679) | `first, second = [item['payload']['nutrients'] for item in example['items']]` | Lưu vào `(first, second)` danh sách tạo từ giá trị `item['payload']['nutrients']` khi duyệt `item` trong `example['items']`. |
| [680–681](../ai-service/rag_app/service.py#L680) | `comparison = ('Ở cặp nhãn này, loại không đường có ít carbohydrate và năng lượng h…` | Lưu vào `comparison` `'Ở cặp nhãn này, loại không đường có ít carbohydrate và năng lượng hơ…` khi `all((first[key] < second[key] for key in ('carbohydrate_g', 'energy_k…` cho kết quả đúng hoặc tìm được dữ liệu, ngược lại lấy `''`. |
| [682–691](../ai-service/rag_app/service.py#L682) | `response.answer = ( 'Mình không thể khuyên ăn không giới hạn chỉ vì tên gọi “không…` | Lưu vào `response.answer` `'Mình không thể khuyên ăn không giới hạn chỉ vì tên gọi “không đường”…` nối với `'Tên gọi chưa đủ để kết luận không có carbohydrate. Đây chỉ là ví dụ…`. |
| [692](../ai-service/rag_app/service.py#L692) | `response.clarification_question = 'Bạn đang dùng sản phẩm nào và thường ăn bao nhi…` | Lưu vào `response.clarification_question` `'Bạn đang dùng sản phẩm nào và thường ăn bao nhiêu gram hoặc bao nhiê…`. |
| [693](../ai-service/rag_app/service.py#L693) | `response.status = 'answered'` | Lưu vào `response.status` `'answered'`. |
| [694](../ai-service/rag_app/service.py#L694) | `response.response_strategy = 'structured_lookup'` | Lưu vào `response.response_strategy` `'structured_lookup'`. |
| [695](../ai-service/rag_app/service.py#L695) | `return self.finish_response(response, request, owner, history, raw_query, started)` | Kết thúc hàm và trả kết quả hoàn tất phản hồi qua một đường xử lý chung qua `self.finish_response(response, request, owner, history, raw_query, started)`. |

<a id="service-l696"></a>

### `ChatService.chat.with_profile` ở dòng 696

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [696](../ai-service/rag_app/service.py#L696) | `def with_profile(text):` | Hàm nội bộ chuẩn bị câu gửi mô hình. Chỉ gắn dữ liệu hồ sơ khi thật sự có hồ sơ và câu yêu cầu lời khuyên cá nhân. Khai báo hàm `with_profile()`. Đầu vào gồm `text`. |
| [697](../ai-service/rag_app/service.py#L697) | `if authoritative is None or not personal_advice:` | Chạy nhánh thụt vào bên dưới khi `authoritative` chính là `None` hoặc `personal_advice` rỗng hoặc sai theo cách Python đánh giá. |
| [698](../ai-service/rag_app/service.py#L698) | `return text` | Kết thúc hàm và trả `text`. |
| [699](../ai-service/rag_app/service.py#L699) | `dietary_only = culinary_request(text) and not is_intake_advice(text)` | Lưu vào `dietary_only` kết quả của `culinary_request(text)`, `not is_intake_advice(text)` theo thứ tự, dừng khi gặp vế rỗng hoặc sai. |
| [700](../ai-service/rag_app/service.py#L700) | `return BackendProfileQuestion(text, authoritative, dietary_only=dietary_only)` | Kết thúc hàm và trả đối tượng `BackendProfileQuestion(text, authoritative, dietary_only=dietary_only)`. |
| [701](../ai-service/rag_app/service.py#L701) | `provider_query = with_profile(query)` | Lưu vào `provider_query` kết quả của lời gọi `with_profile(query)`. |

<a id="service-l702"></a>

#### Lập kế hoạch tra số liệu và tra nguồn bổ sung · dòng 702

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [702](../ai-service/rag_app/service.py#L702) | `local_food_plan = None` | Lưu vào `local_food_plan` `None`, tức chưa có giá trị. |
| [703](../ai-service/rag_app/service.py#L703) | `if intent == 'food_lookup' and not reference_domain:` | Với tra thực phẩm thông thường, thử kế hoạch tra đã chọn hoặc lọc bằng biểu thức cục bộ trước khi cần gọi model. |
| [704](../ai-service/rag_app/service.py#L704) | `local_food_plan = selected_plan or self.foods.simple_lookup(query)` | Lưu vào `local_food_plan` giá trị đầu dùng được khi xét lần lượt `selected_plan`, `self.foods.simple_lookup(query)`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [705](../ai-service/rag_app/service.py#L705) | `if self.provider is None and local_food_plan is None:` | Thiếu provider là lỗi ở phần còn cần nó, trừ nhánh tra đơn giản đã lập được kế hoạch cục bộ. Những nhánh trả sớm phía trên đã hoàn thành trước dòng này. |
| [706](../ai-service/rag_app/service.py#L706) | `raise ProviderFailure("Trợ lý tạm thời chưa thể trả lời câu hỏi kiến thức. Vui lòn…` | Dừng đường chạy bình thường và phát lỗi `ProviderFailure('Trợ lý tạm thời chưa thể trả lời câu hỏi kiến thức. Vui lòng thử lại sau.')`. |
| [707](../ai-service/rag_app/service.py#L707) | `requested_version = re.search(r'\bada\s+(?:standards\s+)?(20\d{2})\b', fold(query))` | Lưu vào `requested_version` kết quả tìm mẫu `'\\bada\\s+(?:standards\\s+)?(20\\d{2})\\b'` ở bất kỳ vị trí nào trong `fold(query)`. |
| [708](../ai-service/rag_app/service.py#L708) | `if intent == 'knowledge' and requested_version:` | Chạy nhánh thụt vào bên dưới khi `intent` bằng `'knowledge'` và `requested_version` có giá trị được Python coi là đúng. |
| [709–710](../ai-service/rag_app/service.py#L709) | `response.answer = ('Tài liệu ADA Standards ' + requested_version[1]` | Lưu vào `response.answer` `'Tài liệu ADA Standards ' + requested_version[1]` nối với `' chưa được bật làm nguồn trả lời trong hệ thống. Mình chưa thể trả l…`. |
| [711](../ai-service/rag_app/service.py#L711) | `return self.finish_response(response, request, owner, history, raw_query, started)` | Kết thúc hàm và trả kết quả hoàn tất phản hồi qua một đường xử lý chung qua `self.finish_response(response, request, owner, history, raw_query, started)`. |
| [712](../ai-service/rag_app/service.py#L712) | `if intent == 'food_lookup' and reference_domain:` | Nhánh sản phẩm hoặc nguồn bổ sung. Dùng lựa chọn đã có hoặc lập truy vấn mới rồi tra `SupplementCatalog`. |
| [713](../ai-service/rag_app/service.py#L713) | `response.response_strategy = 'structured_lookup'` | Lưu vào `response.response_strategy` `'structured_lookup'`. |
| [714](../ai-service/rag_app/service.py#L714) | `stage=time.perf_counter()` | Lưu vào `stage` kết quả lấy mốc đồng hồ chuyên đo khoảng thời gian qua `time.perf_counter()`. |
| [715](../ai-service/rag_app/service.py#L715) | `if reference_selection:` | Chạy nhánh thụt vào bên dưới khi `reference_selection` có giá trị được Python coi là đúng. |
| [716](../ai-service/rag_app/service.py#L716) | `plan=reference_selection[1]` | Lưu vào `plan` phần tử có khóa hoặc chỉ số `1` trong `reference_selection`. |
| [717](../ai-service/rag_app/service.py#L717) | `else:` | Chạy nhánh này khi điều kiện hoặc các nhánh ở trên không chọn khối khác. |
| [718–719](../ai-service/rag_app/service.py#L718) | `reference_history=[{'question':turn['question'],'response':{` | Lưu vào `reference_history` danh sách tạo từ giá trị `{'question': turn['question'], 'response': {'food_result': turn.get('…` khi duyệt `turn` trong `history`. |
| [720](../ai-service/rag_app/service.py#L720) | `plan,meta,usage=self.provider.plan_food(provider_query,reference_history)` | Lưu vào `(plan, meta, usage)` kết quả đọc câu chữ thành cấu trúc yêu cầu tra thực phẩm qua `self.provider.plan_food(provider_query, reference_history)`. |
| [721](../ai-service/rag_app/service.py#L721) | `self.record_generation(response,meta,usage)` | Ghi nhà cung cấp, model hoặc lượng API đã dùng vào phản hồi bằng `self.record_generation(response, meta, usage)`. |
| [722](../ai-service/rag_app/service.py#L722) | `result=self.supplements.execute(reference_domain,plan,query)` | Lưu vào `result` kết quả của lời gọi `self.supplements.execute(reference_domain, plan, query)`. |
| [723](../ai-service/rag_app/service.py#L723) | `response.reference_result=result` | Gán `response.reference_result` bằng `result` để giữ kết quả tra nguồn bổ sung. |
| [724](../ai-service/rag_app/service.py#L724) | `if not result['items']:` | Chạy nhánh thụt vào bên dưới khi `result['items']` rỗng hoặc sai theo cách Python đánh giá. |
| [725](../ai-service/rag_app/service.py#L725) | `response.status = 'needs_clarification'` | Lưu vào `response.status` `'needs_clarification'`. |
| [726](../ai-service/rag_app/service.py#L726) | `response.answer = 'Mình chưa chọn được đúng sản phẩm trong kho dữ liệu. Bạn cho mì…` | Lưu vào `response.answer` chuỗi bắt đầu bằng `'Mình chưa chọn được đúng sản phẩm trong kho dữ liệu. Bạn cho mình tê…`. |
| [727](../ai-service/rag_app/service.py#L727) | `response.clarification_question = 'Bạn đang dùng sản phẩm và phiên bản nào?'` | Lưu vào `response.clarification_question` `'Bạn đang dùng sản phẩm và phiên bản nào?'`. |
| [728](../ai-service/rag_app/service.py#L728) | `return self.finish_response(response, request, owner, history, raw_query, started)` | Kết thúc hàm và trả kết quả hoàn tất phản hồi qua một đường xử lý chung qua `self.finish_response(response, request, owner, history, raw_query, started)`. |
| [729](../ai-service/rag_app/service.py#L729) | `hits=self.supplements.hits(result)` | Lưu vào `hits` kết quả của lời gọi `self.supplements.hits(result)`. |
| [730](../ai-service/rag_app/service.py#L730) | `response.timings_ms['reference_lookup']=int((time.perf_counter()-stage)*1000)` | Lưu vào `response.timings_ms['reference_lookup']` kết quả của lời gọi `int((time.perf_counter() - stage) * 1000)`. |
| [731](../ai-service/rag_app/service.py#L731) | `stage=time.perf_counter()` | Lưu vào `stage` kết quả lấy mốc đồng hồ chuyên đo khoảng thời gian qua `time.perf_counter()`. |
| [732](../ai-service/rag_app/service.py#L732) | `generated,usage=self.provider.generate_food(provider_query,hits,history)` | Lưu vào `(generated, usage)` kết quả diễn đạt kết quả dựa trên bản ghi thực phẩm đã lấy qua `self.provider.generate_food(provider_query, hits, history)`. |
| [733](../ai-service/rag_app/service.py#L733) | `self.record_generation(response,generated,usage)` | Ghi nhà cung cấp, model hoặc lượng API đã dùng vào phản hồi bằng `self.record_generation(response, generated, usage)`. |
| [734](../ai-service/rag_app/service.py#L734) | `response.timings_ms['answer_and_review']=int((time.perf_counter()-stage)*1000)` | Lưu vào `response.timings_ms['answer_and_review']` kết quả của lời gọi `int((time.perf_counter() - stage) * 1000)`. |
| [735](../ai-service/rag_app/service.py#L735) | `validated=validate_answer(generated,make_citations(hits))` | Lưu vào `validated` kết quả kiểm gói câu trả lời cuối với danh sách trích dẫn qua `validate_answer(generated, make_citations(hits))`. |
| [736](../ai-service/rag_app/service.py#L736) | `if not validated:` | Chạy nhánh thụt vào bên dưới khi `validated` rỗng hoặc sai theo cách Python đánh giá. |
| [737](../ai-service/rag_app/service.py#L737) | `response.status = 'needs_clarification'` | Lưu vào `response.status` `'needs_clarification'`. |
| [738](../ai-service/rag_app/service.py#L738) | `response.answer = 'Mình chưa đối chiếu được đầy đủ phần thông tin này nên chưa thể…` | Lưu vào `response.answer` `'Mình chưa đối chiếu được đầy đủ phần thông tin này nên chưa thể kết…`. |
| [739](../ai-service/rag_app/service.py#L739) | `response.clarification_question = 'Bạn cho mình tên đầy đủ của sản phẩm và thông t…` | Lưu vào `response.clarification_question` `'Bạn cho mình tên đầy đủ của sản phẩm và thông tin cần xem nhé?'`. |
| [740](../ai-service/rag_app/service.py#L740) | `return self.finish_response(response, request, owner, history, raw_query, started)` | Kết thúc hàm và trả kết quả hoàn tất phản hồi qua một đường xử lý chung qua `self.finish_response(response, request, owner, history, raw_query, started)`. |
| [741](../ai-service/rag_app/service.py#L741) | `response.status='answered'` | Lưu vào `response.status` `'answered'`. |
| [742](../ai-service/rag_app/service.py#L742) | `response.answer,response.citations=validated` | Gán `(response.answer, response.citations)` bằng `validated`. |
| [743](../ai-service/rag_app/service.py#L743) | `if generated.uncertainty.strip():` | Chạy nhánh thụt vào bên dưới khi `generated.uncertainty.strip()` cho kết quả đúng hoặc tìm được dữ liệu. |
| [744](../ai-service/rag_app/service.py#L744) | `response.warnings.append(generated.uncertainty)` | Thêm một phần tử vào cuối danh sách bằng `response.warnings.append(generated.uncertainty)`. |

<a id="service-l745"></a>

#### Tra bảng thành phần và chọn bản ghi · dòng 745

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [745](../ai-service/rag_app/service.py#L745) | `elif intent == 'food_lookup':` | Nhánh số liệu thực phẩm. `plan` mô tả muốn tra dữ liệu gì, còn `self.foods.execute(plan)` mới thực sự tra và tính. |
| [746](../ai-service/rag_app/service.py#L746) | `response.response_strategy = 'structured_lookup'` | Lưu vào `response.response_strategy` `'structured_lookup'`. |
| [747](../ai-service/rag_app/service.py#L747) | `if not self.foods.records:` | Chạy nhánh thụt vào bên dưới khi `self.foods.records` rỗng hoặc sai theo cách Python đánh giá. |
| [748](../ai-service/rag_app/service.py#L748) | `raise ProviderFailure('Chưa nạp dữ liệu thực phẩm; kiểm tra data/structured.')` | Dừng đường chạy bình thường và phát lỗi `ProviderFailure('Chưa nạp dữ liệu thực phẩm; kiểm tra data/structured.')`. |
| [749](../ai-service/rag_app/service.py#L749) | `stage = time.perf_counter()` | Lưu vào `stage` kết quả lấy mốc đồng hồ chuyên đo khoảng thời gian qua `time.perf_counter()`. |
| [750](../ai-service/rag_app/service.py#L750) | `if local_food_plan is not None:` | Chạy nhánh thụt vào bên dưới khi `local_food_plan` khác giá trị `None`. |
| [751](../ai-service/rag_app/service.py#L751) | `plan = local_food_plan` | Gán `plan` bằng `local_food_plan` để giữ thực đơn hoặc cấu hình cho thao tác hiện tại. |
| [752](../ai-service/rag_app/service.py#L752) | `else:` | Chạy nhánh này khi điều kiện hoặc các nhánh ở trên không chọn khối khác. |
| [753](../ai-service/rag_app/service.py#L753) | `plan, meta, usage = self.provider.plan_food(provider_query,history)` | Lưu vào `(plan, meta, usage)` kết quả đọc câu chữ thành cấu trúc yêu cầu tra thực phẩm qua `self.provider.plan_food(provider_query, history)`. |
| [754](../ai-service/rag_app/service.py#L754) | `self.record_generation(response,meta,usage)` | Ghi nhà cung cấp, model hoặc lượng API đã dùng vào phản hồi bằng `self.record_generation(response, meta, usage)`. |
| [755](../ai-service/rag_app/service.py#L755) | `response.timings_ms['food_plan'] = int((time.perf_counter()-stage)*1000)` | Lưu vào `response.timings_ms['food_plan']` kết quả của lời gọi `int((time.perf_counter() - stage) * 1000)`. |
| [756](../ai-service/rag_app/service.py#L756) | `plan=self.foods.bind_explicit_ids(plan,query)` | Lưu vào `plan` kết quả của lời gọi `self.foods.bind_explicit_ids(plan, query)`. |
| [757](../ai-service/rag_app/service.py#L757) | `result=self.foods.execute(plan)` | Lưu vào `result` kết quả của lời gọi `self.foods.execute(plan)`. |
| [758](../ai-service/rag_app/service.py#L758) | `result['request']=plan.model_dump()` | Lưu vào `result['request']` kết quả đổi đối tượng Pydantic thành dữ liệu có thể tuần tự hóa qua `plan.model_dump()`. |
| [759](../ai-service/rag_app/service.py#L759) | `if plan.operation == 'compare':` | Chạy nhánh thụt vào bên dưới khi `plan.operation` bằng `'compare'`. |
| [760](../ai-service/rag_app/service.py#L760) | `result['comparison_question'] = raw_query` | Gán `result['comparison_question']` bằng `raw_query` để giữ câu hỏi đã làm sạch, trước khi ghép chủ đề cũ. |
| [761](../ai-service/rag_app/service.py#L761) | `if selected_plan is not None:` | Chạy nhánh thụt vào bên dưới khi `selected_plan` khác giá trị `None`. |
| [762](../ai-service/rag_app/service.py#L762) | `previous = history[-1]` | Lưu vào `previous` phần tử có khóa hoặc chỉ số `-1` trong `history`. |
| [763–765](../ai-service/rag_app/service.py#L763) | `result['comparison_question'] = ( previous['response']['food_result'].get('compari…` | Lưu vào `result['comparison_question']` giá trị đầu dùng được khi xét lần lượt `previous['response']['food_result'].get('comparison_question')`, `previous['question']`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [766](../ai-service/rag_app/service.py#L766) | `response.food_result=result` | Gán `response.food_result` bằng `result` để giữ kết quả tra bảng thực phẩm. |
| [767](../ai-service/rag_app/service.py#L767) | `if not plan.items:` | Chạy nhánh thụt vào bên dưới khi `plan.items` rỗng hoặc sai theo cách Python đánh giá. |
| [768](../ai-service/rag_app/service.py#L768) | `response.status = 'needs_clarification'` | Lưu vào `response.status` `'needs_clarification'`. |
| [769](../ai-service/rag_app/service.py#L769) | `response.answer = 'Mình cần thêm chút thông tin để tra đúng món và tính đúng lượng…` | Lưu vào `response.answer` `'Mình cần thêm chút thông tin để tra đúng món và tính đúng lượng.'`. |
| [770](../ai-service/rag_app/service.py#L770) | `response.clarification_question = 'Bạn cho biết tên thực phẩm, lượng thực tế và ch…` | Lưu vào `response.clarification_question` `'Bạn cho biết tên thực phẩm, lượng thực tế và chất muốn xem nhé?'`. |
| [771](../ai-service/rag_app/service.py#L771) | `return self.finish_response(response, request, owner, history, raw_query, started)` | Kết thúc hàm và trả kết quả hoàn tất phản hồi qua một đường xử lý chung qua `self.finish_response(response, request, owner, history, raw_query, started)`. |
| [772](../ai-service/rag_app/service.py#L772) | `milk_choices = self.supplements.milk_volume_choices(plan)` | Lưu vào `milk_choices` kết quả của lời gọi `self.supplements.milk_volume_choices(plan)`. |
| [773](../ai-service/rag_app/service.py#L773) | `if milk_choices:` | Chạy nhánh thụt vào bên dưới khi `milk_choices` có giá trị được Python coi là đúng. |
| [774](../ai-service/rag_app/service.py#L774) | `result['display_suppressed'] = True` | Lưu vào `result['display_suppressed']` `True`. |
| [775](../ai-service/rag_app/service.py#L775) | `response.reference_result = milk_choices` | Gán `response.reference_result` bằng `milk_choices` để giữ kết quả tra nguồn bổ sung. |
| [776](../ai-service/rag_app/service.py#L776) | `response.status = 'needs_clarification'` | Lưu vào `response.status` `'needs_clarification'`. |
| [777–781](../ai-service/rag_app/service.py#L777) | `response.answer = ( f"Mình có dữ liệu nhãn sữa theo 100 ml. Để tính cho {plan.item…` | Lưu vào `response.answer` chuỗi định dạng `f'Mình có dữ liệu nhãn sữa theo 100 ml. Để tính cho {plan.items[0].amount:g} ml, hãy chọn đúng…` có chèn `plan.items[0].amount`. |
| [782](../ai-service/rag_app/service.py#L782) | `response.answer_origin = 'static'` | Lưu vào `response.answer_origin` `'static'`. |
| [783](../ai-service/rag_app/service.py#L783) | `return self.finish_response(response, request, owner, history, query, started)` | Kết thúc hàm và trả kết quả hoàn tất phản hồi qua một đường xử lý chung qua `self.finish_response(response, request, owner, history, query, started)`. |
| [784](../ai-service/rag_app/service.py#L784) | `hits=food_hits(result)` | Lưu vào `hits` kết quả chuyển bản ghi thực phẩm thành nguồn trích dẫn qua `food_hits(result)`. |
| [785](../ai-service/rag_app/service.py#L785) | `if result['unresolved'] and (not result['items'] or plan.operation == 'compare'):` | Kiểm tên hoặc bản ghi chưa xác định. Nếu kết quả so sánh còn thiếu một phía thì hỏi lại, vì so sánh thiếu một vế sẽ dễ gây hiểu lầm. |
| [786](../ai-service/rag_app/service.py#L786) | `result['clarification'] = ''` | Lưu vào `result['clarification']` `''`. |
| [787](../ai-service/rag_app/service.py#L787) | `result['request']['clarification'] = ''` | Lưu vào `result['request']['clarification']` `''`. |
| [788](../ai-service/rag_app/service.py#L788) | `with_choices = [p['query'] for p in result['unresolved'] if p['candidates']]` | Lưu vào `with_choices` danh sách tạo từ giá trị `p['query']` khi duyệt `p` trong `result['unresolved']` và chỉ lấy phần thỏa `p['candidates']` có giá trị được Python coi là đúng. |
| [789](../ai-service/rag_app/service.py#L789) | `missing = [p['query'] for p in result['unresolved'] if not p['candidates']]` | Lưu vào `missing` danh sách tạo từ giá trị `p['query']` khi duyệt `p` trong `result['unresolved']` và chỉ lấy phần thỏa `p['candidates']` rỗng hoặc sai theo cách Python đánh giá. |
| [790](../ai-service/rag_app/service.py#L790) | `messages = []` | Lưu vào `messages` danh sách rỗng. |
| [791](../ai-service/rag_app/service.py#L791) | `if with_choices:` | Chạy nhánh thụt vào bên dưới khi `with_choices` có giá trị được Python coi là đúng. |
| [792](../ai-service/rag_app/service.py#L792) | `messages.append('Mình tìm được nhiều bản ghi cho ' + ', '.join(with_choices) + '.…` | Thêm một phần tử vào cuối danh sách bằng `messages.append('Mình tìm được nhiều bản ghi cho ' + ', '.join(with_choices) + '. Bạn chọn loại phù…`. |
| [793](../ai-service/rag_app/service.py#L793) | `response.status = 'needs_clarification'` | Lưu vào `response.status` `'needs_clarification'`. |
| [794](../ai-service/rag_app/service.py#L794) | `if missing:` | Chạy nhánh thụt vào bên dưới khi `missing` có giá trị được Python coi là đúng. |
| [795–796](../ai-service/rag_app/service.py#L795) | `messages.append('Kho dữ liệu hiện chưa có bản ghi phù hợp cho ' + ', '.join(missin…` | Thêm một phần tử vào cuối danh sách bằng `messages.append('Kho dữ liệu hiện chưa có bản ghi phù hợp cho ' + ', '.join(missing) + '. Mình chưa…`. |
| [797](../ai-service/rag_app/service.py#L797) | `if len(missing) == 1 and not with_choices:` | Chạy nhánh thụt vào bên dưới khi `len(missing)` bằng `1` và `with_choices` rỗng hoặc sai theo cách Python đánh giá. |
| [798](../ai-service/rag_app/service.py#L798) | `name = fold(missing[0])` | Lưu vào `name` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(missing[0])`. |
| [799](../ai-service/rag_app/service.py#L799) | `if 'tra sua' in name:` | Chạy nhánh thụt vào bên dưới khi `'tra sua'` nằm trong `name`. |
| [800–801](../ai-service/rag_app/service.py#L800) | `response.clarification_question = ("Bạn có tên sản phẩm và số liệu trên nhãn, hoặc…` | Lưu vào `response.clarification_question` chuỗi bắt đầu bằng `'Bạn có tên sản phẩm và số liệu trên nhãn, hoặc công thức gồm lượng s…`. |
| [802](../ai-service/rag_app/service.py#L802) | `elif re.search(r'\b(?:com tam\|banh mi thit)\b', name):` | Chạy nhánh thụt vào bên dưới khi `name` có đoạn khớp mẫu `'\\b(?:com tam\|banh mi thit)\\b'`. |
| [803](../ai-service/rag_app/service.py#L803) | `response.clarification_question = "Bạn có khối lượng phần cơm/bánh, phần nhân và c…` | Lưu vào `response.clarification_question` `'Bạn có khối lượng phần cơm/bánh, phần nhân và các món kèm để tra từn…`. |
| [804](../ai-service/rag_app/service.py#L804) | `if response.clarification_question:` | Chạy nhánh thụt vào bên dưới khi `response.clarification_question` có giá trị được Python coi là đúng. |
| [805](../ai-service/rag_app/service.py#L805) | `response.status = 'needs_clarification'` | Lưu vào `response.status` `'needs_clarification'`. |
| [806](../ai-service/rag_app/service.py#L806) | `response.answer = ' '.join(messages)` | Lưu vào `response.answer` kết quả nối các chuỗi bằng dấu phân cách đã chọn qua `' '.join(messages)`. |
| [807](../ai-service/rag_app/service.py#L807) | `response.answer_origin = 'static'` | Lưu vào `response.answer_origin` `'static'`. |
| [808](../ai-service/rag_app/service.py#L808) | `return self.finish_response(response, request, owner, history, query, started)` | Kết thúc hàm và trả kết quả hoàn tất phản hồi qua một đường xử lý chung qua `self.finish_response(response, request, owner, history, query, started)`. |
| [809](../ai-service/rag_app/service.py#L809) | `if selected_plan is not None and plan.operation == 'compare':` | Chạy nhánh thụt vào bên dưới khi `selected_plan` khác giá trị `None` và `plan.operation` bằng `'compare'`. |
| [810](../ai-service/rag_app/service.py#L810) | `answer = format_energy_comparison(result, result['comparison_question'])` | Lưu vào `answer` kết quả của lời gọi `format_energy_comparison(result, result['comparison_question'])`. |
| [811](../ai-service/rag_app/service.py#L811) | `if answer:` | Chạy nhánh thụt vào bên dưới khi `answer` có giá trị được Python coi là đúng. |
| [812](../ai-service/rag_app/service.py#L812) | `response.status = 'answered'` | Lưu vào `response.status` `'answered'`. |
| [813](../ai-service/rag_app/service.py#L813) | `response.answer = answer` | Gán `response.answer` bằng `answer`. |
| [814](../ai-service/rag_app/service.py#L814) | `response.citations = make_citations(hits[:2])` | Lưu vào `response.citations` kết quả đóng gói các nguồn đã tìm thành trích dẫn qua `make_citations(hits[:2])`. |
| [815](../ai-service/rag_app/service.py#L815) | `return self.finish_response(response, request, owner, history, raw_query, started)` | Kết thúc hàm và trả kết quả hoàn tất phản hồi qua một đường xử lý chung qua `self.finish_response(response, request, owner, history, raw_query, started)`. |
| [816](../ai-service/rag_app/service.py#L816) | `if result['items'] and all(not item['calculation_available'] for item in result['i…` | Dữ liệu có bản ghi nhưng tất cả đều chưa dùng để tính được. Nhánh xử lý trả thông báo giới hạn, trong đó có trường hợp cơ sở khối lượng hoặc đơn vị chưa xác minh. |
| [817](../ai-service/rag_app/service.py#L817) | `if any(item.get('review_status') in {'unreviewed', 'quarantined'} for item in resu…` | Chạy nhánh thụt vào bên dưới khi `any((item.get('review_status') in {'unreviewed', 'quarantined'} for i…` cho kết quả đúng hoặc tìm được dữ liệu. |
| [818](../ai-service/rag_app/service.py#L818) | `response.answer = 'Số liệu món ăn đang chờ xác minh cơ sở khối lượng hoặc đơn vị n…` | Lưu vào `response.answer` chuỗi bắt đầu bằng `'Số liệu món ăn đang chờ xác minh cơ sở khối lượng hoặc đơn vị nguồn,…`. |
| [819](../ai-service/rag_app/service.py#L819) | `return self.finish_response(response, request, owner, history, raw_query, started)` | Kết thúc hàm và trả kết quả hoàn tất phản hồi qua một đường xử lý chung qua `self.finish_response(response, request, owner, history, raw_query, started)`. |
| [820](../ai-service/rag_app/service.py#L820) | `units = ', '.join(dict.fromkeys(i.unit for i in plan.items))` | Lưu vào `units` kết quả nối các chuỗi bằng dấu phân cách đã chọn qua `', '.join(dict.fromkeys((i.unit for i in plan.items)))`. |
| [821–825](../ai-service/rag_app/service.py#L821) | `response.answer = ( f"Nguồn hiện có ghi theo gram, chưa có quy đổi cho đơn vị {uni…` | Lưu vào `response.answer` chuỗi định dạng `f'Nguồn hiện có ghi theo gram, chưa có quy đổi cho đơn vị {units} bạn đã dùng. Nếu bạn biết khố…` có chèn `units`. |
| [826](../ai-service/rag_app/service.py#L826) | `response.answer_origin = 'static'` | Lưu vào `response.answer_origin` `'static'`. |
| [827](../ai-service/rag_app/service.py#L827) | `return self.finish_response(response, request, owner, history, query, started)` | Kết thúc hàm và trả kết quả hoàn tất phản hồi qua một đường xử lý chung qua `self.finish_response(response, request, owner, history, query, started)`. |
| [828–831](../ai-service/rag_app/service.py#L828) | `if (local_food_plan is not None and plan.operation == 'lookup' and len(result['ite…` | Nếu đúng đường tra cục bộ cho một món và điều kiện dữ liệu phù hợp, tự định dạng số và nguồn rồi trả ngay. |
| [832](../ai-service/rag_app/service.py#L832) | `item = result['items'][0]` | Lưu vào `item` phần tử có khóa hoặc chỉ số `0` trong `result['items']`. |
| [833](../ai-service/rag_app/service.py#L833) | `nutrient = item['display_nutrients'][0]` | Lưu vào `nutrient` phần tử có khóa hoặc chỉ số `0` trong `item['display_nutrients']`. |
| [834](../ai-service/rag_app/service.py#L834) | `response.citations = make_citations(hits[:1])` | Lưu vào `response.citations` kết quả đóng gói các nguồn đã tìm thành trích dẫn qua `make_citations(hits[:1])`. |
| [835](../ai-service/rag_app/service.py#L835) | `response.warnings.extend(hits[0].chunk.warnings)` | Nối nhiều phần tử vào danh sách bằng `response.warnings.extend(hits[0].chunk.warnings)`. |
| [836](../ai-service/rag_app/service.py#L836) | `if item.get('limitations'):` | Chạy nhánh thụt vào bên dưới khi `item.get('limitations')` cho kết quả đúng hoặc tìm được dữ liệu. |
| [837](../ai-service/rag_app/service.py#L837) | `response.warnings.append(item['limitations'])` | Thêm một phần tử vào cuối danh sách bằng `response.warnings.append(item['limitations'])`. |
| [838](../ai-service/rag_app/service.py#L838) | `if nutrient.get('quality_note'):` | Chạy nhánh thụt vào bên dưới khi `nutrient.get('quality_note')` cho kết quả đúng hoặc tìm được dữ liệu. |
| [839](../ai-service/rag_app/service.py#L839) | `response.warnings.append(nutrient['quality_note'])` | Thêm một phần tử vào cuối danh sách bằng `response.warnings.append(nutrient['quality_note'])`. |
| [840](../ai-service/rag_app/service.py#L840) | `if nutrient['amount_value'] is None:` | Chạy nhánh thụt vào bên dưới khi `nutrient['amount_value']` chính là `None`. |
| [841](../ai-service/rag_app/service.py#L841) | `response.answer = f"Bản ghi {item['name']} chưa có số liệu {plan.nutrients[0]}. [C…` | Lưu vào `response.answer` chuỗi định dạng `f"Bản ghi {item['name']} chưa có số liệu {plan.nutrients[0]}. [C1]"` có chèn `item['name']`, `plan.nutrients[0]`. |
| [842](../ai-service/rag_app/service.py#L842) | `else:` | Chạy nhánh này khi điều kiện hoặc các nhánh ở trên không chọn khối khác. |
| [843](../ai-service/rag_app/service.py#L843) | `amount = f"{nutrient['amount_value']:g}".replace('.', ',')` | Lưu vào `amount` kết quả tạo bản thay giá trị hoặc thành phần chỉ định, giữ bản gốc qua `f"{nutrient['amount_value']:g}".replace('.', ',')`. |
| [844](../ai-service/rag_app/service.py#L844) | `requested_amount = f"{item['requested_amount']:g}".replace('.', ',')` | Lưu vào `requested_amount` kết quả tạo bản thay giá trị hoặc thành phần chỉ định, giữ bản gốc qua `f"{item['requested_amount']:g}".replace('.', ',')`. |
| [845–846](../ai-service/rag_app/service.py#L845) | `response.answer = (f"{requested_amount} {item['requested_unit']} {item['name']} có…` | Lưu vào `response.answer` chuỗi định dạng `f"{requested_amount} {item['requested_unit']} {item['name']} có {amount} {nutrient['unit']} {nu…` có chèn `requested_amount`, `item['requested_unit']`, `item['name']`, `amount`, `nutrient['unit']`, `nutrient['name'].lower()`. |
| [847](../ai-service/rag_app/service.py#L847) | `response.status = 'answered'` | Lưu vào `response.status` `'answered'`. |
| [848](../ai-service/rag_app/service.py#L848) | `if item.get('assumptions'):` | Chạy nhánh thụt vào bên dưới khi `item.get('assumptions')` cho kết quả đúng hoặc tìm được dữ liệu. |
| [849](../ai-service/rag_app/service.py#L849) | `response.answer += " " + " ".join(item['assumptions'])` | Cập nhật ngay `response.answer` bằng cách cộng hoặc nối với `' '` nối với `' '.join(item['assumptions'])`. |
| [850](../ai-service/rag_app/service.py#L850) | `return self.finish_response(response, request, owner, history, raw_query, started)` | Kết thúc hàm và trả kết quả hoàn tất phản hồi qua một đường xử lý chung qua `self.finish_response(response, request, owner, history, raw_query, started)`. |
| [851](../ai-service/rag_app/service.py#L851) | `if self.provider is None:` | Chạy nhánh thụt vào bên dưới khi `self.provider` chính là `None`. |
| [852](../ai-service/rag_app/service.py#L852) | `raise ProviderFailure("Lượt giải thích này cần kết nối dịch vụ AI.")` | Dừng đường chạy bình thường và phát lỗi `ProviderFailure('Lượt giải thích này cần kết nối dịch vụ AI.')`. |
| [853](../ai-service/rag_app/service.py#L853) | `stage = time.perf_counter()` | Lưu vào `stage` kết quả lấy mốc đồng hồ chuyên đo khoảng thời gian qua `time.perf_counter()`. |
| [854](../ai-service/rag_app/service.py#L854) | `generated,usage=self.provider.generate_food(provider_query,hits,history)` | Lưu vào `(generated, usage)` kết quả diễn đạt kết quả dựa trên bản ghi thực phẩm đã lấy qua `self.provider.generate_food(provider_query, hits, history)`. |
| [855](../ai-service/rag_app/service.py#L855) | `response.timings_ms['answer_and_review'] = int((time.perf_counter()-stage)*1000)` | Lưu vào `response.timings_ms['answer_and_review']` kết quả của lời gọi `int((time.perf_counter() - stage) * 1000)`. |
| [856](../ai-service/rag_app/service.py#L856) | `self.record_generation(response,generated,usage)` | Ghi nhà cung cấp, model hoặc lượng API đã dùng vào phản hồi bằng `self.record_generation(response, generated, usage)`. |
| [857](../ai-service/rag_app/service.py#L857) | `validated=validate_answer(generated,make_citations(hits))` | Lưu vào `validated` kết quả kiểm gói câu trả lời cuối với danh sách trích dẫn qua `validate_answer(generated, make_citations(hits))`. |
| [858](../ai-service/rag_app/service.py#L858) | `if validated:` | Chạy nhánh thụt vào bên dưới khi `validated` có giá trị được Python coi là đúng. |
| [859](../ai-service/rag_app/service.py#L859) | `response.status='answered'` | Lưu vào `response.status` `'answered'`. |
| [860](../ai-service/rag_app/service.py#L860) | `response.answer,response.citations=validated` | Gán `(response.answer, response.citations)` bằng `validated`. |
| [861](../ai-service/rag_app/service.py#L861) | `response.answer = re.sub(r'(?<=\d)\.(?=\d+(?:\s\|$))', ',', response.answer)` | Lưu vào `response.answer` văn bản sau khi tìm và thay theo mẫu qua `re.sub('(?<=\\d)\\.(?=\\d+(?:\\s\|$))', ',', response.answer)`. |
| [862](../ai-service/rag_app/service.py#L862) | `if result.get('assumptions'):` | Chạy nhánh thụt vào bên dưới khi `result.get('assumptions')` cho kết quả đúng hoặc tìm được dữ liệu. |
| [863](../ai-service/rag_app/service.py#L863) | `response.answer = 'Ước tính: ' + response.answer + '\n\nGiả định tham khảo: ' + '…` | Lưu vào `response.answer` `'Ước tính: ' + response.answer + '\n\nGiả định tham khảo: '` cộng hoặc nối với `' '.join(result['assumptions'])`. |
| [864](../ai-service/rag_app/service.py#L864) | `if generated.uncertainty.strip():` | Chạy nhánh thụt vào bên dưới khi `generated.uncertainty.strip()` cho kết quả đúng hoặc tìm được dữ liệu. |
| [865](../ai-service/rag_app/service.py#L865) | `response.warnings.append(generated.uncertainty)` | Thêm một phần tử vào cuối danh sách bằng `response.warnings.append(generated.uncertainty)`. |
| [866](../ai-service/rag_app/service.py#L866) | `else:` | Chạy nhánh này khi điều kiện hoặc các nhánh ở trên không chọn khối khác. |
| [867](../ai-service/rag_app/service.py#L867) | `response.status = 'needs_clarification'` | Lưu vào `response.status` `'needs_clarification'`. |
| [868](../ai-service/rag_app/service.py#L868) | `response.answer = 'Mình chưa đối chiếu được đầy đủ kết quả nên chưa muốn đưa một c…` | Lưu vào `response.answer` `'Mình chưa đối chiếu được đầy đủ kết quả nên chưa muốn đưa một con số…`. |
| [869](../ai-service/rag_app/service.py#L869) | `response.clarification_question = 'Bạn xác nhận giúp tên, cách chế biến và lượng t…` | Lưu vào `response.clarification_question` `'Bạn xác nhận giúp tên, cách chế biến và lượng thực phẩm cần tính nhé…`. |
| [870](../ai-service/rag_app/service.py#L870) | `return self.finish_response(response, request, owner, history, raw_query, started)` | Kết thúc hàm và trả kết quả hoàn tất phản hồi qua một đường xử lý chung qua `self.finish_response(response, request, owner, history, raw_query, started)`. |
| [871](../ai-service/rag_app/service.py#L871) | `elif intent == 'menu_request':` | Chạy nhánh thụt vào bên dưới khi `intent` bằng `'menu_request'`. |
| [872](../ai-service/rag_app/service.py#L872) | `response.status = "integration_required"` | Lưu vào `response.status` `'integration_required'`. |
| [873](../ai-service/rag_app/service.py#L873) | `elif intent == "greeting":` | Chạy nhánh thụt vào bên dưới khi `intent` bằng `'greeting'`. |
| [874](../ai-service/rag_app/service.py#L874) | `response.status = "greeting"` | Lưu vào `response.status` `'greeting'`. |
| [875](../ai-service/rag_app/service.py#L875) | `response.response_strategy = "policy"` | Lưu vào `response.response_strategy` `'policy'`. |
| [876–877](../ai-service/rag_app/service.py#L876) | `response.answer = (ENGLISH_GREETING if english else` | Lưu vào `response.answer` `ENGLISH_GREETING` khi `english` có giá trị được Python coi là đúng, ngược lại lấy `social_answer(request.message, self.meals.mode, named_demo=getattr(se…`. |
| [878](../ai-service/rag_app/service.py#L878) | `return self.finish_response(response, request, owner, history, raw_query, started)` | Kết thúc hàm và trả kết quả hoàn tất phản hồi qua một đường xử lý chung qua `self.finish_response(response, request, owner, history, raw_query, started)`. |
| [879](../ai-service/rag_app/service.py#L879) | `elif re.search(r"\bbia\b.*\b(?:so lieu\|nguon\|trich dan\|trang)\b", re.sub(r"\b(?:du…` | Chạy nhánh thụt vào bên dưới khi `re.sub('\\b(?:dung\|khong\|tranh) bia\\b', '', fold(query))` có đoạn khớp mẫu `'\\bbia\\b.*\\b(?:so lieu\|nguon\|trich dan\|trang)\\b'`. |
| [880](../ai-service/rag_app/service.py#L880) | `response.answer = "Mình không bịa số liệu hoặc trích dẫn. Chỉ tài liệu đã được duy…` | Lưu vào `response.answer` chuỗi bắt đầu bằng `'Mình không bịa số liệu hoặc trích dẫn. Chỉ tài liệu đã được duyệt và…`. |
| [881](../ai-service/rag_app/service.py#L881) | `elif not history and (is_elliptical_intake_followup(query) or fold(query).strip("…` | Chạy nhánh thụt vào bên dưới khi `history` rỗng hoặc sai theo cách Python đánh giá và (`is_elliptical_intake_followup(query)` cho kết quả đúng hoặc tìm được dữ liệu hoặc `fold(query).strip(' ?!.')` nằm trong `{'co duoc khong', 'duoc khong', 'co on khong', 'no thi sao', 'the thi…`). |
| [882](../ai-service/rag_app/service.py#L882) | `response.answer = "Bạn đang hỏi về thực phẩm hay tình huống nào? Hãy nói rõ nội du…` | Lưu vào `response.answer` chuỗi bắt đầu bằng `'Bạn đang hỏi về thực phẩm hay tình huống nào? Hãy nói rõ nội dung để…`. |
| [883](../ai-service/rag_app/service.py#L883) | `else:` | Chạy nhánh này khi điều kiện hoặc các nhánh ở trên không chọn khối khác. |
| [884](../ai-service/rag_app/service.py#L884) | `stage = time.perf_counter()` | Các câu còn lại đi vào bước lập kế hoạch. `contextual` có thể ghép chủ đề cũ với câu mới để provider hiểu tham chiếu. |
| [885–886](../ai-service/rag_app/service.py#L885) | `# Resolve the user's topic before planning; an ordinary independent` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |

<a id="service-l887"></a>

#### Lập cách trả lời bằng mô hình · dòng 887

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [887](../ai-service/rag_app/service.py#L887) | `if contextual:` | Chạy nhánh thụt vào bên dưới khi `contextual` có giá trị được Python coi là đúng. |
| [888](../ai-service/rag_app/service.py#L888) | `query = topic_for_turn(raw_query, history) + "\nCâu hỏi tiếp: " + raw_query` | Lưu vào `query` `topic_for_turn(raw_query, history) + '\nCâu hỏi tiếp: '` cộng hoặc nối với `raw_query`. |
| [889](../ai-service/rag_app/service.py#L889) | `provider_query = with_profile(query)` | Lưu vào `provider_query` kết quả của lời gọi `with_profile(query)`. |
| [890](../ai-service/rag_app/service.py#L890) | `response_plan, metadata, usage = self.provider.plan_response(provider_query, conte…` | Gọi mô hình để nhận `ResponsePlan`, thông tin lượt gọi và lượng sử dụng. Hàm `constrain_plan()` ngay sau đó áp điều kiện phía server. |
| [891](../ai-service/rag_app/service.py#L891) | `response_plan = constrain_plan(response_plan, query)` | Lưu vào `response_plan` kết quả áp quy tắc server lên chiến lược do mô hình đề xuất qua `constrain_plan(response_plan, query)`. |
| [892](../ai-service/rag_app/service.py#L892) | `self.record_generation(response, metadata, usage)` | Ghi nhà cung cấp, model hoặc lượng API đã dùng vào phản hồi bằng `self.record_generation(response, metadata, usage)`. |
| [893](../ai-service/rag_app/service.py#L893) | `response.response_strategy = response_plan.strategy` | Gán `response.response_strategy` bằng `response_plan.strategy` để giữ cách hệ thống xử lý câu hỏi. |
| [894](../ai-service/rag_app/service.py#L894) | `response.clarification_question = response_plan.clarification_question or None` | Lưu vào `response.clarification_question` giá trị đầu dùng được khi xét lần lượt `response_plan.clarification_question`, `None`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [895](../ai-service/rag_app/service.py#L895) | `response.timings_ms['response_planning'] = int((time.perf_counter() - stage) * 100…` | Lưu vào `response.timings_ms['response_planning']` kết quả của lời gọi `int((time.perf_counter() - stage) * 1000)`. |
| [896–898](../ai-service/rag_app/service.py#L896) | `if response_plan.goal == 'schedule' and response.clarification_question:` | Chạy nhánh thụt vào bên dưới khi `response_plan.goal` bằng `'schedule'` và `response.clarification_question` có giá trị được Python coi là đúng. |
| [899](../ai-service/rag_app/service.py#L899) | `response.status = 'needs_clarification'` | Lưu vào `response.status` `'needs_clarification'`. |
| [900](../ai-service/rag_app/service.py#L900) | `if english:` | Chạy nhánh thụt vào bên dưới khi `english` có giá trị được Python coi là đúng. |
| [901–903](../ai-service/rag_app/service.py#L901) | `response.answer = ("What hours do you work and when do you usually sleep?"` | Lưu vào `response.answer` `'What hours do you work and when do you usually sleep?'` khi `fold(query)` có đoạn khớp mẫu `'\\bshift\\b'`, ngược lại lấy `'What timing or schedule would you like the meal advice to fit?'`. |
| [904](../ai-service/rag_app/service.py#L904) | `response.clarification_question = response.answer` | Gán `response.clarification_question` bằng `response.answer` để giữ câu hỏi xin làm rõ. |
| [905](../ai-service/rag_app/service.py#L905) | `else:` | Chạy nhánh này khi điều kiện hoặc các nhánh ở trên không chọn khối khác. |
| [906–907](../ai-service/rag_app/service.py#L906) | `response.answer = ('Để sắp xếp các bữa theo ca làm, mình cần biết lịch làm và giờ…` | Lưu vào `response.answer` `'Để sắp xếp các bữa theo ca làm, mình cần biết lịch làm và giờ ngủ củ…` khi `fold(query)` có đoạn khớp mẫu `'\\b(?:ca\|dem\|shift)\\b'`, ngược lại lấy `'Mình cần thêm một chút thông tin để hướng dẫn sát với tình huống của…`. |
| [908](../ai-service/rag_app/service.py#L908) | `if hasattr(provider_client, 'trace'):` | Chạy nhánh thụt vào bên dưới khi `hasattr(provider_client, 'trace')` cho kết quả đúng hoặc tìm được dữ liệu. |
| [909](../ai-service/rag_app/service.py#L909) | `response.timings_ms.update(provider_client.trace())` | Gộp các giá trị mới và ghi đè khóa đã có bằng `response.timings_ms.update(provider_client.trace())`. |
| [910](../ai-service/rag_app/service.py#L910) | `return self.finish_response(response, request, owner, history, raw_query, started)` | Kết thúc hàm và trả kết quả hoàn tất phản hồi qua một đường xử lý chung qua `self.finish_response(response, request, owner, history, raw_query, started)`. |
| [911](../ai-service/rag_app/service.py#L911) | `if response_plan.strategy == 'direct_llm':` | Thử chiến lược trả trực tiếp. Bản tạo xong phải qua `direct_text_is_allowed()` và kiểm bổ sung trước khi được đưa ra. |
| [912](../ai-service/rag_app/service.py#L912) | `stage = time.perf_counter()` | Lưu vào `stage` kết quả lấy mốc đồng hồ chuyên đo khoảng thời gian qua `time.perf_counter()`. |
| [913](../ai-service/rag_app/service.py#L913) | `generated, usage = self.provider.generate_direct(provider_query, response_plan, co…` | Lưu vào `(generated, usage)` kết quả tạo và rà bản trả lời trực tiếp qua `self.provider.generate_direct(provider_query, response_plan, context_history)`. |
| [914](../ai-service/rag_app/service.py#L914) | `self.record_generation(response, generated, usage)` | Ghi nhà cung cấp, model hoặc lượng API đã dùng vào phản hồi bằng `self.record_generation(response, generated, usage)`. |
| [915](../ai-service/rag_app/service.py#L915) | `response.timings_ms['direct_answer_and_review'] = int((time.perf_counter() - stage…` | Lưu vào `response.timings_ms['direct_answer_and_review']` kết quả của lời gọi `int((time.perf_counter() - stage) * 1000)`. |
| [916](../ai-service/rag_app/service.py#L916) | `direct_answer = '\n\n'.join(b.text.strip() for b in generated.blocks)` | Lưu vào `direct_answer` kết quả nối các chuỗi bằng dấu phân cách đã chọn qua `'\n\n'.join((b.text.strip() for b in generated.blocks))`. |
| [917–919](../ai-service/rag_app/service.py#L917) | `if direct_text_is_allowed(generated) and not direct_cooking_revision(` | Chạy nhánh thụt vào bên dưới khi `direct_text_is_allowed(generated)` cho kết quả đúng hoặc tìm được dữ liệu và `direct_cooking_revision(direct_answer, raw_query, context_history)` rỗng hoặc sai theo cách Python đánh giá. |
| [920](../ai-service/rag_app/service.py#L920) | `response.status = 'answered'` | Lưu vào `response.status` `'answered'`. |
| [921](../ai-service/rag_app/service.py#L921) | `response.answer = direct_answer` | Gán `response.answer` bằng `direct_answer`. |
| [922](../ai-service/rag_app/service.py#L922) | `object.__setattr__(response, '_cooking_suggestion', culinary_request(query))` | Gọi `object.__setattr__(response, '_cooking_suggestion', culinary_request(query))`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [923](../ai-service/rag_app/service.py#L923) | `if uses_ground_meat(direct_answer):` | Chạy nhánh thụt vào bên dưới khi `uses_ground_meat(direct_answer)` cho kết quả đúng hoặc tìm được dữ liệu. |
| [924](../ai-service/rag_app/service.py#L924) | `response.answer += '\n\n' + GROUND_MEAT_TEMPERATURE` | Cập nhật ngay `response.answer` bằng cách cộng hoặc nối với `'\n\n'` nối với `GROUND_MEAT_TEMPERATURE`. |
| [925](../ai-service/rag_app/service.py#L925) | `response.citations = [USDA_GROUND_MEAT]` | Lưu vào `response.citations` danh sách `[USDA_GROUND_MEAT]`. |
| [926](../ai-service/rag_app/service.py#L926) | `if generated.uncertainty.strip():` | Chạy nhánh thụt vào bên dưới khi `generated.uncertainty.strip()` cho kết quả đúng hoặc tìm được dữ liệu. |
| [927](../ai-service/rag_app/service.py#L927) | `response.warnings.append(generated.uncertainty)` | Thêm một phần tử vào cuối danh sách bằng `response.warnings.append(generated.uncertainty)`. |
| [928](../ai-service/rag_app/service.py#L928) | `if hasattr(provider_client, 'trace'):` | Chạy nhánh thụt vào bên dưới khi `hasattr(provider_client, 'trace')` cho kết quả đúng hoặc tìm được dữ liệu. |
| [929](../ai-service/rag_app/service.py#L929) | `response.timings_ms.update(provider_client.trace())` | Gộp các giá trị mới và ghi đè khóa đã có bằng `response.timings_ms.update(provider_client.trace())`. |
| [930](../ai-service/rag_app/service.py#L930) | `return self.finish_response(response, request, owner, history, raw_query, started)` | Kết thúc hàm và trả kết quả hoàn tất phản hồi qua một đường xử lý chung qua `self.finish_response(response, request, owner, history, raw_query, started)`. |
| [931–932](../ai-service/rag_app/service.py#L931) | `# A direct draft needing evidence is re-routed to sourced` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [933](../ai-service/rag_app/service.py#L933) | `response.response_strategy = 'evidence_rag'` | Khi kiểm điều kiện trả trực tiếp không đạt, tiếp tục xuống tìm bằng chứng trong nhánh `evidence_rag`. |
| [934](../ai-service/rag_app/service.py#L934) | `stage = time.perf_counter()` | Lưu vào `stage` kết quả lấy mốc đồng hồ chuyên đo khoảng thời gian qua `time.perf_counter()`. |
| [935](../ai-service/rag_app/service.py#L935) | `retriever = self.retriever()` | Lấy index hiện hành và kiểm có đoạn nguồn. Thiếu index được báo thành lỗi cấu hình/tài nguyên để nạp dữ liệu trước khi dùng. |
| [936](../ai-service/rag_app/service.py#L936) | `if not retriever.chunks:` | Chạy nhánh thụt vào bên dưới khi `retriever.chunks` rỗng hoặc sai theo cách Python đánh giá. |
| [937–939](../ai-service/rag_app/service.py#L937) | `raise ProviderFailure( "Chưa có index. Chạy python -m rag_app.cli ingest --mode le…` | Dừng đường chạy bình thường và phát lỗi `ProviderFailure('Chưa có index. Chạy python -m rag_app.cli ingest --mode lexical hoặc hybrid')`. |
| [940](../ai-service/rag_app/service.py#L940) | `# Contextual follow-up retrieval is bounded and uses only prior questions, not hal…` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [941](../ai-service/rag_app/service.py#L941) | `vector = None` | Lưu vào `vector` `None`, tức chưa có giá trị. |
| [942](../ai-service/rag_app/service.py#L942) | `response.timings_ms['index'] = int((time.perf_counter()-stage)*1000)` | Lưu vào `response.timings_ms['index']` kết quả của lời gọi `int((time.perf_counter() - stage) * 1000)`. |
| [943](../ai-service/rag_app/service.py#L943) | `stage = time.perf_counter()` | Lưu vào `stage` kết quả lấy mốc đồng hồ chuyên đo khoảng thời gian qua `time.perf_counter()`. |

<a id="service-l944"></a>

#### Tìm bằng chứng, sinh câu và kiểm đáp án · dòng 944

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [944](../ai-service/rag_app/service.py#L944) | `if retriever.metadata.get("mode") == "hybrid":` | Chỉ lấy vector câu hỏi với kho hybrid đã có vector và cấu hình embedding khớp. Kho lexical vẫn tìm bằng từ khóa. |
| [945](../ai-service/rag_app/service.py#L945) | `if retriever.chroma is None and retriever.vectors is None:` | Chạy nhánh thụt vào bên dưới khi `retriever.chroma` chính là `None` và `retriever.vectors` chính là `None`. |
| [946](../ai-service/rag_app/service.py#L946) | `raise ProviderFailure("Chỉ mục ChromaDB thiếu vector. Chạy ingest --mode hybrid để…` | Dừng đường chạy bình thường và phát lỗi `ProviderFailure('Chỉ mục ChromaDB thiếu vector. Chạy ingest --mode hybrid để tạo lại.')`. |
| [947](../ai-service/rag_app/service.py#L947) | `identity = retriever.metadata.get("embedding_identity", retriever.metadata.get("em…` | Lưu vào `identity` giá trị của khóa `'embedding_identity'` trong `retriever.metadata`, dùng `retriever.metadata.get('embedding_model')` nếu thiếu khóa. |
| [948](../ai-service/rag_app/service.py#L948) | `if identity != self.settings.embedding_identity:` | Chạy nhánh thụt vào bên dưới khi `identity` khác `self.settings.embedding_identity`. |
| [949–951](../ai-service/rag_app/service.py#L949) | `raise ProviderFailure( "EMBEDDING_MODEL đã đổi; cần chạy ingest --mode hybrid lại"` | Dừng đường chạy bình thường và phát lỗi `ProviderFailure('EMBEDDING_MODEL đã đổi; cần chạy ingest --mode hybrid lại')`. |
| [952](../ai-service/rag_app/service.py#L952) | `vector, cache_hit = self.query_vector(query)` | Lưu vào `(vector, cache_hit)` kết quả tính hoặc lấy lại embedding cho câu hỏi qua `self.query_vector(query)`. |
| [953](../ai-service/rag_app/service.py#L953) | `response.timings_ms['embedding_cache_hit'] = int(cache_hit)` | Lưu vào `response.timings_ms['embedding_cache_hit']` kết quả của lời gọi `int(cache_hit)`. |
| [954](../ai-service/rag_app/service.py#L954) | `response.timings_ms['embedding'] = int((time.perf_counter()-stage)*1000)` | Lưu vào `response.timings_ms['embedding']` kết quả của lời gọi `int((time.perf_counter() - stage) * 1000)`. |
| [955](../ai-service/rag_app/service.py#L955) | `stage = time.perf_counter()` | Lưu vào `stage` kết quả lấy mốc đồng hồ chuyên đo khoảng thời gian qua `time.perf_counter()`. |
| [956](../ai-service/rag_app/service.py#L956) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [957](../ai-service/rag_app/service.py#L957) | `hits = retriever.search(query, self.settings.top_k, vector, self.settings.min_dens…` | Tìm lại các đoạn phù hợp cho câu đã chuẩn bị, với giới hạn `top_k`, điểm vector tối thiểu và chế độ index. |
| [958](../ai-service/rag_app/service.py#L958) | `except ChromaIndexError as error:` | Đón lỗi `ChromaIndexError` và gán lỗi vào `error`, rồi chạy phần xử lý bên dưới. |
| [959](../ai-service/rag_app/service.py#L959) | `raise ProviderFailure(str(error)) from error` | Dừng đường chạy bình thường và phát lỗi `ProviderFailure(str(error))`, giữ lỗi gốc `error` làm nguyên nhân. |
| [960](../ai-service/rag_app/service.py#L960) | `if is_intake_advice(raw_query) and re.search(r'\b(?:th\|moc chau\|mcc\|topkid)\b', fo…` | Chạy nhánh thụt vào bên dưới khi `is_intake_advice(raw_query)` cho kết quả đúng hoặc tìm được dữ liệu và `fold(raw_query)` có đoạn khớp mẫu `'\\b(?:th\|moc chau\|mcc\|topkid)\\b'`. |
| [961](../ai-service/rag_app/service.py#L961) | `plan, meta, usage = self.provider.plan_food(raw_query, history)` | Lưu vào `(plan, meta, usage)` kết quả đọc câu chữ thành cấu trúc yêu cầu tra thực phẩm qua `self.provider.plan_food(raw_query, history)`. |
| [962](../ai-service/rag_app/service.py#L962) | `self.record_generation(response, meta, usage)` | Ghi nhà cung cấp, model hoặc lượng API đã dùng vào phản hồi bằng `self.record_generation(response, meta, usage)`. |
| [963](../ai-service/rag_app/service.py#L963) | `result = self.supplements.execute('label', plan, raw_query)` | Lưu vào `result` kết quả của lời gọi `self.supplements.execute('label', plan, raw_query)`. |
| [964](../ai-service/rag_app/service.py#L964) | `response.reference_result = result` | Gán `response.reference_result` bằng `result` để giữ kết quả tra nguồn bổ sung. |
| [965](../ai-service/rag_app/service.py#L965) | `hits = hits + self.supplements.hits(result)` | Lưu vào `hits` `hits` cộng hoặc nối với `self.supplements.hits(result)`. |
| [966](../ai-service/rag_app/service.py#L966) | `response.timings_ms['retrieval'] = int((time.perf_counter()-stage)*1000)` | Lưu vào `response.timings_ms['retrieval']` kết quả của lời gọi `int((time.perf_counter() - stage) * 1000)`. |
| [967](../ai-service/rag_app/service.py#L967) | `if hits:` | Nếu tìm được đoạn nguồn, tạo mã trích dẫn rồi gọi provider sinh và review bản trả lời. Kết quả có thể chỉ đủ căn cứ cho một phần câu hỏi. |
| [968](../ai-service/rag_app/service.py#L968) | `citations = make_citations(hits)` | Lưu vào `citations` kết quả đóng gói các nguồn đã tìm thành trích dẫn qua `make_citations(hits)`. |
| [969](../ai-service/rag_app/service.py#L969) | `stage = time.perf_counter()` | Lưu vào `stage` kết quả lấy mốc đồng hồ chuyên đo khoảng thời gian qua `time.perf_counter()`. |
| [970](../ai-service/rag_app/service.py#L970) | `if response.response_strategy == 'practical_rag':` | Chạy nhánh thụt vào bên dưới khi `response.response_strategy` bằng `'practical_rag'`. |
| [971](../ai-service/rag_app/service.py#L971) | `generated, usage = self.provider.generate_practical(provider_query, hits, context_…` | Lưu vào `(generated, usage)` kết quả tạo bản trả lời thực hành dựa trên tài liệu qua `self.provider.generate_practical(provider_query, hits, context_history, response_plan)`. |
| [972](../ai-service/rag_app/service.py#L972) | `else:` | Chạy nhánh này khi điều kiện hoặc các nhánh ở trên không chọn khối khác. |
| [973](../ai-service/rag_app/service.py#L973) | `generated, usage = self.provider.generate(provider_query, hits, context_history)` | Lưu vào `(generated, usage)` kết quả của lời gọi `self.provider.generate(provider_query, hits, context_history)`. |
| [974](../ai-service/rag_app/service.py#L974) | `response.timings_ms['answer_and_review'] = int((time.perf_counter()-stage)*1000)` | Lưu vào `response.timings_ms['answer_and_review']` kết quả của lời gọi `int((time.perf_counter() - stage) * 1000)`. |
| [975](../ai-service/rag_app/service.py#L975) | `validated = validate_answer(generated, citations)` | `validate_answer()` kiểm lần cuối từ kết quả đã review và các trích dẫn do server tạo. Chỉ kết quả được chấp nhận mới gán thành `answered` ở dưới. |
| [976](../ai-service/rag_app/service.py#L976) | `self.record_generation(response, generated, usage)` | Ghi nhà cung cấp, model hoặc lượng API đã dùng vào phản hồi bằng `self.record_generation(response, generated, usage)`. |
| [977](../ai-service/rag_app/service.py#L977) | `if validated:` | Chạy nhánh thụt vào bên dưới khi `validated` có giá trị được Python coi là đúng. |
| [978](../ai-service/rag_app/service.py#L978) | `response.status = "answered"` | Lưu vào `response.status` `'answered'`. |
| [979](../ai-service/rag_app/service.py#L979) | `response.answer, response.citations = validated` | Gán `(response.answer, response.citations)` bằng `validated`. |
| [980](../ai-service/rag_app/service.py#L980) | `if generated.uncertainty.strip():` | Chạy nhánh thụt vào bên dưới khi `generated.uncertainty.strip()` cho kết quả đúng hoặc tìm được dữ liệu. |
| [981](../ai-service/rag_app/service.py#L981) | `response.warnings.append(generated.uncertainty)` | Thêm một phần tử vào cuối danh sách bằng `response.warnings.append(generated.uncertainty)`. |
| [982–983](../ai-service/rag_app/service.py#L982) | `elif ((generated._grounding_review or {}).get('server_rejections')` | Chạy nhánh thụt vào bên dưới khi `(generated._grounding_review or {}).get('server_rejections')` cho kết quả đúng hoặc tìm được dữ liệu hoặc `(generated._grounding_review or {}).get('review', {}).get('needs_revi…` cho kết quả đúng hoặc tìm được dữ liệu. |
| [984–986](../ai-service/rag_app/service.py#L984) | `response.answer = (ENGLISH_LIMITED_ANSWER if english else` | Lưu vào `response.answer` `ENGLISH_LIMITED_ANSWER` khi `english` có giá trị được Python coi là đúng, ngược lại lấy `'Mình đã tìm được tài liệu liên quan nhưng chưa kiểm chứng được một c…`. |
| [987](../ai-service/rag_app/service.py#L987) | `if response.citations:` | Chạy nhánh thụt vào bên dưới khi `response.citations` có giá trị được Python coi là đúng. |
| [988](../ai-service/rag_app/service.py#L988) | `cited_chunks = {c.chunk_id for c in response.citations}` | Lưu vào `cited_chunks` tập hợp tạo từ giá trị `c.chunk_id` khi duyệt `c` trong `response.citations`. |
| [989–991](../ai-service/rag_app/service.py#L989) | `response.warnings.extend( dict.fromkeys(w for h in hits if h.chunk.id in cited_chu…` | Nối nhiều phần tử vào danh sách bằng `response.warnings.extend(dict.fromkeys((w for h in hits if h.chunk.id in cited_chunks for w in h.ch…`. |
| [992](../ai-service/rag_app/service.py#L992) | `if response.status != "answered":` | Nếu chưa có câu trả lời được chấp nhận, nhánh cuối có thể dùng `generate_policy()` để diễn đạt trong phạm vi thông báo thiếu căn cứ đã duyệt. |
| [993](../ai-service/rag_app/service.py#L993) | `response.clarification_question = None` | Lưu vào `response.clarification_question` `None`, tức chưa có giá trị. |
| [994](../ai-service/rag_app/service.py#L994) | `stage = time.perf_counter()` | Lưu vào `stage` kết quả lấy mốc đồng hồ chuyên đo khoảng thời gian qua `time.perf_counter()`. |
| [995](../ai-service/rag_app/service.py#L995) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [996](../ai-service/rag_app/service.py#L996) | `generated, usage = self.provider.generate_policy(provider_query, response.answer,…` | Lưu vào `(generated, usage)` kết quả diễn đạt trong giới hạn thông báo đã duyệt qua `self.provider.generate_policy(provider_query, response.answer, history)`. |
| [997](../ai-service/rag_app/service.py#L997) | `except ProviderFailure:` | Đón lỗi `ProviderFailure`, rồi chạy phần xử lý bên dưới. |
| [998](../ai-service/rag_app/service.py#L998) | `return self.finish_response(response, request, owner, history, raw_query, started)` | Kết thúc hàm và trả kết quả hoàn tất phản hồi qua một đường xử lý chung qua `self.finish_response(response, request, owner, history, raw_query, started)`. |
| [999](../ai-service/rag_app/service.py#L999) | `response.timings_ms['policy_and_review'] = int((time.perf_counter()-stage)*1000)` | Lưu vào `response.timings_ms['policy_and_review']` kết quả của lời gọi `int((time.perf_counter() - stage) * 1000)`. |
| [1000](../ai-service/rag_app/service.py#L1000) | `if not generated.supported or not generated.blocks:` | Chạy nhánh thụt vào bên dưới khi `generated.supported` rỗng hoặc sai theo cách Python đánh giá hoặc `generated.blocks` rỗng hoặc sai theo cách Python đánh giá. |
| [1001](../ai-service/rag_app/service.py#L1001) | `return self.finish_response(response, request, owner, history, raw_query, started)` | Kết thúc hàm và trả kết quả hoàn tất phản hồi qua một đường xử lý chung qua `self.finish_response(response, request, owner, history, raw_query, started)`. |
| [1002](../ai-service/rag_app/service.py#L1002) | `response.answer = "\n\n".join(block.text for block in generated.blocks)` | Lưu vào `response.answer` kết quả nối các chuỗi bằng dấu phân cách đã chọn qua `'\n\n'.join((block.text for block in generated.blocks))`. |
| [1003](../ai-service/rag_app/service.py#L1003) | `self.record_generation(response, generated, usage)` | Ghi nhà cung cấp, model hoặc lượng API đã dùng vào phản hồi bằng `self.record_generation(response, generated, usage)`. |
| [1004](../ai-service/rag_app/service.py#L1004) | `if hasattr(provider_client, 'trace'):` | Chạy nhánh thụt vào bên dưới khi `hasattr(provider_client, 'trace')` cho kết quả đúng hoặc tìm được dữ liệu. |
| [1005](../ai-service/rag_app/service.py#L1005) | `response.timings_ms.update(provider_client.trace())` | Gộp các giá trị mới và ghi đè khóa đã có bằng `response.timings_ms.update(provider_client.trace())`. |
| [1006](../ai-service/rag_app/service.py#L1006) | `return self.finish_response(response, request, owner, history, raw_query, started)` | Kết thúc hàm và trả kết quả hoàn tất phản hồi qua một đường xử lý chung qua `self.finish_response(response, request, owner, history, raw_query, started)`. |

<a id="service-l1008"></a>

### `ChatService.finish_response` ở dòng 1008

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [1008](../ai-service/rag_app/service.py#L1008) | `def finish_response(self, response, request, owner, history, query, started):` | Đây là điểm hoàn tất chung. Kiểm lại hồ sơ nếu đã sử dụng, phát văn bản cho stream, lưu khi người dùng chọn và giữ ngữ cảnh cho lượt sau. Khai báo hàm `finish_response()`. Đầu vào gồm `response` là gói phản hồi, `request` là yêu cầu đang xử lý, `owner` là chủ tài khoản đã xác minh, `history` là các lượt chat trước, `query` là câu đang dùng để xử lý, `started`. |
| [1009](../ai-service/rag_app/service.py#L1009) | `if response.warnings and response.warnings[0] == ENGLISH_DISCLAIMER:` | Chạy nhánh thụt vào bên dưới khi `response.warnings` có giá trị được Python coi là đúng và `response.warnings[0]` bằng `ENGLISH_DISCLAIMER`. |
| [1010](../ai-service/rag_app/service.py#L1010) | `response.warnings = [ENGLISH_WARNINGS.get(warning, warning) for warning in respons…` | Lưu vào `response.warnings` danh sách tạo từ giá trị `ENGLISH_WARNINGS.get(warning, warning)` khi duyệt `warning` trong `response.warnings`. |
| [1011](../ai-service/rag_app/service.py#L1011) | `expected = getattr(response, '_backend_profile_version', None)` | Lưu vào `expected` kết quả đọc thuộc tính theo tên và có thể trả giá trị mặc định qua `getattr(response, '_backend_profile_version', None)`. |
| [1012](../ai-service/rag_app/service.py#L1012) | `if expected is not None:` | Khi có phiên bản hồ sơ dự kiến, đọc lại qua cùng nguồn phù hợp để kiểm dữ liệu thay đổi giữa lúc bắt đầu và kết thúc xử lý. |
| [1013](../ai-service/rag_app/service.py#L1013) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [1014](../ai-service/rag_app/service.py#L1014) | `if getattr(response, '_profile_from_user_service', False) and hasattr(self.meals,…` | Chạy nhánh thụt vào bên dưới khi `getattr(response, '_profile_from_user_service', False)` cho kết quả đúng hoặc tìm được dữ liệu và `hasattr(self.meals, 'profile_snapshot')` cho kết quả đúng hoặc tìm được dữ liệu. |
| [1015](../ai-service/rag_app/service.py#L1015) | `latest = self.meals.profile_snapshot(owner, getattr(response, '_profile_authorizat…` | Lưu vào `latest` kết quả đọc hồ sơ tài khoản qua API đã kết nối qua `self.meals.profile_snapshot(owner, getattr(response, '_profile_authorization', None))`. |
| [1016](../ai-service/rag_app/service.py#L1016) | `changed = latest is None or latest.profile_version != expected or self._profile_ep…` | Lưu vào `changed` giá trị đầu dùng được khi xét lần lượt `latest is None`, `latest.profile_version != expected`, `self._profile_epochs.get(owner, 0) != getattr(response, '_profile_epoch',…`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [1017](../ai-service/rag_app/service.py#L1017) | `else:` | Chạy nhánh này khi điều kiện hoặc các nhánh ở trên không chọn khối khác. |
| [1018](../ai-service/rag_app/service.py#L1018) | `selected_plan_id = request.meal_context.plan_id if request.meal_context else None` | Lưu vào `selected_plan_id` `request.meal_context.plan_id` khi `request.meal_context` có giá trị được Python coi là đúng, ngược lại lấy `None`. |
| [1019](../ai-service/rag_app/service.py#L1019) | `latest = self.meals.snapshot(owner, getattr(response, '_profile_authorization', No…` | Gán `latest` bằng `self.meals.snapshot(owner, getattr(response, '_profile_authorization'…` để giữ hồ sơ người dùng. |
| [1020](../ai-service/rag_app/service.py#L1020) | `changed = latest.profile_version != expected or self._profile_epochs.get(owner, 0)…` | Lưu vào `changed` giá trị đầu dùng được khi xét lần lượt `latest.profile_version != expected`, `self._profile_epochs.get(owner, 0) != getattr(response, '_profile_epoch',…`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [1021](../ai-service/rag_app/service.py#L1021) | `except MealServiceError:` | Đón lỗi `MealServiceError`, rồi chạy phần xử lý bên dưới. |
| [1022](../ai-service/rag_app/service.py#L1022) | `changed = True` | Lưu vào `changed` `True`. |
| [1023](../ai-service/rag_app/service.py#L1023) | `if changed:` | Nếu phiên bản không còn khớp, đổi sang câu đề nghị hỏi lại và bỏ nguồn, số liệu, dữ liệu thực đơn đã được tạo từ hồ sơ cũ. |
| [1024](../ai-service/rag_app/service.py#L1024) | `response.answer = 'Hồ sơ đã thay đổi trong khi xử lý câu hỏi. Hãy hỏi lại để mình…` | Lưu vào `response.answer` `'Hồ sơ đã thay đổi trong khi xử lý câu hỏi. Hãy hỏi lại để mình dùng…`. |
| [1025](../ai-service/rag_app/service.py#L1025) | `response.status = 'needs_clarification'` | Lưu vào `response.status` `'needs_clarification'`. |
| [1026](../ai-service/rag_app/service.py#L1026) | `response.response_strategy = 'policy'` | Lưu vào `response.response_strategy` `'policy'`. |
| [1027](../ai-service/rag_app/service.py#L1027) | `response.citations = []` | Lưu vào `response.citations` danh sách rỗng. |
| [1028](../ai-service/rag_app/service.py#L1028) | `response.meal_result = None` | Lưu vào `response.meal_result` `None`, tức chưa có giá trị. |
| [1029](../ai-service/rag_app/service.py#L1029) | `response.food_result = None` | Lưu vào `response.food_result` `None`, tức chưa có giá trị. |
| [1030](../ai-service/rag_app/service.py#L1030) | `response.reference_result = None` | Lưu vào `response.reference_result` `None`, tức chưa có giá trị. |
| [1031](../ai-service/rag_app/service.py#L1031) | `response.answer_origin = 'static'` | Lưu vào `response.answer_origin` `'static'`. |
| [1032](../ai-service/rag_app/service.py#L1032) | `response.model = None` | Lưu vào `response.model` `None`, tức chưa có giá trị. |
| [1033](../ai-service/rag_app/service.py#L1033) | `response.grounding_model = None` | Lưu vào `response.grounding_model` `None`, tức chưa có giá trị. |
| [1034](../ai-service/rag_app/service.py#L1034) | `response.clarification_question = None` | Lưu vào `response.clarification_question` `None`, tức chưa có giá trị. |
| [1035](../ai-service/rag_app/service.py#L1035) | `response.scope_restriction = None` | Lưu vào `response.scope_restriction` `None`, tức chưa có giá trị. |
| [1036](../ai-service/rag_app/service.py#L1036) | `response.restriction_for_relative = False` | Lưu vào `response.restriction_for_relative` `False`. |
| [1037](../ai-service/rag_app/service.py#L1037) | `history = []` | Lưu vào `history` danh sách rỗng. |
| [1038–1039](../ai-service/rag_app/service.py#L1038) | `# Asking about the observed portion is dialogue control, not a sourced` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [1040–1047](../ai-service/rag_app/service.py#L1040) | `if (history and response.intent == 'knowledge' and not response.clarification_ques…` | Chạy nhánh thụt vào bên dưới khi `history` có giá trị được Python coi là đúng và `response.intent` bằng `'knowledge'` và `response.clarification_question` rỗng hoặc sai theo cách Python đánh giá và `is_elliptical_intake_followup(query)` cho kết quả đúng hoặc tìm được dữ liệu và `is_intake_quantity_request(query)` cho kết quả đúng hoặc tìm được dữ liệu và `'?'` không nằm trong `response.answer` và `re.search('\\bzero(?: sugar)?\\b\|\\bnuoc ngot\\b.*\\bkhong duong\\b',…` rỗng hoặc sai theo cách Python đánh giá và `any((is_portion_description(t['question']) or re.search('\\d+\\s*(?:g…` rỗng hoặc sai theo cách Python đánh giá. |
| [1048](../ai-service/rag_app/service.py#L1048) | `topic = fold(topic_for_turn(query, history))` | Lưu vào `topic` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(topic_for_turn(query, history))`. |
| [1049–1053](../ai-service/rag_app/service.py#L1049) | `response.clarification_question = ( 'Bạn thường ăn tô/bát nhỏ hay lớn, và ăn hết h…` | Lưu vào `response.clarification_question` `'Bạn thường ăn tô/bát nhỏ hay lớn, và ăn hết hay chỉ một phần?'` khi `topic` có đoạn khớp mẫu `'\\b(?:pho\|bun\|chao\|sup\|mien\|hu tieu)\\b'`, ngược lại lấy `'Bạn thường uống cỡ cốc/hộp bao nhiêu ml mỗi lần?' if 'uong' in fold(…`. |

<a id="service-l1054"></a>

#### Phát văn bản, ghi lịch sử và giữ ngữ cảnh · dòng 1054

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [1054](../ai-service/rag_app/service.py#L1054) | `if live := active_reply.get():` | Khi đang trả qua stream, kiểm tín hiệu dừng. Thông báo tạm chờ việc tự tạo thực đơn được xử lý qua `result` để giao diện dùng cờ thay cho phát chữ tạm. |
| [1055](../ai-service/rag_app/service.py#L1055) | `live.check()` | Gọi `live.check()`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [1056](../ai-service/rag_app/service.py#L1056) | `if not (response.meal_result or {}).get('autoCreate'):` | Chạy nhánh thụt vào bên dưới khi `(response.meal_result or {}).get('autoCreate')` rỗng hoặc sai theo cách Python đánh giá. |
| [1057](../ai-service/rag_app/service.py#L1057) | `live.prefix(response.answer)` | Gọi `live.prefix(response.answer)`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [1058](../ai-service/rag_app/service.py#L1058) | `response.latency_ms = int((time.perf_counter() - started) * 1000)` | Lưu vào `response.latency_ms` kết quả của lời gọi `int((time.perf_counter() - started) * 1000)`. |
| [1059–1061](../ai-service/rag_app/service.py#L1059) | `logger.info('chat_completed intent=%s strategy=%s status=%s origin=%s citations=%d…` | Ghi sự kiện vận hành bằng `logger.info('chat_completed intent=%s strategy=%s status=%s origin=%s citations=%d duration_ms=%d…`. |
| [1062](../ai-service/rag_app/service.py#L1062) | `if request.save_history:` | Chỉ ghi PostgreSQL nếu `save_history` được bật. Nếu là phiên đã lưu sẵn, `existing_only` giúp lượt gửi đang chạy không tạo lại phiên đã bị xóa. |
| [1063](../ai-service/rag_app/service.py#L1063) | `response.history_saved = True` | Lưu vào `response.history_saved` `True`. |
| [1064](../ai-service/rag_app/service.py#L1064) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [1065–1070](../ai-service/rag_app/service.py#L1065) | `self.store.save_message( owner, str(response.session_id), str(response.message_id)…` | Kho nhận chủ phiên, mã phiên, mã tin, câu đã che mẫu nhạy cảm và phản hồi dạng JSON. Các dữ kiện thêm giúp hiểu chủ đề khi mở lại. |
| [1067](../ai-service/rag_app/service.py#L1067) | `{**response.model_dump(mode="json"), 'context_topic': topic_for_turn(query, histor…` | ↳ Gộp các trường có trong `response.model_dump(mode='json')` vào đối tượng này. |
| [1067](../ai-service/rag_app/service.py#L1067) | `{**response.model_dump(mode="json"), 'context_topic': topic_for_turn(query, histor…` | ↳ Trường `'context_topic'` nhận kết quả xác định chủ đề cần ghi nhớ cho lượt hiện tại qua `topic_for_turn(query, history)`. |
| [1068](../ai-service/rag_app/service.py#L1068) | `'cooking_suggestion': response.status == 'answered' and getattr(response, '_cookin…` | ↳ Trường `'cooking_suggestion'` nhận kết quả của `response.status == 'answered'`, `getattr(response, '_cooking_suggestion', False)` theo thứ tự, dừng khi gặp vế rỗng hoặc sai. |
| [1069](../ai-service/rag_app/service.py#L1069) | `existing_only=request._existing_saved_session,` | ↳ Đưa tham số `existing_only` vào cùng lời gọi. Giá trị là `request._existing_saved_session`. |
| [1071](../ai-service/rag_app/service.py#L1071) | `except HistoryStoreError:` | Đón lỗi `HistoryStoreError`, rồi chạy phần xử lý bên dưới. |
| [1072](../ai-service/rag_app/service.py#L1072) | `if response.intent != 'emergency':` | Chạy nhánh thụt vào bên dưới khi `response.intent` khác `'emergency'`. |
| [1073](../ai-service/rag_app/service.py#L1073) | `raise` | Dừng đường chạy bình thường và phát lại lỗi đang xử lý. |
| [1074](../ai-service/rag_app/service.py#L1074) | `response.history_saved = False` | Lưu vào `response.history_saved` `False`. |
| [1075](../ai-service/rag_app/service.py#L1075) | `response.warnings.append('Chưa lưu được lượt này vào lịch sử.')` | Thêm một phần tử vào cuối danh sách bằng `response.warnings.append('Chưa lưu được lượt này vào lịch sử.')`. |
| [1076–1079](../ai-service/rag_app/service.py#L1076) | `self.remember_turn( owner, response.session_id, history, query, response,` | Ghi nhớ ngữ cảnh tạm kể cả khi không lưu lịch sử. Lượt sau còn có thể hiểu các câu dùng tên món hoặc cụm “cái đó”. |
| [1080](../ai-service/rag_app/service.py#L1080) | `return response` | Kết thúc hàm và trả `response` (gói phản hồi). |
| [1082](../ai-service/rag_app/service.py#L1082) | `@staticmethod` | Hàm nằm trong lớp và không nhận `self` tự động. |

<a id="service-l1083"></a>

### `ChatService.meal_pending` ở dòng 1083

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [1083](../ai-service/rag_app/service.py#L1083) | `def meal_pending(result):` | Khai báo hàm `meal_pending()`. Đầu vào gồm `result`. |
| [1084](../ai-service/rag_app/service.py#L1084) | `proposal = (result or {}).get('proposal') or (result or {}).get('pending')` | Lưu vào `proposal` giá trị đầu dùng được khi xét lần lượt `(result or {}).get('proposal')`, `(result or {}).get('pending')`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [1085](../ai-service/rag_app/service.py#L1085) | `return None if not proposal else {key: proposal[key] for key in ('id', 'planId', '…` | Kết thúc hàm và trả `None` khi `proposal` rỗng hoặc sai theo cách Python đánh giá, ngược lại lấy `{key: proposal[key] for key in ('id', 'planId', 'baseVersion', 'expir…`. |

<a id="service-l1087"></a>

### `ChatService.cancel_meal_proposals` ở dòng 1087

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [1087–1089](../ai-service/rag_app/service.py#L1087) | `def cancel_meal_proposals(self, owner, history):` | Duyệt lịch sử và thu hồi các ID đề xuất chưa hết hạn. Nhờ đó yêu cầu hủy có hiệu lực với các lời gọi apply trong cùng tiến trình. Khai báo hàm `cancel_meal_proposals()`. Đầu vào gồm `owner` là chủ tài khoản đã xác minh, `history` là các lượt chat trước. |
| [1090](../ai-service/rag_app/service.py#L1090) | `with self._meal_edit_lock:` | Lấy khóa `self._meal_edit_lock` để bảo vệ trạng thái dùng chung bên dưới. Ra khỏi khối thì nhả khóa. |
| [1091](../ai-service/rag_app/service.py#L1091) | `now = time.time()` | Lưu vào `now` kết quả của lời gọi `time.time()`. |
| [1092](../ai-service/rag_app/service.py#L1092) | `self._revoked_meal_proposals = {key: expiry for key, expiry in self._revoked_meal_…` | Lưu vào `self._revoked_meal_proposals` từ điển tạo từ khóa `key` và giá trị `expiry` khi duyệt `(key, expiry)` trong `self._revoked_meal_proposals.items()` và chỉ lấy phần thỏa `expiry` lớn hơn `now`. |
| [1093](../ai-service/rag_app/service.py#L1093) | `for turn in history:` | Lần lượt lấy `turn` từ `history` và chạy cùng khối lệnh cho mỗi lượt. |
| [1094](../ai-service/rag_app/service.py#L1094) | `previous = turn.get('response', {})` | Lưu vào `previous` giá trị của khóa `'response'` trong `turn`, dùng `{}` nếu thiếu khóa. |
| [1095](../ai-service/rag_app/service.py#L1095) | `pending = previous.get('meal_pending') or self.meal_pending(previous.get('meal_res…` | Lưu vào `pending` giá trị đầu dùng được khi xét lần lượt `previous.get('meal_pending')`, `self.meal_pending(previous.get('meal_result'))`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [1096](../ai-service/rag_app/service.py#L1096) | `if pending and pending.get('id') and pending.get('expiresAt'):` | Chạy nhánh thụt vào bên dưới khi `pending` có giá trị được Python coi là đúng và `pending.get('id')` cho kết quả đúng hoặc tìm được dữ liệu và `pending.get('expiresAt')` cho kết quả đúng hoặc tìm được dữ liệu. |
| [1097](../ai-service/rag_app/service.py#L1097) | `expiry = float(pending['expiresAt'])` | Lưu vào `expiry` kết quả của lời gọi `float(pending['expiresAt'])`. |
| [1098](../ai-service/rag_app/service.py#L1098) | `if expiry > now:` | Chạy nhánh thụt vào bên dưới khi `expiry` lớn hơn `now`. |
| [1099](../ai-service/rag_app/service.py#L1099) | `self._revoked_meal_proposals[(owner, pending['id'])] = expiry` | Gán `self._revoked_meal_proposals[owner, pending['id']]` bằng `expiry`. |

<a id="service-l1101"></a>

### `ChatService.apply_meal_swap` ở dòng 1101

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [1101](../ai-service/rag_app/service.py#L1101) | `def apply_meal_swap(self, owner, body, authorization=None):` | Kiểm đề xuất chưa bị thu hồi và hồ sơ đã đạt phiên bản cần thiết. Sau đó mới gọi `self.meals.apply()` để chuyển việc ghi sang gateway tương ứng. Khai báo hàm `apply_meal_swap()`. Đầu vào gồm `owner` là chủ tài khoản đã xác minh, `body` là dữ liệu đầu vào đã được kiểm, `authorization` là thông tin xác thực chuyển tiếp. |
| [1102](../ai-service/rag_app/service.py#L1102) | `with self._meal_edit_lock:` | Lấy khóa `self._meal_edit_lock` để bảo vệ trạng thái dùng chung bên dưới. Ra khỏi khối thì nhả khóa. |
| [1103](../ai-service/rag_app/service.py#L1103) | `if self._revoked_meal_proposals.get((owner, str(body.proposal_id)), 0) > time.time…` | Chạy nhánh thụt vào bên dưới khi `self._revoked_meal_proposals.get((owner, str(body.proposal_id)), 0)` lớn hơn `time.time()`. |
| [1104](../ai-service/rag_app/service.py#L1104) | `raise MealServiceError('PROPOSAL_CANCELLED')` | Dừng đường chạy bình thường và phát lỗi `MealServiceError('PROPOSAL_CANCELLED')`. |
| [1105](../ai-service/rag_app/service.py#L1105) | `if owner in self._meal_profile_blocks:` | Chạy nhánh thụt vào bên dưới khi `owner` nằm trong `self._meal_profile_blocks`. |
| [1106](../ai-service/rag_app/service.py#L1106) | `snapshot = self.meals.snapshot(owner, authorization, body.plan_id)` | Lưu vào `snapshot` kết quả đọc dữ liệu hồ sơ và thực đơn qua `self.meals.snapshot(owner, authorization, body.plan_id)`. |
| [1107](../ai-service/rag_app/service.py#L1107) | `if snapshot.profile.profile_version <= self._meal_profile_blocks[owner]:` | Chạy nhánh thụt vào bên dưới khi `snapshot.profile.profile_version` nhỏ hơn hoặc bằng `self._meal_profile_blocks[owner]`. |
| [1108](../ai-service/rag_app/service.py#L1108) | `raise MealServiceError('PROFILE_INCOMPLETE')` | Dừng đường chạy bình thường và phát lỗi `MealServiceError('PROFILE_INCOMPLETE')`. |
| [1109](../ai-service/rag_app/service.py#L1109) | `return self.meals.apply(owner, body, authorization)` | Kết thúc hàm và trả kết quả của lời gọi `self.meals.apply(owner, body, authorization)`. |
| [1111](../ai-service/rag_app/service.py#L1111) | `@staticmethod` | Hàm nằm trong lớp và không nhận `self` tự động. |

<a id="service-l1112"></a>

### `ChatService.record_generation` ở dòng 1112

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [1112](../ai-service/rag_app/service.py#L1112) | `def record_generation(response, generated, usage):` | Ghi dấu nguồn sinh câu trả lời và cộng chỉ số sử dụng khi một lượt gọi model nhiều bước như lập kế hoạch, sinh và review. Khai báo hàm `record_generation()`. Đầu vào gồm `response` là gói phản hồi, `generated` là kết quả do bước tạo câu trả về, `usage` là số liệu sử dụng mô hình. |
| [1113](../ai-service/rag_app/service.py#L1113) | `response.answer_origin = generated._provider_name if generated._provider_name in {…` | Lưu vào `response.answer_origin` `generated._provider_name` khi `generated._provider_name` nằm trong `{'gemini', 'openai'}`, ngược lại lấy `'custom_provider'`. |
| [1114](../ai-service/rag_app/service.py#L1114) | `response.model = generated._provider_model` | Gán `response.model` bằng `generated._provider_model`. |
| [1115](../ai-service/rag_app/service.py#L1115) | `response.grounding_model = generated._grounding_model` | Gán `response.grounding_model` bằng `generated._grounding_model`. |
| [1116](../ai-service/rag_app/service.py#L1116) | `response.provider_response_ids.extend(generated._provider_response_ids)` | Nối nhiều phần tử vào danh sách bằng `response.provider_response_ids.extend(generated._provider_response_ids)`. |
| [1117](../ai-service/rag_app/service.py#L1117) | `for key, value in usage.items():` | Lần lượt lấy `(key, value)` từ `usage.items()` và chạy cùng khối lệnh cho mỗi lượt. |
| [1118](../ai-service/rag_app/service.py#L1118) | `response.usage[key] = response.usage.get(key, 0) + value` | Lưu vào `response.usage[key]` `response.usage.get(key, 0)` cộng hoặc nối với `value`. |

[Về tài liệu chính](../HUONG_DAN_BAO_VE_CHATBOT.md)
