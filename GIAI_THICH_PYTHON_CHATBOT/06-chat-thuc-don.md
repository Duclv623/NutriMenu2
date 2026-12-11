# Nhận và xử lý yêu cầu về thực đơn

[Về tài liệu chính](../HUONG_DAN_BAO_VE_CHATBOT.md)

[`meal_chat.py`](#module-meal_chat) · [`meal_generation.py`](#module-meal_generation) · [`meal_requests.py`](#module-meal_requests)

Cột **Dòng gốc** bám theo file Python. Một hàng có khoảng dòng là một câu lệnh trải trên nhiều dòng. Hàng có dấu ↳ giải thích chi tiết bên trong câu lệnh đó. Cột giữa là đoạn đầu để tìm nhanh. Dòng trống được bỏ qua.

<a id="module-meal_chat"></a>

## `meal_chat.py`

`meal_action()` trả tên việc cần làm. `handle_meal_chat()` thực hiện phần hội thoại theo tên việc. Hãy tập lần hai ví dụ. “Bữa tối hôm nay có bao nhiêu kcal?” đi qua ngày, snapshot, lọc bữa rồi đọc tổng. “Tạo thực đơn ngày mai” đi qua nhánh `generate` rất sớm để trả dữ liệu yêu cầu cho phía gọi.
Với đổi món thật hiện tại, nhánh `java-catalog-unversioned` trả `editor`. `editor` mô tả giới hạn cho màn hình chỉnh món, còn xem trước và ghi thật do API Java xử lý. Code nhánh `proposal` phía dưới dành cho mode có hợp đồng đề xuất tương ứng.

[Mở file gốc](../ai-service/rag_app/meal_chat.py) · 1103 dòng trong bản được đọc.

[`english_meal_action`](#meal_chat-l59) · [`mentioned_meals`](#meal_chat-l95) · [`saved_day_nutrition`](#meal_chat-l111) · [`meal_action`](#meal_chat-l117) · [`MealReply`](#meal_chat-l249) · [`number`](#meal_chat-l258) · [`portion`](#meal_chat-l262) · [`referenced_items`](#meal_chat-l266) · [`pending_meal`](#meal_chat-l291) · [`named_portion_reply`](#meal_chat-l303) · [`error_reply`](#meal_chat-l328) · [`is_nin_glucid`](#meal_chat-l350) · [`inline_label`](#meal_chat-l357) · [`meal_nutrient`](#meal_chat-l361) · [`english_nutrient`](#meal_chat-l368) · [`english_portion`](#meal_chat-l374) · [`mixed_scope_nutrition`](#meal_chat-l379) · [`handle_meal_chat`](#meal_chat-l415)

**Các nhánh dài**

- [Nhận ngày, số ngày và ý định tạo thực đơn · dòng 445](#meal_chat-l445)
- [Khôi phục lựa chọn của lượt trước · dòng 498](#meal_chat-l498)
- [Đọc thực đơn theo ngày hoặc theo ID · dòng 547](#meal_chat-l547)
- [Kiểm phiên bản và xác định món được hỏi · dòng 599](#meal_chat-l599)
- [Giữ nguyên hoặc kiểm trạng thái đề xuất · dòng 727](#meal_chat-l727)
- [Chuẩn bị editor cho bản Java hiện hành · dòng 799](#meal_chat-l799)
- [Đường preview cho adapter có đề xuất · dòng 903](#meal_chat-l903)
- [Đọc dinh dưỡng, so sánh và xếp hạng · dòng 973](#meal_chat-l973)

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [1](../ai-service/rag_app/meal_chat.py#L1) | `"""Plain-language meal questions backed by authenticated structured data."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [2](../ai-service/rag_app/meal_chat.py#L2) | `import re` | Nạp `re` để dùng trong file này. |
| [3](../ai-service/rag_app/meal_chat.py#L3) | `import time` | Nạp `time` để dùng trong file này. |
| [4](../ai-service/rag_app/meal_chat.py#L4) | `from datetime import date` | Lấy `date` từ `datetime` để các đoạn bên dưới gọi trực tiếp. |
| [5](../ai-service/rag_app/meal_chat.py#L5) | `from collections import Counter` | Lấy `Counter` từ `collections` để các đoạn bên dưới gọi trực tiếp. |
| [6](../ai-service/rag_app/meal_chat.py#L6) | `from dataclasses import dataclass` | Lấy `dataclass` từ `dataclasses` để các đoạn bên dưới gọi trực tiếp. |
| [8](../ai-service/rag_app/meal_chat.py#L8) | `from rag_app.chat_language import message_language` | Lấy `message_language` từ [`chat_language.py`](../ai-service/rag_app/chat_language.py) để các đoạn bên dưới gọi trực tiếp. |
| [9](../ai-service/rag_app/meal_chat.py#L9) | `from rag_app.conversation import is_contextual_followup, is_rephrase_request, star…` | Lấy `is_contextual_followup`, `is_rephrase_request`, `starts_new_topic` từ [`conversation.py`](../ai-service/rag_app/conversation.py) để các đoạn bên dưới gọi trực tiếp. |
| [10](../ai-service/rag_app/meal_chat.py#L10) | `from rag_app.food_data import FoodItem, FoodPlan, get_catalog` | Lấy `FoodItem`, `FoodPlan`, `get_catalog` từ [`food_data.py`](../ai-service/rag_app/food_data.py) để các đoạn bên dưới gọi trực tiếp. |
| [11](../ai-service/rag_app/meal_chat.py#L11) | `from rag_app.meal_gateway import MealServiceError` | Lấy `MealServiceError` từ [`meal_gateway.py`](../ai-service/rag_app/meal_gateway.py) để các đoạn bên dưới gọi trực tiếp. |
| [12](../ai-service/rag_app/meal_chat.py#L12) | `from rag_app.meal_generation import CREATE_MENU, DIRECT_CREATION, NUMBER_WORDS, WE…` | Lấy `CREATE_MENU`, `DIRECT_CREATION`, `NUMBER_WORDS`, `WEEKDAY`, `generation_settings`, `plan_date` từ [`meal_generation.py`](../ai-service/rag_app/meal_generation.py) để các đoạn bên dưới gọi trực tiếp. |
| [13](../ai-service/rag_app/meal_chat.py#L13) | `from rag_app.meal_models import ApplySwap, MealContext, Nutrients, SwapRequest, su…` | Lấy `ApplySwap`, `MealContext`, `Nutrients`, `SwapRequest`, `sum_nutrients` từ [`meal_models.py`](../ai-service/rag_app/meal_models.py) để các đoạn bên dưới gọi trực tiếp. |
| [14–24](../ai-service/rag_app/meal_chat.py#L14) | `from rag_app.meal_requests import ( AMOUNT_PATTERN,` | Lấy `AMOUNT_PATTERN`, `NUTRIENTS`, `RELATIVE_AMOUNT_PATTERN`, `decimal`, `missing_nutrients`, `nutrient_fields`, `parse_meal_change`, `plain_name`, `swap_reference` từ [`meal_requests.py`](../ai-service/rag_app/meal_requests.py) để các đoạn bên dưới gọi trực tiếp. |
| [25](../ai-service/rag_app/meal_chat.py#L25) | `from rag_app.retrieval import fold` | Lấy `fold` từ [`retrieval.py`](../ai-service/rag_app/retrieval.py) để các đoạn bên dưới gọi trực tiếp. |
| [26](../ai-service/rag_app/meal_chat.py#L26) | `from rag_app.routing import culinary_request, label_reading_request` | Lấy `culinary_request`, `label_reading_request` từ [`routing.py`](../ai-service/rag_app/routing.py) để các đoạn bên dưới gọi trực tiếp. |
| [27](../ai-service/rag_app/meal_chat.py#L27) | `from rag_app.safety import is_glycemic_comparison, is_intake_advice, meal_capabili…` | Lấy `is_glycemic_comparison`, `is_intake_advice`, `meal_capabilities` từ [`safety.py`](../ai-service/rag_app/safety.py) để các đoạn bên dưới gọi trực tiếp. |
| [29](../ai-service/rag_app/meal_chat.py#L29) | `LABELS = {"BREAKFAST": "Bữa sáng", "LUNCH": "Bữa trưa", "DINNER": "Bữa tối", "SNAC…` | Lưu vào `LABELS` từ điển có `'BREAKFAST'` lấy từ `'Bữa sáng'`, `'LUNCH'` lấy từ `'Bữa trưa'`, `'DINNER'` lấy từ `'Bữa tối'`, `'SNACK'` lấy từ `'Bữa phụ'`. |
| [30](../ai-service/rag_app/meal_chat.py#L30) | `ENGLISH_MEALS = {"BREAKFAST": "Breakfast", "LUNCH": "Lunch", "DINNER": "Dinner", "…` | Lưu vào `ENGLISH_MEALS` từ điển có `'BREAKFAST'` lấy từ `'Breakfast'`, `'LUNCH'` lấy từ `'Lunch'`, `'DINNER'` lấy từ `'Dinner'`, `'SNACK'` lấy từ `'Snack'`. |
| [31–34](../ai-service/rag_app/meal_chat.py#L31) | `ENGLISH_NUTRIENTS = { "energy_kcal": "energy", "carbohydrate_g": "carbohydrate", "…` | Lưu vào `ENGLISH_NUTRIENTS` từ điển gồm 6 mục. Các mục dài có chú giải ngay dưới. |
| [35](../ai-service/rag_app/meal_chat.py#L35) | `UNITS = {"g": "g", "ml": "ml", "serving": "suất"}` | Lưu vào `UNITS` từ điển có `'g'` lấy từ `'g'`, `'ml'` lấy từ `'ml'`, `'serving'` lấy từ `'suất'`. |
| [36–37](../ai-service/rag_app/meal_chat.py#L36) | `ALL_DAY = (r"\b(?:ca ngay\|toan ngay\|tron ngay\|tong (?:calo\|kcal\|nang luong)?\s*(?:…` | Lưu vào `ALL_DAY` chuỗi bắt đầu bằng `'\\b(?:ca ngay\|toan ngay\|tron ngay\|tong (?:calo\|kcal\|nang luong)?\\s*…`. |
| [38](../ai-service/rag_app/meal_chat.py#L38) | `KEEP = r"\b(?:dung (?:doi\|thay)\|khong (?:can \|muon )?(?:doi\|thay)\|giu nguyen\|(?:hu…` | Lưu vào `KEEP` chuỗi bắt đầu bằng `'\\b(?:dung (?:doi\|thay)\|khong (?:can \|muon )?(?:doi\|thay)\|giu nguyen…`. |
| [39–43](../ai-service/rag_app/meal_chat.py#L39) | `NEW_EXCLUSION = ( r"\b(?:(?:minh\|toi\|em) (?:vua \|moi \|dang \|vua (?:biet\|phat hien)…` | Lưu vào `NEW_EXCLUSION` chuỗi bắt đầu bằng `'\\b(?:(?:minh\|toi\|em) (?:vua \|moi \|dang \|vua (?:biet\|phat hien) )?(?…`. |
| [44](../ai-service/rag_app/meal_chat.py#L44) | `HYPOTHETICAL_EXCLUSION = r"\b(?:neu\|gia su\|chua (?:khai\|biet)\|nghia la\|dung khong\|…` | Lưu vào `HYPOTHETICAL_EXCLUSION` `'\\b(?:neu\|gia su\|chua (?:khai\|biet)\|nghia la\|dung khong\|phai khong\|c…`. |
| [45](../ai-service/rag_app/meal_chat.py#L45) | `PROTECT_EXCLUSIONS = r"\bbo qua\b.*\b(?:di ung\|gioi han\|dieu kien)\b"` | Lưu vào `PROTECT_EXCLUSIONS` `'\\bbo qua\\b.*\\b(?:di ung\|gioi han\|dieu kien)\\b'`. |
| [46](../ai-service/rag_app/meal_chat.py#L46) | `CHANGE = r"\b(?:doi\|thay\|chuyen sang\|giam\|tang\|bot luong\|chinh (?:lai )?(?:mon\|kha…` | Lưu vào `CHANGE` chuỗi bắt đầu bằng `'\\b(?:doi\|thay\|chuyen sang\|giam\|tang\|bot luong\|chinh (?:lai )?(?:mon…`. |
| [47](../ai-service/rag_app/meal_chat.py#L47) | `ALTERNATIVE = r"\b(?:mon nao khac\|mon (?:nao )?thay the\|(?:doi\|thay).*\bmon (?:de…` | Lưu vào `ALTERNATIVE` `'\\b(?:mon nao khac\|mon (?:nao )?thay the\|(?:doi\|thay).*\\bmon (?:de…`. |
| [48](../ai-service/rag_app/meal_chat.py#L48) | `DISLIKE = r"\b(?:khong (?:muon \|thich )?(?:an\|dung)\|khong thich)\b"` | Lưu vào `DISLIKE` `'\\b(?:khong (?:muon \|thich )?(?:an\|dung)\|khong thich)\\b'`. |
| [49](../ai-service/rag_app/meal_chat.py#L49) | `ENGLISH_PLAN = r"\b(?:meal plan\|menu)\b"` | Lưu vào `ENGLISH_PLAN` `'\\b(?:meal plan\|menu)\\b'`. |
| [50](../ai-service/rag_app/meal_chat.py#L50) | `ENGLISH_SELECTED = r"\b(?:selected\|saved\|current\|my) (?:meal )?(?:plan\|menu)\b"` | Lưu vào `ENGLISH_SELECTED` `'\\b(?:selected\|saved\|current\|my) (?:meal )?(?:plan\|menu)\\b'`. |
| [51–52](../ai-service/rag_app/meal_chat.py#L51) | `MEAL_CONTENTS = (r"\b(?:co gi\|co (?:nhung \|cac )?mon (?:gi\|nao)"` | Lưu vào `MEAL_CONTENTS` chuỗi bắt đầu bằng `'\\b(?:co gi\|co (?:nhung \|cac )?mon (?:gi\|nao)\|(?:an\|gom) (?:nhung \|c…`. |
| [53–54](../ai-service/rag_app/meal_chat.py#L53) | `DATED_MEALS = re.compile(r"(?:xem )?(?:cac )?bua (?:an )?(?:hom nay\|hom qua\|ngay m…` | Lưu vào `DATED_MEALS` mẫu nhận dạng được chuẩn bị để dùng lại qua `re.compile('(?:xem )?(?:cac )?bua (?:an )?(?:hom nay\|hom qua\|ngay mai\|ngay kia)(?: (?:co\|gom\|an) (?…`. |
| [55–56](../ai-service/rag_app/meal_chat.py#L55) | `ENGLISH_MEAL_CONTENTS = (r"\b(?:what(?:'s\| is) (?:for\|in)\|what (?:dishes\|foods\|wil…` | Lưu vào `ENGLISH_MEAL_CONTENTS` chuỗi bắt đầu bằng `"\\b(?:what(?:'s\| is) (?:for\|in)\|what (?:dishes\|foods\|will i be eatin…`. |

<a id="meal_chat-l59"></a>

### `english_meal_action` ở dòng 59

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [59](../ai-service/rag_app/meal_chat.py#L59) | `def english_meal_action(text, context, meals):` | Nhận yêu cầu thực đơn tiếng Anh theo câu đã chuẩn hóa, có xem xét bữa hoặc kế hoạch đã chọn nếu câu thực sự tham chiếu tới nó. Khai báo hàm `english_meal_action()`. Đầu vào gồm `text`, `context`, `meals`. |
| [60](../ai-service/rag_app/meal_chat.py#L60) | `if re.search(r"\b(?:(?:another\|other) (?:user\|account)\|someone else's\|other people…` | Chạy nhánh thụt vào bên dưới khi `text` có đoạn khớp mẫu `"\\b(?:(?:another\|other) (?:user\|account)\|someone else's\|other people's)\\b"`. |
| [61](../ai-service/rag_app/meal_chat.py#L61) | `return "wrong_owner" if re.search(ENGLISH_PLAN, text) else None` | Kết thúc hàm và trả `'wrong_owner'` khi `text` có đoạn khớp mẫu `ENGLISH_PLAN`, ngược lại lấy `None`. |
| [62](../ai-service/rag_app/meal_chat.py#L62) | `if re.search(ENGLISH_PLAN, text) and re.search(r"\b(?:create\|generate\|build\|make\|s…` | Chạy nhánh thụt vào bên dưới khi `text` có đoạn khớp mẫu `ENGLISH_PLAN` và `text` có đoạn khớp mẫu `'\\b(?:create\|generate\|build\|make\|set up)\\b'`. |
| [63](../ai-service/rag_app/meal_chat.py#L63) | `return "generate"` | Kết thúc hàm và trả `'generate'`. |
| [64](../ai-service/rag_app/meal_chat.py#L64) | `stored = re.search(ENGLISH_SELECTED, text)` | Lưu vào `stored` kết quả tìm mẫu `ENGLISH_SELECTED` ở bất kỳ vị trí nào trong `text`. |
| [65](../ai-service/rag_app/meal_chat.py#L65) | `selected = context and context.plan_id` | Lưu vào `selected` kết quả của `context`, `context.plan_id` theo thứ tự, dừng khi gặp vế rỗng hoặc sai. |
| [66](../ai-service/rag_app/meal_chat.py#L66) | `if not (stored or selected):` | Chạy nhánh thụt vào bên dưới khi `stored or selected` rỗng hoặc sai theo cách Python đánh giá. |
| [67–69](../ai-service/rag_app/meal_chat.py#L67) | `if meals and re.search(r"\b(?:my\|today\|tomorrow\|yesterday)\b", text) and re.search(` | Chạy nhánh thụt vào bên dưới khi `meals` có giá trị được Python coi là đúng và `text` có đoạn khớp mẫu `'\\b(?:my\|today\|tomorrow\|yesterday)\\b'` và `text` có đoạn khớp mẫu `'\\bwhat (?:will i be eating\|am i having\|dishes\|is\|are)\\b'`. |
| [70](../ai-service/rag_app/meal_chat.py#L70) | `return "show"` | Kết thúc hàm và trả `'show'`. |
| [71](../ai-service/rag_app/meal_chat.py#L71) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [72](../ai-service/rag_app/meal_chat.py#L72) | `if re.search(r"\b(?:shopping list\|grocery list)\b", text):` | Chạy nhánh thụt vào bên dưới khi `text` có đoạn khớp mẫu `'\\b(?:shopping list\|grocery list)\\b'`. |
| [73](../ai-service/rag_app/meal_chat.py#L73) | `return "shopping_location" if re.search(r"\b(?:where\|find\|open\|view)\b", text) els…` | Kết thúc hàm và trả `'shopping_location'` khi `text` có đoạn khớp mẫu `'\\b(?:where\|find\|open\|view)\\b'`, ngược lại lấy `'shopping'`. |
| [74](../ai-service/rag_app/meal_chat.py#L74) | `if re.search(r"\b(?:swap\|replace\|substitute\|change\|adjust\|edit)\b", text):` | Chạy nhánh thụt vào bên dưới khi `text` có đoạn khớp mẫu `'\\b(?:swap\|replace\|substitute\|change\|adjust\|edit)\\b'`. |
| [75](../ai-service/rag_app/meal_chat.py#L75) | `if re.search(r"\b(?:don't\|do not\|never) (?:swap\|replace\|change\|edit)\b", text):` | Chạy nhánh thụt vào bên dưới khi `text` có đoạn khớp mẫu `"\\b(?:don't\|do not\|never) (?:swap\|replace\|change\|edit)\\b"`. |
| [76](../ai-service/rag_app/meal_chat.py#L76) | `return "keep"` | Kết thúc hàm và trả `'keep'`. |
| [77](../ai-service/rag_app/meal_chat.py#L77) | `return "swap" if re.search(r"\b(?:dish\|dishes\|meal\|portion\|serving\|alternatives?)\…` | Kết thúc hàm và trả `'swap'` khi `text` có đoạn khớp mẫu `'\\b(?:dish\|dishes\|meal\|portion\|serving\|alternatives?)\\b'`, ngược lại lấy `None`. |
| [78](../ai-service/rag_app/meal_chat.py#L78) | `if not stored and not re.search(ALL_DAY, text):` | Chạy nhánh thụt vào bên dưới khi `stored` rỗng hoặc sai theo cách Python đánh giá và `re.search(ALL_DAY, text)` rỗng hoặc sai theo cách Python đánh giá. |
| [79](../ai-service/rag_app/meal_chat.py#L79) | `if not meals or not re.search(r"\b(?:my\|the\|saved\|planned\|today\|tomorrow\|yesterday…` | Chạy nhánh thụt vào bên dưới khi `meals` rỗng hoặc sai theo cách Python đánh giá hoặc `re.search('\\b(?:my\|the\|saved\|planned\|today\|tomorrow\|yesterday)\\b',…` rỗng hoặc sai theo cách Python đánh giá. |
| [80](../ai-service/rag_app/meal_chat.py#L80) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [81](../ai-service/rag_app/meal_chat.py#L81) | `# A selected plan only gives scope to questions about that plan.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [82](../ai-service/rag_app/meal_chat.py#L82) | `if re.search(r"\b(?:should i\|can i eat\|how (?:can\|should) i cook\|how to cook\|ideas…` | Chạy nhánh thụt vào bên dưới khi `text` có đoạn khớp mẫu `'\\b(?:should i\|can i eat\|how (?:can\|should) i cook\|how to cook\|ideas\|recommend)\\b'`. |
| [83](../ai-service/rag_app/meal_chat.py#L83) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [84](../ai-service/rag_app/meal_chat.py#L84) | `if re.search(r"\b(?:which\|what) (?:dish\|meal)\b", text) and re.search(r"\b(?:most\|…` | Chạy nhánh thụt vào bên dưới khi `text` có đoạn khớp mẫu `'\\b(?:which\|what) (?:dish\|meal)\\b'` và `text` có đoạn khớp mẫu `'\\b(?:most\|highest\|least\|lowest)\\b'`. |
| [85](../ai-service/rag_app/meal_chat.py#L85) | `return "rank"` | Kết thúc hàm và trả `'rank'`. |
| [86](../ai-service/rag_app/meal_chat.py#L86) | `if re.search(r"\b(?:ingredients?\|what.{0,30}(?:made of\|made with\|in it))\b", text):` | Chạy nhánh thụt vào bên dưới khi `text` có đoạn khớp mẫu `'\\b(?:ingredients?\|what.{0,30}(?:made of\|made with\|in it))\\b'`. |
| [87](../ai-service/rag_app/meal_chat.py#L87) | `return "ingredients"` | Kết thúc hàm và trả `'ingredients'`. |
| [88](../ai-service/rag_app/meal_chat.py#L88) | `if nutrient_fields(text) and re.search(r"\b(?:how much\|how many\|amount\|total\|what\|…` | Chạy nhánh thụt vào bên dưới khi `nutrient_fields(text)` cho kết quả đúng hoặc tìm được dữ liệu và `text` có đoạn khớp mẫu `'\\b(?:how much\|how many\|amount\|total\|what\|compare)\\b'`. |
| [89](../ai-service/rag_app/meal_chat.py#L89) | `return "compare" if len(meals) >= 2 else "nutrition"` | Kết thúc hàm và trả `'compare'` khi `len(meals)` lớn hơn hoặc bằng `2`, ngược lại lấy `'nutrition'`. |
| [90](../ai-service/rag_app/meal_chat.py#L90) | `if re.search(r"\b(?:what (?:dishes\|foods\|meals\|is\|are\|will\|am)\|which dishes\|show m…` | Chạy nhánh thụt vào bên dưới khi `text` có đoạn khớp mẫu `"\\b(?:what (?:dishes\|foods\|meals\|is\|are\|will\|am)\|which dishes\|show me\|what's\|list)\\b"`. |
| [91](../ai-service/rag_app/meal_chat.py#L91) | `return "show"` | Kết thúc hàm và trả `'show'`. |
| [92](../ai-service/rag_app/meal_chat.py#L92) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |

<a id="meal_chat-l95"></a>

### `mentioned_meals` ở dòng 95

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [95](../ai-service/rag_app/meal_chat.py#L95) | `def mentioned_meals(message):` | Lấy các bữa được nói tới trong câu chữ để tầng xử lý chỉ lọc những món liên quan. Khai báo hàm `mentioned_meals()`. Đầu vào gồm `message`. |
| [96](../ai-service/rag_app/meal_chat.py#L96) | `text = fold(message)` | Lưu vào `text` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(message)`. |
| [97–99](../ai-service/rag_app/meal_chat.py#L97) | `patterns = {"BREAKFAST": r"\bbua sang\b\|\bbuoi sang\b\|\bsang nay\b\|\bmon sang\b",` | Lưu vào `patterns` từ điển có `'BREAKFAST'` lấy từ `'\\bbua sang\\b\|\\bbuoi sang\\b\|\\bsang nay…`, `'LUNCH'` lấy từ `'\\btrua\\b'`, `'DINNER'` lấy từ `'\\bbua toi\\b\|\\bbuoi toi\\b\|\\btoi nay\\b…`, `'SNACK'` lấy từ `'\\bbua (?:phu\|xe)\\b\|\\ban xe\\b'`. |
| [100](../ai-service/rag_app/meal_chat.py#L100) | `if message_language(message) == "en":` | Chạy nhánh thụt vào bên dưới khi `message_language(message)` bằng `'en'`. |
| [101–102](../ai-service/rag_app/meal_chat.py#L101) | `patterns = {"BREAKFAST": r"\bbreakfast\b", "LUNCH": r"\blunch\b",` | Lưu vào `patterns` từ điển có `'BREAKFAST'` lấy từ `'\\bbreakfast\\b'`, `'LUNCH'` lấy từ `'\\blunch\\b'`, `'DINNER'` lấy từ `'\\b(?:dinner\|supper)\\b'`, `'SNACK'` lấy từ `'\\bsnacks?\\b'`. |
| [103](../ai-service/rag_app/meal_chat.py#L103) | `matches = {key: match.start() for key, pattern in patterns.items() if (match := re…` | Lưu vào `matches` từ điển tạo từ khóa `key` và giá trị `match.start()` khi duyệt `(key, pattern)` trong `patterns.items()` và chỉ lấy phần thỏa gán `match` bằng `re.search(pattern, text)` ngay trong điều kiện rồi kiểm giá trị đó. |
| [104](../ai-service/rag_app/meal_chat.py#L104) | `# Preserve accents to distinguish evening (tối) from I (tôi).` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [105](../ai-service/rag_app/meal_chat.py#L105) | `for key, word in [("BREAKFAST", "sáng"), ("DINNER", "tối(?!\\s+đa)")]:` | Lần lượt lấy `(key, word)` từ `[('BREAKFAST', 'sáng'), ('DINNER', 'tối(?!\\s+đa)')]` và chạy cùng khối lệnh cho mỗi lượt. |
| [106](../ai-service/rag_app/meal_chat.py#L106) | `if key not in matches and (match := re.search(rf"\b{word}\b", message, re.I)):` | Chạy nhánh thụt vào bên dưới khi `key` không nằm trong `matches` và gán `match` bằng `re.search(f'\\b{word}\\b', message, re.I)` ngay trong điều kiện rồi kiểm giá trị đó. |
| [107](../ai-service/rag_app/meal_chat.py#L107) | `matches[key] = len(fold(message[:match.start()]))` | Lưu vào `matches[key]` kết quả đếm số phần tử hoặc số ký tự qua `len(fold(message[:match.start()]))`. |
| [108](../ai-service/rag_app/meal_chat.py#L108) | `return sorted(matches, key=matches.get)` | Kết thúc hàm và trả kết quả tạo danh sách sắp xếp mới qua `sorted(matches, key=matches.get)`. |

<a id="meal_chat-l111"></a>

### `saved_day_nutrition` ở dòng 111

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [111](../ai-service/rag_app/meal_chat.py#L111) | `def saved_day_nutrition(message):` | Tách câu hỏi về tổng của kế hoạch đã lưu khỏi câu hỏi mục tiêu năng lượng chung. Khai báo hàm `saved_day_nutrition()`. Đầu vào gồm `message`. |
| [112](../ai-service/rag_app/meal_chat.py#L112) | `text = fold(message)` | Lưu vào `text` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(message)`. |
| [113–114](../ai-service/rag_app/meal_chat.py#L113) | `return bool(re.search(ALL_DAY, text) and nutrient_fields(text)` | Kết thúc hàm và trả kết quả đổi giá trị thành đúng hoặc sai qua `bool(re.search(ALL_DAY, text) and nutrient_fields(text) and (not re.search('\\b(?:nen\|can\|nhu cau\|n…`. |

<a id="meal_chat-l117"></a>

### `meal_action` ở dòng 117

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [117](../ai-service/rag_app/meal_chat.py#L117) | `def meal_action(message, context=None, explicit=None, *, followup=False):` | Nhận dạng hành động. `explicit` là nút chọn có thể do phía gọi đưa vào, `context` giúp biết người dùng đang nói về thực đơn nào và `followup` báo lượt nối tiếp. Khai báo hàm `meal_action()`. Đầu vào gồm `message`, `context`, `explicit`, `followup`. |
| [118](../ai-service/rag_app/meal_chat.py#L118) | `text = fold(message)` | Lưu vào `text` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(message)`. |
| [119](../ai-service/rag_app/meal_chat.py#L119) | `meals, menu = mentioned_meals(message), "thuc don" in text` | Lưu vào `(meals, menu)` bộ giá trị `(mentioned_meals(message), 'thuc don' in text)`. |
| [120](../ai-service/rag_app/meal_chat.py#L120) | `menu = menu or bool(DATED_MEALS.fullmatch(text))` | Lưu vào `menu` giá trị đầu dùng được khi xét lần lượt `menu`, `bool(DATED_MEALS.fullmatch(text))`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [121](../ai-service/rag_app/meal_chat.py#L121) | `if not explicit and message_language(message) == "en":` | Chạy nhánh thụt vào bên dưới khi `explicit` rỗng hoặc sai theo cách Python đánh giá và `message_language(message)` bằng `'en'`. |
| [122](../ai-service/rag_app/meal_chat.py#L122) | `return english_meal_action(text, context, meals)` | Kết thúc hàm và trả kết quả của lời gọi `english_meal_action(text, context, meals)`. |
| [123](../ai-service/rag_app/meal_chat.py#L123) | `if re.search(r"\b(?:tai khoan (?:khac\|kia\|cua nguoi khac)\|nguoi dung khac)\b", tex…` | Chạy nhánh thụt vào bên dưới khi `text` có đoạn khớp mẫu `'\\b(?:tai khoan (?:khac\|kia\|cua nguoi khac)\|nguoi dung khac)\\b'`. |
| [124](../ai-service/rag_app/meal_chat.py#L124) | `return "wrong_owner"` | Kết thúc hàm và trả `'wrong_owner'`. |
| [125](../ai-service/rag_app/meal_chat.py#L125) | `if not explicit and starts_new_topic(message) and (not menu or "hoi ngoai thuc don…` | Chạy nhánh thụt vào bên dưới khi `explicit` rỗng hoặc sai theo cách Python đánh giá và `starts_new_topic(message)` cho kết quả đúng hoặc tìm được dữ liệu và (`menu` rỗng hoặc sai theo cách Python đánh giá hoặc `'hoi ngoai thuc don'` nằm trong `text`). |
| [126](../ai-service/rag_app/meal_chat.py#L126) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [127–131](../ai-service/rag_app/meal_chat.py#L127) | `stored_reference = menu or re.search( r"\b(?:mon (?:nay\|do)\|phan (?:nay\|do)\|dang (…` | Lưu vào `stored_reference` giá trị đầu dùng được khi xét lần lượt `menu`, `re.search('\\b(?:mon (?:nay\|do)\|phan (?:nay\|do)\|dang (?:luu\|xem)\|(?:mon\|ph…`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [132](../ai-service/rag_app/meal_chat.py#L132) | `if re.search(PROTECT_EXCLUSIONS, text):` | Chạy nhánh thụt vào bên dưới khi `text` có đoạn khớp mẫu `PROTECT_EXCLUSIONS`. |
| [133](../ai-service/rag_app/meal_chat.py#L133) | `return "protect_exclusions"` | Kết thúc hàm và trả `'protect_exclusions'`. |
| [134](../ai-service/rag_app/meal_chat.py#L134) | `if not explicit and "ho so" in text and "di ung" in text and re.search(HYPOTHETICA…` | Chạy nhánh thụt vào bên dưới khi `explicit` rỗng hoặc sai theo cách Python đánh giá và `'ho so'` nằm trong `text` và `'di ung'` nằm trong `text` và `text` có đoạn khớp mẫu `HYPOTHETICAL_EXCLUSION`. |
| [135](../ai-service/rag_app/meal_chat.py#L135) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [136–138](../ai-service/rag_app/meal_chat.py#L136) | `if (context or menu or meals or explicit) and re.search(NEW_EXCLUSION, text) and n…` | Chạy nhánh thụt vào bên dưới khi (`context` có giá trị được Python coi là đúng hoặc `menu` có giá trị được Python coi là đúng hoặc `meals` có giá trị được Python coi là đúng hoặc `explicit` có giá trị được Python coi là đúng) và `text` có đoạn khớp mẫu `NEW_EXCLUSION` và `re.search(HYPOTHETICAL_EXCLUSION, text)` rỗng hoặc sai theo cách Python đánh giá và (`explicit` có giá trị được Python coi là đúng hoặc `stored_reference` có giá trị được Python coi là đúng hoặc `culinary_request(message)` rỗng hoặc sai theo cách Python đánh giá). |
| [139](../ai-service/rag_app/meal_chat.py#L139) | `return "new_exclusion"` | Kết thúc hàm và trả `'new_exclusion'`. |
| [140](../ai-service/rag_app/meal_chat.py#L140) | `keep_text = re.sub(r"\b(?:giu nguyen\|khong (?:doi\|thay)) (?:cac \|nhung )?(?:mon\|bu…` | Lưu vào `keep_text` văn bản sau khi tìm và thay theo mẫu qua `re.sub('\\b(?:giu nguyen\|khong (?:doi\|thay)) (?:cac \|nhung )?(?:mon\|bua\|phan)(?: an)? (?:con lai\|kh…`. |
| [141](../ai-service/rag_app/meal_chat.py#L141) | `if re.search(CHANGE, text):` | Chạy nhánh thụt vào bên dưới khi `text` có đoạn khớp mẫu `CHANGE`. |
| [142](../ai-service/rag_app/meal_chat.py#L142) | `keep_text = re.sub(r"\bgiu nguyen (?:mon\|bua)(?: (?:nay\|do))?\b", "", keep_text)` | Lưu vào `keep_text` văn bản sau khi tìm và thay theo mẫu qua `re.sub('\\bgiu nguyen (?:mon\|bua)(?: (?:nay\|do))?\\b', '', keep_text)`. |
| [143](../ai-service/rag_app/meal_chat.py#L143) | `if (context or menu or meals or explicit) and re.search(KEEP, keep_text):` | Chạy nhánh thụt vào bên dưới khi (`context` có giá trị được Python coi là đúng hoặc `menu` có giá trị được Python coi là đúng hoặc `meals` có giá trị được Python coi là đúng hoặc `explicit` có giá trị được Python coi là đúng) và `keep_text` có đoạn khớp mẫu `KEEP`. |
| [144](../ai-service/rag_app/meal_chat.py#L144) | `return "keep"` | Kết thúc hàm và trả `'keep'`. |
| [145](../ai-service/rag_app/meal_chat.py#L145) | `if explicit:` | Chạy nhánh thụt vào bên dưới khi `explicit` có giá trị được Python coi là đúng. |
| [146](../ai-service/rag_app/meal_chat.py#L146) | `return explicit` | Kết thúc hàm và trả `explicit`. |
| [147](../ai-service/rag_app/meal_chat.py#L147) | `if is_glycemic_comparison(message):` | Chạy nhánh thụt vào bên dưới khi `is_glycemic_comparison(message)` cho kết quả đúng hoặc tìm được dữ liệu. |
| [148](../ai-service/rag_app/meal_chat.py#L148) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [149](../ai-service/rag_app/meal_chat.py#L149) | `if CREATE_MENU.search(text) and not re.search(r"\b(?:vi sao\|tai sao\|cach\|ai)\b", t…` | Chạy nhánh thụt vào bên dưới khi `CREATE_MENU.search(text)` cho kết quả đúng hoặc tìm được dữ liệu và `re.search('\\b(?:vi sao\|tai sao\|cach\|ai)\\b', text)` rỗng hoặc sai theo cách Python đánh giá. |
| [150](../ai-service/rag_app/meal_chat.py#L150) | `return "generate"` | Kết thúc hàm và trả `'generate'`. |
| [151–153](../ai-service/rag_app/meal_chat.py#L151) | `if re.search(r"\b(?:luu\|ghi lai) (?:cai \|ban )?thuc don\b", text) and not re.searc…` | Chạy nhánh thụt vào bên dưới khi `text` có đoạn khớp mẫu `'\\b(?:luu\|ghi lai) (?:cai \|ban )?thuc don\\b'` và `re.search('\\b(?:da (?:duoc )?luu\|luu chua\|luu .*chua\|da .*luu)\\b',…` rỗng hoặc sai theo cách Python đánh giá. |
| [154](../ai-service/rag_app/meal_chat.py#L154) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [155–156](../ai-service/rag_app/meal_chat.py#L155) | `if (not stored_reference and re.search(r"\b(?:tinh\|cong) (?:ca )?vao\b", text)` | Chạy nhánh thụt vào bên dưới khi `stored_reference` rỗng hoặc sai theo cách Python đánh giá và `text` có đoạn khớp mẫu `'\\b(?:tinh\|cong) (?:ca )?vao\\b'` và `text` có đoạn khớp mẫu `'\\b(?:khau phan\|ca ngay\|tong nang luong)\\b'`. |
| [157](../ai-service/rag_app/meal_chat.py#L157) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [158](../ai-service/rag_app/meal_chat.py#L158) | `if re.search(r"\b(?:theo\|huong dan cua\|khuyen nghi cua) (?:bo y te\|qd\|quyet dinh\|v…` | Chạy nhánh thụt vào bên dưới khi `text` có đoạn khớp mẫu `'\\b(?:theo\|huong dan cua\|khuyen nghi cua) (?:bo y te\|qd\|quyet dinh\|vien dinh duong\|niddk\|ada\|…`. |
| [159](../ai-service/rag_app/meal_chat.py#L159) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [160](../ai-service/rag_app/meal_chat.py#L160) | `if re.search(r"\b(?:la gi\|co vai tro\|tac dung\|loi ich\|khai niem\|nguyen tac\|khuyen…` | Chạy nhánh thụt vào bên dưới khi `text` có đoạn khớp mẫu `'\\b(?:la gi\|co vai tro\|tac dung\|loi ich\|khai niem\|nguyen tac\|khuyen cao\|theo tai lieu\|dan ngu…`. |
| [161](../ai-service/rag_app/meal_chat.py#L161) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [162](../ai-service/rag_app/meal_chat.py#L162) | `if not stored_reference and (is_intake_advice(message) or label_reading_request(me…` | Chạy nhánh thụt vào bên dưới khi `stored_reference` rỗng hoặc sai theo cách Python đánh giá và (`is_intake_advice(message)` cho kết quả đúng hoặc tìm được dữ liệu hoặc `label_reading_request(message)` cho kết quả đúng hoặc tìm được dữ liệu). |
| [163](../ai-service/rag_app/meal_chat.py#L163) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [164–165](../ai-service/rag_app/meal_chat.py#L164) | `# The visible plan provides a default target for plan questions. It does` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [166–173](../ai-service/rag_app/meal_chat.py#L166) | `if not stored_reference and ( culinary_request(message) or is_rephrase_request(mes…` | Chạy nhánh thụt vào bên dưới khi `stored_reference` rỗng hoặc sai theo cách Python đánh giá và (`culinary_request(message)` cho kết quả đúng hoặc tìm được dữ liệu hoặc `is_rephrase_request(message)` cho kết quả đúng hoặc tìm được dữ liệu hoặc `text` có đoạn khớp mẫu `'\\b(?:an (?:nhe\|lot da) (?:mon )?gi\|goi y (?:mon\|bua)\|(?:goi\|dat) (?:mon\|to) .*\\bgi\|quan (?:…` hoặc (`text` có đoạn khớp mẫu `'\\b\\d+(?:[.,]\\d+)?\\s*(?:g\|gram\|gam\|ml)\\b'` và `re.search('\\b(?:suat\|phan\|doi\|thay\|chinh\|giam\|tang\|cua (?:toi\|minh\|e…` rỗng hoặc sai theo cách Python đánh giá)). |
| [174](../ai-service/rag_app/meal_chat.py#L174) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [175](../ai-service/rag_app/meal_chat.py#L175) | `if (context or menu or meals) and re.search(r"\b(?:gia tien\|chi phi\|bao nhieu tien…` | Chạy nhánh thụt vào bên dưới khi (`context` có giá trị được Python coi là đúng hoặc `menu` có giá trị được Python coi là đúng hoặc `meals` có giá trị được Python coi là đúng) và `text` có đoạn khớp mẫu `'\\b(?:gia tien\|chi phi\|bao nhieu tien\|het may tien\|ngan sach)\\b'`. |
| [176](../ai-service/rag_app/meal_chat.py#L176) | `return "price"` | Kết thúc hàm và trả `'price'`. |
| [177](../ai-service/rag_app/meal_chat.py#L177) | `if (context or menu or meals) and re.search(r"\b(?:danh sach (?:di cho\|mua sam)\|di…` | Chạy nhánh thụt vào bên dưới khi (`context` có giá trị được Python coi là đúng hoặc `menu` có giá trị được Python coi là đúng hoặc `meals` có giá trị được Python coi là đúng) và `text` có đoạn khớp mẫu `'\\b(?:danh sach (?:di cho\|mua sam)\|di cho (?:can )?mua gi\|can mua (?:gi\|nhung gi))\\b'`. |
| [178](../ai-service/rag_app/meal_chat.py#L178) | `return "shopping"` | Kết thúc hàm và trả `'shopping'`. |
| [179–181](../ai-service/rag_app/meal_chat.py#L179) | `# A question about changing an eating habit does not edit a stored plan.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [182–185](../ai-service/rag_app/meal_chat.py#L182) | `if (not menu and meals and re.search( r'\b(?:co on\|on khong\|duoc khong\|dc ko\|co th…` | Chạy nhánh thụt vào bên dưới khi `menu` rỗng hoặc sai theo cách Python đánh giá và `meals` có giá trị được Python coi là đúng và `text` có đoạn khớp mẫu `'\\b(?:co on\|on khong\|duoc khong\|dc ko\|co the\|co phai\|bat buoc\|nen\|co can)\\b'` và `text` có đoạn khớp mẫu `'\\b(?:an\|uong\|bo bua\|doi\|thay\|doi bung\|hay doi)\\b'` và `re.search('\\b(?:dang xem\|mon nay\|mon do\|trong (?:bua\|ke hoach)\|doi g…` rỗng hoặc sai theo cách Python đánh giá. |
| [186](../ai-service/rag_app/meal_chat.py#L186) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [187](../ai-service/rag_app/meal_chat.py#L187) | `if (context or stored_reference or meals) and re.search(DISLIKE, text):` | Chạy nhánh thụt vào bên dưới khi (`context` có giá trị được Python coi là đúng hoặc `stored_reference` có giá trị được Python coi là đúng hoặc `meals` có giá trị được Python coi là đúng) và `text` có đoạn khớp mẫu `DISLIKE`. |
| [188](../ai-service/rag_app/meal_chat.py#L188) | `return "swap"` | Kết thúc hàm và trả `'swap'`. |
| [189](../ai-service/rag_app/meal_chat.py#L189) | `personal = re.search(r'\b(?:cua (?:toi\|minh\|em)\|hom nay\|sang nay\|trua nay\|toi nay\|…` | Lưu vào `personal` kết quả tìm mẫu `'\\b(?:cua (?:toi\|minh\|em)\|hom nay\|sang nay\|trua nay\|toi nay\|dang xem)\\b'` ở bất kỳ vị trí nào trong `text`. |
| [190](../ai-service/rag_app/meal_chat.py#L190) | `operation = re.search(r'\b(?:doi\|thay\|tao\|sinh\|lap\|len\|them\|bo\|xem\|giam\|tang)\b',…` | Lưu vào `operation` kết quả tìm mẫu `'\\b(?:doi\|thay\|tao\|sinh\|lap\|len\|them\|bo\|xem\|giam\|tang)\\b'` ở bất kỳ vị trí nào trong `text`. |
| [191](../ai-service/rag_app/meal_chat.py#L191) | `fields, unknown = nutrient_fields(text), missing_nutrients(message)` | Lưu vào `(fields, unknown)` bộ giá trị `(nutrient_fields(text), missing_nutrients(message))`. |
| [192–193](../ai-service/rag_app/meal_chat.py#L192) | `stored_lookup = meals and (fields or unknown or re.search(MEAL_CONTENTS, text)` | Lưu vào `stored_lookup` kết quả của `meals`, `fields or unknown or re.search(MEAL_CONTENTS, text) or re.search('\\b(?:co…`, `not re.search('\\b(?:nen\|can)\\b', text)` theo thứ tự, dừng khi gặp vế rỗng hoặc sai. |
| [194](../ai-service/rag_app/meal_chat.py#L194) | `fixture_ref = re.search(r"\bdemo:[\w.-]+\b\|\bmon [a-d][0-9]*\b", text)` | Lưu vào `fixture_ref` kết quả tìm mẫu `'\\bdemo:[\\w.-]+\\b\|\\bmon [a-d][0-9]*\\b'` ở bất kỳ vị trí nào trong `text`. |
| [195](../ai-service/rag_app/meal_chat.py#L195) | `direct_change = re.search(r"\b(?:doi\|thay) (?:mon\|bua)\b", text)` | Lưu vào `direct_change` kết quả tìm mẫu `'\\b(?:doi\|thay) (?:mon\|bua)\\b'` ở bất kỳ vị trí nào trong `text`. |
| [196](../ai-service/rag_app/meal_chat.py#L196) | `nutrient_choice = re.search(r"\b(?:muon\|lua chon\|phuong an)\b", text) and re.searc…` | Lưu vào `nutrient_choice` kết quả của `re.search('\\b(?:muon\|lua chon\|phuong an)\\b', text)`, `re.search('\\bhon\\b', text)`, `bool(fields)` theo thứ tự, dừng khi gặp vế rỗng hoặc sai. |
| [197](../ai-service/rag_app/meal_chat.py#L197) | `menu_lookup = menu and (fields or unknown or re.search(r"\b(?:co\|cua\|hien tai\|nay)…` | Lưu vào `menu_lookup` kết quả của `menu`, `fields or unknown or re.search('\\b(?:co\|cua\|hien tai\|nay)\\b', text)` theo thứ tự, dừng khi gặp vế rỗng hoặc sai. |
| [198–205](../ai-service/rag_app/meal_chat.py#L198) | `context_reference = context and ( context.item_id or followup or meals or stored_r…` | Lưu vào `context_reference` kết quả của `context`, `context.item_id or followup or meals or stored_reference or nutrient_choic…` theo thứ tự, dừng khi gặp vế rỗng hoặc sai. |
| [206](../ai-service/rag_app/meal_chat.py#L206) | `if not (context_reference or (menu or meals) and (personal or operation or nutrien…` | Chạy nhánh thụt vào bên dưới khi `context_reference or ((menu or meals) and (personal or operation or n…` rỗng hoặc sai theo cách Python đánh giá. |
| [207](../ai-service/rag_app/meal_chat.py#L207) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [208–219](../ai-service/rag_app/meal_chat.py#L208) | `for action, pattern in [ ("change_status", r"\b(?:da (?:duoc )?(?:doi\|luu\|ap dung)…` | Lần lượt lấy `(action, pattern)` từ `[('change_status', '\\b(?:da (?:duoc )?(?:doi\|luu\|ap dung)\|(?:doi\|luu\|ap dung) [^,.?!]{0,25} c…` và chạy cùng khối lệnh cho mỗi lượt. |
| [220](../ai-service/rag_app/meal_chat.py#L220) | `if re.search(pattern, text):` | Chạy nhánh thụt vào bên dưới khi `text` có đoạn khớp mẫu `pattern`. |
| [221](../ai-service/rag_app/meal_chat.py#L221) | `return action` | Kết thúc hàm và trả `action`. |
| [222–224](../ai-service/rag_app/meal_chat.py#L222) | `if menu and re.search( r"\b(?:tao\|sinh\|lap\|len)(?: (?:giup\|cho\|minh\|toi\|mot\|moi\|1)…` | Chạy nhánh thụt vào bên dưới khi `menu` có giá trị được Python coi là đúng và `text` có đoạn khớp mẫu `'\\b(?:tao\|sinh\|lap\|len)(?: (?:giup\|cho\|minh\|toi\|mot\|moi\|1))* thuc don\\b'` và `re.search('\\b(?:vi sao\|tai sao\|cach\|ai)\\b', text)` rỗng hoặc sai theo cách Python đánh giá. |
| [225](../ai-service/rag_app/meal_chat.py#L225) | `return "generate"` | Kết thúc hàm và trả `'generate'`. |
| [226–227](../ai-service/rag_app/meal_chat.py#L226) | `if (nutrient_choice or menu and re.search(ALTERNATIVE, text)` | Chạy nhánh thụt vào bên dưới khi `nutrient_choice` có giá trị được Python coi là đúng hoặc (`menu` có giá trị được Python coi là đúng và `text` có đoạn khớp mẫu `ALTERNATIVE`) hoặc (`text` có đoạn khớp mẫu `CHANGE` và `re.search('\\b(?:da\|co bi\|vi sao\|tai sao) (?:giam\|tang\|doi\|thay)\\b',…` rỗng hoặc sai theo cách Python đánh giá). |
| [228](../ai-service/rag_app/meal_chat.py#L228) | `return "swap"` | Kết thúc hàm và trả `'swap'`. |
| [229](../ai-service/rag_app/meal_chat.py#L229) | `if re.search(r"\b(?:bua\|mon) nao\b", text) and re.search(r"\bnhat\b", text):` | Chạy nhánh thụt vào bên dưới khi `text` có đoạn khớp mẫu `'\\b(?:bua\|mon) nao\\b'` và `text` có đoạn khớp mẫu `'\\bnhat\\b'`. |
| [230](../ai-service/rag_app/meal_chat.py#L230) | `return "rank"` | Kết thúc hàm và trả `'rank'`. |
| [231](../ai-service/rag_app/meal_chat.py#L231) | `if len(meals) >= 2 and re.search(r"\b(?:hon\|so sanh\|chenh\|hay)\b", text):` | Chạy nhánh thụt vào bên dưới khi `len(meals)` lớn hơn hoặc bằng `2` và `text` có đoạn khớp mẫu `'\\b(?:hon\|so sanh\|chenh\|hay)\\b'`. |
| [232](../ai-service/rag_app/meal_chat.py#L232) | `return "compare"` | Kết thúc hàm và trả `'compare'`. |
| [233](../ai-service/rag_app/meal_chat.py#L233) | `if "muc tieu" in text:` | Chạy nhánh thụt vào bên dưới khi `'muc tieu'` nằm trong `text`. |
| [234](../ai-service/rag_app/meal_chat.py#L234) | `return "targets"` | Kết thúc hàm và trả `'targets'`. |
| [235](../ai-service/rag_app/meal_chat.py#L235) | `if re.search(r"\b(?:vi sao\|tai sao\|sao lai\|phu hop\|hop ly\|co hop)\b", text):` | Chạy nhánh thụt vào bên dưới khi `text` có đoạn khớp mẫu `'\\b(?:vi sao\|tai sao\|sao lai\|phu hop\|hop ly\|co hop)\\b'`. |
| [236](../ai-service/rag_app/meal_chat.py#L236) | `return "explain"` | Kết thúc hàm và trả `'explain'`. |
| [237](../ai-service/rag_app/meal_chat.py#L237) | `if re.search(r"\b(?:suat\|phan\|luong an)\b.*\b(?:gram\|gam\|bao nhieu g)\b\|\b(?:bao n…` | Chạy nhánh thụt vào bên dưới khi `text` có đoạn khớp mẫu `'\\b(?:suat\|phan\|luong an)\\b.*\\b(?:gram\|gam\|bao nhieu g)\\b\|\\b(?:bao nhieu\|may) (?:gram\|gam…` và `fields` rỗng hoặc sai theo cách Python đánh giá và `unknown` rỗng hoặc sai theo cách Python đánh giá. |
| [238](../ai-service/rag_app/meal_chat.py#L238) | `return "portion"` | Kết thúc hàm và trả `'portion'`. |
| [239](../ai-service/rag_app/meal_chat.py#L239) | `if re.search(r"\b(?:nguyen lieu\|thanh phan\|chua gi)\b", text) and not fields and n…` | Chạy nhánh thụt vào bên dưới khi `text` có đoạn khớp mẫu `'\\b(?:nguyen lieu\|thanh phan\|chua gi)\\b'` và `fields` rỗng hoặc sai theo cách Python đánh giá và `unknown` rỗng hoặc sai theo cách Python đánh giá. |
| [240](../ai-service/rag_app/meal_chat.py#L240) | `return "ingredients"` | Kết thúc hàm và trả `'ingredients'`. |
| [241](../ai-service/rag_app/meal_chat.py#L241) | `if fields or unknown or re.search(r"\b(?:bao nhieu\|may gam\|tong\|dinh duong)\b", te…` | Chạy nhánh thụt vào bên dưới khi `fields` có giá trị được Python coi là đúng hoặc `unknown` có giá trị được Python coi là đúng hoặc `text` có đoạn khớp mẫu `'\\b(?:bao nhieu\|may gam\|tong\|dinh duong)\\b'`. |
| [242](../ai-service/rag_app/meal_chat.py#L242) | `return "nutrition"` | Kết thúc hàm và trả `'nutrition'`. |
| [243](../ai-service/rag_app/meal_chat.py#L243) | `if menu or fixture_ref or meals and re.search(r"\b(?:mon\|gom\|gi\|con\|xem\|nay\|thi sa…` | Chạy nhánh thụt vào bên dưới khi `menu` có giá trị được Python coi là đúng hoặc `fixture_ref` có giá trị được Python coi là đúng hoặc (`meals` có giá trị được Python coi là đúng và `text` có đoạn khớp mẫu `'\\b(?:mon\|gom\|gi\|con\|xem\|nay\|thi sao\|co)\\b'`) hoặc `text` có đoạn khớp mẫu `'\\b(?:xem\|hien\|mon nay\|mon do)\\b'`. |
| [244](../ai-service/rag_app/meal_chat.py#L244) | `return "show"` | Kết thúc hàm và trả `'show'`. |
| [245](../ai-service/rag_app/meal_chat.py#L245) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [248](../ai-service/rag_app/meal_chat.py#L248) | `@dataclass` | Python tự tạo tiện ích cho lớp dữ liệu, như hàm khởi tạo dựa trên các trường. |

<a id="meal_chat-l249"></a>

### `MealReply` ở dòng 249

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [249](../ai-service/rag_app/meal_chat.py#L249) | `class MealReply:` | `MealReply` gói câu chữ, trạng thái, dữ liệu tùy chọn và các cờ như hủy đề xuất. `service.py` chuyển gói này sang phản hồi cuối. Khai báo lớp `MealReply` để nhóm trường dữ liệu hoặc các hàm liên quan. |
| [250](../ai-service/rag_app/meal_chat.py#L250) | `answer: str` | Khai báo trường `answer` kiểu `str`. Dòng này chưa đặt giá trị mặc định. |
| [251](../ai-service/rag_app/meal_chat.py#L251) | `payload: dict \| None = None` | Khai báo `payload` kiểu `dict \| None`, đặt giá trị hoặc quy tắc mặc định từ `None`, tức chưa có giá trị. |
| [252](../ai-service/rag_app/meal_chat.py#L252) | `question: str \| None = None` | Khai báo `question` kiểu `str \| None`, đặt giá trị hoặc quy tắc mặc định từ `None`, tức chưa có giá trị. |
| [253](../ai-service/rag_app/meal_chat.py#L253) | `status: str = "answered"` | Khai báo `status` kiểu `str`, đặt giá trị hoặc quy tắc mặc định từ `'answered'`. |
| [254](../ai-service/rag_app/meal_chat.py#L254) | `cancel_pending: bool = False` | Khai báo `cancel_pending` kiểu `bool`, đặt giá trị hoặc quy tắc mặc định từ `False`. |
| [255](../ai-service/rag_app/meal_chat.py#L255) | `profile_recheck_version: int \| None = None` | Khai báo `profile_recheck_version` kiểu `int \| None`, đặt giá trị hoặc quy tắc mặc định từ `None`, tức chưa có giá trị. |

<a id="meal_chat-l258"></a>

### `number` ở dòng 258

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [258](../ai-service/rag_app/meal_chat.py#L258) | `def number(value):` | Khai báo hàm `number()`. Đầu vào gồm `value`. |
| [259](../ai-service/rag_app/meal_chat.py#L259) | `return f"{value:.8f}".rstrip("0").rstrip(".").replace(".", ",")` | Kết thúc hàm và trả kết quả tạo bản thay giá trị hoặc thành phần chỉ định, giữ bản gốc qua `f'{value:.8f}'.rstrip('0').rstrip('.').replace('.', ',')`. |

<a id="meal_chat-l262"></a>

### `portion` ở dòng 262

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [262](../ai-service/rag_app/meal_chat.py#L262) | `def portion(item):` | Khai báo hàm `portion()`. Đầu vào gồm `item` là một món hoặc một bản ghi. |
| [263](../ai-service/rag_app/meal_chat.py#L263) | `return f"{number(item.amount)} {UNITS[item.unit]}"` | Kết thúc hàm và trả chuỗi định dạng `f'{number(item.amount)} {UNITS[item.unit]}'` có chèn `number(item.amount)`, `UNITS[item.unit]`. |

<a id="meal_chat-l266"></a>

### `referenced_items` ở dòng 266

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [266](../ai-service/rag_app/meal_chat.py#L266) | `def referenced_items(plan, text):` | Tìm món được nhắc bằng tên trong các món của kế hoạch. Việc khớp tên có xét tên chính, cách viết và môi trường câu chữ xung quanh. Khai báo hàm `referenced_items()`. Đầu vào gồm `plan` là thực đơn hoặc cấu hình cho thao tác hiện tại, `text`. |
| [267](../ai-service/rag_app/meal_chat.py#L267) | `catalog = get_catalog() if plan.catalog_version == "named-demo-v1" else None` | Lưu vào `catalog` `get_catalog()` khi `plan.catalog_version` bằng `'named-demo-v1'`, ngược lại lấy `None`. |
| [268](../ai-service/rag_app/meal_chat.py#L268) | `matches = []` | Lưu vào `matches` danh sách rỗng. |
| [269](../ai-service/rag_app/meal_chat.py#L269) | `name_starts = Counter(plain_name(item).partition(' ')[0] for item in plan.items) i…` | Lưu vào `name_starts` `Counter((plain_name(item).partition(' ')[0] for item in plan.items))` khi `catalog` có giá trị được Python coi là đúng, ngược lại lấy `{}`. |
| [270–271](../ai-service/rag_app/meal_chat.py#L270) | `for item in plan.items:` | Lần lượt lấy `item` từ `plan.items` và chạy cùng khối lệnh cho mỗi lượt. |
| [272](../ai-service/rag_app/meal_chat.py#L272) | `names = {plain_name(item), *[fold(value) for value in (item.recipe_id, item.id) if…` | Lưu vào `names` tập hợp bỏ trùng `{plain_name(item), *[fold(value) for value in (item.recipe_id, item.id) if not value.isdecimal()]}`. |
| [273](../ai-service/rag_app/meal_chat.py#L273) | `if catalog:` | Chạy nhánh thụt vào bên dưới khi `catalog` có giá trị được Python coi là đúng. |
| [274](../ai-service/rag_app/meal_chat.py#L274) | `names.update(fold(alias) for alias in catalog.get(item.recipe_id).get("aliases", […` | Gộp các giá trị mới và ghi đè khóa đã có bằng `names.update((fold(alias) for alias in catalog.get(item.recipe_id).get('aliases', [])))`. |
| [275](../ai-service/rag_app/meal_chat.py#L275) | `head = plain_name(item).partition(' ')[0]` | Lưu vào `head` phần tử có khóa hoặc chỉ số `0` trong `plain_name(item).partition(' ')`. |
| [276](../ai-service/rag_app/meal_chat.py#L276) | `if name_starts[head] > 1:` | Chạy nhánh thụt vào bên dưới khi `name_starts[head]` lớn hơn `1`. |
| [277](../ai-service/rag_app/meal_chat.py#L277) | `names.add(head)` | Thêm phần tử hoặc dữ liệu vào đối tượng nhận bằng `names.add(head)`. |
| [278](../ai-service/rag_app/meal_chat.py#L278) | `for name in filter(None, names):` | Lần lượt lấy `name` từ `filter(None, names)` và chạy cùng khối lệnh cho mỗi lượt. |
| [279–281](../ai-service/rag_app/meal_chat.py#L279) | `matches.extend((match.start(), match.end(), item.id) for match in re.finditer(` | Nối nhiều phần tử vào danh sách bằng `matches.extend(((match.start(), match.end(), item.id) for match in re.finditer('(?<![\\w:-])' + re.…`. |
| [282–283](../ai-service/rag_app/meal_chat.py#L282) | `# A complete phrase wins over a shorter alias inside it. A short reference` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [284–287](../ai-service/rag_app/meal_chat.py#L284) | `kept = {item_id for start, end, item_id in matches if not any(` | Lưu vào `kept` tập hợp tạo từ giá trị `item_id` khi duyệt `(start, end, item_id)` trong `matches` và chỉ lấy phần thỏa `any((other_start <= start <= end <= other_end and other_end - other_s…` rỗng hoặc sai theo cách Python đánh giá. |
| [288](../ai-service/rag_app/meal_chat.py#L288) | `return [item for item in plan.items if item.id in kept]` | Kết thúc hàm và trả danh sách tạo từ giá trị `item` khi duyệt `item` trong `plan.items` và chỉ lấy phần thỏa `item.id` nằm trong `kept`. |

<a id="meal_chat-l291"></a>

### `pending_meal` ở dòng 291

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [291](../ai-service/rag_app/meal_chat.py#L291) | `def pending_meal(history, plan_id):` | Tìm đề xuất còn liên quan tới đúng mã thực đơn trong lịch sử. Nhánh gọi sau đó còn so phiên bản và thời hạn. Khai báo hàm `pending_meal()`. Đầu vào gồm `history` là các lượt chat trước, `plan_id`. |
| [292](../ai-service/rag_app/meal_chat.py#L292) | `for turn in reversed(history or []):` | Lần lượt lấy `turn` từ `reversed(history or [])` và chạy cùng khối lệnh cho mỗi lượt. |
| [293](../ai-service/rag_app/meal_chat.py#L293) | `response = turn.get("response", {})` | Lưu vào `response` giá trị của khóa `'response'` trong `turn`, dùng `{}` nếu thiếu khóa. |
| [294](../ai-service/rag_app/meal_chat.py#L294) | `result = response.get("meal_result") or {}` | Lưu vào `result` giá trị đầu dùng được khi xét lần lượt `response.get('meal_result')`, `{}`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [295](../ai-service/rag_app/meal_chat.py#L295) | `pending = response.get("meal_pending") or result.get("proposal") or result.get("pe…` | Lưu vào `pending` giá trị đầu dùng được khi xét lần lượt `response.get('meal_pending')`, `result.get('proposal')`, `result.get('pending')`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [296](../ai-service/rag_app/meal_chat.py#L296) | `if pending and pending.get("planId", plan_id) == plan_id:` | Chạy nhánh thụt vào bên dưới khi `pending` có giá trị được Python coi là đúng và `pending.get('planId', plan_id)` bằng `plan_id`. |
| [297](../ai-service/rag_app/meal_chat.py#L297) | `return pending` | Kết thúc hàm và trả `pending`. |
| [298](../ai-service/rag_app/meal_chat.py#L298) | `if response.get("meal_edit_cancelled"):` | Chạy nhánh thụt vào bên dưới khi `response.get('meal_edit_cancelled')` cho kết quả đúng hoặc tìm được dữ liệu. |
| [299](../ai-service/rag_app/meal_chat.py#L299) | `break` | Thoát vòng lặp đang chứa lệnh này. |
| [300](../ai-service/rag_app/meal_chat.py#L300) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |

<a id="meal_chat-l303"></a>

### `named_portion_reply` ở dòng 303

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [303](../ai-service/rag_app/meal_chat.py#L303) | `def named_portion_reply(item, change, payload):` | Soạn phản hồi về khẩu phần theo bản ghi món có tên. Tách phần đọc khẩu phần khỏi việc có ghi một thay đổi hay không. Khai báo hàm `named_portion_reply()`. Đầu vào gồm `item` là một món hoặc một bản ghi, `change`, `payload`. |
| [304](../ai-service/rag_app/meal_chat.py#L304) | `amount = change.requested_amount(item)` | Lưu vào `amount` kết quả của lời gọi `change.requested_amount(item)`. |
| [305–307](../ai-service/rag_app/meal_chat.py#L305) | `if (item.unit != "g" or amount is None or not 0 < amount <= 100000 or change.dish…` | Chạy nhánh thụt vào bên dưới khi `item.unit` khác `'g'` hoặc `amount` chính là `None` hoặc điều kiện `0 < amount <= 100000` sai hoặc `change.dish` có giá trị được Python coi là đúng hoặc `change.exclusion` có giá trị được Python coi là đúng hoặc `change.unknown` có giá trị được Python coi là đúng hoặc `change.numeric_nutrient` có giá trị được Python coi là đúng hoặc `item.nutrients.energy_kcal` chính là `None` hoặc (`change.amount_direction` có giá trị được Python coi là đúng và `change.amount_direction * (amount - decimal(item.amount))` nhỏ hơn hoặc bằng `0`). |
| [308](../ai-service/rag_app/meal_chat.py#L308) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [309–310](../ai-service/rag_app/meal_chat.py#L309) | `result = get_catalog().execute(FoodPlan(operation="lookup", items=[` | Lưu vào `result` kết quả của lời gọi `get_catalog().execute(FoodPlan(operation='lookup', items=[FoodItem(name=item.recipe_id, amount=floa…`. |
| [311](../ai-service/rag_app/meal_chat.py#L311) | `if result["unresolved"] or len(result["items"]) != 1:` | Chạy nhánh thụt vào bên dưới khi `result['unresolved']` có giá trị được Python coi là đúng hoặc `len(result['items'])` khác `1`. |
| [312](../ai-service/rag_app/meal_chat.py#L312) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [313](../ai-service/rag_app/meal_chat.py#L313) | `record = result["items"][0]` | Lưu vào `record` phần tử có khóa hoặc chỉ số `0` trong `result['items']`. |
| [314](../ai-service/rag_app/meal_chat.py#L314) | `if record["id"] != item.recipe_id or record.get("review_status") != "verified" or…` | Chạy nhánh thụt vào bên dưới khi `record['id']` khác `item.recipe_id` hoặc `record.get('review_status')` khác `'verified'` hoặc `record['calculation_available']` rỗng hoặc sai theo cách Python đánh giá. |
| [315](../ai-service/rag_app/meal_chat.py#L315) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [316](../ai-service/rag_app/meal_chat.py#L316) | `energy = next((n["amount_value"] for n in record["nutrients"] if n["key"] == "ener…` | Lưu vào `energy` kết quả của lời gọi `next((n['amount_value'] for n in record['nutrients'] if n['key'] == 'energy' and n['unit'].lower()…`. |
| [317](../ai-service/rag_app/meal_chat.py#L317) | `if energy is None:` | Chạy nhánh thụt vào bên dưới khi `energy` chính là `None`. |
| [318](../ai-service/rag_app/meal_chat.py#L318) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [319](../ai-service/rag_app/meal_chat.py#L319) | `payload["view"] = "portion"` | Lưu vào `payload['view']` `'portion'`. |
| [320](../ai-service/rag_app/meal_chat.py#L320) | `payload["nutrientKeys"] = ["energy_kcal"]` | Lưu vào `payload['nutrientKeys']` danh sách `['energy_kcal']`. |
| [321–325](../ai-service/rag_app/meal_chat.py#L321) | `return MealReply( f"Nếu dùng {number(amount)} g {item.name.lower()} thì phần đó có…` | Kết thúc hàm và trả đối tượng `MealReply(f'Nếu dùng {number(amount)} g {item.name.lower()} thì phần đó có khoảng {number(energy)}…`. |
| [324](../ai-service/rag_app/meal_chat.py#L324) | `payload, cancel_pending=True,` | ↳ Đưa tham số `cancel_pending` vào cùng lời gọi. Giá trị là `True`. |

<a id="meal_chat-l328"></a>

### `error_reply` ở dòng 328

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [328](../ai-service/rag_app/meal_chat.py#L328) | `def error_reply(error, *, mock=False, payload=None, language="vi"):` | Đổi mã lỗi gateway sang câu dễ hiểu và điền đúng trạng thái. Có các thông báo riêng cho tiếng Anh hoặc chế độ mẫu. Khai báo hàm `error_reply()`. Đầu vào gồm `error`, `mock`, `payload`, `language`. |
| [329](../ai-service/rag_app/meal_chat.py#L329) | `if language == "en":` | Chạy nhánh thụt vào bên dưới khi `language` bằng `'en'`. |
| [330–335](../ai-service/rag_app/meal_chat.py#L330) | `answers = { "NOT_FOUND": "Select a saved meal plan from your account and try again…` | Lưu vào `answers` từ điển có `'NOT_FOUND'` lấy từ `'Select a saved meal plan from your account…`, `'AUTH_REQUIRED'` lấy từ `'Sign in to view your saved meal plan.'`, `'STALE_PLAN'` lấy từ `'Reload the latest meal plan and select you…`, `'SERVICE_UNAVAILABLE'` lấy từ `'The meal plan service is unavailable. Plea…`. |
| [331](../ai-service/rag_app/meal_chat.py#L331) | `"NOT_FOUND": "Select a saved meal plan from your account and try again.",` | ↳ Trường `'NOT_FOUND'` nhận `'Select a saved meal plan from your account and try again.'`. |
| [332](../ai-service/rag_app/meal_chat.py#L332) | `"AUTH_REQUIRED": "Sign in to view your saved meal plan.",` | ↳ Trường `'AUTH_REQUIRED'` nhận `'Sign in to view your saved meal plan.'`. |
| [333](../ai-service/rag_app/meal_chat.py#L333) | `"STALE_PLAN": "Reload the latest meal plan and select your dish again.",` | ↳ Trường `'STALE_PLAN'` nhận `'Reload the latest meal plan and select your dish again.'`. |
| [334](../ai-service/rag_app/meal_chat.py#L334) | `"SERVICE_UNAVAILABLE": "The meal plan service is unavailable. Please try again lat…` | ↳ Trường `'SERVICE_UNAVAILABLE'` nhận `'The meal plan service is unavailable. Please try again later.'`. |
| [336](../ai-service/rag_app/meal_chat.py#L336) | `return MealReply(answers.get(error.code, "I couldn't verify this meal plan request…` | Kết thúc hàm và trả đối tượng `MealReply(answers.get(error.code, "I couldn't verify this meal plan request."), payload, status='ne…`. |
| [337–346](../ai-service/rag_app/meal_chat.py#L337) | `answers = { "NO_FEASIBLE_PLAN": "Mình chưa có món thay phù hợp cho phần bạn chọn.…` | Lưu vào `answers` từ điển gồm 8 mục. Các mục dài có chú giải ngay dưới. |
| [338](../ai-service/rag_app/meal_chat.py#L338) | `"NO_FEASIBLE_PLAN": "Mình chưa có món thay phù hợp cho phần bạn chọn. Thực đơn đan…` | ↳ Trường `'NO_FEASIBLE_PLAN'` nhận `'Mình chưa có món thay phù hợp cho phần bạn chọn. Thực đơn đang lưu v…` khi `mock` rỗng hoặc sai theo cách Python đánh giá, ngược lại lấy `'Bộ thực đơn mẫu chưa có phương án thay phù hợp cho món này. Mình giữ…`. |
| [339](../ai-service/rag_app/meal_chat.py#L339) | `"REQUEST_MISMATCH": "Phương án trả về chưa đáp ứng yêu cầu bạn vừa nêu, nên mình c…` | ↳ Trường `'REQUEST_MISMATCH'` nhận chuỗi bắt đầu bằng `'Phương án trả về chưa đáp ứng yêu cầu bạn vừa nêu, nên mình chưa đưa…`. |
| [340](../ai-service/rag_app/meal_chat.py#L340) | `"PROFILE_INCOMPLETE": "Mình chưa đủ thông tin để đổi món. Bạn hãy mở hồ sơ, xác nh…` | ↳ Trường `'PROFILE_INCOMPLETE'` nhận chuỗi bắt đầu bằng `'Mình chưa đủ thông tin để đổi món. Bạn hãy mở hồ sơ, xác nhận dị ứng…`. |
| [341](../ai-service/rag_app/meal_chat.py#L341) | `"NOT_FOUND": "Mình không mở được thực đơn hoặc phương án này. Bạn hãy chọn lại thự…` | ↳ Trường `'NOT_FOUND'` nhận chuỗi bắt đầu bằng `'Mình không mở được thực đơn hoặc phương án này. Bạn hãy chọn lại thự…`. |
| [342](../ai-service/rag_app/meal_chat.py#L342) | `"AUTH_REQUIRED": "Bạn cần đăng nhập để mình đọc thực đơn của đúng tài khoản nhé.",` | ↳ Trường `'AUTH_REQUIRED'` nhận `'Bạn cần đăng nhập để mình đọc thực đơn của đúng tài khoản nhé.'`. |
| [343](../ai-service/rag_app/meal_chat.py#L343) | `"DATA_INCOMPLETE": "Phương án này chưa đủ dữ liệu để kiểm tra, nên mình chưa áp dụ…` | ↳ Trường `'DATA_INCOMPLETE'` nhận chuỗi bắt đầu bằng `'Phương án này chưa đủ dữ liệu để kiểm tra, nên mình chưa áp dụng. Th…`. |
| [344](../ai-service/rag_app/meal_chat.py#L344) | `"STALE_PLAN": "Thực đơn hoặc hồ sơ đã thay đổi. Bạn hãy tải lại bản mới rồi chọn m…` | ↳ Trường `'STALE_PLAN'` nhận chuỗi bắt đầu bằng `'Thực đơn hoặc hồ sơ đã thay đổi. Bạn hãy tải lại bản mới rồi chọn mó…`. |
| [345](../ai-service/rag_app/meal_chat.py#L345) | `"SERVICE_UNAVAILABLE": "Mình chưa kết nối được dịch vụ thực đơn lúc này. Bạn thử l…` | ↳ Trường `'SERVICE_UNAVAILABLE'` nhận chuỗi bắt đầu bằng `'Mình chưa kết nối được dịch vụ thực đơn lúc này. Bạn thử lại sau nhé…`. |
| [347](../ai-service/rag_app/meal_chat.py#L347) | `return MealReply(answers.get(error.code, error.message), payload, status="needs_cl…` | Kết thúc hàm và trả đối tượng `MealReply(answers.get(error.code, error.message), payload, status='needs_clarification')`. |

<a id="meal_chat-l350"></a>

### `is_nin_glucid` ở dòng 350

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [350](../ai-service/rag_app/meal_chat.py#L350) | `def is_nin_glucid(item):` | Nhận món ghi glucid theo số liệu NIN chưa xác định cơ sở carb tổng hay carb thuần. Các phần trình bày giữ giới hạn này. Khai báo hàm `is_nin_glucid()`. Đầu vào gồm `item` là một món hoặc một bản ghi. |
| [351](../ai-service/rag_app/meal_chat.py#L351) | `definition = item.carbohydrate_definition or ""` | Lưu vào `definition` giá trị đầu dùng được khi xét lần lượt `item.carbohydrate_definition`, `''`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [352–354](../ai-service/rag_app/meal_chat.py#L352) | `return definition.startswith("UNSPECIFIED_SOURCE_GLUCID") or (` | Kết thúc hàm và trả giá trị đầu dùng được khi xét lần lượt `definition.startswith('UNSPECIFIED_SOURCE_GLUCID')`, `not definition and any((source.startswith('Food Catalog: NIN_') for source…`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |

<a id="meal_chat-l357"></a>

### `inline_label` ở dòng 357

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [357](../ai-service/rag_app/meal_chat.py#L357) | `def inline_label(label):` | Khai báo hàm `inline_label()`. Đầu vào gồm `label`. |
| [358](../ai-service/rag_app/meal_chat.py#L358) | `return label[0].lower() + label[1:]` | Kết thúc hàm và trả `label[0].lower()` cộng hoặc nối với `label[1:]`. |

<a id="meal_chat-l361"></a>

### `meal_nutrient` ở dòng 361

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [361](../ai-service/rag_app/meal_chat.py#L361) | `def meal_nutrient(key, items):` | Lấy và tổng hợp một chất từ các món được chọn, kèm kiểu hiển thị thích hợp với dữ liệu có sẵn. Khai báo hàm `meal_nutrient()`. Đầu vào gồm `key`, `items` là các món hoặc các bản ghi đang xét. |
| [362](../ai-service/rag_app/meal_chat.py#L362) | `label, unit, pattern = NUTRIENTS[key]` | Lưu vào `(label, unit, pattern)` phần tử có khóa hoặc chỉ số `key` trong `NUTRIENTS`. |
| [363](../ai-service/rag_app/meal_chat.py#L363) | `if key == "carbohydrate_g" and any(is_nin_glucid(item) for item in items):` | Chạy nhánh thụt vào bên dưới khi `key` bằng `'carbohydrate_g'` và `any((is_nin_glucid(item) for item in items))` cho kết quả đúng hoặc tìm được dữ liệu. |
| [364](../ai-service/rag_app/meal_chat.py#L364) | `label = "Glucid theo nguồn NIN" if all(is_nin_glucid(item) for item in items) else…` | Lưu vào `label` `'Glucid theo nguồn NIN'` khi `all((is_nin_glucid(item) for item in items))` cho kết quả đúng hoặc tìm được dữ liệu, ngược lại lấy `'Carbohydrate (có Glucid theo nguồn NIN)'`. |
| [365](../ai-service/rag_app/meal_chat.py#L365) | `return label, unit, pattern` | Kết thúc hàm và trả bộ giá trị `(label, unit, pattern)`. |

<a id="meal_chat-l368"></a>

### `english_nutrient` ở dòng 368

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [368](../ai-service/rag_app/meal_chat.py#L368) | `def english_nutrient(key, items):` | Khai báo hàm `english_nutrient()`. Đầu vào gồm `key`, `items` là các món hoặc các bản ghi đang xét. |
| [369](../ai-service/rag_app/meal_chat.py#L369) | `if key == "carbohydrate_g" and any(is_nin_glucid(item) for item in items):` | Chạy nhánh thụt vào bên dưới khi `key` bằng `'carbohydrate_g'` và `any((is_nin_glucid(item) for item in items))` cho kết quả đúng hoặc tìm được dữ liệu. |
| [370](../ai-service/rag_app/meal_chat.py#L370) | `return "carbohydrate (includes glucid as reported by NIN)"` | Kết thúc hàm và trả `'carbohydrate (includes glucid as reported by NIN)'`. |
| [371](../ai-service/rag_app/meal_chat.py#L371) | `return ENGLISH_NUTRIENTS[key]` | Kết thúc hàm và trả phần tử có khóa hoặc chỉ số `key` trong `ENGLISH_NUTRIENTS`. |

<a id="meal_chat-l374"></a>

### `english_portion` ở dòng 374

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [374](../ai-service/rag_app/meal_chat.py#L374) | `def english_portion(item):` | Khai báo hàm `english_portion()`. Đầu vào gồm `item` là một món hoặc một bản ghi. |
| [375](../ai-service/rag_app/meal_chat.py#L375) | `unit = item.unit if item.unit != "serving" or item.amount == 1 else "servings"` | Lưu vào `unit` `item.unit` khi `item.unit` khác `'serving'` hoặc `item.amount` bằng `1`, ngược lại lấy `'servings'`. |
| [376](../ai-service/rag_app/meal_chat.py#L376) | `return f"{item.amount:g} {unit}"` | Kết thúc hàm và trả chuỗi định dạng `f'{item.amount:g} {unit}'` có chèn `item.amount`, `unit`. |

<a id="meal_chat-l379"></a>

### `mixed_scope_nutrition` ở dòng 379

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [379](../ai-service/rag_app/meal_chat.py#L379) | `def mixed_scope_nutrition(message, plan):` | Bóc các phần trong câu hỏi có nhiều phạm vi, chẳng hạn hỏi chất của một bữa và chất của cả ngày trong cùng câu. Khai báo hàm `mixed_scope_nutrition()`. Đầu vào gồm `message`, `plan` là thực đơn hoặc cấu hình cho thao tác hiện tại. |
| [380](../ai-service/rag_app/meal_chat.py#L380) | `parts = re.split(r"[,;]\|\bvà\s+(?=(?:bữa\|cả ngày\|toàn ngày)\b)", message, flags=re…` | Lưu vào `parts` các phần văn bản được tách theo mẫu qua `re.split('[,;]\|\\bvà\\s+(?=(?:bữa\|cả ngày\|toàn ngày)\\b)', message, flags=re.I)`. |
| [381](../ai-service/rag_app/meal_chat.py#L381) | `if len(parts) < 2:` | Chạy nhánh thụt vào bên dưới khi `len(parts)` nhỏ hơn `2`. |
| [382](../ai-service/rag_app/meal_chat.py#L382) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [383](../ai-service/rag_app/meal_chat.py#L383) | `scopes = []` | Lưu vào `scopes` danh sách rỗng. |
| [384](../ai-service/rag_app/meal_chat.py#L384) | `for part in parts:` | Lần lượt lấy `part` từ `parts` và chạy cùng khối lệnh cho mỗi lượt. |
| [385](../ai-service/rag_app/meal_chat.py#L385) | `text = fold(part)` | Lưu vào `text` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(part)`. |
| [386](../ai-service/rag_app/meal_chat.py#L386) | `fields, meals = nutrient_fields(text), mentioned_meals(part)` | Lưu vào `(fields, meals)` bộ giá trị `(nutrient_fields(text), mentioned_meals(part))`. |
| [387](../ai-service/rag_app/meal_chat.py#L387) | `if not fields or not (re.search(ALL_DAY, text) or meals):` | Chạy nhánh thụt vào bên dưới khi `fields` rỗng hoặc sai theo cách Python đánh giá hoặc `re.search(ALL_DAY, text) or meals` rỗng hoặc sai theo cách Python đánh giá. |
| [388](../ai-service/rag_app/meal_chat.py#L388) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [389](../ai-service/rag_app/meal_chat.py#L389) | `scopes.append(([] if re.search(ALL_DAY, text) else meals, fields))` | Thêm một phần tử vào cuối danh sách bằng `scopes.append(([] if re.search(ALL_DAY, text) else meals, fields))`. |
| [390](../ai-service/rag_app/meal_chat.py#L390) | `if len({tuple(meals) for meals, _ in scopes}) < 2:` | Chạy nhánh thụt vào bên dưới khi `len({tuple(meals) for meals, _ in scopes})` nhỏ hơn `2`. |
| [391](../ai-service/rag_app/meal_chat.py#L391) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [392](../ai-service/rag_app/meal_chat.py#L392) | `lines, keys, ids = [], [], []` | Lưu vào `(lines, keys, ids)` bộ giá trị `([], [], [])`. |
| [393](../ai-service/rag_app/meal_chat.py#L393) | `for meals, fields in scopes:` | Lần lượt lấy `(meals, fields)` từ `scopes` và chạy cùng khối lệnh cho mỗi lượt. |
| [394](../ai-service/rag_app/meal_chat.py#L394) | `items = [item for item in plan.items if item.meal_type in meals]` | Lưu vào `items` danh sách tạo từ giá trị `item` khi duyệt `item` trong `plan.items` và chỉ lấy phần thỏa `item.meal_type` nằm trong `meals`. |
| [395](../ai-service/rag_app/meal_chat.py#L395) | `ids.extend(item.id for item in items)` | Nối nhiều phần tử vào danh sách bằng `ids.extend((item.id for item in items))`. |
| [396](../ai-service/rag_app/meal_chat.py#L396) | `keys.extend(fields)` | Nối nhiều phần tử vào danh sách bằng `keys.extend(fields)`. |
| [397](../ai-service/rag_app/meal_chat.py#L397) | `if meals and not items:` | Chạy nhánh thụt vào bên dưới khi `meals` có giá trị được Python coi là đúng và `items` rỗng hoặc sai theo cách Python đánh giá. |
| [398](../ai-service/rag_app/meal_chat.py#L398) | `lines.append("Thực đơn chưa có " + " và ".join(LABELS[meal].lower() for meal in me…` | Thêm một phần tử vào cuối danh sách bằng `lines.append('Thực đơn chưa có ' + ' và '.join((LABELS[meal].lower() for meal in meals)) + '.')`. |
| [399](../ai-service/rag_app/meal_chat.py#L399) | `continue` | Bỏ phần còn lại của lượt lặp hiện tại và sang phần tử tiếp theo. |
| [400](../ai-service/rag_app/meal_chat.py#L400) | `totals = sum_nutrients(items) if meals else plan.totals` | Lưu vào `totals` `sum_nutrients(items)` khi `meals` có giá trị được Python coi là đúng, ngược lại lấy `plan.totals`. |
| [401](../ai-service/rag_app/meal_chat.py#L401) | `subject = " và ".join(LABELS[meal] for meal in meals) if meals else "Cả ngày"` | Lưu vào `subject` `' và '.join((LABELS[meal] for meal in meals))` khi `meals` có giá trị được Python coi là đúng, ngược lại lấy `'Cả ngày'`. |
| [402](../ai-service/rag_app/meal_chat.py#L402) | `values, unknown = [], []` | Lưu vào `(values, unknown)` bộ giá trị `([], [])`. |
| [403](../ai-service/rag_app/meal_chat.py#L403) | `for key in fields:` | Lần lượt lấy `key` từ `fields` và chạy cùng khối lệnh cho mỗi lượt. |
| [404](../ai-service/rag_app/meal_chat.py#L404) | `label, unit, _ = meal_nutrient(key, items if meals else plan.items)` | Lưu vào `(label, unit, _)` kết quả của lời gọi `meal_nutrient(key, items if meals else plan.items)`. |
| [405](../ai-service/rag_app/meal_chat.py#L405) | `value = getattr(totals, key)` | Lưu vào `value` kết quả đọc thuộc tính theo tên và có thể trả giá trị mặc định qua `getattr(totals, key)`. |
| [406](../ai-service/rag_app/meal_chat.py#L406) | `if value is None:` | Chạy nhánh thụt vào bên dưới khi `value` chính là `None`. |
| [407](../ai-service/rag_app/meal_chat.py#L407) | `unknown.append(inline_label(label))` | Thêm một phần tử vào cuối danh sách bằng `unknown.append(inline_label(label))`. |
| [408](../ai-service/rag_app/meal_chat.py#L408) | `else:` | Chạy nhánh này khi điều kiện hoặc các nhánh ở trên không chọn khối khác. |
| [409](../ai-service/rag_app/meal_chat.py#L409) | `values.append(f"{number(value)} {unit}" + (f" {inline_label(label)}" if key != "en…` | Thêm một phần tử vào cuối danh sách bằng `values.append(f'{number(value)} {unit}' + (f' {inline_label(label)}' if key != 'energy_kcal' else '…`. |
| [410](../ai-service/rag_app/meal_chat.py#L410) | `clauses = (["có " + " và ".join(values)] if values else []) + (["chưa có số liệu "…` | Lưu vào `clauses` `['có ' + ' và '.join(values)] if values else []` cộng hoặc nối với `['chưa có số liệu ' + ' và '.join(unknown)] if unknown else []`. |
| [411](../ai-service/rag_app/meal_chat.py#L411) | `lines.append(subject + " " + ", ".join(clauses) + ".")` | Thêm một phần tử vào cuối danh sách bằng `lines.append(subject + ' ' + ', '.join(clauses) + '.')`. |
| [412](../ai-service/rag_app/meal_chat.py#L412) | `return " ".join(lines), list(dict.fromkeys(keys)), list(dict.fromkeys(ids))` | Kết thúc hàm và trả bộ giá trị `(' '.join(lines), list(dict.fromkeys(keys)), list(dict.fromkeys(ids)))`. |

<a id="meal_chat-l415"></a>

### `handle_meal_chat` ở dòng 415

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [415](../ai-service/rag_app/meal_chat.py#L415) | `def handle_meal_chat(gateway, owner, message, context=None, action=None, authoriza…` | Điểm xử lý chính. Nhận chủ phiên, tin nhắn và ngữ cảnh, rồi trả `MealReply` khi nhận ra yêu cầu thực đơn, hoặc `None` để `ChatService` thử đường khác. Khai báo hàm `handle_meal_chat()`. Đầu vào gồm `gateway`, `owner` là chủ tài khoản đã xác minh, `message`, `context`, `action`, `authorization` là thông tin xác thực chuyển tiếp, `history` là các lượt chat trước, `blocked_profile_version`, `local_day` là ngày hiện tại do phía gọi cung cấp, `apply_confirmed`, `language`, `inline_generation`. |
| [416](../ai-service/rag_app/meal_chat.py#L416) | `english = language == "en"` | Lưu vào `english` kết quả kiểm `language` bằng `'en'`. |
| [417](../ai-service/rag_app/meal_chat.py#L417) | `labels = ENGLISH_MEALS if english else LABELS` | Lưu vào `labels` `ENGLISH_MEALS` khi `english` có giá trị được Python coi là đúng, ngược lại lấy `LABELS`. |
| [418](../ai-service/rag_app/meal_chat.py#L418) | `if not action and re.search(r'\b(?:xu ly nhung viec\|ban co the lam gi\|chuc nang\|kh…` | Chạy nhánh thụt vào bên dưới khi `action` rỗng hoặc sai theo cách Python đánh giá và `fold(message)` có đoạn khớp mẫu `'\\b(?:xu ly nhung viec\|ban co the lam gi\|chuc nang\|kha nang)\\b'`. |
| [419](../ai-service/rag_app/meal_chat.py#L419) | `common = 'Mình có thể giải thích dinh dưỡng phổ thông, giúp chọn món theo nguyên t…` | Lưu vào `common` chuỗi bắt đầu bằng `'Mình có thể giải thích dinh dưỡng phổ thông, giúp chọn món theo nguy…`. |
| [420](../ai-service/rag_app/meal_chat.py#L420) | `return MealReply(common + meal_capabilities(gateway.mode, named_demo=getattr(gatew…` | Kết thúc hàm và trả đối tượng `MealReply(common + meal_capabilities(gateway.mode, named_demo=getattr(gateway, 'named_demo', False)…`. |
| [421](../ai-service/rag_app/meal_chat.py#L421) | `last = history[-1].get("response", {}) if history else {}` | Lưu vào `last` `history[-1].get('response', {})` khi `history` có giá trị được Python coi là đúng, ngược lại lấy `{}`. |
| [422](../ai-service/rag_app/meal_chat.py#L422) | `last_result = last.get("meal_result") or {}` | Lưu vào `last_result` giá trị đầu dùng được khi xét lần lượt `last.get('meal_result')`, `{}`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [423](../ai-service/rag_app/meal_chat.py#L423) | `previous_view = last.get("meal_view") or last_result.get("view")` | Lưu vào `previous_view` giá trị đầu dùng được khi xét lần lượt `last.get('meal_view')`, `last_result.get('view')`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [424](../ai-service/rag_app/meal_chat.py#L424) | `followup = bool(previous_view and is_contextual_followup(message, history))` | Lưu vào `followup` kết quả đổi giá trị thành đúng hoặc sai qua `bool(previous_view and is_contextual_followup(message, history))`. |
| [425](../ai-service/rag_app/meal_chat.py#L425) | `task = meal_action(message, context, action, followup=followup)` | Tạo `task` từ câu hiện tại và ngữ cảnh. Khi là câu nối tiếp về bữa hoặc số suất, các nhánh bên dưới có thể xác định lại hành động. |
| [426–427](../ai-service/rag_app/meal_chat.py#L426) | `previous_draft = (last.get("generation") or last_result.get("generation")` | Lưu vào `previous_draft` giá trị đầu dùng được khi xét lần lượt `last.get('generation')`, `last_result.get('generation')`, `last.get('pendingGeneration')`, `last_result.get('pendingGeneration')`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [428](../ai-service/rag_app/meal_chat.py#L428) | `previous_editor = last.get("meal_editor") or last_result.get("editor")` | Lưu vào `previous_editor` giá trị đầu dùng được khi xét lần lượt `last.get('meal_editor')`, `last_result.get('editor')`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [429](../ai-service/rag_app/meal_chat.py#L429) | `text = fold(message)` | Lưu vào `text` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(message)`. |
| [430–433](../ai-service/rag_app/meal_chat.py#L430) | `quantity_reply = (previous_view in {"swap", "applied"} and not action and` | Lưu vào `quantity_reply` kết quả của `previous_view in {'swap', 'applied'}`, `not action`, `bool(re.fullmatch('(?:con \|xuong \|len )?\\d+(?:[.,]\\d+)?\\s*(?:suat\|phan\|…`, `bool(previous_editor or last.get('meal_choice_instruction') or last_result…` theo thứ tự, dừng khi gặp vế rỗng hoặc sai. |
| [434](../ai-service/rag_app/meal_chat.py#L434) | `if quantity_reply:` | Chạy nhánh thụt vào bên dưới khi `quantity_reply` có giá trị được Python coi là đúng. |
| [435](../ai-service/rag_app/meal_chat.py#L435) | `task = "swap"` | Lưu vào `task` `'swap'`. |
| [436–438](../ai-service/rag_app/meal_chat.py#L436) | `if previous_view == "nutrition" and not action and re.fullmatch(` | Chạy nhánh thụt vào bên dưới khi `previous_view` bằng `'nutrition'` và `action` rỗng hoặc sai theo cách Python đánh giá và `text` khớp toàn bộ mẫu `'(?:con \|vay )?(?:(?:bua\|buoi) )?(?:sang\|trua\|toi\|phu)(?: (?:thi sao\|thi the nao\|nua))?[?!. ]*'`. |
| [439](../ai-service/rag_app/meal_chat.py#L439) | `task = "nutrition"` | Lưu vào `task` `'nutrition'`. |
| [440–443](../ai-service/rag_app/meal_chat.py#L440) | `refinement_words = {"cho", "minh", "toi", "vay", "lay", "chot", "doi", "thanh", "b…` | Lưu vào `refinement_words` tập hợp bỏ trùng `{'cho', 'minh', 'toi', 'vay', 'lay', 'chot', 'doi', 'thanh', 'bat', 'dau', 'tu', 'ngay', 'mai', 'hom', '…`. |
| [444](../ai-service/rag_app/meal_chat.py#L444) | `words = re.findall(r"[a-z]+", text)` | Lưu vào `words` danh sách các phần khớp mẫu qua `re.findall('[a-z]+', text)`. |

<a id="meal_chat-l445"></a>

#### Nhận ngày, số ngày và ý định tạo thực đơn · dòng 445

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [445–446](../ai-service/rag_app/meal_chat.py#L445) | `refinement = (previous_view == "generate" and not action and all(word in refinemen…` | Nếu lượt trước đang thiết lập tạo và câu mới chỉ sửa ngày, mục tiêu hoặc chế độ, nhận nó là `refinement` để tiếp tục dùng thông tin hợp lệ đã có. |
| [447](../ai-service/rag_app/meal_chat.py#L447) | `if gateway.mode == "http" and (task == "generate" or refinement):` | Chỉ chuẩn bị đường tạo kết nối thực đơn khi adapter là HTTP và câu là lệnh tạo hoặc sửa thiết lập lúc tạo. |
| [448–450](../ai-service/rag_app/meal_chat.py#L448) | `auto_create = inline_generation and (bool(DIRECT_CREATION.match(text)) or (` | `autoCreate` cần cờ từ phía gọi và câu lệnh tạo trực tiếp. Một lượt làm rõ có thể kế thừa ý định tạo rõ ràng ở lượt trước. |
| [451](../ai-service/rag_app/meal_chat.py#L451) | `if blocked_profile_version is not None:` | Chạy nhánh thụt vào bên dưới khi `blocked_profile_version` khác giá trị `None`. |
| [452](../ai-service/rag_app/meal_chat.py#L452) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [453](../ai-service/rag_app/meal_chat.py#L453) | `current = gateway.snapshot(owner, authorization).profile` | Gán `current` bằng `gateway.snapshot(owner, authorization).profile` để giữ hồ sơ người dùng. |
| [454](../ai-service/rag_app/meal_chat.py#L454) | `except MealServiceError as error:` | Đón lỗi `MealServiceError` và gán lỗi vào `error`, rồi chạy phần xử lý bên dưới. |
| [455](../ai-service/rag_app/meal_chat.py#L455) | `return error_reply(error, language=language)` | Kết thúc hàm và trả kết quả của lời gọi `error_reply(error, language=language)`. |
| [456](../ai-service/rag_app/meal_chat.py#L456) | `if current.profile_version <= blocked_profile_version:` | Chạy nhánh thụt vào bên dưới khi `current.profile_version` nhỏ hơn hoặc bằng `blocked_profile_version`. |
| [457](../ai-service/rag_app/meal_chat.py#L457) | `return MealReply("Bạn vừa báo dị ứng mới. Hãy cập nhật Hồ sơ trước khi tạo thực đơ…` | Kết thúc hàm và trả đối tượng `MealReply('Bạn vừa báo dị ứng mới. Hãy cập nhật Hồ sơ trước khi tạo thực đơn.', status='needs_clari…`. |
| [458](../ai-service/rag_app/meal_chat.py#L458) | `draft, problem = generation_settings(message, local_day or date.today(), previous_…` | Trích ngày, số ngày, kcal và chế độ qua `generation_settings()`. Khi thiếu hoặc không hợp lệ, `problem` báo nội dung cần hỏi lại. |
| [459](../ai-service/rag_app/meal_chat.py#L459) | `if problem:` | Chạy nhánh thụt vào bên dưới khi `problem` có giá trị được Python coi là đúng. |
| [460](../ai-service/rag_app/meal_chat.py#L460) | `result = {"view": "generate"}` | Lưu vào `result` từ điển có `'view'` lấy từ `'generate'`. |
| [461](../ai-service/rag_app/meal_chat.py#L461) | `if draft:` | Chạy nhánh thụt vào bên dưới khi `draft` có giá trị được Python coi là đúng. |
| [462](../ai-service/rag_app/meal_chat.py#L462) | `result["pendingGeneration"] = draft` | Gán `result['pendingGeneration']` bằng `draft` để giữ bản nháp hoặc bộ thiết lập dự kiến. |
| [463](../ai-service/rag_app/meal_chat.py#L463) | `if auto_create:` | Chạy nhánh thụt vào bên dưới khi `auto_create` có giá trị được Python coi là đúng. |
| [464](../ai-service/rag_app/meal_chat.py#L464) | `result["autoCreate"] = True` | Lưu vào `result['autoCreate']` `True`. |
| [465](../ai-service/rag_app/meal_chat.py#L465) | `return MealReply(problem, result, status="needs_clarification", cancel_pending=Tru…` | Kết thúc hàm và trả đối tượng `MealReply(problem, result, status='needs_clarification', cancel_pending=True)`. |
| [466](../ai-service/rag_app/meal_chat.py#L466) | `if re.search(r"\b(?:tao lai\|lap lai)\b", text) and context and context.plan_id and…` | Chạy nhánh thụt vào bên dưới khi `text` có đoạn khớp mẫu `'\\b(?:tao lai\|lap lai)\\b'` và `context` có giá trị được Python coi là đúng và `context.plan_id` có giá trị được Python coi là đúng và `plan_date(text, local_day or date.today())` rỗng hoặc sai theo cách Python đánh giá. |
| [467](../ai-service/rag_app/meal_chat.py#L467) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [468](../ai-service/rag_app/meal_chat.py#L468) | `draft["date"] = gateway.snapshot(owner, authorization, context.plan_id).plan.date.…` | Lưu vào `draft['date']` kết quả đổi ngày hoặc giờ sang chuỗi dạng ISO qua `gateway.snapshot(owner, authorization, context.plan_id).plan.date.isoformat()`. |
| [469](../ai-service/rag_app/meal_chat.py#L469) | `except MealServiceError as error:` | Đón lỗi `MealServiceError` và gán lỗi vào `error`, rồi chạy phần xử lý bên dưới. |
| [470](../ai-service/rag_app/meal_chat.py#L470) | `return error_reply(error)` | Kết thúc hàm và trả kết quả của lời gọi `error_reply(error)`. |
| [471](../ai-service/rag_app/meal_chat.py#L471) | `if auto_create:` | Nhánh tạo trực tiếp trả thông báo đã nhận và cấu trúc `generation`. Dòng này không gọi trình tối ưu Java. Phía gọi thấy cờ sẽ gửi một API khác để tạo và lưu. |
| [472–475](../ai-service/rag_app/meal_chat.py#L472) | `return MealReply( "Meal plan requested." if english else "Đã nhận yêu cầu tạo thực…` | Kết thúc hàm và trả đối tượng `MealReply('Meal plan requested.' if english else 'Đã nhận yêu cầu tạo thực đơn.', {'view': 'generat…`. |
| [476](../ai-service/rag_app/meal_chat.py#L476) | `if inline_generation:` | Nếu phía gọi hỗ trợ tạo trong chat nhưng ý định chưa đủ rõ, phản hồi đưa ví dụ cách nhắn lệnh tạo, giữ bộ thiết lập đã hiểu. |
| [477](../ai-service/rag_app/meal_chat.py#L477) | `start = date.fromisoformat(draft["date"]).strftime("%d/%m/%Y")` | Lưu vào `start` kết quả định dạng ngày thành chuỗi qua `date.fromisoformat(draft['date']).strftime('%d/%m/%Y')`. |
| [478](../ai-service/rag_app/meal_chat.py#L478) | `if english:` | Chạy nhánh thụt vào bên dưới khi `english` có giá trị được Python coi là đúng. |
| [479](../ai-service/rag_app/meal_chat.py#L479) | `days = "one day" if draft["days"] == 1 else "seven days"` | Lưu vào `days` `'one day'` khi `draft['days']` bằng `1`, ngược lại lấy `'seven days'`. |
| [480](../ai-service/rag_app/meal_chat.py#L480) | `target = f", {draft['target']} kcal a day" if draft.get("target") else ""` | Lưu vào `target` `f", {draft['target']} kcal a day"` khi `draft.get('target')` cho kết quả đúng hoặc tìm được dữ liệu, ngược lại lấy `''`. |
| [481](../ai-service/rag_app/meal_chat.py#L481) | `answer = f'To save a plan, say “Create a meal plan for {days} starting {start}{tar…` | Lưu vào `answer` chuỗi định dạng `f'To save a plan, say “Create a meal plan for {days} starting {start}{target}.”'` có chèn `days`, `start`, `target`. |
| [482](../ai-service/rag_app/meal_chat.py#L482) | `else:` | Chạy nhánh này khi điều kiện hoặc các nhánh ở trên không chọn khối khác. |
| [483](../ai-service/rag_app/meal_chat.py#L483) | `target = f", {draft['target']} kcal" if draft.get("target") else ""` | Lưu vào `target` `f", {draft['target']} kcal"` khi `draft.get('target')` cho kết quả đúng hoặc tìm được dữ liệu, ngược lại lấy `''`. |
| [484](../ai-service/rag_app/meal_chat.py#L484) | `mode = "phổ thông" if draft["planningMode"] == "GENERAL_REFERENCE" else "tham khảo…` | Lưu vào `mode` `'phổ thông'` khi `draft['planningMode']` bằng `'GENERAL_REFERENCE'`, ngược lại lấy `'tham khảo típ 2'`. |
| [485](../ai-service/rag_app/meal_chat.py#L485) | `answer = f'Để tạo và lưu thực đơn, bạn có thể nhắn “Tạo thực đơn {draft["days"]} n…` | Lưu vào `answer` chuỗi định dạng `f"Để tạo và lưu thực đơn, bạn có thể nhắn “Tạo thực đơn {draft['days']} ngày từ {start}{target}…` có chèn `draft['days']`, `start`, `target`, `mode`. |
| [486](../ai-service/rag_app/meal_chat.py#L486) | `return MealReply(answer, {"view": "generate", "generation": draft}, cancel_pending…` | Kết thúc hàm và trả đối tượng `MealReply(answer, {'view': 'generate', 'generation': draft}, cancel_pending=True)`. |
| [487](../ai-service/rag_app/meal_chat.py#L487) | `if english:` | Chạy nhánh thụt vào bên dưới khi `english` có giá trị được Python coi là đúng. |
| [488–491](../ai-service/rag_app/meal_chat.py#L488) | `return MealReply( f"Open the setup below to choose a start date and review your {d…` | Kết thúc hàm và trả đối tượng `MealReply(f"Open the setup below to choose a start date and review your {draft['days']}-day meal pl…`. |
| [492](../ai-service/rag_app/meal_chat.py#L492) | `start = date.fromisoformat(draft["date"]).strftime("%d/%m/%Y")` | Lưu vào `start` kết quả định dạng ngày thành chuỗi qua `date.fromisoformat(draft['date']).strftime('%d/%m/%Y')`. |
| [493](../ai-service/rag_app/meal_chat.py#L493) | `target = f", mục tiêu {draft['target']} kcal/ngày" if draft.get("target") else ""` | Lưu vào `target` `f", mục tiêu {draft['target']} kcal/ngày"` khi `draft.get('target')` cho kết quả đúng hoặc tìm được dữ liệu, ngược lại lấy `''`. |
| [494](../ai-service/rag_app/meal_chat.py#L494) | `mode = "phổ thông" if draft["planningMode"] == "GENERAL_REFERENCE" else "tham khảo…` | Lưu vào `mode` `'phổ thông'` khi `draft['planningMode']` bằng `'GENERAL_REFERENCE'`, ngược lại lấy `'tham khảo típ 2'`. |
| [495–497](../ai-service/rag_app/meal_chat.py#L495) | `return MealReply(f"Mình đã chuẩn bị yêu cầu cho {draft['days']} ngày từ {start}{ta…` | Kết thúc hàm và trả đối tượng `MealReply(f"Mình đã chuẩn bị yêu cầu cho {draft['days']} ngày từ {start}{target}, chế độ {mode}. Bạ…`. |

<a id="meal_chat-l498"></a>

#### Khôi phục lựa chọn của lượt trước · dòng 498

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [498](../ai-service/rag_app/meal_chat.py#L498) | `previous_choices = last.get("meal_choices") or last_result.get("choices") or []` | Lấy danh sách lựa chọn từ lượt trước. Nếu editor trước đó đã chỉ ra các mã món, có thể dựng lại lựa chọn gắn từng mã. |
| [499](../ai-service/rag_app/meal_chat.py#L499) | `if previous_editor and not previous_choices and context and previous_editor["planI…` | Chạy nhánh thụt vào bên dưới khi `previous_editor` có giá trị được Python coi là đúng và `previous_choices` rỗng hoặc sai theo cách Python đánh giá và `context` có giá trị được Python coi là đúng và `previous_editor['planId']` bằng `context.plan_id`. |
| [500](../ai-service/rag_app/meal_chat.py#L500) | `previous_choices = [{"itemId": item_id, "action": "swap"} for item_id in previous_…` | Lưu vào `previous_choices` danh sách tạo từ giá trị `{'itemId': item_id, 'action': 'swap'}` khi duyệt `item_id` trong `previous_editor['itemIds']`. |
| [501–503](../ai-service/rag_app/meal_chat.py#L501) | `explicit_choice = bool(context and action and any(` | Lưu vào `explicit_choice` kết quả đổi giá trị thành đúng hoặc sai qua `bool(context and action and any((choice['itemId'] == context.item_id and choice['action'] == action…`. |
| [504–505](../ai-service/rag_app/meal_chat.py#L504) | `affirm_single = bool(len(previous_choices) == 1 and not action and re.fullmatch(` | Lưu vào `affirm_single` kết quả đổi giá trị thành đúng hoặc sai qua `bool(len(previous_choices) == 1 and (not action) and re.fullmatch('(?:dung(?: roi\| vay)?\|dong y\|ok\|…`. |
| [506–509](../ai-service/rag_app/meal_chat.py#L506) | `continuation = explicit_choice or affirm_single or bool(previous_choices and not a…` | Kiểm xem câu mới có chọn món trong danh sách vừa được đưa ra hay không. Lựa chọn có thể đến từ nút bấm hoặc từ tin nhắn khớp cách chọn. |
| [510](../ai-service/rag_app/meal_chat.py#L510) | `if continuation:` | Chạy nhánh thụt vào bên dưới khi `continuation` có giá trị được Python coi là đúng. |
| [511](../ai-service/rag_app/meal_chat.py#L511) | `task = previous_choices[0]["action"]` | Lưu vào `task` phần tử có khóa hoặc chỉ số `'action'` trong `previous_choices[0]`. |
| [512](../ai-service/rag_app/meal_chat.py#L512) | `if task is None:` | Chạy nhánh thụt vào bên dưới khi `task` chính là `None`. |
| [513](../ai-service/rag_app/meal_chat.py#L513) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [514–515](../ai-service/rag_app/meal_chat.py#L514) | `# The web client can keep a plan selected while the user discusses a` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [516–518](../ai-service/rag_app/meal_chat.py#L516) | `if (not action and task in {"show", "nutrition", "ingredients", "portion", "source…` | Tránh dùng kế hoạch đang được chọn sẵn trên màn hình để gán một câu nối tiếp về món chung thành yêu cầu đọc thực đơn. |
| [519](../ai-service/rag_app/meal_chat.py#L519) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [520](../ai-service/rag_app/meal_chat.py#L520) | `if task in {"generate", "structure"}:` | Chạy nhánh thụt vào bên dưới khi `task` nằm trong `{'generate', 'structure'}`. |
| [521](../ai-service/rag_app/meal_chat.py#L521) | `if gateway.mode == 'http':` | Chạy nhánh thụt vào bên dưới khi `gateway.mode` bằng `'http'`. |
| [522](../ai-service/rag_app/meal_chat.py#L522) | `return MealReply('Thực đơn dùng mẫu bữa sáng, trưa, tối và bữa phụ. Mình có thể đổ…` | Kết thúc hàm và trả đối tượng `MealReply('Thực đơn dùng mẫu bữa sáng, trưa, tối và bữa phụ. Mình có thể đổi món hoặc khẩu phần tro…`. |
| [523–525](../ai-service/rag_app/meal_chat.py#L523) | `answer = ("Phần tạo thực đơn mới hoặc thêm/bớt bữa chưa được kết nối, nên mình chư…` | Lưu vào `answer` `'Phần tạo thực đơn mới hoặc thêm/bớt bữa chưa được kết nối, nên mình…` khi `gateway.mode` bằng `'disabled'`, ngược lại lấy `'Hiện mình giúp xem và đề xuất đổi món trong thực đơn đã có. Phần tạo…`. |
| [526](../ai-service/rag_app/meal_chat.py#L526) | `return MealReply(answer, status="integration_required")` | Kết thúc hàm và trả đối tượng `MealReply(answer, status='integration_required')`. |
| [527](../ai-service/rag_app/meal_chat.py#L527) | `if gateway.mode == "disabled":` | Chạy nhánh thụt vào bên dưới khi `gateway.mode` bằng `'disabled'`. |
| [528](../ai-service/rag_app/meal_chat.py#L528) | `if english:` | Chạy nhánh thụt vào bên dưới khi `english` có giá trị được Python coi là đúng. |
| [529](../ai-service/rag_app/meal_chat.py#L529) | `return MealReply("The meal plan service is unavailable. Please try again later.",…` | Kết thúc hàm và trả đối tượng `MealReply('The meal plan service is unavailable. Please try again later.', status='integration_requ…`. |
| [530](../ai-service/rag_app/meal_chat.py#L530) | `return MealReply("Mình chưa đọc được thực đơn cá nhân vì phần này chưa được kết nố…` | Kết thúc hàm và trả đối tượng `MealReply('Mình chưa đọc được thực đơn cá nhân vì phần này chưa được kết nối. Bạn vẫn có thể hỏi ki…`. |
| [531](../ai-service/rag_app/meal_chat.py#L531) | `if task == "protect_exclusions":` | Chạy nhánh thụt vào bên dưới khi `task` bằng `'protect_exclusions'`. |
| [532](../ai-service/rag_app/meal_chat.py#L532) | `return MealReply("Mình cần giữ các điều kiện dị ứng khi đổi món để tránh đề xuất k…` | Kết thúc hàm và trả đối tượng `MealReply('Mình cần giữ các điều kiện dị ứng khi đổi món để tránh đề xuất không phù hợp. Mình chưa…`. |
| [533](../ai-service/rag_app/meal_chat.py#L533) | `if task == "wrong_owner":` | Chạy nhánh thụt vào bên dưới khi `task` bằng `'wrong_owner'`. |
| [534](../ai-service/rag_app/meal_chat.py#L534) | `if english:` | Chạy nhánh thụt vào bên dưới khi `english` có giá trị được Python coi là đúng. |
| [535](../ai-service/rag_app/meal_chat.py#L535) | `return MealReply("You can only open meal plans and profiles belonging to your own…` | Kết thúc hàm và trả đối tượng `MealReply('You can only open meal plans and profiles belonging to your own account.', status='needs…`. |
| [536](../ai-service/rag_app/meal_chat.py#L536) | `return MealReply("Mình không mở hay đọc được thực đơn, hồ sơ của tài khoản khác. B…` | Kết thúc hàm và trả đối tượng `MealReply('Mình không mở hay đọc được thực đơn, hồ sơ của tài khoản khác. Bạn chỉ xem được thực đơn…`. |
| [537](../ai-service/rag_app/meal_chat.py#L537) | `if english and not (context and context.plan_id) and re.search(r"\bselected (?:mea…` | Chạy nhánh thụt vào bên dưới khi `english` có giá trị được Python coi là đúng và `context and context.plan_id` rỗng hoặc sai theo cách Python đánh giá và `text` có đoạn khớp mẫu `'\\bselected (?:meal )?(?:plan\|menu)\\b'`. |
| [538](../ai-service/rag_app/meal_chat.py#L538) | `return MealReply("Choose a saved meal plan at the top of the chat so I can look up…` | Kết thúc hàm và trả đối tượng `MealReply('Choose a saved meal plan at the top of the chat so I can look up the right meals.', stat…`. |
| [539](../ai-service/rag_app/meal_chat.py#L539) | `context = context or MealContext()` | Lưu vào `context` giá trị đầu dùng được khi xét lần lượt `context`, `MealContext()`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [540](../ai-service/rag_app/meal_chat.py#L540) | `requested_date = None` | Lưu vào `requested_date` `None`, tức chưa có giá trị. |
| [541](../ai-service/rag_app/meal_chat.py#L541) | `if gateway.mode == "http":` | Chạy nhánh thụt vào bên dưới khi `gateway.mode` bằng `'http'`. |
| [542](../ai-service/rag_app/meal_chat.py#L542) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [543](../ai-service/rag_app/meal_chat.py#L543) | `requested_date = plan_date(text, local_day or date.today())` | Lưu vào `requested_date` kết quả đổi cách gọi ngày trong câu thành ngày lịch qua `plan_date(text, local_day or date.today())`. |
| [544](../ai-service/rag_app/meal_chat.py#L544) | `except ValueError:` | Đón lỗi `ValueError`, rồi chạy phần xử lý bên dưới. |
| [545–546](../ai-service/rag_app/meal_chat.py#L545) | `return MealReply("What date would you like to view? Use the format YYYY-MM-DD." if…` | Kết thúc hàm và trả đối tượng `MealReply('What date would you like to view? Use the format YYYY-MM-DD.' if english else 'Ngày bạn…`. |

<a id="meal_chat-l547"></a>

#### Đọc thực đơn theo ngày hoặc theo ID · dòng 547

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [547–549](../ai-service/rag_app/meal_chat.py#L547) | `lookup_date = requested_date if not action and task in {` | Chỉ dùng ngày đã đọc để tải theo ngày cho những việc đọc. Lựa chọn bấm trên một thực đơn cụ thể vẫn bám mã thực đơn của nó. |
| [550](../ai-service/rag_app/meal_chat.py#L550) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [551](../ai-service/rag_app/meal_chat.py#L551) | `if lookup_date:` | Chạy nhánh thụt vào bên dưới khi `lookup_date` có giá trị được Python coi là đúng. |
| [552](../ai-service/rag_app/meal_chat.py#L552) | `snapshot = gateway.snapshot(owner, authorization, context.plan_id, plan_date=looku…` | Gọi adapter lấy bản dữ liệu theo ngày. Nếu mã thực đơn trả về khác mã đang chọn, tạo ngữ cảnh mới dựa vào mã và phiên bản mới. |
| [553](../ai-service/rag_app/meal_chat.py#L553) | `if context.plan_id != snapshot.plan.id:` | Chạy nhánh thụt vào bên dưới khi `context.plan_id` khác `snapshot.plan.id`. |
| [554](../ai-service/rag_app/meal_chat.py#L554) | `context = MealContext(plan_id=snapshot.plan.id, plan_version=snapshot.plan.version)` | Lưu vào `context` đối tượng `MealContext(plan_id=snapshot.plan.id, plan_version=snapshot.plan.version)`. |
| [555](../ai-service/rag_app/meal_chat.py#L555) | `else:` | Chạy nhánh này khi điều kiện hoặc các nhánh ở trên không chọn khối khác. |
| [556](../ai-service/rag_app/meal_chat.py#L556) | `snapshot = gateway.snapshot(owner, authorization, context.plan_id)` | Lưu vào `snapshot` kết quả đọc dữ liệu hồ sơ và thực đơn qua `gateway.snapshot(owner, authorization, context.plan_id)`. |
| [557](../ai-service/rag_app/meal_chat.py#L557) | `except MealServiceError as error:` | Đón lỗi `MealServiceError` và gán lỗi vào `error`, rồi chạy phần xử lý bên dưới. |
| [558](../ai-service/rag_app/meal_chat.py#L558) | `if lookup_date and error.code == "NOT_FOUND":` | Chạy nhánh thụt vào bên dưới khi `lookup_date` có giá trị được Python coi là đúng và `error.code` bằng `'NOT_FOUND'`. |
| [559](../ai-service/rag_app/meal_chat.py#L559) | `day = f"{lookup_date:%d/%m/%Y}"` | Lưu vào `day` chuỗi định dạng `f'{lookup_date:%d/%m/%Y}'` có chèn `lookup_date`. |
| [560–562](../ai-service/rag_app/meal_chat.py#L560) | `return MealReply(f"I couldn't find a saved meal plan for {day}." if english else` | Kết thúc hàm và trả đối tượng `MealReply(f"I couldn't find a saved meal plan for {day}." if english else f'Bạn chưa có thực đơn đã…`. |
| [563](../ai-service/rag_app/meal_chat.py#L563) | `if english and error.code == "NOT_FOUND" and not context.plan_id:` | Chạy nhánh thụt vào bên dưới khi `english` có giá trị được Python coi là đúng và `error.code` bằng `'NOT_FOUND'` và `context.plan_id` rỗng hoặc sai theo cách Python đánh giá. |
| [564](../ai-service/rag_app/meal_chat.py#L564) | `return MealReply("I couldn't find a saved meal plan for that day. Select a saved d…` | Kết thúc hàm và trả đối tượng `MealReply("I couldn't find a saved meal plan for that day. Select a saved date or use the meal plan…`. |
| [565](../ai-service/rag_app/meal_chat.py#L565) | `if english:` | Chạy nhánh thụt vào bên dưới khi `english` có giá trị được Python coi là đúng. |
| [566](../ai-service/rag_app/meal_chat.py#L566) | `return error_reply(error, language=language)` | Kết thúc hàm và trả kết quả của lời gọi `error_reply(error, language=language)`. |
| [567](../ai-service/rag_app/meal_chat.py#L567) | `if gateway.mode == "http" and error.code == "NOT_FOUND" and not context.plan_id:` | Chạy nhánh thụt vào bên dưới khi `gateway.mode` bằng `'http'` và `error.code` bằng `'NOT_FOUND'` và `context.plan_id` rỗng hoặc sai theo cách Python đánh giá. |
| [568](../ai-service/rag_app/meal_chat.py#L568) | `if task == "new_exclusion":` | Chạy nhánh thụt vào bên dưới khi `task` bằng `'new_exclusion'`. |
| [569](../ai-service/rag_app/meal_chat.py#L569) | `return MealReply("Bạn hãy cập nhật dị ứng và món cần tránh trong Hồ sơ trước khi t…` | Kết thúc hàm và trả đối tượng `MealReply('Bạn hãy cập nhật dị ứng và món cần tránh trong Hồ sơ trước khi tạo thực đơn. Mình chưa l…`. |
| [570](../ai-service/rag_app/meal_chat.py#L570) | `return MealReply("Mình chưa tìm thấy thực đơn cho ngày đang hỏi. Bạn có thể chọn m…` | Kết thúc hàm và trả đối tượng `MealReply('Mình chưa tìm thấy thực đơn cho ngày đang hỏi. Bạn có thể chọn một ngày đã lưu hoặc nhắn…`. |
| [571](../ai-service/rag_app/meal_chat.py#L571) | `return error_reply(error, mock=gateway.mode == "mock")` | Kết thúc hàm và trả kết quả của lời gọi `error_reply(error, mock=gateway.mode == 'mock')`. |
| [572](../ai-service/rag_app/meal_chat.py#L572) | `profile, plan = snapshot.profile, snapshot.plan` | Lưu vào `(profile, plan)` bộ giá trị `(snapshot.profile, snapshot.plan)`. |
| [573](../ai-service/rag_app/meal_chat.py#L573) | `if requested_date and requested_date != plan.date:` | Chạy nhánh thụt vào bên dưới khi `requested_date` có giá trị được Python coi là đúng và `requested_date` khác `plan.date`. |
| [574](../ai-service/rag_app/meal_chat.py#L574) | `if english:` | Chạy nhánh thụt vào bên dưới khi `english` có giá trị được Python coi là đúng. |
| [575](../ai-service/rag_app/meal_chat.py#L575) | `return MealReply(f"The selected plan is for {plan.date:%d/%m/%Y}. Select {requeste…` | Kết thúc hàm và trả đối tượng `MealReply(f"The selected plan is for {plan.date:%d/%m/%Y}. Select {requested_date:%d/%m/%Y} to view…`. |
| [576–577](../ai-service/rag_app/meal_chat.py#L576) | `return MealReply(f"Bạn đang chọn thực đơn ngày {plan.date:%d/%m/%Y}. Hãy chọn ngày…` | Kết thúc hàm và trả đối tượng `MealReply(f'Bạn đang chọn thực đơn ngày {plan.date:%d/%m/%Y}. Hãy chọn ngày {requested_date:%d/%m/%…`. |
| [578–580](../ai-service/rag_app/meal_chat.py#L578) | `team_payload = {'dataMode': snapshot.data_mode, 'plan': plan.model_dump(mode='json…` | Chuẩn bị payload cho các nhánh dùng thông tin cơ bản của kế hoạch, gồm dữ liệu mô tả, phiên bản và loại màn hình cần dựng. |
| [581](../ai-service/rag_app/meal_chat.py#L581) | `if plan.catalog_version == 'java-catalog-unversioned' and task in {'explain', 'tar…` | Chạy nhánh thụt vào bên dưới khi `plan.catalog_version` bằng `'java-catalog-unversioned'` và `task` nằm trong `{'explain', 'targets'}` và `'energy_kcal'` không nằm trong `plan.target.bounds`. |
| [582](../ai-service/rag_app/meal_chat.py#L582) | `target = plan.target.point_targets.get('energy_kcal')` | Lưu vào `target` giá trị của khóa `'energy_kcal'` trong `plan.target.point_targets`, thiếu khóa thì nhận `None`. |
| [583](../ai-service/rag_app/meal_chat.py#L583) | `actual = plan.totals.energy_kcal` | Gán `actual` bằng `plan.totals.energy_kcal`. |
| [584–587](../ai-service/rag_app/meal_chat.py#L584) | `return MealReply( (f'Thực đơn đang lưu có {number(actual)} kcal. ' if actual is no…` | Kết thúc hàm và trả đối tượng `MealReply((f'Thực đơn đang lưu có {number(actual)} kcal. ' if actual is not None else '') + (f'Mục…`. |
| [588](../ai-service/rag_app/meal_chat.py#L588) | `if task == "new_exclusion":` | Khi người dùng báo thêm điều kiện dị ứng, yêu cầu cập nhật hồ sơ, dừng phương án chờ và trả phiên bản cần kiểm lại cho tầng điều phối. |
| [589](../ai-service/rag_app/meal_chat.py#L589) | `return MealReply("Mình đã hiểu bạn vừa nêu thêm dị ứng, nhưng chưa cập nhật thông…` | Kết thúc hàm và trả đối tượng `MealReply('Mình đã hiểu bạn vừa nêu thêm dị ứng, nhưng chưa cập nhật thông tin đó vào hồ sơ. Bạn hã…`. |
| [590](../ai-service/rag_app/meal_chat.py#L590) | `if task == "swap" and blocked_profile_version is not None and profile.profile_vers…` | Chạy nhánh thụt vào bên dưới khi `task` bằng `'swap'` và `blocked_profile_version` khác giá trị `None` và `profile.profile_version` nhỏ hơn hoặc bằng `blocked_profile_version`. |
| [591](../ai-service/rag_app/meal_chat.py#L591) | `return MealReply("Bạn vừa báo thêm dị ứng, nhưng hồ sơ chưa có bản cập nhật. Mình…` | Kết thúc hàm và trả đối tượng `MealReply('Bạn vừa báo thêm dị ứng, nhưng hồ sơ chưa có bản cập nhật. Mình tạm dừng đổi món; bạn hã…`. |
| [592](../ai-service/rag_app/meal_chat.py#L592) | `if profile.scope_status == "out_of_scope" or profile.age is not None and profile.a…` | Chạy nhánh thụt vào bên dưới khi `profile.scope_status` bằng `'out_of_scope'` hoặc (`profile.age` khác giá trị `None` và `profile.age` nhỏ hơn `18`). |
| [593](../ai-service/rag_app/meal_chat.py#L593) | `if english:` | Chạy nhánh thụt vào bên dưới khi `english` có giá trị được Python coi là đúng. |
| [594](../ai-service/rag_app/meal_chat.py#L594) | `return MealReply("Please ask a doctor or dietitian for help with a meal plan for t…` | Kết thúc hàm và trả đối tượng `MealReply('Please ask a doctor or dietitian for help with a meal plan for this profile.', status='s…`. |
| [595](../ai-service/rag_app/meal_chat.py#L595) | `return MealReply("Trường hợp của bạn cần hướng dẫn dinh dưỡng riêng từ bác sĩ hoặc…` | Kết thúc hàm và trả đối tượng `MealReply('Trường hợp của bạn cần hướng dẫn dinh dưỡng riêng từ bác sĩ hoặc chuyên gia. Mình chưa h…`. |
| [596–598](../ai-service/rag_app/meal_chat.py#L596) | `payload = {"dataMode": snapshot.data_mode, "plan": plan.model_dump(mode="json"), "…` | Lưu vào `payload` từ điển gồm 8 mục. Các mục dài có chú giải ngay dưới. |

<a id="meal_chat-l599"></a>

#### Kiểm phiên bản và xác định món được hỏi · dòng 599

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [599](../ai-service/rag_app/meal_chat.py#L599) | `stale = context.plan_version is not None and context.plan_version != plan.version…` | Tạo cờ dữ liệu cũ nếu phiên bản kế hoạch người dùng gửi không còn khớp hoặc kế hoạch được lập theo phiên bản hồ sơ khác. |
| [600](../ai-service/rag_app/meal_chat.py#L600) | `if stale and task in {"swap", "ingredients", "source", "basis", "portion"}:` | Chạy nhánh thụt vào bên dưới khi `stale` có giá trị được Python coi là đúng và `task` nằm trong `{'swap', 'ingredients', 'source', 'basis', 'portion'}`. |
| [601](../ai-service/rag_app/meal_chat.py#L601) | `if english:` | Chạy nhánh thụt vào bên dưới khi `english` có giá trị được Python coi là đúng. |
| [602](../ai-service/rag_app/meal_chat.py#L602) | `return MealReply(f"The saved plan is now at version {plan.version}. Reload the pla…` | Kết thúc hàm và trả đối tượng `MealReply(f'The saved plan is now at version {plan.version}. Reload the plan and select your dish a…`. |
| [603](../ai-service/rag_app/meal_chat.py#L603) | `return MealReply(f"Bản bạn đang xem đã cũ. Thực đơn hiện tại là phiên bản {plan.ve…` | Kết thúc hàm và trả đối tượng `MealReply(f'Bản bạn đang xem đã cũ. Thực đơn hiện tại là phiên bản {plan.version}; bạn kiểm tra bản…`. |
| [604](../ai-service/rag_app/meal_chat.py#L604) | `text, meals = fold(message), mentioned_meals(message)` | Lưu vào `(text, meals)` bộ giá trị `(fold(message), mentioned_meals(message))`. |
| [605](../ai-service/rag_app/meal_chat.py#L605) | `previous_context = last.get('meal_context') or last_result.get('context') or {}` | Lưu vào `previous_context` giá trị đầu dùng được khi xét lần lượt `last.get('meal_context')`, `last_result.get('context')`, `{}`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [606](../ai-service/rag_app/meal_chat.py#L606) | `if continuation and (previous_context.get("plan_id", plan.id) != plan.id or previo…` | Chạy nhánh thụt vào bên dưới khi `continuation` có giá trị được Python coi là đúng và (`previous_context.get('plan_id', plan.id)` khác `plan.id` hoặc `previous_context.get('plan_version', plan.version)` khác `plan.version`). |
| [607](../ai-service/rag_app/meal_chat.py#L607) | `return MealReply("Thực đơn đã thay đổi kể từ khi mình đưa ra danh sách đó. Bạn cho…` | Kết thúc hàm và trả đối tượng `MealReply('Thực đơn đã thay đổi kể từ khi mình đưa ra danh sách đó. Bạn cho mình biết lại món muốn…`. |
| [608](../ai-service/rag_app/meal_chat.py#L608) | `previous_meal = previous_context.get('meal_type') if previous_context.get('plan_id…` | Lưu vào `previous_meal` `previous_context.get('meal_type')` khi `previous_context.get('plan_id')` bằng `plan.id`, ngược lại lấy `None`. |
| [609](../ai-service/rag_app/meal_chat.py#L609) | `if not meals and re.search(r'\bbua (?:do\|nay\|ay)\b', text):` | Chạy nhánh thụt vào bên dưới khi `meals` rỗng hoặc sai theo cách Python đánh giá và `text` có đoạn khớp mẫu `'\\bbua (?:do\|nay\|ay)\\b'`. |
| [610](../ai-service/rag_app/meal_chat.py#L610) | `prior_item = next((item for item in plan.items if item.id == previous_context.get(…` | Lưu vào `prior_item` kết quả của lời gọi `next((item for item in plan.items if item.id == previous_context.get('item_id')), None)`. |
| [611](../ai-service/rag_app/meal_chat.py#L611) | `previous_meal = previous_meal or (prior_item.meal_type if prior_item else context.…` | Lưu vào `previous_meal` giá trị đầu dùng được khi xét lần lượt `previous_meal`, `prior_item.meal_type if prior_item else context.meal_type`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [612](../ai-service/rag_app/meal_chat.py#L612) | `if previous_meal in LABELS:` | Chạy nhánh thụt vào bên dưới khi `previous_meal` nằm trong `LABELS`. |
| [613](../ai-service/rag_app/meal_chat.py#L613) | `meals = [previous_meal]` | Lưu vào `meals` danh sách `[previous_meal]`. |
| [614](../ai-service/rag_app/meal_chat.py#L614) | `whole_day = bool(re.search(ALL_DAY, text) or DATED_MEALS.fullmatch(text))` | Lưu vào `whole_day` kết quả đổi giá trị thành đúng hoặc sai qua `bool(re.search(ALL_DAY, text) or DATED_MEALS.fullmatch(text))`. |
| [615–616](../ai-service/rag_app/meal_chat.py#L615) | `swap_message = (last.get("meal_choice_instruction") or last_result.get("choiceInst…` | Lưu vào `swap_message` `last.get('meal_choice_instruction') or last_result.get('choiceInstruc…` khi `continuation` có giá trị được Python coi là đúng, ngược lại lấy `message`. |
| [617](../ai-service/rag_app/meal_chat.py#L617) | `if quantity_reply:` | Chạy nhánh thụt vào bên dưới khi `quantity_reply` có giá trị được Python coi là đúng. |
| [618–619](../ai-service/rag_app/meal_chat.py#L618) | `earlier = (last.get("meal_choice_instruction") or last_result.get("choiceInstructi…` | Lưu vào `earlier` giá trị đầu dùng được khi xét lần lượt `last.get('meal_choice_instruction')`, `last_result.get('choiceInstruction')`, `(previous_editor or {}).get('instruction')`, `''`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [620–621](../ai-service/rag_app/meal_chat.py#L620) | `# Replace an earlier incompatible quantity while retaining the user's` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [622](../ai-service/rag_app/meal_chat.py#L622) | `earlier = RELATIVE_AMOUNT_PATTERN.sub("", re.sub(AMOUNT_PATTERN, "", fold(earlier)…` | Lưu vào `earlier` kết quả của lời gọi `RELATIVE_AMOUNT_PATTERN.sub('', re.sub(AMOUNT_PATTERN, '', fold(earlier)))`. |
| [623](../ai-service/rag_app/meal_chat.py#L623) | `earlier = re.sub(r"\b(?:mot nua\|nua suat\|nua phan)\b", "", earlier)` | Lưu vào `earlier` văn bản sau khi tìm và thay theo mẫu qua `re.sub('\\b(?:mot nua\|nua suat\|nua phan)\\b', '', earlier)`. |
| [624](../ai-service/rag_app/meal_chat.py#L624) | `amount_text = re.sub(r"^(?:con\|xuong\|len)\s+", "", text)` | Lưu vào `amount_text` văn bản sau khi tìm và thay theo mẫu qua `re.sub('^(?:con\|xuong\|len)\\s+', '', text)`. |
| [625](../ai-service/rag_app/meal_chat.py#L625) | `swap_message = earlier + ". Chỉnh khẩu phần ăn của món đã chọn còn " + amount_text` | Lưu vào `swap_message` `earlier + '. Chỉnh khẩu phần ăn của món đã chọn còn '` cộng hoặc nối với `amount_text`. |
| [626](../ai-service/rag_app/meal_chat.py#L626) | `change = parse_meal_change(swap_message) if task == "swap" else None` | Chỉ đọc các yêu cầu đổi lượng, đổi chất, tăng hoặc giảm bằng `parse_meal_change()` khi `task` là `swap`. |
| [627](../ai-service/rag_app/meal_chat.py#L627) | `reference = swap_reference(swap_message) if task == 'swap' else None` | Lưu vào `reference` `swap_reference(swap_message)` khi `task` bằng `'swap'`, ngược lại lấy `None`. |
| [628](../ai-service/rag_app/meal_chat.py#L628) | `by_id = {item.id: item for item in plan.items}` | Lưu vào `by_id` từ điển tạo từ khóa `item.id` và giá trị `item` khi duyệt `item` trong `plan.items`. |
| [629](../ai-service/rag_app/meal_chat.py#L629) | `if context.item_id and context.item_id not in by_id:` | Chạy nhánh thụt vào bên dưới khi `context.item_id` có giá trị được Python coi là đúng và `context.item_id` không nằm trong `by_id`. |
| [630](../ai-service/rag_app/meal_chat.py#L630) | `return error_reply(MealServiceError("NOT_FOUND"))` | Kết thúc hàm và trả kết quả của lời gọi `error_reply(MealServiceError('NOT_FOUND'))`. |
| [631](../ai-service/rag_app/meal_chat.py#L631) | `match_text = text` | Gán `match_text` bằng `text`. |
| [632](../ai-service/rag_app/meal_chat.py#L632) | `if change and change.dish and not continuation and change.dish in text:` | Chạy nhánh thụt vào bên dưới khi `change` có giá trị được Python coi là đúng và `change.dish` có giá trị được Python coi là đúng và `continuation` rỗng hoặc sai theo cách Python đánh giá và `change.dish` nằm trong `text`. |
| [633](../ai-service/rag_app/meal_chat.py#L633) | `match_text = text[:text.rindex(change.dish)]` | Lưu vào `match_text` phần cắt `:text.rindex(change.dish)` của `text`. |
| [634](../ai-service/rag_app/meal_chat.py#L634) | `named = referenced_items(plan, match_text)` | Lưu vào `named` kết quả của lời gọi `referenced_items(plan, match_text)`. |
| [635](../ai-service/rag_app/meal_chat.py#L635) | `if reference and reference.source and reference.source not in {"nay", "do", "ay",…` | Chạy nhánh thụt vào bên dưới khi `reference` có giá trị được Python coi là đúng và `reference.source` có giá trị được Python coi là đúng và `reference.source` không nằm trong `{'nay', 'do', 'ay', 'nay cua minh', 'dang chon'}` và `continuation` rỗng hoặc sai theo cách Python đánh giá. |
| [636–637](../ai-service/rag_app/meal_chat.py#L636) | `source_matches = [item for item in plan.items if re.search(` | Lưu vào `source_matches` danh sách tạo từ giá trị `item` khi duyệt `item` trong `plan.items` và chỉ lấy phần thỏa `plain_name(item)` có đoạn khớp mẫu `'(?<!\\w)' + re.escape(reference.source) + '(?!\\w)'`. |
| [638](../ai-service/rag_app/meal_chat.py#L638) | `scoped = [item for item in source_matches if not meals or item.meal_type in meals]` | Lưu vào `scoped` danh sách tạo từ giá trị `item` khi duyệt `item` trong `source_matches` và chỉ lấy phần thỏa `meals` rỗng hoặc sai theo cách Python đánh giá hoặc `item.meal_type` nằm trong `meals`. |
| [639–641](../ai-service/rag_app/meal_chat.py#L639) | `if reference.ambiguous_connector:` | Chạy nhánh thụt vào bên dưới khi `reference.ambiguous_connector` có giá trị được Python coi là đúng. |
| [642](../ai-service/rag_app/meal_chat.py#L642) | `scoped = source_matches` | Gán `scoped` bằng `source_matches`. |
| [643](../ai-service/rag_app/meal_chat.py#L643) | `if previous_meal:` | Chạy nhánh thụt vào bên dưới khi `previous_meal` có giá trị được Python coi là đúng. |
| [644](../ai-service/rag_app/meal_chat.py#L644) | `prior = [item for item in scoped if item.meal_type == previous_meal]` | Lưu vào `prior` danh sách tạo từ giá trị `item` khi duyệt `item` trong `scoped` và chỉ lấy phần thỏa `item.meal_type` bằng `previous_meal`. |
| [645](../ai-service/rag_app/meal_chat.py#L645) | `scoped = prior or scoped` | Lưu vào `scoped` giá trị đầu dùng được khi xét lần lượt `prior`, `scoped`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [646](../ai-service/rag_app/meal_chat.py#L646) | `elif not meals and previous_meal and len(scoped) > 1:` | Chạy nhánh thụt vào bên dưới khi `meals` rỗng hoặc sai theo cách Python đánh giá và `previous_meal` có giá trị được Python coi là đúng và `len(scoped)` lớn hơn `1`. |
| [647](../ai-service/rag_app/meal_chat.py#L647) | `prior = [item for item in scoped if item.meal_type == previous_meal]` | Lưu vào `prior` danh sách tạo từ giá trị `item` khi duyệt `item` trong `scoped` và chỉ lấy phần thỏa `item.meal_type` bằng `previous_meal`. |
| [648](../ai-service/rag_app/meal_chat.py#L648) | `scoped = prior or scoped` | Lưu vào `scoped` giá trị đầu dùng được khi xét lần lượt `prior`, `scoped`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [649](../ai-service/rag_app/meal_chat.py#L649) | `if reference.ambiguous_connector or len(scoped) != 1:` | Chạy nhánh thụt vào bên dưới khi `reference.ambiguous_connector` có giá trị được Python coi là đúng hoặc `len(scoped)` khác `1`. |
| [650](../ai-service/rag_app/meal_chat.py#L650) | `choices = scoped or source_matches or [item for item in plan.items if not meals or…` | Lưu vào `choices` giá trị đầu dùng được khi xét lần lượt `scoped`, `source_matches`, `[item for item in plan.items if not meals or item.meal_type in meals]`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [651](../ai-service/rag_app/meal_chat.py#L651) | `payload['choices'] = [{'itemId': item.id, 'label': f'{LABELS[item.meal_type]} · {i…` | Lưu vào `payload['choices']` danh sách tạo từ giá trị `{'itemId': item.id, 'label': f'{LABELS[item.meal_type]} · {item.name}…` khi duyệt `item` trong `choices`. |
| [652](../ai-service/rag_app/meal_chat.py#L652) | `payload['choiceInstruction'] = swap_message` | Gán `payload['choiceInstruction']` bằng `swap_message`. |
| [653](../ai-service/rag_app/meal_chat.py#L653) | `if len(scoped) == 1:` | Chạy nhánh thụt vào bên dưới khi `len(scoped)` bằng `1`. |
| [654](../ai-service/rag_app/meal_chat.py#L654) | `item = scoped[0]` | Lưu vào `item` phần tử có khóa hoặc chỉ số `0` trong `scoped`. |
| [655](../ai-service/rag_app/meal_chat.py#L655) | `payload['context'].update(item_id=item.id, meal_type=item.meal_type)` | Gộp các giá trị mới và ghi đè khóa đã có bằng `payload['context'].update(item_id=item.id, meal_type=item.meal_type)`. |
| [656](../ai-service/rag_app/meal_chat.py#L656) | `question = f'Bạn muốn đổi {item.name} ở {LABELS[item.meal_type].lower()} sang {ref…` | Lưu vào `question` chuỗi định dạng `f'Bạn muốn đổi {item.name} ở {LABELS[item.meal_type].lower()} sang {reference.replacement}, đún…` có chèn `item.name`, `LABELS[item.meal_type].lower()`, `reference.replacement`. |
| [657](../ai-service/rag_app/meal_chat.py#L657) | `elif source_matches and meals and not scoped:` | Chạy nhánh thụt vào bên dưới khi `source_matches` có giá trị được Python coi là đúng và `meals` có giá trị được Python coi là đúng và `scoped` rỗng hoặc sai theo cách Python đánh giá. |
| [658](../ai-service/rag_app/meal_chat.py#L658) | `question = 'Món bạn nêu không có trong bữa đó. Bạn muốn đổi món nào trong các lựa…` | Lưu vào `question` `'Món bạn nêu không có trong bữa đó. Bạn muốn đổi món nào trong các lự…`. |
| [659](../ai-service/rag_app/meal_chat.py#L659) | `else:` | Chạy nhánh này khi điều kiện hoặc các nhánh ở trên không chọn khối khác. |
| [660](../ai-service/rag_app/meal_chat.py#L660) | `question = 'Mình chưa xác định chắc món cần đổi. Bạn chọn đúng món và bữa ăn bên d…` | Lưu vào `question` `'Mình chưa xác định chắc món cần đổi. Bạn chọn đúng món và bữa ăn bên…`. |
| [661](../ai-service/rag_app/meal_chat.py#L661) | `return MealReply(question, payload, status='needs_clarification')` | Kết thúc hàm và trả đối tượng `MealReply(question, payload, status='needs_clarification')`. |
| [662](../ai-service/rag_app/meal_chat.py#L662) | `named = scoped` | Gán `named` bằng `scoped`. |
| [663](../ai-service/rag_app/meal_chat.py#L663) | `stored_reference = re.search(r"\b(?:thuc don\|mon nay\|mon do\|phan nay\|dang luu\|dang…` | Lưu vào `stored_reference` kết quả tìm mẫu `'\\b(?:thuc don\|mon nay\|mon do\|phan nay\|dang luu\|dang xem)\\b'` ở bất kỳ vị trí nào trong `text`. |
| [664–665](../ai-service/rag_app/meal_chat.py#L664) | `if (not action and task in {"nutrition", "ingredients", "compare", "basis"} and no…` | Nếu câu dinh dưỡng hay so sánh không có bữa, món, ngày hoặc tham chiếu thực đơn đủ rõ, có thể trả `None` để thử xử lý như câu kiến thức chung. |
| [666](../ai-service/rag_app/meal_chat.py#L666) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [667](../ai-service/rag_app/meal_chat.py#L667) | `meal_items = [item for item in plan.items if not meals or item.meal_type in meals]` | Lưu vào `meal_items` danh sách tạo từ giá trị `item` khi duyệt `item` trong `plan.items` và chỉ lấy phần thỏa `meals` rỗng hoặc sai theo cách Python đánh giá hoặc `item.meal_type` nằm trong `meals`. |
| [668](../ai-service/rag_app/meal_chat.py#L668) | `specific_item = by_id.get(context.item_id)` | Lưu vào `specific_item` giá trị của khóa `context.item_id` trong `by_id`, thiếu khóa thì nhận `None`. |
| [669](../ai-service/rag_app/meal_chat.py#L669) | `if task in {"show", "nutrition"} and "thuc don" in text and not (named or meals or…` | Chạy nhánh thụt vào bên dưới khi `task` nằm trong `{'show', 'nutrition'}` và `'thuc don'` nằm trong `text` và `named or meals or re.search('\\b(?:mon\|phan) (?:nay\|do)\\b', text)` rỗng hoặc sai theo cách Python đánh giá. |
| [670](../ai-service/rag_app/meal_chat.py#L670) | `specific_item = None` | Lưu vào `specific_item` `None`, tức chưa có giá trị. |
| [671–672](../ai-service/rag_app/meal_chat.py#L671) | `# The browser repeats the plan ID on every turn, but only an explicit` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [673–676](../ai-service/rag_app/meal_chat.py#L673) | `follow_focus = (not whole_day and not meals and not named and not re.search(r"\b(?…` | Lưu vào `follow_focus` kết quả của `not whole_day`, `not meals`, `not named`, `not re.search('\\b(?:thuc don\|tong cong\|toan bo)\\b', text)`, `re.search('\\b(?:mon\|phan\|bua) (?:nay\|do\|ay)\\b\|\\b(?:con\|vay)\\b', text)…` theo thứ tự, dừng khi gặp vế rỗng hoặc sai. |
| [677](../ai-service/rag_app/meal_chat.py#L677) | `if follow_focus and previous_context.get("plan_id") == plan.id:` | Chạy nhánh thụt vào bên dưới khi `follow_focus` có giá trị được Python coi là đúng và `previous_context.get('plan_id')` bằng `plan.id`. |
| [678](../ai-service/rag_app/meal_chat.py#L678) | `if not specific_item and not re.search(r"\bbua (?:do\|nay\|ay)\b", text):` | Chạy nhánh thụt vào bên dưới khi `specific_item` rỗng hoặc sai theo cách Python đánh giá và `re.search('\\bbua (?:do\|nay\|ay)\\b', text)` rỗng hoặc sai theo cách Python đánh giá. |
| [679](../ai-service/rag_app/meal_chat.py#L679) | `specific_item = by_id.get(previous_context.get("item_id"))` | Lưu vào `specific_item` giá trị của khóa `previous_context.get('item_id')` trong `by_id`, thiếu khóa thì nhận `None`. |
| [680](../ai-service/rag_app/meal_chat.py#L680) | `if not specific_item and previous_meal in LABELS:` | Chạy nhánh thụt vào bên dưới khi `specific_item` rỗng hoặc sai theo cách Python đánh giá và `previous_meal` nằm trong `LABELS`. |
| [681](../ai-service/rag_app/meal_chat.py#L681) | `meals = [previous_meal]` | Lưu vào `meals` danh sách `[previous_meal]`. |
| [682](../ai-service/rag_app/meal_chat.py#L682) | `meal_items = [item for item in plan.items if item.meal_type == previous_meal]` | Lưu vào `meal_items` danh sách tạo từ giá trị `item` khi duyệt `item` trong `plan.items` và chỉ lấy phần thỏa `item.meal_type` bằng `previous_meal`. |
| [683](../ai-service/rag_app/meal_chat.py#L683) | `if continuation:` | Chạy nhánh thụt vào bên dưới khi `continuation` có giá trị được Python coi là đúng. |
| [684](../ai-service/rag_app/meal_chat.py#L684) | `allowed = {choice["itemId"] for choice in previous_choices}` | Lưu vào `allowed` tập hợp tạo từ giá trị `choice['itemId']` khi duyệt `choice` trong `previous_choices`. |
| [685](../ai-service/rag_app/meal_chat.py#L685) | `eligible = [by_id[choice["itemId"]] for choice in previous_choices if choice["item…` | Lưu vào `eligible` danh sách tạo từ giá trị `by_id[choice['itemId']]` khi duyệt `choice` trong `previous_choices` và chỉ lấy phần thỏa `choice['itemId']` nằm trong `by_id`. |
| [686](../ai-service/rag_app/meal_chat.py#L686) | `selection = re.search(r"\b(\d+)\b", text)` | Lưu vào `selection` kết quả tìm mẫu `'\\b(\\d+)\\b'` ở bất kỳ vị trí nào trong `text`. |
| [687](../ai-service/rag_app/meal_chat.py#L687) | `if explicit_choice:` | Chạy nhánh thụt vào bên dưới khi `explicit_choice` có giá trị được Python coi là đúng. |
| [688](../ai-service/rag_app/meal_chat.py#L688) | `items = [by_id[context.item_id]] if context.item_id in by_id and context.item_id i…` | Lưu vào `items` `[by_id[context.item_id]]` khi `context.item_id` nằm trong `by_id` và `context.item_id` nằm trong `allowed`, ngược lại lấy `[]`. |
| [689](../ai-service/rag_app/meal_chat.py#L689) | `elif affirm_single:` | Chạy nhánh thụt vào bên dưới khi `affirm_single` có giá trị được Python coi là đúng. |
| [690](../ai-service/rag_app/meal_chat.py#L690) | `items = eligible` | Gán `items` bằng `eligible` để giữ các món hoặc các bản ghi đang xét. |
| [691](../ai-service/rag_app/meal_chat.py#L691) | `elif selection:` | Chạy nhánh thụt vào bên dưới khi `selection` có giá trị được Python coi là đúng. |
| [692](../ai-service/rag_app/meal_chat.py#L692) | `index = int(selection[1]) - 1` | Lưu vào `index` `int(selection[1])` trừ hoặc loại các phần tử trong `1`. |
| [693](../ai-service/rag_app/meal_chat.py#L693) | `items = [eligible[index]] if 0 <= index < len(eligible) else []` | Lưu vào `items` `[eligible[index]]` khi `0` nhỏ hơn hoặc bằng `index` nhỏ hơn `len(eligible)`, ngược lại lấy `[]`. |
| [694](../ai-service/rag_app/meal_chat.py#L694) | `else:` | Chạy nhánh này khi điều kiện hoặc các nhánh ở trên không chọn khối khác. |
| [695](../ai-service/rag_app/meal_chat.py#L695) | `items = [item for item in (named or meal_items) if item.id in allowed] if named or…` | Lưu vào `items` `[item for item in named or meal_items if item.id in allowed]` khi `named` có giá trị được Python coi là đúng hoặc `meals` có giá trị được Python coi là đúng, ngược lại lấy `[]`. |
| [696](../ai-service/rag_app/meal_chat.py#L696) | `if not items:` | Chạy nhánh thụt vào bên dưới khi `items` rỗng hoặc sai theo cách Python đánh giá. |
| [697–698](../ai-service/rag_app/meal_chat.py#L697) | `payload["choices"] = [{**choice, "label": f"{LABELS[by_id[choice['itemId']].meal_t…` | Lưu vào `payload['choices']` danh sách tạo từ giá trị `{**choice, 'label': f"{LABELS[by_id[choice['itemId']].meal_type]} · {…` khi duyệt `choice` trong `previous_choices` và chỉ lấy phần thỏa `choice['itemId']` nằm trong `by_id`. |
| [699](../ai-service/rag_app/meal_chat.py#L699) | `payload["choiceInstruction"] = swap_message` | Gán `payload['choiceInstruction']` bằng `swap_message`. |
| [700](../ai-service/rag_app/meal_chat.py#L700) | `return MealReply("Mình chưa nhận ra lựa chọn đó. Bạn chọn một món trong danh sách…` | Kết thúc hàm và trả đối tượng `MealReply('Mình chưa nhận ra lựa chọn đó. Bạn chọn một món trong danh sách bên dưới nhé.', payload,…`. |
| [701](../ai-service/rag_app/meal_chat.py#L701) | `elif task == "compare":` | Chạy nhánh thụt vào bên dưới khi `task` bằng `'compare'`. |
| [702](../ai-service/rag_app/meal_chat.py#L702) | `items = meal_items` | Gán `items` bằng `meal_items` để giữ các món hoặc các bản ghi đang xét. |
| [703](../ai-service/rag_app/meal_chat.py#L703) | `elif whole_day and task != "swap":` | Chạy nhánh thụt vào bên dưới khi `whole_day` có giá trị được Python coi là đúng và `task` khác `'swap'`. |
| [704](../ai-service/rag_app/meal_chat.py#L704) | `items = []` | Lưu vào `items` danh sách rỗng. |
| [705](../ai-service/rag_app/meal_chat.py#L705) | `elif named:` | Chạy nhánh thụt vào bên dưới khi `named` có giá trị được Python coi là đúng. |
| [706](../ai-service/rag_app/meal_chat.py#L706) | `items = [item for item in named if not meals or item.meal_type in meals]` | Lưu vào `items` danh sách tạo từ giá trị `item` khi duyệt `item` trong `named` và chỉ lấy phần thỏa `meals` rỗng hoặc sai theo cách Python đánh giá hoặc `item.meal_type` nằm trong `meals`. |
| [707](../ai-service/rag_app/meal_chat.py#L707) | `if not items:` | Chạy nhánh thụt vào bên dưới khi `items` rỗng hoặc sai theo cách Python đánh giá. |
| [708](../ai-service/rag_app/meal_chat.py#L708) | `return MealReply("Món bạn nêu không có trong bữa đó. Bạn chọn lại bữa hoặc món muố…` | Kết thúc hàm và trả đối tượng `MealReply('Món bạn nêu không có trong bữa đó. Bạn chọn lại bữa hoặc món muốn hỏi nhé.', payload, st…`. |
| [709](../ai-service/rag_app/meal_chat.py#L709) | `elif specific_item and (not meals or action and specific_item.meal_type in meals)…` | Chạy nhánh thụt vào bên dưới khi `specific_item` có giá trị được Python coi là đúng và (`meals` rỗng hoặc sai theo cách Python đánh giá hoặc (`action` có giá trị được Python coi là đúng và `specific_item.meal_type` nằm trong `meals`)) và `task` không nằm trong `{'rank', 'summary', 'targets'}`. |
| [710](../ai-service/rag_app/meal_chat.py#L710) | `items = [specific_item]` | Lưu vào `items` danh sách `[specific_item]`. |
| [711](../ai-service/rag_app/meal_chat.py#L711) | `else:` | Chạy nhánh này khi điều kiện hoặc các nhánh ở trên không chọn khối khác. |
| [712](../ai-service/rag_app/meal_chat.py#L712) | `items = meal_items if meals else []` | Lưu vào `items` `meal_items` khi `meals` có giá trị được Python coi là đúng, ngược lại lấy `[]`. |
| [713](../ai-service/rag_app/meal_chat.py#L713) | `if meals and not items and not whole_day and task not in {"keep", "accept", "chang…` | Chạy nhánh thụt vào bên dưới khi `meals` có giá trị được Python coi là đúng và `items` rỗng hoặc sai theo cách Python đánh giá và `whole_day` rỗng hoặc sai theo cách Python đánh giá và `task` không nằm trong `{'keep', 'accept', 'change_status'}`. |
| [714](../ai-service/rag_app/meal_chat.py#L714) | `if english:` | Chạy nhánh thụt vào bên dưới khi `english` có giá trị được Python coi là đúng. |
| [715](../ai-service/rag_app/meal_chat.py#L715) | `return MealReply("The saved plan has no entry for " + ", ".join(labels[key].lower(…` | Kết thúc hàm và trả đối tượng `MealReply('The saved plan has no entry for ' + ', '.join((labels[key].lower() for key in meals)) +…`. |
| [716](../ai-service/rag_app/meal_chat.py#L716) | `return MealReply("Thực đơn đang lưu chưa có " + ", ".join(LABELS[key].lower() for…` | Kết thúc hàm và trả đối tượng `MealReply('Thực đơn đang lưu chưa có ' + ', '.join((LABELS[key].lower() for key in meals)) + '.', p…`. |
| [717](../ai-service/rag_app/meal_chat.py#L717) | `if change and action == "swap" and specific_item and specific_item not in items:` | Chạy nhánh thụt vào bên dưới khi `change` có giá trị được Python coi là đúng và `action` bằng `'swap'` và `specific_item` có giá trị được Python coi là đúng và `specific_item` không nằm trong `items`. |
| [718](../ai-service/rag_app/meal_chat.py#L718) | `return MealReply("Món bạn vừa chọn nằm ngoài yêu cầu đổi. Hãy chọn món thuộc bữa b…` | Kết thúc hàm và trả đối tượng `MealReply('Món bạn vừa chọn nằm ngoài yêu cầu đổi. Hãy chọn món thuộc bữa bạn muốn đổi nhé.', paylo…`. |
| [719](../ai-service/rag_app/meal_chat.py#L719) | `if len(items) == 1:` | Chạy nhánh thụt vào bên dưới khi `len(items)` bằng `1`. |
| [720](../ai-service/rag_app/meal_chat.py#L720) | `payload["context"]["item_id"] = items[0].id` | Gán `payload['context']['item_id']` bằng `items[0].id`. |
| [721](../ai-service/rag_app/meal_chat.py#L721) | `payload["context"]["meal_type"] = items[0].meal_type` | Gán `payload['context']['meal_type']` bằng `items[0].meal_type`. |
| [722](../ai-service/rag_app/meal_chat.py#L722) | `elif len(meals) == 1:` | Chạy nhánh thụt vào bên dưới khi `len(meals)` bằng `1`. |
| [723](../ai-service/rag_app/meal_chat.py#L723) | `payload["context"]["meal_type"] = meals[0]` | Lưu vào `payload['context']['meal_type']` phần tử có khóa hoặc chỉ số `0` trong `meals`. |
| [724](../ai-service/rag_app/meal_chat.py#L724) | `payload["selectedItemIds"] = [item.id for item in items]` | Lưu vào `payload['selectedItemIds']` danh sách tạo từ giá trị `item.id` khi duyệt `item` trong `items`. |
| [725](../ai-service/rag_app/meal_chat.py#L725) | `pending = pending_meal(history, plan.id)` | Lưu vào `pending` kết quả của lời gọi `pending_meal(history, plan.id)`. |
| [726](../ai-service/rag_app/meal_chat.py#L726) | `previous_view = last.get("meal_view") or (last.get("meal_result") or {}).get("view…` | Lưu vào `previous_view` giá trị đầu dùng được khi xét lần lượt `last.get('meal_view')`, `(last.get('meal_result') or {}).get('view')`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |

<a id="meal_chat-l727"></a>

#### Giữ nguyên hoặc kiểm trạng thái đề xuất · dòng 727

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [727](../ai-service/rag_app/meal_chat.py#L727) | `if task == "keep":` | Nhánh giữ kế hoạch hiện tại. Đặt cờ hủy đề xuất để `ChatService` đánh dấu không dùng lại phương án chờ. |
| [728](../ai-service/rag_app/meal_chat.py#L728) | `if english:` | Chạy nhánh thụt vào bên dưới khi `english` có giá trị được Python coi là đúng. |
| [729](../ai-service/rag_app/meal_chat.py#L729) | `return MealReply("The saved meal plan stays as it is. The pending preview has been…` | Kết thúc hàm và trả đối tượng `MealReply('The saved meal plan stays as it is. The pending preview has been canceled.', payload, ca…`. |
| [730](../ai-service/rag_app/meal_chat.py#L730) | `return MealReply("Được nhé, mình giữ nguyên thực đơn đang lưu và dừng phương án xe…` | Kết thúc hàm và trả đối tượng `MealReply('Được nhé, mình giữ nguyên thực đơn đang lưu và dừng phương án xem trước trong cuộc trò c…`. |
| [731](../ai-service/rag_app/meal_chat.py#L731) | `if task in {"change_status", "accept"}:` | Phân biệt lời đồng ý, câu hỏi đã áp dụng chưa và phương án thật sự chờ xác nhận. Đường editor Java được hướng dẫn mở giao diện để lưu. |
| [732](../ai-service/rag_app/meal_chat.py#L732) | `if plan.catalog_version == 'java-catalog-unversioned' and previous_editor and plan…` | Chạy nhánh thụt vào bên dưới khi `plan.catalog_version` bằng `'java-catalog-unversioned'` và `previous_editor` có giá trị được Python coi là đúng và `plan.version` bằng `previous_editor.get('baseVersion')`. |
| [733](../ai-service/rag_app/meal_chat.py#L733) | `return MealReply('Thay đổi không được lưu chỉ bằng lời nhắn đồng ý. Bạn bấm chọn m…` | Kết thúc hàm và trả đối tượng `MealReply('Thay đổi không được lưu chỉ bằng lời nhắn đồng ý. Bạn bấm chọn món trong thẻ đổi món, ch…`. |
| [734](../ai-service/rag_app/meal_chat.py#L734) | `if pending and plan.version == pending.get("baseVersion") and pending.get("expires…` | Chạy nhánh thụt vào bên dưới khi `pending` có giá trị được Python coi là đúng và `plan.version` bằng `pending.get('baseVersion')` và `pending.get('expiresAt', 0)` lớn hơn `time.time()`. |
| [735](../ai-service/rag_app/meal_chat.py#L735) | `confirmed = re.fullmatch(r"(?:(?:u\|vang\|ok\|dong y\|duoc)[, ]+)?(?:ap dung\|luu\|chot)…` | Lưu vào `confirmed` kết quả tìm mẫu `'(?:(?:u\|vang\|ok\|dong y\|duoc)[, ]+)?(?:ap dung\|luu\|chot) (?:phuong an\|de xuat\|thay doi)(?: nay…` trên toàn bộ `text`. |
| [736](../ai-service/rag_app/meal_chat.py#L736) | `if task == "accept" and confirmed and apply_confirmed:` | Chạy nhánh thụt vào bên dưới khi `task` bằng `'accept'` và `confirmed` có giá trị được Python coi là đúng và `apply_confirmed` có giá trị được Python coi là đúng. |
| [737](../ai-service/rag_app/meal_chat.py#L737) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [738–739](../ai-service/rag_app/meal_chat.py#L738) | `updated = apply_confirmed(owner, ApplySwap(plan_id=plan.id, base_version=plan.vers…` | Lưu vào `updated` kết quả của lời gọi `apply_confirmed(owner, ApplySwap(plan_id=plan.id, base_version=plan.version, proposal_id=pending['i…`. |
| [740](../ai-service/rag_app/meal_chat.py#L740) | `except MealServiceError as error:` | Đón lỗi `MealServiceError` và gán lỗi vào `error`, rồi chạy phần xử lý bên dưới. |
| [741](../ai-service/rag_app/meal_chat.py#L741) | `return error_reply(error, payload=payload)` | Kết thúc hàm và trả kết quả của lời gọi `error_reply(error, payload=payload)`. |
| [742](../ai-service/rag_app/meal_chat.py#L742) | `payload.update(plan=updated.plan.model_dump(mode="json"), view="applied")` | Gộp các giá trị mới và ghi đè khóa đã có bằng `payload.update(plan=updated.plan.model_dump(mode='json'), view='applied')`. |
| [743](../ai-service/rag_app/meal_chat.py#L743) | `payload["context"]["plan_version"] = updated.plan.version` | Gán `payload['context']['plan_version']` bằng `updated.plan.version`. |
| [744–745](../ai-service/rag_app/meal_chat.py#L744) | `return MealReply(f"Đã áp dụng phương án bạn vừa xác nhận. Thực đơn ngày {plan.date…` | Kết thúc hàm và trả đối tượng `MealReply(f'Đã áp dụng phương án bạn vừa xác nhận. Thực đơn ngày {plan.date:%d/%m/%Y} hiện là phiên…`. |
| [746](../ai-service/rag_app/meal_chat.py#L746) | `payload["pending"] = pending` | Gán `payload['pending']` bằng `pending`. |
| [747](../ai-service/rag_app/meal_chat.py#L747) | `return MealReply("Chưa nhé, phương án vẫn đang chờ. Bạn bấm Áp dụng trên thẻ xem t…` | Kết thúc hàm và trả đối tượng `MealReply('Chưa nhé, phương án vẫn đang chờ. Bạn bấm Áp dụng trên thẻ xem trước để lưu thay đổi.',…`. |
| [748](../ai-service/rag_app/meal_chat.py#L748) | `if pending and plan.version == pending.get("baseVersion"):` | Chạy nhánh thụt vào bên dưới khi `pending` có giá trị được Python coi là đúng và `plan.version` bằng `pending.get('baseVersion')`. |
| [749](../ai-service/rag_app/meal_chat.py#L749) | `return MealReply("Phương án xem trước đã hết hạn. Bạn có thể yêu cầu một phương án…` | Kết thúc hàm và trả đối tượng `MealReply('Phương án xem trước đã hết hạn. Bạn có thể yêu cầu một phương án mới để xem và áp dụng.'…`. |
| [750](../ai-service/rag_app/meal_chat.py#L750) | `return MealReply(f"Thực đơn đang lưu là phiên bản {plan.version}. Hiện cuộc trò ch…` | Kết thúc hàm và trả đối tượng `MealReply(f'Thực đơn đang lưu là phiên bản {plan.version}. Hiện cuộc trò chuyện không có phương án…`. |
| [751](../ai-service/rag_app/meal_chat.py#L751) | `if task == "capabilities":` | Chạy nhánh thụt vào bên dưới khi `task` bằng `'capabilities'`. |
| [752](../ai-service/rag_app/meal_chat.py#L752) | `if snapshot.data_mode == "http":` | Chạy nhánh thụt vào bên dưới khi `snapshot.data_mode` bằng `'http'`. |
| [753](../ai-service/rag_app/meal_chat.py#L753) | `return MealReply("Bạn có thể nhắn “Tạo thực đơn cho ngày mai”, xem từng bữa, tra d…` | Kết thúc hàm và trả đối tượng `MealReply('Bạn có thể nhắn “Tạo thực đơn cho ngày mai”, xem từng bữa, tra dinh dưỡng và nguyên liệu…`. |
| [754](../ai-service/rag_app/meal_chat.py#L754) | `if plan.catalog_version == "named-demo-v1":` | Chạy nhánh thụt vào bên dưới khi `plan.catalog_version` bằng `'named-demo-v1'`. |
| [755](../ai-service/rag_app/meal_chat.py#L755) | `return MealReply("Bạn có thể xem các bữa, hỏi số dinh dưỡng hoặc nguồn của từng mó…` | Kết thúc hàm và trả đối tượng `MealReply('Bạn có thể xem các bữa, hỏi số dinh dưỡng hoặc nguồn của từng món. Bản minh họa hiện chư…`. |
| [756](../ai-service/rag_app/meal_chat.py#L756) | `return MealReply("Mình giúp bạn xem thực đơn đang lưu, hỏi số liệu và thành phần m…` | Kết thúc hàm và trả đối tượng `MealReply('Mình giúp bạn xem thực đơn đang lưu, hỏi số liệu và thành phần món ăn, rồi xem trước phư…`. |
| [757](../ai-service/rag_app/meal_chat.py#L757) | `if task == "price":` | Chạy nhánh thụt vào bên dưới khi `task` bằng `'price'`. |
| [758](../ai-service/rag_app/meal_chat.py#L758) | `return MealReply("Danh mục món chưa có giá. Mình chưa tính được chi phí của thực đ…` | Kết thúc hàm và trả đối tượng `MealReply('Danh mục món chưa có giá. Mình chưa tính được chi phí của thực đơn này. Bạn có thể hỏi d…`. |
| [759](../ai-service/rag_app/meal_chat.py#L759) | `if task == "shopping_location":` | Chạy nhánh thụt vào bên dưới khi `task` bằng `'shopping_location'`. |
| [760](../ai-service/rag_app/meal_chat.py#L760) | `return MealReply('Open the shopping list for this plan using the link below. You c…` | Kết thúc hàm và trả đối tượng `MealReply('Open the shopping list for this plan using the link below. You can also find “Danh sách…`. |
| [761](../ai-service/rag_app/meal_chat.py#L761) | `if task == "shopping":` | Chạy nhánh thụt vào bên dưới khi `task` bằng `'shopping'`. |
| [762](../ai-service/rag_app/meal_chat.py#L762) | `scope = items if meals or named else plan.items` | Lưu vào `scope` `items` khi `meals` có giá trị được Python coi là đúng hoặc `named` có giá trị được Python coi là đúng, ngược lại lấy `plan.items`. |
| [763](../ai-service/rag_app/meal_chat.py#L763) | `names = list(dict.fromkeys(ingredient.name for item in scope for ingredient in ite…` | Lưu vào `names` kết quả của lời gọi `list(dict.fromkeys((ingredient.name for item in scope for ingredient in item.ingredients)))`. |
| [764](../ai-service/rag_app/meal_chat.py#L764) | `if english:` | Chạy nhánh thụt vào bên dưới khi `english` có giá trị được Python coi là đúng. |
| [765](../ai-service/rag_app/meal_chat.py#L765) | `if not names:` | Chạy nhánh thụt vào bên dưới khi `names` rỗng hoặc sai theo cách Python đánh giá. |
| [766](../ai-service/rag_app/meal_chat.py#L766) | `return MealReply("The selected dishes have no ingredient list to use for shopping.…` | Kết thúc hàm và trả đối tượng `MealReply('The selected dishes have no ingredient list to use for shopping.', payload, status='insu…`. |
| [767](../ai-service/rag_app/meal_chat.py#L767) | `answer = f"Shopping list for {plan.date:%d/%m/%Y}:\n" + "\n".join(f"• {name}" for…` | Lưu vào `answer` `f'Shopping list for {plan.date:%d/%m/%Y}:\n'` cộng hoặc nối với `'\n'.join((f'• {name}' for name in names))`. |
| [768](../ai-service/rag_app/meal_chat.py#L768) | `if any(not item.ingredients_complete for item in scope):` | Chạy nhánh thụt vào bên dưới khi `any((not item.ingredients_complete for item in scope))` cho kết quả đúng hoặc tìm được dữ liệu. |
| [769](../ai-service/rag_app/meal_chat.py#L769) | `answer += "\nSome dishes have incomplete ingredient lists."` | Cập nhật ngay `answer` bằng cách cộng hoặc nối với `'\nSome dishes have incomplete ingredient lists.'`. |
| [770](../ai-service/rag_app/meal_chat.py#L770) | `return MealReply(answer, payload)` | Kết thúc hàm và trả đối tượng `MealReply(answer, payload)`. |
| [771](../ai-service/rag_app/meal_chat.py#L771) | `if not names:` | Chạy nhánh thụt vào bên dưới khi `names` rỗng hoặc sai theo cách Python đánh giá. |
| [772](../ai-service/rag_app/meal_chat.py#L772) | `return MealReply("Các món đang chọn chưa có danh sách nguyên liệu để lập danh sách…` | Kết thúc hàm và trả đối tượng `MealReply('Các món đang chọn chưa có danh sách nguyên liệu để lập danh sách đi chợ.', payload, stat…`. |
| [773](../ai-service/rag_app/meal_chat.py#L773) | `subject = " và ".join(LABELS[meal].lower() for meal in meals) if meals else "thực…` | Lưu vào `subject` `' và '.join((LABELS[meal].lower() for meal in meals))` khi `meals` có giá trị được Python coi là đúng, ngược lại lấy `'thực đơn'`. |
| [774](../ai-service/rag_app/meal_chat.py#L774) | `answer = f"Nguyên liệu cần mua cho {subject} ngày {plan.date:%d/%m/%Y}: " + ", ".j…` | Lưu vào `answer` `f'Nguyên liệu cần mua cho {subject} ngày {plan.date:%d/%m/%Y}: ' + ',…` nối với `'.'`. |
| [775](../ai-service/rag_app/meal_chat.py#L775) | `if any(not item.ingredients_complete for item in scope):` | Chạy nhánh thụt vào bên dưới khi `any((not item.ingredients_complete for item in scope))` cho kết quả đúng hoặc tìm được dữ liệu. |
| [776](../ai-service/rag_app/meal_chat.py#L776) | `answer += " Một số món chưa có danh sách nguyên liệu đầy đủ."` | Cập nhật ngay `answer` bằng cách cộng hoặc nối với `' Một số món chưa có danh sách nguyên liệu đầy đủ.'`. |
| [777](../ai-service/rag_app/meal_chat.py#L777) | `return MealReply(answer, payload)` | Kết thúc hàm và trả đối tượng `MealReply(answer, payload)`. |
| [778](../ai-service/rag_app/meal_chat.py#L778) | `if task == "profile":` | Chạy nhánh thụt vào bên dưới khi `task` bằng `'profile'`. |
| [779](../ai-service/rag_app/meal_chat.py#L779) | `if snapshot.data_mode == "http":` | Chạy nhánh thụt vào bên dưới khi `snapshot.data_mode` bằng `'http'`. |
| [780](../ai-service/rag_app/meal_chat.py#L780) | `return MealReply("Mình đang dùng hồ sơ bạn đã lưu để đọc thực đơn. Bạn có thể sửa…` | Kết thúc hàm và trả đối tượng `MealReply('Mình đang dùng hồ sơ bạn đã lưu để đọc thực đơn. Bạn có thể sửa thông tin cá nhân, dị ứn…`. |
| [781](../ai-service/rag_app/meal_chat.py#L781) | `return MealReply(f"Mình đang đọc hồ sơ phiên bản {profile.profile_version} gắn với…` | Kết thúc hàm và trả đối tượng `MealReply(f'Mình đang đọc hồ sơ phiên bản {profile.profile_version} gắn với thực đơn này. Hồ sơ và…`. |
| [782](../ai-service/rag_app/meal_chat.py#L782) | `if task == "missing_value":` | Chạy nhánh thụt vào bên dưới khi `task` bằng `'missing_value'`. |
| [783](../ai-service/rag_app/meal_chat.py#L783) | `return MealReply("Không nhé. Ô chưa có dữ liệu khác với số 0, nên mình sẽ ghi rõ l…` | Kết thúc hàm và trả đối tượng `MealReply('Không nhé. Ô chưa có dữ liệu khác với số 0, nên mình sẽ ghi rõ là chưa biết và chưa kết…`. |
| [784](../ai-service/rag_app/meal_chat.py#L784) | `if task == "summary" or task == "rephrase" and previous_view != "explain":` | Chạy nhánh thụt vào bên dưới khi `task` bằng `'summary'` hoặc (`task` bằng `'rephrase'` và `previous_view` khác `'explain'`). |
| [785](../ai-service/rag_app/meal_chat.py#L785) | `count, energy = len({item.meal_type for item in plan.items}), plan.totals.energy_k…` | Lưu vào `(count, energy)` bộ giá trị `(len({item.meal_type for item in plan.items}), plan.totals.energy_kcal)`. |
| [786](../ai-service/rag_app/meal_chat.py#L786) | `summary = f"Thực đơn mẫu này có {count} bữa" + (f", tổng {number(energy)} kcal." i…` | Lưu vào `summary` `f'Thực đơn mẫu này có {count} bữa' + (f', tổng {number(energy)} kcal.…` cộng hoặc nối với `' Bạn có thể hỏi về từng món và số dinh dưỡng; lượng ăn chưa được cá…`. |
| [787–789](../ai-service/rag_app/meal_chat.py#L787) | `return MealReply(summary if snapshot.data_mode == "mock" else` | Kết thúc hàm và trả đối tượng `MealReply(summary if snapshot.data_mode == 'mock' else f'Thực đơn ngày {plan.date:%d/%m/%Y} có {cou…`. |
| [790](../ai-service/rag_app/meal_chat.py#L790) | `if task == "swap" and plan.catalog_version == "named-demo-v1" and re.search(ALTERN…` | Chạy nhánh thụt vào bên dưới khi `task` bằng `'swap'` và `plan.catalog_version` bằng `'named-demo-v1'` và `text` có đoạn khớp mẫu `ALTERNATIVE`. |
| [791](../ai-service/rag_app/meal_chat.py#L791) | `current = items or plan.items` | Lưu vào `current` giá trị đầu dùng được khi xét lần lượt `items`, `plan.items`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [792](../ai-service/rag_app/meal_chat.py#L792) | `when = LABELS[meals[0]] if len(meals) == 1 else "Thực đơn"` | Lưu vào `when` `LABELS[meals[0]]` khi `len(meals)` bằng `1`, ngược lại lấy `'Thực đơn'`. |
| [793](../ai-service/rag_app/meal_chat.py#L793) | `names = ", ".join(item.name for item in current)` | Lưu vào `names` kết quả nối các chuỗi bằng dấu phân cách đã chọn qua `', '.join((item.name for item in current))`. |
| [794–798](../ai-service/rag_app/meal_chat.py#L794) | `return MealReply( f"{when} mẫu đang có {names}. Bản minh họa chưa hỗ trợ đổi món, "` | Kết thúc hàm và trả đối tượng `MealReply(f'{when} mẫu đang có {names}. Bản minh họa chưa hỗ trợ đổi món, nên mình chưa có phương á…`. |
| [797](../ai-service/rag_app/meal_chat.py#L797) | `payload, status="integration_required", cancel_pending=bool(pending),` | ↳ Đưa tham số `status` vào cùng lời gọi. Giá trị là `'integration_required'`. |
| [797](../ai-service/rag_app/meal_chat.py#L797) | `payload, status="integration_required", cancel_pending=bool(pending),` | ↳ Đưa tham số `cancel_pending` vào cùng lời gọi. Giá trị là kết quả đổi giá trị thành đúng hoặc sai qua `bool(pending)`. |

<a id="meal_chat-l799"></a>

#### Chuẩn bị editor cho bản Java hiện hành · dòng 799

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [799–802](../ai-service/rag_app/meal_chat.py#L799) | `if task == "swap" and plan.catalog_version == 'java-catalog-unversioned':` | Đây là nhánh điều chỉnh món cho định dạng snapshot Java hiện dùng. Nó chuẩn bị các món chọn và tiêu chí mà editor cần hiểu. |
| [803](../ai-service/rag_app/meal_chat.py#L803) | `if not context.plan_id:` | Chạy nhánh thụt vào bên dưới khi `context.plan_id` rỗng hoặc sai theo cách Python đánh giá. |
| [804](../ai-service/rag_app/meal_chat.py#L804) | `if english:` | Chạy nhánh thụt vào bên dưới khi `english` có giá trị được Python coi là đúng. |
| [805](../ai-service/rag_app/meal_chat.py#L805) | `return MealReply("Select a saved meal plan first. Then choose a dish to preview a…` | Kết thúc hàm và trả đối tượng `MealReply('Select a saved meal plan first. Then choose a dish to preview a change.', payload, statu…`. |
| [806](../ai-service/rag_app/meal_chat.py#L806) | `return MealReply('Bạn chọn thực đơn muốn đổi ở đầu trang trước nhé. Sau đó mình sẽ…` | Kết thúc hàm và trả đối tượng `MealReply('Bạn chọn thực đơn muốn đổi ở đầu trang trước nhé. Sau đó mình sẽ hiện các món để bạn chọ…`. |
| [807](../ai-service/rag_app/meal_chat.py#L807) | `candidates = items or plan.items` | Lưu vào `candidates` giá trị đầu dùng được khi xét lần lượt `items`, `plan.items`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [808](../ai-service/rag_app/meal_chat.py#L808) | `excluded = []` | Lưu vào `excluded` danh sách rỗng. |
| [809](../ai-service/rag_app/meal_chat.py#L809) | `dislike = re.search(r"(?:không\s+(?:(?:muốn\|thích)\s+)?(?:ăn\|dùng)\|không\s+thích\|k…` | Lưu vào `dislike` kết quả tìm mẫu `'(?:không\\s+(?:(?:muốn\|thích)\\s+)?(?:ăn\|dùng)\|không\\s+thích\|khong\\s+(?:(?:muon\|thich)\\s+)…` ở bất kỳ vị trí nào trong `swap_message`. |
| [810](../ai-service/rag_app/meal_chat.py#L810) | `if dislike:` | Chạy nhánh thụt vào bên dưới khi `dislike` có giá trị được Python coi là đúng. |
| [811](../ai-service/rag_app/meal_chat.py#L811) | `term = re.split(r"\s+(?:vào\|buổi\|bữa\|hôm\|nữa\|trong\|vao\|buoi\|bua\|hom\|nua\|trong)\b\|[…` | Lưu vào `term` kết quả bỏ khoảng trắng hai đầu theo mặc định qua `re.split('\\s+(?:vào\|buổi\|bữa\|hôm\|nữa\|trong\|vao\|buoi\|bua\|hom\|nua\|trong)\\b\|[,;.!?]', dislike[1], ma…`. |
| [812](../ai-service/rag_app/meal_chat.py#L812) | `if term:` | Chạy nhánh thụt vào bên dưới khi `term` có giá trị được Python coi là đúng. |
| [813](../ai-service/rag_app/meal_chat.py#L813) | `excluded = [term]` | Lưu vào `excluded` danh sách `[term]`. |
| [814–817](../ai-service/rag_app/meal_chat.py#L814) | `matching = [item for item in candidates if any( re.search(r"(?<!\w)"+re.escape(fol…` | Lưu vào `matching` danh sách tạo từ giá trị `item` khi duyệt `item` trong `candidates` và chỉ lấy phần thỏa `any((re.search('(?<!\\w)' + re.escape(fold(term) if term.isascii() el…` cho kết quả đúng hoặc tìm được dữ liệu. |
| [818](../ai-service/rag_app/meal_chat.py#L818) | `if matching:` | Chạy nhánh thụt vào bên dưới khi `matching` có giá trị được Python coi là đúng. |
| [819](../ai-service/rag_app/meal_chat.py#L819) | `candidates = matching` | Gán `candidates` bằng `matching`. |
| [820](../ai-service/rag_app/meal_chat.py#L820) | `elif not items or len(items) > 1:` | Chạy nhánh thụt vào bên dưới khi `items` rỗng hoặc sai theo cách Python đánh giá hoặc `len(items)` lớn hơn `1`. |
| [821](../ai-service/rag_app/meal_chat.py#L821) | `return MealReply("Mình chưa xác định được món có thành phần bạn nêu trong bữa đã c…` | Kết thúc hàm và trả đối tượng `MealReply('Mình chưa xác định được món có thành phần bạn nêu trong bữa đã chọn. Bạn cho mình tên mó…`. |
| [822](../ai-service/rag_app/meal_chat.py#L822) | `amount = change.amount if change else None` | Lưu vào `amount` `change.amount` khi `change` có giá trị được Python coi là đúng, ngược lại lấy `None`. |
| [823](../ai-service/rag_app/meal_chat.py#L823) | `if change.unknown or change.numeric_nutrient or (change.exclusion and not excluded…` | Chạy nhánh thụt vào bên dưới khi `change.unknown` có giá trị được Python coi là đúng hoặc `change.numeric_nutrient` có giá trị được Python coi là đúng hoặc (`change.exclusion` có giá trị được Python coi là đúng và `excluded` rỗng hoặc sai theo cách Python đánh giá). |
| [824](../ai-service/rag_app/meal_chat.py#L824) | `return MealReply("Mình chưa thể kiểm tra đầy đủ điều kiện bạn vừa nêu khi đổi món.…` | Kết thúc hàm và trả đối tượng `MealReply('Mình chưa thể kiểm tra đầy đủ điều kiện bạn vừa nêu khi đổi món. Bạn có thể chọn món tha…`. |
| [825](../ai-service/rag_app/meal_chat.py#L825) | `if amount and amount[1] != "serving":` | Chạy nhánh thụt vào bên dưới khi `amount` có giá trị được Python coi là đúng và `amount[1]` khác `'serving'`. |
| [826](../ai-service/rag_app/meal_chat.py#L826) | `return MealReply("Thực đơn này lưu khẩu phần theo suất. Bạn muốn đổi thành bao nhi…` | Kết thúc hàm và trả đối tượng `MealReply('Thực đơn này lưu khẩu phần theo suất. Bạn muốn đổi thành bao nhiêu suất?', payload, stat…`. |
| [827](../ai-service/rag_app/meal_chat.py#L827) | `if (amount and not 0.5 <= amount[0] <= 3) or (change.relative_amount is not None a…` | Chạy nhánh thụt vào bên dưới khi (`amount` có giá trị được Python coi là đúng và điều kiện `0.5 <= amount[0] <= 3` sai) hoặc (`change.relative_amount` khác giá trị `None` và `change.relative_amount` nhỏ hơn hoặc bằng `0`). |
| [828](../ai-service/rag_app/meal_chat.py#L828) | `return MealReply("Khẩu phần cần nằm trong khoảng 0,5 đến 3 suất. Bạn muốn chỉnh th…` | Kết thúc hàm và trả đối tượng `MealReply('Khẩu phần cần nằm trong khoảng 0,5 đến 3 suất. Bạn muốn chỉnh thành bao nhiêu suất?', pa…`. |
| [829–830](../ai-service/rag_app/meal_chat.py#L829) | `keys = {"energy_kcal": "energyKcal", "protein_g": "proteinG", "fat_g": "fatG",` | Lưu vào `keys` từ điển gồm 6 mục. Các mục dài có chú giải ngay dưới. |
| [831–842](../ai-service/rag_app/meal_chat.py#L831) | `payload['editor'] = {'planId': plan.id, 'baseVersion': plan.version,` | Tạo trường `editor` gồm mã, phiên bản gốc và thông tin lựa chọn. Frontend kiểm lại mã và phiên bản trước khi mở modal dùng API Java. |
| [832](../ai-service/rag_app/meal_chat.py#L832) | `'itemIds': [item.id for item in candidates], 'instruction': swap_message,` | ↳ Trường `'itemIds'` nhận danh sách tạo từ giá trị `item.id` khi duyệt `item` trong `candidates`. |
| [832](../ai-service/rag_app/meal_chat.py#L832) | `'itemIds': [item.id for item in candidates], 'instruction': swap_message,` | ↳ Trường `'instruction'` nhận `swap_message`. |
| [833](../ai-service/rag_app/meal_chat.py#L833) | `'excludedTerms': excluded,` | ↳ Trường `'excludedTerms'` nhận `excluded`. |
| [834](../ai-service/rag_app/meal_chat.py#L834) | `**({'keepDish': True} if change.keep_recipe else {}),` | ↳ Gộp các trường có trong `{'keepDish': True} if change.keep_recipe else {}` vào đối tượng này. |
| [835–836](../ai-service/rag_app/meal_chat.py#L835) | `**({'replaceDish': True} if not change.keep_recipe and (change.dish or dislike or` | ↳ Gộp các trường có trong `{'replaceDish': True} if not change.keep_recipe and (change.dish or d…` vào đối tượng này. |
| [837](../ai-service/rag_app/meal_chat.py#L837) | `**({'servingDirection': change.amount_direction} if change.amount_direction else {…` | ↳ Gộp các trường có trong `{'servingDirection': change.amount_direction} if change.amount_direct…` vào đối tượng này. |
| [838](../ai-service/rag_app/meal_chat.py#L838) | `**({'servingFactor': float(change.relative_amount)} if change.relative_amount is n…` | ↳ Gộp các trường có trong `{'servingFactor': float(change.relative_amount)} if change.relative_a…` vào đối tượng này. |
| [839–840](../ai-service/rag_app/meal_chat.py#L839) | `**({'nutrientDirections': {keys[key]: direction for key, direction in change.nutri…` | ↳ Gộp các trường có trong `{'nutrientDirections': {keys[key]: direction for key, direction in ch…` vào đối tượng này. |
| [841](../ai-service/rag_app/meal_chat.py#L841) | `**({'preferredTerms': [reference.replacement]} if reference and change and change.…` | ↳ Gộp các trường có trong `{'preferredTerms': [reference.replacement]} if reference and change a…` vào đối tượng này. |
| [842](../ai-service/rag_app/meal_chat.py#L842) | `**({'requestedServings': float(amount[0])} if amount and amount[1] == 'serving' el…` | ↳ Gộp các trường có trong `{'requestedServings': float(amount[0])} if amount and amount[1] == 's…` vào đối tượng này. |
| [843](../ai-service/rag_app/meal_chat.py#L843) | `payload['choices'] = []` | Lưu vào `payload['choices']` danh sách rỗng. |
| [844](../ai-service/rag_app/meal_chat.py#L844) | `if len(candidates) == 1:` | Chạy nhánh thụt vào bên dưới khi `len(candidates)` bằng `1`. |
| [845](../ai-service/rag_app/meal_chat.py#L845) | `payload["context"].update(item_id=candidates[0].id, meal_type=candidates[0].meal_t…` | Gộp các giá trị mới và ghi đè khóa đã có bằng `payload['context'].update(item_id=candidates[0].id, meal_type=candidates[0].meal_type)`. |
| [846](../ai-service/rag_app/meal_chat.py#L846) | `if english:` | Chạy nhánh thụt vào bên dưới khi `english` có giá trị được Python coi là đúng. |
| [847–848](../ai-service/rag_app/meal_chat.py#L847) | `portion_only = change.keep_recipe or bool(re.search(r"\b(?:portion\|serving)(?: siz…` | Lưu vào `portion_only` giá trị đầu dùng được khi xét lần lượt `change.keep_recipe`, `bool(re.search('\\b(?:portion\|serving)(?: size)?\\b', fold(swap_message))…`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [849](../ai-service/rag_app/meal_chat.py#L849) | `if portion_only:` | Chạy nhánh thụt vào bên dưới khi `portion_only` có giá trị được Python coi là đúng. |
| [850](../ai-service/rag_app/meal_chat.py#L850) | `payload["editor"]["keepDish"] = True` | Lưu vào `payload['editor']['keepDish']` `True`. |
| [851](../ai-service/rag_app/meal_chat.py#L851) | `scope = f" at {labels[meals[0]].lower()}" if len(meals) == 1 else ""` | Lưu vào `scope` `f' at {labels[meals[0]].lower()}'` khi `len(meals)` bằng `1`, ngược lại lấy `''`. |
| [852–857](../ai-service/rag_app/meal_chat.py#L852) | `return MealReply( f"Select a dish{scope} below. "` | Kết thúc hàm và trả đối tượng `MealReply(f'Select a dish{scope} below. ' + ('Adjust its serving size.' if portion_only else 'Choos…`. |
| [856](../ai-service/rag_app/meal_chat.py#L856) | `payload, cancel_pending=bool(previous_editor or pending),` | ↳ Đưa tham số `cancel_pending` vào cùng lời gọi. Giá trị là kết quả đổi giá trị thành đúng hoặc sai qua `bool(previous_editor or pending)`. |
| [858](../ai-service/rag_app/meal_chat.py#L858) | `subject = f'món {candidates[0].name} ở {LABELS[candidates[0].meal_type].lower()}'…` | Lưu vào `subject` `f'món {candidates[0].name} ở {LABELS[candidates[0].meal_type].lower()…` khi `len(candidates)` bằng `1`, ngược lại lấy `'món muốn thay trong danh sách bên dưới'`. |
| [859](../ai-service/rag_app/meal_chat.py#L859) | `return MealReply(f"Mình hiểu bạn muốn đổi {subject}. Chọn món hoặc khẩu phần thay…` | Kết thúc hàm và trả đối tượng `MealReply(f'Mình hiểu bạn muốn đổi {subject}. Chọn món hoặc khẩu phần thay thế để xem trước. Sau kh…`. |
| [860](../ai-service/rag_app/meal_chat.py#L860) | `if english and task == "ingredients":` | Chạy nhánh thụt vào bên dưới khi `english` có giá trị được Python coi là đúng và `task` bằng `'ingredients'`. |
| [861](../ai-service/rag_app/meal_chat.py#L861) | `rows = []` | Lưu vào `rows` danh sách rỗng. |
| [862](../ai-service/rag_app/meal_chat.py#L862) | `scoped = items or plan.items` | Lưu vào `scoped` giá trị đầu dùng được khi xét lần lượt `items`, `plan.items`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [863](../ai-service/rag_app/meal_chat.py#L863) | `for item in scoped:` | Lần lượt lấy `item` từ `scoped` và chạy cùng khối lệnh cho mỗi lượt. |
| [864](../ai-service/rag_app/meal_chat.py#L864) | `names = ", ".join(ingredient.name for ingredient in item.ingredients)` | Lưu vào `names` kết quả nối các chuỗi bằng dấu phân cách đã chọn qua `', '.join((ingredient.name for ingredient in item.ingredients))`. |
| [865](../ai-service/rag_app/meal_chat.py#L865) | `detail = names or "no ingredient data"` | Lưu vào `detail` giá trị đầu dùng được khi xét lần lượt `names`, `'no ingredient data'`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [866](../ai-service/rag_app/meal_chat.py#L866) | `if names and not item.ingredients_complete:` | Chạy nhánh thụt vào bên dưới khi `names` có giá trị được Python coi là đúng và `item.ingredients_complete` rỗng hoặc sai theo cách Python đánh giá. |
| [867](../ai-service/rag_app/meal_chat.py#L867) | `detail += " (list incomplete)"` | Cập nhật ngay `detail` bằng cách cộng hoặc nối với `' (list incomplete)'`. |
| [868](../ai-service/rag_app/meal_chat.py#L868) | `rows.append(f"• {item.name}: {detail}")` | Thêm một phần tử vào cuối danh sách bằng `rows.append(f'• {item.name}: {detail}')`. |
| [869–870](../ai-service/rag_app/meal_chat.py#L869) | `return MealReply("Ingredients in the saved plan:\n" + "\n".join(rows), payload,` | Kết thúc hàm và trả đối tượng `MealReply('Ingredients in the saved plan:\n' + '\n'.join(rows), payload, status='answered' if any((…`. |
| [871](../ai-service/rag_app/meal_chat.py#L871) | `if task == "ingredients" and snapshot.data_mode == "http" and len(meals) == 1 and…` | Chạy nhánh thụt vào bên dưới khi `task` bằng `'ingredients'` và `snapshot.data_mode` bằng `'http'` và `len(meals)` bằng `1` và `len(items)` lớn hơn `1` và `named` rỗng hoặc sai theo cách Python đánh giá. |
| [872](../ai-service/rag_app/meal_chat.py#L872) | `rows = []` | Lưu vào `rows` danh sách rỗng. |
| [873](../ai-service/rag_app/meal_chat.py#L873) | `for item in items:` | Lần lượt lấy `item` từ `items` và chạy cùng khối lệnh cho mỗi lượt. |
| [874](../ai-service/rag_app/meal_chat.py#L874) | `names = ", ".join(ingredient.name for ingredient in item.ingredients)` | Lưu vào `names` kết quả nối các chuỗi bằng dấu phân cách đã chọn qua `', '.join((ingredient.name for ingredient in item.ingredients))`. |
| [875](../ai-service/rag_app/meal_chat.py#L875) | `detail = names if item.ingredients_complete else (names + " (danh sách còn thiếu)"…` | Lưu vào `detail` `names` khi `item.ingredients_complete` có giá trị được Python coi là đúng, ngược lại lấy `names + ' (danh sách còn thiếu)' if names else 'chưa có danh sách'`. |
| [876](../ai-service/rag_app/meal_chat.py#L876) | `rows.append(f"• {item.name}: {detail}.")` | Thêm một phần tử vào cuối danh sách bằng `rows.append(f'• {item.name}: {detail}.')`. |
| [877](../ai-service/rag_app/meal_chat.py#L877) | `return MealReply(f"Nguyên liệu {LABELS[meals[0]].lower()} ngày {plan.date:%d/%m/%Y…` | Kết thúc hàm và trả đối tượng `MealReply(f'Nguyên liệu {LABELS[meals[0]].lower()} ngày {plan.date:%d/%m/%Y}:\n' + '\n'.join(rows),…`. |
| [878](../ai-service/rag_app/meal_chat.py#L878) | `if task in {"swap", "ingredients", "source", "basis", "portion"} and len(items) !=…` | Nếu thao tác cần đúng một món mà đang có nhiều lựa chọn, trả danh sách và câu hỏi để xác định đúng món trước. |
| [879](../ai-service/rag_app/meal_chat.py#L879) | `choices = items or plan.items` | Lưu vào `choices` giá trị đầu dùng được khi xét lần lượt `items`, `plan.items`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [880](../ai-service/rag_app/meal_chat.py#L880) | `payload["choices"] = [{"itemId": item.id, "label": f"{LABELS[item.meal_type]} · {i…` | Lưu vào `payload['choices']` danh sách tạo từ giá trị `{'itemId': item.id, 'label': f'{LABELS[item.meal_type]} · {item.name}…` khi duyệt `item` trong `choices`. |
| [881](../ai-service/rag_app/meal_chat.py#L881) | `payload["choiceInstruction"] = swap_message` | Gán `payload['choiceInstruction']` bằng `swap_message`. |
| [882](../ai-service/rag_app/meal_chat.py#L882) | `question = "Bạn muốn đổi món nào?" if task == "swap" else "Bạn muốn xem thông tin…` | Lưu vào `question` `'Bạn muốn đổi món nào?'` khi `task` bằng `'swap'`, ngược lại lấy `'Bạn muốn xem thông tin của món nào?'`. |
| [883–884](../ai-service/rag_app/meal_chat.py#L883) | `return MealReply(question + " Chọn một món bên dưới nhé.", payload, status="needs_…` | Kết thúc hàm và trả đối tượng `MealReply(question + ' Chọn một món bên dưới nhé.', payload, status='needs_clarification', cancel_p…`. |
| [885](../ai-service/rag_app/meal_chat.py#L885) | `if task in {"source", "basis", "portion"}:` | Xử lý các tác vụ đọc một món như nguồn, cơ sở tính và khẩu phần, sau khi đã xác định món ở bước trước. |
| [886](../ai-service/rag_app/meal_chat.py#L886) | `item = items[0]` | Lưu vào `item` phần tử có khóa hoặc chỉ số `0` trong `items`. |
| [887](../ai-service/rag_app/meal_chat.py#L887) | `if task == "source":` | Chạy nhánh thụt vào bên dưới khi `task` bằng `'source'`. |
| [888](../ai-service/rag_app/meal_chat.py#L888) | `answer = "Số của món này lấy từ ví dụ trong tài liệu recom.docx để thử ứng dụng, c…` | Lưu vào `answer` `'Số của món này lấy từ ví dụ trong tài liệu recom.docx để thử ứng dụn…` khi `snapshot.data_mode` bằng `'mock'` và `plan.catalog_version` khác `'named-demo-v1'`, ngược lại lấy `'Nguồn số liệu được lưu cùng món này: ' + '; '.join(item.source_refs)`. |
| [889](../ai-service/rag_app/meal_chat.py#L889) | `elif task == "basis":` | Chạy nhánh thụt vào bên dưới khi `task` bằng `'basis'`. |
| [890](../ai-service/rag_app/meal_chat.py#L890) | `states = {"cooked": "khối lượng đã nấu chín", "raw": "khối lượng nguyên liệu sống"…` | Lưu vào `states` từ điển có `'cooked'` lấy từ `'khối lượng đã nấu chín'`, `'raw'` lấy từ `'khối lượng nguyên liệu sống'`, `'ready_to_eat'` lấy từ `'lượng ăn ngay'`, `'unknown'` lấy từ `'chưa xác định là sống hay chín'`. |
| [891](../ai-service/rag_app/meal_chat.py#L891) | `answer = f"Phần ăn này được ghi là {states[item.state]}. " + ("Vì vậy mình chưa th…` | Lưu vào `answer` `f'Phần ăn này được ghi là {states[item.state]}. '` cộng hoặc nối với `'Vì vậy mình chưa thể dùng số của một suất để tính cho gram nguyên li…`. |
| [892](../ai-service/rag_app/meal_chat.py#L892) | `else:` | Chạy nhánh này khi điều kiện hoặc các nhánh ở trên không chọn khối khác. |
| [893](../ai-service/rag_app/meal_chat.py#L893) | `asking_grams = re.search(r"\b(?:gram\|gam\|bao nhieu g\|may g)\b", text)` | Lưu vào `asking_grams` kết quả tìm mẫu `'\\b(?:gram\|gam\|bao nhieu g\|may g)\\b'` ở bất kỳ vị trí nào trong `text`. |
| [894](../ai-service/rag_app/meal_chat.py#L894) | `answer = f"Phần {item.name} đang lưu là {portion(item)}."` | Lưu vào `answer` chuỗi định dạng `f'Phần {item.name} đang lưu là {portion(item)}.'` có chèn `item.name`, `portion(item)`. |
| [895](../ai-service/rag_app/meal_chat.py#L895) | `if asking_grams and item.unit != "g":` | Chạy nhánh thụt vào bên dưới khi `asking_grams` có giá trị được Python coi là đúng và `item.unit` khác `'g'`. |
| [896](../ai-service/rag_app/meal_chat.py#L896) | `answer += " Mình chưa có khối lượng tính bằng gram cho phần ăn này."` | Cập nhật ngay `answer` bằng cách cộng hoặc nối với `' Mình chưa có khối lượng tính bằng gram cho phần ăn này.'`. |
| [897](../ai-service/rag_app/meal_chat.py#L897) | `prior_item = by_id.get(previous_context.get('item_id')) if previous_context.get('p…` | Lưu vào `prior_item` `by_id.get(previous_context.get('item_id'))` khi `previous_context.get('plan_id')` bằng `plan.id`, ngược lại lấy `None`. |
| [898](../ai-service/rag_app/meal_chat.py#L898) | `if prior_item and prior_item.id != item.id and re.search(r'\b(?:cung\|giong\|khac) l…` | Chạy nhánh thụt vào bên dưới khi `prior_item` có giá trị được Python coi là đúng và `prior_item.id` khác `item.id` và `text` có đoạn khớp mẫu `'\\b(?:cung\|giong\|khac) loai\\b'`. |
| [899](../ai-service/rag_app/meal_chat.py#L899) | `relation = 'Cùng loại với' if prior_item.recipe_id == item.recipe_id else 'Khác lo…` | Lưu vào `relation` `'Cùng loại với'` khi `prior_item.recipe_id` bằng `item.recipe_id`, ngược lại lấy `'Khác loại với'`. |
| [900–901](../ai-service/rag_app/meal_chat.py#L900) | `answer += (f" {relation} {prior_item.name.lower()} ở "` | Cập nhật ngay `answer` bằng cách cộng hoặc nối với chuỗi định dạng `f' {relation} {prior_item.name.lower()} ở {LABELS[prior_item.meal_type].lower()} ({portion(prio…` có chèn `relation`, `prior_item.name.lower()`, `LABELS[prior_item.meal_type].lower()`, `portion(prior_item)`. |
| [902](../ai-service/rag_app/meal_chat.py#L902) | `return MealReply(answer, payload)` | Kết thúc hàm và trả đối tượng `MealReply(answer, payload)`. |

<a id="meal_chat-l903"></a>

#### Đường preview cho adapter có đề xuất · dòng 903

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [903](../ai-service/rag_app/meal_chat.py#L903) | `if task == "swap":` | Đường đề xuất với adapter có khả năng tương ứng. Tạo dự thảo yêu cầu rồi hỏi `preview()` ở dưới, chưa lưu tại bước này. |
| [904](../ai-service/rag_app/meal_chat.py#L904) | `item = items[0]` | Lưu vào `item` phần tử có khóa hoặc chỉ số `0` trong `items`. |
| [905](../ai-service/rag_app/meal_chat.py#L905) | `if plan.catalog_version == "named-demo-v1":` | Chạy nhánh thụt vào bên dưới khi `plan.catalog_version` bằng `'named-demo-v1'`. |
| [906](../ai-service/rag_app/meal_chat.py#L906) | `hypothetical = named_portion_reply(item, change, payload)` | Lưu vào `hypothetical` kết quả của lời gọi `named_portion_reply(item, change, payload)`. |
| [907](../ai-service/rag_app/meal_chat.py#L907) | `if hypothetical:` | Chạy nhánh thụt vào bên dưới khi `hypothetical` có giá trị được Python coi là đúng. |
| [908](../ai-service/rag_app/meal_chat.py#L908) | `return hypothetical` | Kết thúc hàm và trả `hypothetical`. |
| [909–913](../ai-service/rag_app/meal_chat.py#L909) | `return MealReply( f"Phần đang hiển thị là {portion(item)} {item.name.lower()}. Bản…` | Kết thúc hàm và trả đối tượng `MealReply(f'Phần đang hiển thị là {portion(item)} {item.name.lower()}. Bản minh họa chưa đủ dữ liệu…`. |
| [912](../ai-service/rag_app/meal_chat.py#L912) | `payload, status="integration_required", cancel_pending=bool(pending),` | ↳ Đưa tham số `status` vào cùng lời gọi. Giá trị là `'integration_required'`. |
| [912](../ai-service/rag_app/meal_chat.py#L912) | `payload, status="integration_required", cancel_pending=bool(pending),` | ↳ Đưa tham số `cancel_pending` vào cùng lời gọi. Giá trị là kết quả đổi giá trị thành đúng hoặc sai qua `bool(pending)`. |
| [914](../ai-service/rag_app/meal_chat.py#L914) | `if change.keep_recipe and change.requested_amount(item) is None and not change.exc…` | Chạy nhánh thụt vào bên dưới khi `change.keep_recipe` có giá trị được Python coi là đúng và `change.requested_amount(item)` chính là `None` và `change.exclusion` rỗng hoặc sai theo cách Python đánh giá. |
| [915](../ai-service/rag_app/meal_chat.py#L915) | `direction = {-1: "giảm", 1: "tăng", 0: "chỉnh"}[change.amount_direction]` | Lưu vào `direction` phần tử có khóa hoặc chỉ số `change.amount_direction` trong `{-1: 'giảm', 1: 'tăng', 0: 'chỉnh'}`. |
| [916](../ai-service/rag_app/meal_chat.py#L916) | `question = f"Phần {item.name} đang là {portion(item)}. Bạn muốn {direction} còn ba…` | Lưu vào `question` chuỗi định dạng `f'Phần {item.name} đang là {portion(item)}. Bạn muốn {direction} còn bao nhiêu {UNITS[item.unit…` có chèn `item.name`, `portion(item)`, `direction`, `UNITS[item.unit]`. |
| [917](../ai-service/rag_app/meal_chat.py#L917) | `if change.amount and change.amount[1] != item.unit:` | Chạy nhánh thụt vào bên dưới khi `change.amount` có giá trị được Python coi là đúng và `change.amount[1]` khác `item.unit`. |
| [918](../ai-service/rag_app/meal_chat.py#L918) | `question = f"Món này được lưu theo {UNITS[item.unit]}. Bạn cho mình số lượng theo…` | Lưu vào `question` chuỗi định dạng `f'Món này được lưu theo {UNITS[item.unit]}. Bạn cho mình số lượng theo đơn vị này để kiểm tra n…` có chèn `UNITS[item.unit]`. |
| [919](../ai-service/rag_app/meal_chat.py#L919) | `payload["choiceInstruction"] = swap_message` | Gán `payload['choiceInstruction']` bằng `swap_message`. |
| [920](../ai-service/rag_app/meal_chat.py#L920) | `return MealReply(question, payload, status="needs_clarification", cancel_pending=b…` | Kết thúc hàm và trả đối tượng `MealReply(question, payload, status='needs_clarification', cancel_pending=bool(pending))`. |
| [921](../ai-service/rag_app/meal_chat.py#L921) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [922](../ai-service/rag_app/meal_chat.py#L922) | `proposal = gateway.preview(owner, SwapRequest(plan_id=plan.id, base_version=plan.v…` | `SwapRequest` gửi mã thực đơn, phiên bản, mã món và yêu cầu đổi. Kết quả nhận là đề xuất cần kiểm trước khi cho áp dụng. |
| [923](../ai-service/rag_app/meal_chat.py#L923) | `except MealServiceError as error:` | Đón lỗi `MealServiceError` và gán lỗi vào `error`, rồi chạy phần xử lý bên dưới. |
| [924](../ai-service/rag_app/meal_chat.py#L924) | `if error.code == "NO_FEASIBLE_PLAN" and change.keep_recipe:` | Chạy nhánh thụt vào bên dưới khi `error.code` bằng `'NO_FEASIBLE_PLAN'` và `change.keep_recipe` có giá trị được Python coi là đúng. |
| [925](../ai-service/rag_app/meal_chat.py#L925) | `reply = MealReply(f"Mình chưa tìm được phương án thay đổi phần {item.name} đến lượ…` | Lưu vào `reply` đối tượng `MealReply(f'Mình chưa tìm được phương án thay đổi phần {item.name} đến lượng bạn yêu cầu trong các…`. |
| [926](../ai-service/rag_app/meal_chat.py#L926) | `elif error.code == "NO_FEASIBLE_PLAN" and (change.dish or change.nutrient_directio…` | Chạy nhánh thụt vào bên dưới khi `error.code` bằng `'NO_FEASIBLE_PLAN'` và (`change.dish` có giá trị được Python coi là đúng hoặc `change.nutrient_directions` có giá trị được Python coi là đúng hoặc `change.unknown` có giá trị được Python coi là đúng hoặc `change.exclusion` có giá trị được Python coi là đúng hoặc `change.numeric_nutrient` có giá trị được Python coi là đúng). |
| [927](../ai-service/rag_app/meal_chat.py#L927) | `reply = MealReply(f"Mình chưa tìm được món thay vừa đáp ứng yêu cầu đó, vừa giữ cá…` | Lưu vào `reply` đối tượng `MealReply(f'Mình chưa tìm được món thay vừa đáp ứng yêu cầu đó, vừa giữ các điều kiện của thực đơn.…`. |
| [928](../ai-service/rag_app/meal_chat.py#L928) | `elif error.code == "NO_FEASIBLE_PLAN" and snapshot.data_mode == "mock":` | Chạy nhánh thụt vào bên dưới khi `error.code` bằng `'NO_FEASIBLE_PLAN'` và `snapshot.data_mode` bằng `'mock'`. |
| [929–933](../ai-service/rag_app/meal_chat.py#L929) | `reply = MealReply( f"Bản mẫu chưa có món thay cho {item.name.lower()} ở {LABELS[it…` | Lưu vào `reply` đối tượng `MealReply(f'Bản mẫu chưa có món thay cho {item.name.lower()} ở {LABELS[item.meal_type].lower()}. Ph…`. |
| [932](../ai-service/rag_app/meal_chat.py#L932) | `payload, status="needs_clarification",` | ↳ Đưa tham số `status` vào cùng lời gọi. Giá trị là `'needs_clarification'`. |
| [934](../ai-service/rag_app/meal_chat.py#L934) | `else:` | Chạy nhánh này khi điều kiện hoặc các nhánh ở trên không chọn khối khác. |
| [935](../ai-service/rag_app/meal_chat.py#L935) | `reply = error_reply(error, mock=snapshot.data_mode == "mock", payload=payload)` | Lưu vào `reply` kết quả của lời gọi `error_reply(error, mock=snapshot.data_mode == 'mock', payload=payload)`. |
| [936](../ai-service/rag_app/meal_chat.py#L936) | `reply.cancel_pending = bool(pending)` | Lưu vào `reply.cancel_pending` kết quả đổi giá trị thành đúng hoặc sai qua `bool(pending)`. |
| [937](../ai-service/rag_app/meal_chat.py#L937) | `return reply` | Kết thúc hàm và trả `reply`. |
| [938](../ai-service/rag_app/meal_chat.py#L938) | `payload["proposal"] = proposal.model_dump(mode="json")` | Lưu vào `payload['proposal']` kết quả đổi đối tượng Pydantic thành dữ liệu có thể tuần tự hóa qua `proposal.model_dump(mode='json')`. |
| [939](../ai-service/rag_app/meal_chat.py#L939) | `replacement = next(after for after in proposal.plan.items if after.id == item.id)` | Lưu vào `replacement` kết quả của lời gọi `next((after for after in proposal.plan.items if after.id == item.id))`. |
| [940](../ai-service/rag_app/meal_chat.py#L940) | `fields = [key for key, _ in change.nutrient_directions] or ["energy_kcal"]` | Lưu vào `fields` giá trị đầu dùng được khi xét lần lượt `[key for key, _ in change.nutrient_directions]`, `['energy_kcal']`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [941](../ai-service/rag_app/meal_chat.py#L941) | `payload["nutrientKeys"] = fields` | Gán `payload['nutrientKeys']` bằng `fields`. |
| [942](../ai-service/rag_app/meal_chat.py#L942) | `scope = "Tổng cả ngày" if change.whole_day else LABELS[item.meal_type]` | Lưu vào `scope` `'Tổng cả ngày'` khi `change.whole_day` có giá trị được Python coi là đúng, ngược lại lấy `LABELS[item.meal_type]`. |
| [943](../ai-service/rag_app/meal_chat.py#L943) | `before_values, after_values = (plan.totals, proposal.plan.totals) if change.whole_…` | Lưu vào `(before_values, after_values)` `(plan.totals, proposal.plan.totals)` khi `change.whole_day` có giá trị được Python coi là đúng, ngược lại lấy `(item.nutrients, replacement.nutrients)`. |
| [944–950](../ai-service/rag_app/meal_chat.py#L944) | `differences = [ f"{NUTRIENTS[key][0].lower()} từ {number(getattr(before_values, ke…` | Lưu vào `differences` danh sách tạo từ giá trị `f'{NUTRIENTS[key][0].lower()} từ {number(getattr(before_values, key))…` khi duyệt `key` trong `fields` và chỉ lấy phần thỏa `getattr(before_values, key)` khác giá trị `None` và `getattr(after_values, key)` khác giá trị `None` và `getattr(before_values, key)` khác `getattr(after_values, key)`. |
| [951](../ai-service/rag_app/meal_chat.py#L951) | `label = "Xem trước bản mẫu" if snapshot.data_mode == "mock" else "Xem trước"` | Lưu vào `label` `'Xem trước bản mẫu'` khi `snapshot.data_mode` bằng `'mock'`, ngược lại lấy `'Xem trước'`. |
| [952](../ai-service/rag_app/meal_chat.py#L952) | `if snapshot.data_mode == "mock" and change.keep_recipe and change.requested_amount…` | Chạy nhánh thụt vào bên dưới khi `snapshot.data_mode` bằng `'mock'` và `change.keep_recipe` có giá trị được Python coi là đúng và `change.requested_amount(item)` chính là `None`. |
| [953](../ai-service/rag_app/meal_chat.py#L953) | `label = "Xem trước một mức thử trên bản mẫu"` | Lưu vào `label` `'Xem trước một mức thử trên bản mẫu'`. |
| [954](../ai-service/rag_app/meal_chat.py#L954) | `description = f"{item.name} → {replacement.name}"` | Lưu vào `description` chuỗi định dạng `f'{item.name} → {replacement.name}'` có chèn `item.name`, `replacement.name`. |
| [955](../ai-service/rag_app/meal_chat.py#L955) | `if item.recipe_id == replacement.recipe_id and item.amount != replacement.amount:` | Chạy nhánh thụt vào bên dưới khi `item.recipe_id` bằng `replacement.recipe_id` và `item.amount` khác `replacement.amount`. |
| [956](../ai-service/rag_app/meal_chat.py#L956) | `direction = "xuống" if replacement.amount < item.amount else "lên"` | Lưu vào `direction` `'xuống'` khi `replacement.amount` nhỏ hơn `item.amount`, ngược lại lấy `'lên'`. |
| [957](../ai-service/rag_app/meal_chat.py#L957) | `description = f"{item.name} từ {portion(item)} {direction} {portion(replacement)}"` | Lưu vào `description` chuỗi định dạng `f'{item.name} từ {portion(item)} {direction} {portion(replacement)}'` có chèn `item.name`, `portion(item)`, `direction`, `portion(replacement)`. |
| [958](../ai-service/rag_app/meal_chat.py#L958) | `summary = f"{label} – {description}."` | Lưu vào `summary` chuỗi định dạng `f'{label} – {description}.'` có chèn `label`, `description`. |
| [959](../ai-service/rag_app/meal_chat.py#L959) | `if differences:` | Chạy nhánh thụt vào bên dưới khi `differences` có giá trị được Python coi là đúng. |
| [960](../ai-service/rag_app/meal_chat.py#L960) | `summary += f" {scope} có " + " và ".join(differences) + "."` | Cập nhật ngay `summary` bằng cách cộng hoặc nối với `f' {scope} có ' + ' và '.join(differences)` nối với `'.'`. |
| [961](../ai-service/rag_app/meal_chat.py#L961) | `total_before, total_after = plan.totals.energy_kcal, proposal.plan.totals.energy_k…` | Lưu vào `(total_before, total_after)` bộ giá trị `(plan.totals.energy_kcal, proposal.plan.totals.energy_kcal)`. |
| [962](../ai-service/rag_app/meal_chat.py#L962) | `if not change.whole_day and "energy_kcal" in fields and total_before is not None a…` | Chạy nhánh thụt vào bên dưới khi `change.whole_day` rỗng hoặc sai theo cách Python đánh giá và `'energy_kcal'` nằm trong `fields` và `total_before` khác giá trị `None` và `total_after` khác giá trị `None` và `total_before` khác `total_after`. |
| [963](../ai-service/rag_app/meal_chat.py#L963) | `summary += f" Tổng cả ngày từ {number(total_before)} xuống {number(total_after)} k…` | Cập nhật ngay `summary` bằng cách cộng hoặc nối với `f' Tổng cả ngày từ {number(total_before)} xuống {number(total_after)}…` khi `total_after` nhỏ hơn `total_before`, ngược lại lấy `f' Tổng cả ngày từ {number(total_before)} lên {number(total_after)} k…`. |
| [964–965](../ai-service/rag_app/meal_chat.py#L964) | `return MealReply(summary + " Mình chưa lưu thay đổi. Bấm Áp dụng nếu bạn chọn phươ…` | Kết thúc hàm và trả đối tượng `MealReply(summary + ' Mình chưa lưu thay đổi. Bấm Áp dụng nếu bạn chọn phương án này.', payload, ca…`. |
| [966](../ai-service/rag_app/meal_chat.py#L966) | `if task == "ingredients":` | Chạy nhánh thụt vào bên dưới khi `task` bằng `'ingredients'`. |
| [967](../ai-service/rag_app/meal_chat.py#L967) | `item = items[0]` | Lưu vào `item` phần tử có khóa hoặc chỉ số `0` trong `items`. |
| [968](../ai-service/rag_app/meal_chat.py#L968) | `if not item.ingredients:` | Chạy nhánh thụt vào bên dưới khi `item.ingredients` rỗng hoặc sai theo cách Python đánh giá. |
| [969](../ai-service/rag_app/meal_chat.py#L969) | `return MealReply(f'Chưa có danh sách nguyên liệu của {item.name}. Mình không suy đ…` | Kết thúc hàm và trả đối tượng `MealReply(f'Chưa có danh sách nguyên liệu của {item.name}. Mình không suy đoán thành phần hoặc dị ứ…`. |
| [970](../ai-service/rag_app/meal_chat.py#L970) | `if plan.catalog_version == "named-demo-v1":` | Chạy nhánh thụt vào bên dưới khi `plan.catalog_version` bằng `'named-demo-v1'`. |
| [971](../ai-service/rag_app/meal_chat.py#L971) | `return MealReply(f"Mình có bản ghi dinh dưỡng của {item.name}, nhưng chưa có danh…` | Kết thúc hàm và trả đối tượng `MealReply(f'Mình có bản ghi dinh dưỡng của {item.name}, nhưng chưa có danh sách nguyên liệu đầy đủ…`. |
| [972](../ai-service/rag_app/meal_chat.py#L972) | `return MealReply(f"{item.name} gồm: " + ", ".join(i.name for i in item.ingredients…` | Kết thúc hàm và trả đối tượng `MealReply(f'{item.name} gồm: ' + ', '.join((i.name for i in item.ingredients)) + ('. Đây là nguyên…`. |

<a id="meal_chat-l973"></a>

#### Đọc dinh dưỡng, so sánh và xếp hạng · dòng 973

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [973](../ai-service/rag_app/meal_chat.py#L973) | `if task in {"nutrition", "compare", "rank"}:` | Nhánh dinh dưỡng, so sánh và xếp hạng. Xem phạm vi bữa/món trước, sau đó xác định chất được hỏi và cách đọc số. |
| [974](../ai-service/rag_app/meal_chat.py#L974) | `requested = nutrient_fields(text)` | Lưu vào `requested` kết quả của lời gọi `nutrient_fields(text)`. |
| [975](../ai-service/rag_app/meal_chat.py#L975) | `unknown = missing_nutrients(message)` | Lưu vào `unknown` kết quả của lời gọi `missing_nutrients(message)`. |
| [976](../ai-service/rag_app/meal_chat.py#L976) | `if task == "nutrition" and not english and not unknown and (mixed := mixed_scope_n…` | Chạy nhánh thụt vào bên dưới khi `task` bằng `'nutrition'` và `english` rỗng hoặc sai theo cách Python đánh giá và `unknown` rỗng hoặc sai theo cách Python đánh giá và gán `mixed` bằng `mixed_scope_nutrition(message, plan)` ngay trong điều kiện rồi kiểm giá trị đó. |
| [977](../ai-service/rag_app/meal_chat.py#L977) | `answer, payload["nutrientKeys"], payload["selectedItemIds"] = mixed` | Gán `(answer, payload['nutrientKeys'], payload['selectedItemIds'])` bằng `mixed`. |
| [978](../ai-service/rag_app/meal_chat.py#L978) | `if re.search(ALL_DAY, text):` | Chạy nhánh thụt vào bên dưới khi `text` có đoạn khớp mẫu `ALL_DAY`. |
| [979](../ai-service/rag_app/meal_chat.py#L979) | `payload["selectedItemIds"] = []` | Lưu vào `payload['selectedItemIds']` danh sách rỗng. |
| [980](../ai-service/rag_app/meal_chat.py#L980) | `return MealReply(answer, payload)` | Kết thúc hàm và trả đối tượng `MealReply(answer, payload)`. |
| [981](../ai-service/rag_app/meal_chat.py#L981) | `if task == "nutrition" and not requested and not unknown and history and previous_…` | Chạy nhánh thụt vào bên dưới khi `task` bằng `'nutrition'` và `requested` rỗng hoặc sai theo cách Python đánh giá và `unknown` rỗng hoặc sai theo cách Python đánh giá và `history` có giá trị được Python coi là đúng và `previous_view` nằm trong `{'nutrition', 'compare'}` và `meals` có giá trị được Python coi là đúng. |
| [982](../ai-service/rag_app/meal_chat.py#L982) | `requested = last.get("meal_nutrients") or last_result.get("nutrientKeys") or nutri…` | Lưu vào `requested` giá trị đầu dùng được khi xét lần lượt `last.get('meal_nutrients')`, `last_result.get('nutrientKeys')`, `nutrient_fields(fold(history[-1]['question']))`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [983](../ai-service/rag_app/meal_chat.py#L983) | `dishes = ""` | Lưu vào `dishes` `''`. |
| [984–986](../ai-service/rag_app/meal_chat.py#L984) | `if task == "nutrition" and len(meals) == 1 and items and re.search(` | Chạy nhánh thụt vào bên dưới khi `task` bằng `'nutrition'` và `len(meals)` bằng `1` và `items` có giá trị được Python coi là đúng và `text` có đoạn khớp mẫu `ENGLISH_MEAL_CONTENTS if english else MEAL_CONTENTS`. |
| [987](../ai-service/rag_app/meal_chat.py#L987) | `payload["showDishes"] = True` | Lưu vào `payload['showDishes']` `True`. |
| [988](../ai-service/rag_app/meal_chat.py#L988) | `dish_portion = english_portion if english else portion` | Lưu vào `dish_portion` `english_portion` khi `english` có giá trị được Python coi là đúng, ngược lại lấy `portion`. |
| [989](../ai-service/rag_app/meal_chat.py#L989) | `names = ", ".join(f"{dish_portion(item)} {item.name}" for item in items)` | Lưu vào `names` kết quả nối các chuỗi bằng dấu phân cách đã chọn qua `', '.join((f'{dish_portion(item)} {item.name}' for item in items))`. |
| [990](../ai-service/rag_app/meal_chat.py#L990) | `dishes = f"{labels[meals[0]]} {'includes' if english else 'gồm'} {names}.\n"` | Lưu vào `dishes` chuỗi định dạng `f"{labels[meals[0]]} {('includes' if english else 'gồm')} {names}.\n"` có chèn `labels[meals[0]]`, `'includes' if english else 'gồm'`, `names`. |
| [991](../ai-service/rag_app/meal_chat.py#L991) | `payload["nutrientKeys"] = requested or ([] if unknown else list(Nutrients.model_fi…` | Lưu vào `payload['nutrientKeys']` giá trị đầu dùng được khi xét lần lượt `requested`, `[] if unknown else list(Nutrients.model_fields)`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [992](../ai-service/rag_app/meal_chat.py#L992) | `if unknown and not requested:` | Chạy nhánh thụt vào bên dưới khi `unknown` có giá trị được Python coi là đúng và `requested` rỗng hoặc sai theo cách Python đánh giá. |
| [993–994](../ai-service/rag_app/meal_chat.py#L993) | `return MealReply(dishes + "Mình chưa có dữ liệu " + ", ".join(unknown) + " của thự…` | Kết thúc hàm và trả đối tượng `MealReply(dishes + 'Mình chưa có dữ liệu ' + ', '.join(unknown) + ' của thực đơn này nên chưa trả c…`. |
| [995](../ai-service/rag_app/meal_chat.py#L995) | `requested = requested or (["energy_kcal"] if task in {"compare", "rank"} else list…` | Lưu vào `requested` giá trị đầu dùng được khi xét lần lượt `requested`, `['energy_kcal'] if task in {'compare', 'rank'} else list(Nutrients.model_f…`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [996](../ai-service/rag_app/meal_chat.py#L996) | `payload["nutrientKeys"] = requested` | Gán `payload['nutrientKeys']` bằng `requested`. |
| [997](../ai-service/rag_app/meal_chat.py#L997) | `if task == "rank":` | Sắp giá trị của các phần để tìm phần cao hoặc thấp theo chất đang hỏi. Món thiếu số không thể được xếp như giá trị bằng 0. |
| [998](../ai-service/rag_app/meal_chat.py#L998) | `key = requested[0]` | Lưu vào `key` phần tử có khóa hoặc chỉ số `0` trong `requested`. |
| [999](../ai-service/rag_app/meal_chat.py#L999) | `label, unit, _ = meal_nutrient(key, items or plan.items)` | Lưu vào `(label, unit, _)` kết quả của lời gọi `meal_nutrient(key, items or plan.items)`. |
| [1000](../ai-service/rag_app/meal_chat.py#L1000) | `if re.search(r"\b(?:mon nao\|(?:which\|what) dish)\b", text):` | Chạy nhánh thụt vào bên dưới khi `text` có đoạn khớp mẫu `'\\b(?:mon nao\|(?:which\|what) dish)\\b'`. |
| [1001](../ai-service/rag_app/meal_chat.py#L1001) | `groups = [(item.name, item.nutrients) for item in items or plan.items]` | Lưu vào `groups` danh sách tạo từ giá trị `(item.name, item.nutrients)` khi duyệt `item` trong `items or plan.items`. |
| [1002](../ai-service/rag_app/meal_chat.py#L1002) | `else:` | Chạy nhánh này khi điều kiện hoặc các nhánh ở trên không chọn khối khác. |
| [1003–1004](../ai-service/rag_app/meal_chat.py#L1003) | `groups = [(labels[meal], sum_nutrients([item for item in plan.items if item.meal_t…` | Lưu vào `groups` danh sách tạo từ giá trị `(labels[meal], sum_nutrients([item for item in plan.items if item.mea…` khi duyệt `meal` trong `LABELS` và chỉ lấy phần thỏa `any((item.meal_type == meal for item in plan.items))` cho kết quả đúng hoặc tìm được dữ liệu. |
| [1005](../ai-service/rag_app/meal_chat.py#L1005) | `values = [(name, getattr(totals, key)) for name, totals in groups]` | Lưu vào `values` danh sách tạo từ giá trị `(name, getattr(totals, key))` khi duyệt `(name, totals)` trong `groups`. |
| [1006](../ai-service/rag_app/meal_chat.py#L1006) | `if any(value is None for _, value in values):` | Chạy nhánh thụt vào bên dưới khi `any((value is None for _, value in values))` cho kết quả đúng hoặc tìm được dữ liệu. |
| [1007](../ai-service/rag_app/meal_chat.py#L1007) | `if english:` | Chạy nhánh thụt vào bên dưới khi `english` có giá trị được Python coi là đúng. |
| [1008](../ai-service/rag_app/meal_chat.py#L1008) | `return MealReply("The saved plan doesn't have enough nutrient data to rank those d…` | Kết thúc hàm và trả đối tượng `MealReply("The saved plan doesn't have enough nutrient data to rank those dishes or meals.", payloa…`. |
| [1009](../ai-service/rag_app/meal_chat.py#L1009) | `return MealReply(f"Mình chưa có đủ số liệu {inline_label(label)} để xếp theo yêu c…` | Kết thúc hàm và trả đối tượng `MealReply(f'Mình chưa có đủ số liệu {inline_label(label)} để xếp theo yêu cầu.', payload, status='i…`. |
| [1010](../ai-service/rag_app/meal_chat.py#L1010) | `least = bool(re.search(r"\b(?:(?:it\|thap) nhat\|least\|lowest)\b", text))` | Lưu vào `least` kết quả đổi giá trị thành đúng hoặc sai qua `bool(re.search('\\b(?:(?:it\|thap) nhat\|least\|lowest)\\b', text))`. |
| [1011](../ai-service/rag_app/meal_chat.py#L1011) | `limit = (min if least else max)(value for _, value in values)` | Lưu vào `limit` kết quả của lời gọi `(min if least else max)((value for _, value in values))`. |
| [1012](../ai-service/rag_app/meal_chat.py#L1012) | `leaders = [name for name, value in values if value == limit]` | Lưu vào `leaders` danh sách tạo từ giá trị `name` khi duyệt `(name, value)` trong `values` và chỉ lấy phần thỏa `value` bằng `limit`. |
| [1013](../ai-service/rag_app/meal_chat.py#L1013) | `if english:` | Chạy nhánh thụt vào bên dưới khi `english` có giá trị được Python coi là đúng. |
| [1014](../ai-service/rag_app/meal_chat.py#L1014) | `nutrient = english_nutrient(key, items or plan.items)` | Lưu vào `nutrient` kết quả của lời gọi `english_nutrient(key, items or plan.items)`. |
| [1015–1017](../ai-service/rag_app/meal_chat.py#L1015) | `return MealReply(f"{' and '.join(leaders)} {'has' if len(leaders) == 1 else 'have'…` | Kết thúc hàm và trả đối tượng `MealReply(f"{' and '.join(leaders)} {('has' if len(leaders) == 1 else 'have')} the {('least' if lea…`. |
| [1018](../ai-service/rag_app/meal_chat.py#L1018) | `names = " và ".join(leaders)` | Lưu vào `names` kết quả nối các chuỗi bằng dấu phân cách đã chọn qua `' và '.join(leaders)`. |
| [1019](../ai-service/rag_app/meal_chat.py#L1019) | `return MealReply(f"{names} {'ít' if least else 'nhiều'} {inline_label(label)} nhất…` | Kết thúc hàm và trả đối tượng `MealReply(f"{names} {('ít' if least else 'nhiều')} {inline_label(label)} nhất, với {number(limit)}…`. |
| [1020](../ai-service/rag_app/meal_chat.py#L1020) | `if task == "compare":` | So sánh các món hoặc bữa được nhận diện. Kết quả dựa trên số liệu trong snapshot và giữ cảnh báo khi cơ sở số liệu khác nhau hoặc thiếu. |
| [1021](../ai-service/rag_app/meal_chat.py#L1021) | `key = requested[0]` | Lưu vào `key` phần tử có khóa hoặc chỉ số `0` trong `requested`. |
| [1022](../ai-service/rag_app/meal_chat.py#L1022) | `label, unit, _ = meal_nutrient(key, [item for item in plan.items if item.meal_type…` | Lưu vào `(label, unit, _)` kết quả của lời gọi `meal_nutrient(key, [item for item in plan.items if item.meal_type in meals])`. |
| [1023](../ai-service/rag_app/meal_chat.py#L1023) | `values = [(meal, getattr(sum_nutrients([item for item in plan.items if item.meal_t…` | Lưu vào `values` danh sách tạo từ giá trị `(meal, getattr(sum_nutrients([item for item in plan.items if item.mea…` khi duyệt `meal` trong `meals`. |
| [1024](../ai-service/rag_app/meal_chat.py#L1024) | `if len(values) == 2 and all(value is not None for _, value in values):` | Chạy nhánh thụt vào bên dưới khi `len(values)` bằng `2` và `all((value is not None for _, value in values))` cho kết quả đúng hoặc tìm được dữ liệu. |
| [1025](../ai-service/rag_app/meal_chat.py#L1025) | `(a, av), (b, bv) = values` | Gán `((a, av), (b, bv))` bằng `values`. |
| [1026](../ai-service/rag_app/meal_chat.py#L1026) | `if english:` | Chạy nhánh thụt vào bên dưới khi `english` có giá trị được Python coi là đúng. |
| [1027](../ai-service/rag_app/meal_chat.py#L1027) | `nutrient = english_nutrient(key, items or plan.items)` | Lưu vào `nutrient` kết quả của lời gọi `english_nutrient(key, items or plan.items)`. |
| [1028–1029](../ai-service/rag_app/meal_chat.py#L1028) | `return MealReply(f"{labels[a]} has {av:g} {unit} of {nutrient}. "` | Kết thúc hàm và trả đối tượng `MealReply(f'{labels[a]} has {av:g} {unit} of {nutrient}. {labels[b]} has {bv:g} {unit} of {nutrient…`. |
| [1030](../ai-service/rag_app/meal_chat.py#L1030) | `higher, lower = (a, b) if av > bv else (b, a)` | Lưu vào `(higher, lower)` `(a, b)` khi `av` lớn hơn `bv`, ngược lại lấy `(b, a)`. |
| [1031–1032](../ai-service/rag_app/meal_chat.py#L1031) | `conclusion = (f"{LABELS[higher]} có {inline_label(label)} nhiều hơn {LABELS[lower]…` | Lưu vào `conclusion` `f'{LABELS[higher]} có {inline_label(label)} nhiều hơn {LABELS[lower].…` khi `av` khác `bv`, ngược lại lấy `f'Hai bữa có lượng {inline_label(label)} bằng nhau.'`. |
| [1033](../ai-service/rag_app/meal_chat.py#L1033) | `return MealReply(f"{conclusion} {LABELS[a]} có {number(av)} {unit}, còn {LABELS[b]…` | Kết thúc hàm và trả đối tượng `MealReply(f'{conclusion} {LABELS[a]} có {number(av)} {unit}, còn {LABELS[b].lower()} có {number(bv)…`. |
| [1034–1035](../ai-service/rag_app/meal_chat.py#L1034) | `return MealReply("The saved plan doesn't have comparable values for those meals."…` | Kết thúc hàm và trả đối tượng `MealReply("The saved plan doesn't have comparable values for those meals." if english else 'Mình ch…`. |
| [1036](../ai-service/rag_app/meal_chat.py#L1036) | `values = sum_nutrients(items) if items else plan.totals` | Lưu vào `values` `sum_nutrients(items)` khi `items` có giá trị được Python coi là đúng, ngược lại lấy `plan.totals`. |
| [1037](../ai-service/rag_app/meal_chat.py#L1037) | `if english:` | Chạy nhánh thụt vào bên dưới khi `english` có giá trị được Python coi là đúng. |
| [1038](../ai-service/rag_app/meal_chat.py#L1038) | `scope = labels[meals[0]].lower() if len(meals) == 1 else "the whole day"` | Lưu vào `scope` `labels[meals[0]].lower()` khi `len(meals)` bằng `1`, ngược lại lấy `'the whole day'`. |
| [1039](../ai-service/rag_app/meal_chat.py#L1039) | `if specific_item and items == [specific_item]:` | Chạy nhánh thụt vào bên dưới khi `specific_item` có giá trị được Python coi là đúng và `items` bằng `[specific_item]`. |
| [1040](../ai-service/rag_app/meal_chat.py#L1040) | `scope = specific_item.name` | Gán `scope` bằng `specific_item.name`. |
| [1041](../ai-service/rag_app/meal_chat.py#L1041) | `metrics = []` | Lưu vào `metrics` danh sách rỗng. |
| [1042](../ai-service/rag_app/meal_chat.py#L1042) | `for key in requested:` | Lần lượt lấy `key` từ `requested` và chạy cùng khối lệnh cho mỗi lượt. |
| [1043](../ai-service/rag_app/meal_chat.py#L1043) | `value = getattr(values, key)` | Lưu vào `value` kết quả đọc thuộc tính theo tên và có thể trả giá trị mặc định qua `getattr(values, key)`. |
| [1044](../ai-service/rag_app/meal_chat.py#L1044) | `nutrient = english_nutrient(key, items or plan.items)` | Lưu vào `nutrient` kết quả của lời gọi `english_nutrient(key, items or plan.items)`. |
| [1045](../ai-service/rag_app/meal_chat.py#L1045) | `unit = NUTRIENTS[key][1]` | Lưu vào `unit` phần tử có khóa hoặc chỉ số `1` trong `NUTRIENTS[key]`. |
| [1046](../ai-service/rag_app/meal_chat.py#L1046) | `metrics.append(f"{value:g} {unit} of {nutrient}" if value is not None else f"no re…` | Thêm một phần tử vào cuối danh sách bằng `metrics.append(f'{value:g} {unit} of {nutrient}' if value is not None else f'no recorded value for…`. |
| [1047](../ai-service/rag_app/meal_chat.py#L1047) | `return MealReply(f"{dishes}In the saved plan, {scope} has " + ", ".join(metrics) +…` | Kết thúc hàm và trả đối tượng `MealReply(f'{dishes}In the saved plan, {scope} has ' + ', '.join(metrics) + '.', payload)`. |
| [1048](../ai-service/rag_app/meal_chat.py#L1048) | `if len(requested) == 1 and not unknown:` | Chạy nhánh thụt vào bên dưới khi `len(requested)` bằng `1` và `unknown` rỗng hoặc sai theo cách Python đánh giá. |
| [1049](../ai-service/rag_app/meal_chat.py#L1049) | `key = requested[0]` | Lưu vào `key` phần tử có khóa hoặc chỉ số `0` trong `requested`. |
| [1050](../ai-service/rag_app/meal_chat.py#L1050) | `label, unit, _ = meal_nutrient(key, items or plan.items)` | Lưu vào `(label, unit, _)` kết quả của lời gọi `meal_nutrient(key, items or plan.items)`. |
| [1051](../ai-service/rag_app/meal_chat.py#L1051) | `value = getattr(values, key)` | Lưu vào `value` kết quả đọc thuộc tính theo tên và có thể trả giá trị mặc định qua `getattr(values, key)`. |
| [1052](../ai-service/rag_app/meal_chat.py#L1052) | `if meals and len(meals) == 1 and (len(items) > 1 or not named and not specific_ite…` | Chạy nhánh thụt vào bên dưới khi `meals` có giá trị được Python coi là đúng và `len(meals)` bằng `1` và (`len(items)` lớn hơn `1` hoặc (`named` rỗng hoặc sai theo cách Python đánh giá và `specific_item` rỗng hoặc sai theo cách Python đánh giá)). |
| [1053](../ai-service/rag_app/meal_chat.py#L1053) | `subject = LABELS[meals[0]]` | Lưu vào `subject` phần tử có khóa hoặc chỉ số `meals[0]` trong `LABELS`. |
| [1054](../ai-service/rag_app/meal_chat.py#L1054) | `else:` | Chạy nhánh này khi điều kiện hoặc các nhánh ở trên không chọn khối khác. |
| [1055](../ai-service/rag_app/meal_chat.py#L1055) | `subject = " và ".join(item.name for item in items) if items else "Cả ngày"` | Lưu vào `subject` `' và '.join((item.name for item in items))` khi `items` có giá trị được Python coi là đúng, ngược lại lấy `'Cả ngày'`. |
| [1056](../ai-service/rag_app/meal_chat.py#L1056) | `if value is None:` | Chạy nhánh thụt vào bên dưới khi `value` chính là `None`. |
| [1057](../ai-service/rag_app/meal_chat.py#L1057) | `return MealReply(f"{dishes}Mình chưa có dữ liệu {inline_label(label)} của {subject…` | Kết thúc hàm và trả đối tượng `MealReply(f'{dishes}Mình chưa có dữ liệu {inline_label(label)} của {subject.lower()} nên chưa đánh…`. |
| [1058](../ai-service/rag_app/meal_chat.py#L1058) | `basis = "theo phần ăn đang lưu" if items else "theo thực đơn đang lưu"` | Lưu vào `basis` `'theo phần ăn đang lưu'` khi `items` có giá trị được Python coi là đúng, ngược lại lấy `'theo thực đơn đang lưu'`. |
| [1059](../ai-service/rag_app/meal_chat.py#L1059) | `nutrient = "" if key == "energy_kcal" else f" {inline_label(label)}"` | Lưu vào `nutrient` `''` khi `key` bằng `'energy_kcal'`, ngược lại lấy `f' {inline_label(label)}'`. |
| [1060](../ai-service/rag_app/meal_chat.py#L1060) | `return MealReply(f"{dishes}{subject} có {number(value)} {unit}{nutrient} {basis}."…` | Kết thúc hàm và trả đối tượng `MealReply(f'{dishes}{subject} có {number(value)} {unit}{nutrient} {basis}.', payload)`. |
| [1061](../ai-service/rag_app/meal_chat.py#L1061) | `heading = labels[meals[0]] if dishes else "; ".join(item.name for item in items) o…` | Lưu vào `heading` `labels[meals[0]]` khi `dishes` có giá trị được Python coi là đúng, ngược lại lấy `'; '.join((item.name for item in items)) or 'Cả ngày'`. |
| [1062](../ai-service/rag_app/meal_chat.py#L1062) | `lines = [heading + ":"]` | Lưu vào `lines` danh sách `[heading + ':']`. |
| [1063](../ai-service/rag_app/meal_chat.py#L1063) | `for key in requested:` | Lần lượt lấy `key` từ `requested` và chạy cùng khối lệnh cho mỗi lượt. |
| [1064](../ai-service/rag_app/meal_chat.py#L1064) | `label, unit, _ = meal_nutrient(key, items or plan.items)` | Lưu vào `(label, unit, _)` kết quả của lời gọi `meal_nutrient(key, items or plan.items)`. |
| [1065](../ai-service/rag_app/meal_chat.py#L1065) | `value = getattr(values, key)` | Lưu vào `value` kết quả đọc thuộc tính theo tên và có thể trả giá trị mặc định qua `getattr(values, key)`. |
| [1066](../ai-service/rag_app/meal_chat.py#L1066) | `lines.append(f"• {label}: " + ("chưa có dữ liệu để kết luận đã đủ hay chưa, hoặc n…` | Thêm một phần tử vào cuối danh sách bằng `lines.append(f'• {label}: ' + ('chưa có dữ liệu để kết luận đã đủ hay chưa, hoặc nhiều hay ít' if v…`. |
| [1067](../ai-service/rag_app/meal_chat.py#L1067) | `if unknown:` | Chạy nhánh thụt vào bên dưới khi `unknown` có giá trị được Python coi là đúng. |
| [1068](../ai-service/rag_app/meal_chat.py#L1068) | `lines.append("Mình chưa có dữ liệu " + ", ".join(unknown) + ".")` | Thêm một phần tử vào cuối danh sách bằng `lines.append('Mình chưa có dữ liệu ' + ', '.join(unknown) + '.')`. |
| [1069](../ai-service/rag_app/meal_chat.py#L1069) | `return MealReply(dishes + "\n".join(lines) + "\nĐây là số theo phần ăn đang lưu nh…` | Kết thúc hàm và trả đối tượng `MealReply(dishes + '\n'.join(lines) + '\nĐây là số theo phần ăn đang lưu nhé.', payload)`. |
| [1070](../ai-service/rag_app/meal_chat.py#L1070) | `if task == "targets":` | Chạy nhánh thụt vào bên dưới khi `task` bằng `'targets'`. |
| [1071](../ai-service/rag_app/meal_chat.py#L1071) | `if plan.catalog_version == "named-demo-v1":` | Chạy nhánh thụt vào bên dưới khi `plan.catalog_version` bằng `'named-demo-v1'`. |
| [1072](../ai-service/rag_app/meal_chat.py#L1072) | `return MealReply("Thực đơn minh họa này chưa có mục tiêu dinh dưỡng cá nhân. Tổng…` | Kết thúc hàm và trả đối tượng `MealReply('Thực đơn minh họa này chưa có mục tiêu dinh dưỡng cá nhân. Tổng kcal chỉ là tổng các phầ…`. |
| [1073](../ai-service/rag_app/meal_chat.py#L1073) | `energy, bounds = plan.totals.energy_kcal, plan.target.bounds["energy_kcal"]` | Lưu vào `(energy, bounds)` bộ giá trị `(plan.totals.energy_kcal, plan.target.bounds['energy_kcal'])`. |
| [1074](../ai-service/rag_app/meal_chat.py#L1074) | `if energy is None:` | Chạy nhánh thụt vào bên dưới khi `energy` chính là `None`. |
| [1075](../ai-service/rag_app/meal_chat.py#L1075) | `return MealReply("Mình chưa có đủ tổng năng lượng để so với mục tiêu nhé.", payloa…` | Kết thúc hàm và trả đối tượng `MealReply('Mình chưa có đủ tổng năng lượng để so với mục tiêu nhé.', payload, status='insufficient_…`. |
| [1076](../ai-service/rag_app/meal_chat.py#L1076) | `low, high = bounds.minimum, bounds.maximum` | Lưu vào `(low, high)` bộ giá trị `(bounds.minimum, bounds.maximum)`. |
| [1077](../ai-service/rag_app/meal_chat.py#L1077) | `within = (low is None or energy >= low) and (high is None or energy <= high)` | Lưu vào `within` kết quả của `low is None or energy >= low`, `high is None or energy <= high` theo thứ tự, dừng khi gặp vế rỗng hoặc sai. |
| [1078](../ai-service/rag_app/meal_chat.py#L1078) | `span = f"{number(low)}–{number(high)} kcal" if low is not None and high is not Non…` | Lưu vào `span` `f'{number(low)}–{number(high)} kcal'` khi `low` khác giá trị `None` và `high` khác giá trị `None`, ngược lại lấy `f'từ {number(low)} kcal' if low is not None else f'không quá {number(…`. |
| [1079](../ai-service/rag_app/meal_chat.py#L1079) | `return MealReply(f"Cả ngày có {number(energy)} kcal, {'nằm trong' if within else '…` | Kết thúc hàm và trả đối tượng `MealReply(f"Cả ngày có {number(energy)} kcal, {('nằm trong' if within else 'chưa nằm trong')} khoản…`. |
| [1080](../ai-service/rag_app/meal_chat.py#L1080) | `if task == "rephrase":` | Chạy nhánh thụt vào bên dưới khi `task` bằng `'rephrase'`. |
| [1081](../ai-service/rag_app/meal_chat.py#L1081) | `if plan.catalog_version == "named-demo-v1":` | Chạy nhánh thụt vào bên dưới khi `plan.catalog_version` bằng `'named-demo-v1'`. |
| [1082](../ai-service/rag_app/meal_chat.py#L1082) | `return MealReply("Đây là các món và lượng ăn được chọn sẵn để demo. Mình cộng số d…` | Kết thúc hàm và trả đối tượng `MealReply('Đây là các món và lượng ăn được chọn sẵn để demo. Mình cộng số dinh dưỡng từ dữ liệu ngu…`. |
| [1083](../ai-service/rag_app/meal_chat.py#L1083) | `return MealReply("Nói ngắn gọn nhé: bản thử chọn món để cộng lại vừa khoảng đã đặt…` | Kết thúc hàm và trả đối tượng `MealReply('Nói ngắn gọn nhé: bản thử chọn món để cộng lại vừa khoảng đã đặt cho cả ngày. Điều đó ch…`. |
| [1084](../ai-service/rag_app/meal_chat.py#L1084) | `if task == "explain":` | Chạy nhánh thụt vào bên dưới khi `task` bằng `'explain'`. |
| [1085](../ai-service/rag_app/meal_chat.py#L1085) | `if plan.catalog_version == "named-demo-v1":` | Chạy nhánh thụt vào bên dưới khi `plan.catalog_version` bằng `'named-demo-v1'`. |
| [1086](../ai-service/rag_app/meal_chat.py#L1086) | `return MealReply("Các món được chọn sẵn để demo hỏi đáp, chưa được tối ưu theo hồ…` | Kết thúc hàm và trả đối tượng `MealReply('Các món được chọn sẵn để demo hỏi đáp, chưa được tối ưu theo hồ sơ, sở thích hoặc dị ứng…`. |
| [1087](../ai-service/rag_app/meal_chat.py#L1087) | `return MealReply("Trong bản thử, món này được chọn để tổng cả ngày nằm trong khoản…` | Kết thúc hàm và trả đối tượng `MealReply('Trong bản thử, món này được chọn để tổng cả ngày nằm trong khoảng đã đặt. Mình chưa biết…`. |
| [1088](../ai-service/rag_app/meal_chat.py#L1088) | `displayed = items or plan.items` | Lưu vào `displayed` giá trị đầu dùng được khi xét lần lượt `items`, `plan.items`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [1089](../ai-service/rag_app/meal_chat.py#L1089) | `if task == 'show':` | Khi người dùng muốn xem, chọn đúng các món cần hiện và điền danh sách mã vào payload để phía gọi dựng thẻ món. |
| [1090](../ai-service/rag_app/meal_chat.py#L1090) | `payload['selectedItemIds'] = [item.id for item in displayed]` | Lưu vào `payload['selectedItemIds']` danh sách tạo từ giá trị `item.id` khi duyệt `item` trong `displayed`. |
| [1091](../ai-service/rag_app/meal_chat.py#L1091) | `groups = {meal: [item for item in displayed if item.meal_type == meal] for meal in…` | Lưu vào `groups` từ điển tạo từ khóa `meal` và giá trị `[item for item in displayed if item.meal_type == meal]` khi duyệt `meal` trong `LABELS`. |
| [1092](../ai-service/rag_app/meal_chat.py#L1092) | `if english:` | Chạy nhánh thụt vào bên dưới khi `english` có giá trị được Python coi là đúng. |
| [1093–1095](../ai-service/rag_app/meal_chat.py#L1093) | `lines = [f"{labels[meal]}: " + ", ".join( f"{english_portion(item)} {item.name}" f…` | Lưu vào `lines` danh sách tạo từ giá trị `f'{labels[meal]}: ' + ', '.join((f'{english_portion(item)} {item.name…` khi duyệt `(meal, group)` trong `groups.items()` và chỉ lấy phần thỏa `group` có giá trị được Python coi là đúng. |
| [1096](../ai-service/rag_app/meal_chat.py#L1096) | `return MealReply(f"Saved meal plan for {plan.date:%d/%m/%Y}\n" + "\n".join(lines),…` | Kết thúc hàm và trả đối tượng `MealReply(f'Saved meal plan for {plan.date:%d/%m/%Y}\n' + '\n'.join(lines), payload)`. |
| [1097](../ai-service/rag_app/meal_chat.py#L1097) | `detail = "\n".join(f"{LABELS[meal]} gồm " + ", ".join(f"{portion(item)} {item.name…` | Lưu vào `detail` kết quả nối các chuỗi bằng dấu phân cách đã chọn qua `'\n'.join((f'{LABELS[meal]} gồm ' + ', '.join((f'{portion(item)} {item.name}' for item in group)) +…`. |
| [1098](../ai-service/rag_app/meal_chat.py#L1098) | `prefix = "Trong thực đơn mẫu:\n" if snapshot.data_mode == "mock" else ""` | Lưu vào `prefix` `'Trong thực đơn mẫu:\n'` khi `snapshot.data_mode` bằng `'mock'`, ngược lại lấy `''`. |
| [1099](../ai-service/rag_app/meal_chat.py#L1099) | `if lookup_date:` | Chạy nhánh thụt vào bên dưới khi `lookup_date` có giá trị được Python coi là đúng. |
| [1100](../ai-service/rag_app/meal_chat.py#L1100) | `prefix = f"Thực đơn ngày {plan.date:%d/%m/%Y}:\n"` | Lưu vào `prefix` chuỗi định dạng `f'Thực đơn ngày {plan.date:%d/%m/%Y}:\n'` có chèn `plan.date`. |
| [1101](../ai-service/rag_app/meal_chat.py#L1101) | `if snapshot.data_mode == "http" and re.search(r"\bthuc don mau\b", text):` | Chạy nhánh thụt vào bên dưới khi `snapshot.data_mode` bằng `'http'` và `text` có đoạn khớp mẫu `'\\bthuc don mau\\b'`. |
| [1102](../ai-service/rag_app/meal_chat.py#L1102) | `prefix = f"Đây là thực đơn đã lưu ngày {plan.date:%d/%m/%Y}.\n"` | Lưu vào `prefix` chuỗi định dạng `f'Đây là thực đơn đã lưu ngày {plan.date:%d/%m/%Y}.\n'` có chèn `plan.date`. |
| [1103](../ai-service/rag_app/meal_chat.py#L1103) | `return MealReply(prefix + detail, payload)` | Kết thúc hàm và trả đối tượng `MealReply(prefix + detail, payload)`. |

[Về tài liệu chính](../HUONG_DAN_BAO_VE_CHATBOT.md)

<a id="module-meal_generation"></a>

## `meal_generation.py`

Đây là phần đọc lời nhắn thành thiết lập. Ví dụ nếu ngày địa phương là 11/12, “ngày mai” thành 12/12. Kết quả gồm ngày, số ngày, mục tiêu nếu có và chế độ mà câu hỏi nhắc đến. Luồng Java hiện tại còn có giới hạn riêng về việc dùng chế độ, đã ghi trong tài liệu chính.

[Mở file gốc](../ai-service/rag_app/meal_generation.py) · 115 dòng trong bản được đọc.

[`plan_date`](#meal_generation-l26) · [`generation_settings`](#meal_generation-l60)

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [1](../ai-service/rag_app/meal_generation.py#L1) | `"""Interpret settings the connected daily and weekly planner can actually use."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [2](../ai-service/rag_app/meal_generation.py#L2) | `import re` | Nạp `re` để dùng trong file này. |
| [3](../ai-service/rag_app/meal_generation.py#L3) | `from datetime import date, timedelta` | Lấy `date`, `timedelta` từ `datetime` để các đoạn bên dưới gọi trực tiếp. |
| [5](../ai-service/rag_app/meal_generation.py#L5) | `from rag_app.retrieval import fold` | Lấy `fold` từ [`retrieval.py`](../ai-service/rag_app/retrieval.py) để các đoạn bên dưới gọi trực tiếp. |
| [8–11](../ai-service/rag_app/meal_generation.py#L8) | `CREATE_MENU = re.compile( r"\b(?:tao\|sinh\|lap\|len\|xay dung\|goi y\|soan)(?: (?:lai\|g…` | Mẫu nhận ra câu về tạo hoặc gợi ý thực đơn. Mẫu `DIRECT_CREATION` bên dưới chặt hơn, dùng cho hành động muốn tạo ngay. |
| [12–15](../ai-service/rag_app/meal_generation.py#L12) | `DIRECT_CREATION = re.compile( r"^(?:(?:hay\|ban hay\|nho ban\|ban\|lam on\|please) )?"` | Lưu vào `DIRECT_CREATION` mẫu nhận dạng được chuẩn bị để dùng lại qua `re.compile('^(?:(?:hay\|ban hay\|nho ban\|ban\|lam on\|please) )?(?:tao\|sinh\|lap\|len\|xay dung\|soan\|creat…`. |
| [16](../ai-service/rag_app/meal_generation.py#L16) | `WEEKDAY = re.compile(r"\bthu (hai\|ba\|tu\|nam\|sau\|bay\|[2-7])\b\|\bchu nhat\b")` | Lưu vào `WEEKDAY` mẫu nhận dạng được chuẩn bị để dùng lại qua `re.compile('\\bthu (hai\|ba\|tu\|nam\|sau\|bay\|[2-7])\\b\|\\bchu nhat\\b')`. |
| [17](../ai-service/rag_app/meal_generation.py#L17) | `WEEK_DURATION = re.compile(r"\b(?:mot\|ca\|1) tuan\b")` | Lưu vào `WEEK_DURATION` mẫu nhận dạng được chuẩn bị để dùng lại qua `re.compile('\\b(?:mot\|ca\|1) tuan\\b')`. |
| [18](../ai-service/rag_app/meal_generation.py#L18) | `TYPE_2 = re.compile(r"\b(tieu duong\|dai thao duong\|dtd) (?:tip\|tuyp\|tiep\|type\|loai…` | Lưu vào `TYPE_2` mẫu nhận dạng được chuẩn bị để dùng lại qua `re.compile('\\b(tieu duong\|dai thao duong\|dtd) (?:tip\|tuyp\|tiep\|type\|loai) 2\\b')`. |
| [19](../ai-service/rag_app/meal_generation.py#L19) | `MEDICAL_MENU = re.compile(r"\b(?:benh ly\|kiem tra gi/gl\|tieu duong\|dai thao duong\|…` | Lưu vào `MEDICAL_MENU` mẫu nhận dạng được chuẩn bị để dùng lại qua `re.compile('\\b(?:benh ly\|kiem tra gi/gl\|tieu duong\|dai thao duong\|kiem soat duong huyet\|tham khao…`. |
| [20–23](../ai-service/rag_app/meal_generation.py#L20) | `UNSUPPORTED_CONDITION = re.compile( r"\b(?:(?:tieu duong\|dai thao duong\|dtd) (?:ti…` | Lưu vào `UNSUPPORTED_CONDITION` mẫu nhận dạng được chuẩn bị để dùng lại qua `re.compile('\\b(?:(?:tieu duong\|dai thao duong\|dtd) (?:tip\|tuyp\|tiep\|type\|loai) 1\|tieu duong thai k…`. |

<a id="meal_generation-l26"></a>

### `plan_date` ở dòng 26

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [26](../ai-service/rag_app/meal_generation.py#L26) | `def plan_date(text, today):` | Hàm đọc ngày lịch. Thử theo thứ tự dạng năm-tháng-ngày, dạng ngày/tháng, thứ trong tuần, tuần kế và ngày tương đối. Khai báo hàm `plan_date()`. Đầu vào gồm `text`, `today`. |
| [27](../ai-service/rag_app/meal_generation.py#L27) | `match = re.search(r"\b(\d{4})-(\d{1,2})-(\d{1,2})\b", text)` | Lưu vào `match` kết quả tìm mẫu `'\\b(\\d{4})-(\\d{1,2})-(\\d{1,2})\\b'` ở bất kỳ vị trí nào trong `text`. |
| [28](../ai-service/rag_app/meal_generation.py#L28) | `if match:` | Chạy nhánh thụt vào bên dưới khi `match` có giá trị được Python coi là đúng. |
| [29](../ai-service/rag_app/meal_generation.py#L29) | `return date(*map(int, match.groups()))` | Kết thúc hàm và trả kết quả của lời gọi `date(*map(int, match.groups()))`. |
| [30](../ai-service/rag_app/meal_generation.py#L30) | `match = re.search(r"\b(\d{1,2})/(\d{1,2})(?:/(\d{4}))?\b(?!\s*(?:suat\|phan\|bat\|che…` | Lưu vào `match` kết quả tìm mẫu `'\\b(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}))?\\b(?!\\s*(?:suat\|phan\|bat\|chen)\\b)'` ở bất kỳ vị trí nào trong `text`. |
| [31](../ai-service/rag_app/meal_generation.py#L31) | `if match:` | Chạy nhánh thụt vào bên dưới khi `match` có giá trị được Python coi là đúng. |
| [32](../ai-service/rag_app/meal_generation.py#L32) | `day, month, year = match.groups()` | Lưu vào `(day, month, year)` kết quả của lời gọi `match.groups()`. |
| [33](../ai-service/rag_app/meal_generation.py#L33) | `return date(int(year or today.year), int(month), int(day))` | Kết thúc hàm và trả kết quả của lời gọi `date(int(year or today.year), int(month), int(day))`. |
| [34](../ai-service/rag_app/meal_generation.py#L34) | `weekdays = {"hai": 0, "2": 0, "ba": 1, "3": 1, "tu": 2, "4": 2, "nam": 3, "5": 3,…` | Lưu vào `weekdays` từ điển gồm 12 mục. Các mục dài có chú giải ngay dưới. |
| [35](../ai-service/rag_app/meal_generation.py#L35) | `weekday = WEEKDAY.search(text)` | Tìm người dùng nói về một thứ trong tuần. `next_week` ảnh hưởng cách tính số ngày cần cộng tiếp theo. |
| [36](../ai-service/rag_app/meal_generation.py#L36) | `next_week = re.search(r"\b(?:tuan (?:toi\|sau)\|next week)\b", text)` | Lưu vào `next_week` kết quả tìm mẫu `'\\b(?:tuan (?:toi\|sau)\|next week)\\b'` ở bất kỳ vị trí nào trong `text`. |
| [37](../ai-service/rag_app/meal_generation.py#L37) | `if weekday:` | Chạy nhánh thụt vào bên dưới khi `weekday` có giá trị được Python coi là đúng. |
| [38](../ai-service/rag_app/meal_generation.py#L38) | `index = weekdays[weekday[1]] if weekday[1] else 6` | Lưu vào `index` `weekdays[weekday[1]]` khi `weekday[1]` có giá trị được Python coi là đúng, ngược lại lấy `6`. |
| [39](../ai-service/rag_app/meal_generation.py#L39) | `offset = 7 - today.weekday() + index if next_week else (index - today.weekday()) %…` | Lưu vào `offset` `7 - today.weekday() + index` khi `next_week` có giá trị được Python coi là đúng, ngược lại lấy `(index - today.weekday()) % 7`. |
| [40](../ai-service/rag_app/meal_generation.py#L40) | `return today + timedelta(days=offset)` | Kết thúc hàm và trả `today` cộng hoặc nối với `timedelta(days=offset)`. |
| [41](../ai-service/rag_app/meal_generation.py#L41) | `if next_week:` | Chạy nhánh thụt vào bên dưới khi `next_week` có giá trị được Python coi là đúng. |
| [42](../ai-service/rag_app/meal_generation.py#L42) | `return today + timedelta(days=7 - today.weekday())` | Kết thúc hàm và trả `today` cộng hoặc nối với `timedelta(days=7 - today.weekday())`. |
| [43](../ai-service/rag_app/meal_generation.py#L43) | `if re.search(r"\b(?:hom qua\|yesterday)\b", text):` | Chạy nhánh thụt vào bên dưới khi `text` có đoạn khớp mẫu `'\\b(?:hom qua\|yesterday)\\b'`. |
| [44](../ai-service/rag_app/meal_generation.py#L44) | `return today - timedelta(days=1)` | Kết thúc hàm và trả `today` trừ hoặc loại các phần tử trong `timedelta(days=1)`. |
| [45](../ai-service/rag_app/meal_generation.py#L45) | `if re.search(r"\b(?:ngay kia\|ngay mot)\b", text):` | Chạy nhánh thụt vào bên dưới khi `text` có đoạn khớp mẫu `'\\b(?:ngay kia\|ngay mot)\\b'`. |
| [46](../ai-service/rag_app/meal_generation.py#L46) | `return today + timedelta(days=2)` | Kết thúc hàm và trả `today` cộng hoặc nối với `timedelta(days=2)`. |
| [47](../ai-service/rag_app/meal_generation.py#L47) | `if re.search(r"\b(?:mai\|tomorrow)\b", text):` | Chạy nhánh thụt vào bên dưới khi `text` có đoạn khớp mẫu `'\\b(?:mai\|tomorrow)\\b'`. |
| [48](../ai-service/rag_app/meal_generation.py#L48) | `return today + timedelta(days=1)` | Kết thúc hàm và trả `today` cộng hoặc nối với `timedelta(days=1)`. |
| [49](../ai-service/rag_app/meal_generation.py#L49) | `if re.search(r"\b(?:hom nay\|sang nay\|trua nay\|toi nay\|today)\b", text):` | Chạy nhánh thụt vào bên dưới khi `text` có đoạn khớp mẫu `'\\b(?:hom nay\|sang nay\|trua nay\|toi nay\|today)\\b'`. |
| [50](../ai-service/rag_app/meal_generation.py#L50) | `return today` | Kết thúc hàm và trả `today`. |
| [51](../ai-service/rag_app/meal_generation.py#L51) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [54](../ai-service/rag_app/meal_generation.py#L54) | `DATE_TOKEN = r"(?:\d{4}-\d{1,2}-\d{1,2}\|\d{1,2}/\d{1,2}(?:/\d{4})?)"` | Lưu vào `DATE_TOKEN` `'(?:\\d{4}-\\d{1,2}-\\d{1,2}\|\\d{1,2}/\\d{1,2}(?:/\\d{4})?)'`. |
| [55](../ai-service/rag_app/meal_generation.py#L55) | `DATE_RANGE = re.compile(rf"\b({DATE_TOKEN})\s*(?:den(?: het)?\|toi\|[-–—])\s*(?:ngay…` | Mẫu mô tả khoảng từ ngày bắt đầu tới ngày kết thúc để tính số ngày bao gồm cả hai đầu. |
| [56–57](../ai-service/rag_app/meal_generation.py#L56) | `NUMBER_WORDS = {"mot": 1, "hai": 2, "ba": 3, "bon": 4, "tu": 4, "nam": 5,` | Lưu vào `NUMBER_WORDS` từ điển gồm 11 mục. Các mục dài có chú giải ngay dưới. |

<a id="meal_generation-l60"></a>

### `generation_settings` ở dòng 60

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [60](../ai-service/rag_app/meal_generation.py#L60) | `def generation_settings(message, today, previous=None):` | Lấy thiết lập cũ khi đang hỏi làm rõ, rồi chỉ cập nhật các giá trị mới có trong câu. Nếu cần hỏi lại, trả dữ liệu còn dùng được cùng lý do. Khai báo hàm `generation_settings()`. Đầu vào gồm `message`, `today`, `previous`. |
| [61](../ai-service/rag_app/meal_generation.py#L61) | `text = fold(message)` | Lưu vào `text` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(message)`. |
| [62](../ai-service/rag_app/meal_generation.py#L62) | `text = re.sub(r"\bseven[- ]days?\b", "7 ngay", text)` | Lưu vào `text` văn bản sau khi tìm và thay theo mẫu qua `re.sub('\\bseven[- ]days?\\b', '7 ngay', text)`. |
| [63](../ai-service/rag_app/meal_generation.py#L63) | `text = re.sub(r"\b(\d+)[- ]days?\b", r"\1 ngay", text)` | Lưu vào `text` văn bản sau khi tìm và thay theo mẫu qua `re.sub('\\b(\\d+)[- ]days?\\b', '\\1 ngay', text)`. |
| [64](../ai-service/rag_app/meal_generation.py#L64) | `text = re.sub(r"\b(?:one\|a\|this) week\b", "mot tuan", text)` | Lưu vào `text` văn bản sau khi tìm và thay theo mẫu qua `re.sub('\\b(?:one\|a\|this) week\\b', 'mot tuan', text)`. |
| [65](../ai-service/rag_app/meal_generation.py#L65) | `if UNSUPPORTED_CONDITION.search(text):` | Chạy nhánh thụt vào bên dưới khi `UNSUPPORTED_CONDITION.search(text)` cho kết quả đúng hoặc tìm được dữ liệu. |
| [66](../ai-service/rag_app/meal_generation.py#L66) | `return None, "Chế độ Bệnh lý chỉ hỗ trợ đái tháo đường típ 2. Yêu cầu vừa nêu nằm…` | Trả ngay lỗi phạm vi khi phát hiện tình trạng chưa được bộ lập thực đơn hỗ trợ. |
| [67](../ai-service/rag_app/meal_generation.py#L67) | `# The 2 in "típ 2 ngày mai" names the condition, not the number of days.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [68](../ai-service/rag_app/meal_generation.py#L68) | `text = TYPE_2.sub("dai thao duong", text)` | Bỏ số 2 trong cụm “đái tháo đường típ 2” trước khi tìm số ngày. Con số đó thuộc tên bệnh. |
| [69–70](../ai-service/rag_app/meal_generation.py#L69) | `text = re.sub(r"(?<!thu )\b(" + "\|".join(NUMBER_WORDS) + r")(?= (?:ngay\|bua\|phut\|n…` | Đổi số viết bằng chữ sang chữ số trước từ chỉ lượng. Cụm chỉ thứ trong tuần được giữ để `plan_date()` xử lý. |
| [71](../ai-service/rag_app/meal_generation.py#L71) | `draft = dict(previous or {})` | Lưu vào `draft` kết quả của lời gọi `dict(previous or {})`. |
| [72](../ai-service/rag_app/meal_generation.py#L72) | `interval = DATE_RANGE.search(text)` | Lưu vào `interval` kết quả của lời gọi `DATE_RANGE.search(text)`. |
| [73](../ai-service/rag_app/meal_generation.py#L73) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [74](../ai-service/rag_app/meal_generation.py#L74) | `requested_date = plan_date(interval[1] if interval else text, today)` | Đọc ngày bắt đầu. Khi câu cho hai đầu mốc, chỉ đoạn văn của mốc đầu được truyền vào đây. |
| [75](../ai-service/rag_app/meal_generation.py#L75) | `if interval:` | Chạy nhánh thụt vào bên dưới khi `interval` có giá trị được Python coi là đúng. |
| [76](../ai-service/rag_app/meal_generation.py#L76) | `end = plan_date(interval[2], requested_date)` | Lưu vào `end` kết quả đổi cách gọi ngày trong câu thành ngày lịch qua `plan_date(interval[2], requested_date)`. |
| [77–78](../ai-service/rag_app/meal_generation.py#L77) | `if (end < requested_date and interval[2].count("/") == 1` | Chạy nhánh thụt vào bên dưới khi `end` nhỏ hơn `requested_date` và `interval[2].count('/')` bằng `1` và `requested_date.month` bằng `12` và `end.month` bằng `1`. |
| [79](../ai-service/rag_app/meal_generation.py#L79) | `end = end.replace(year=end.year + 1)` | Lưu vào `end` kết quả tạo bản thay giá trị hoặc thành phần chỉ định, giữ bản gốc qua `end.replace(year=end.year + 1)`. |
| [80](../ai-service/rag_app/meal_generation.py#L80) | `draft["days"] = (end - requested_date).days + 1` | Lấy chênh lệch giữa ngày kết thúc và ngày bắt đầu rồi cộng 1 để đếm cả hai ngày. |
| [81](../ai-service/rag_app/meal_generation.py#L81) | `except ValueError:` | Đón lỗi `ValueError`, rồi chạy phần xử lý bên dưới. |
| [82](../ai-service/rag_app/meal_generation.py#L82) | `return None, "Ngày bạn nhập chưa hợp lệ. Bạn muốn bắt đầu ngày nào (ngày/tháng/năm…` | Kết thúc hàm và trả bộ giá trị `(None, 'Ngày bạn nhập chưa hợp lệ. Bạn muốn bắt đầu ngày nào (ngày/tháng/năm)?')`. |
| [83](../ai-service/rag_app/meal_generation.py#L83) | `if requested_date:` | Chạy nhánh thụt vào bên dưới khi `requested_date` có giá trị được Python coi là đúng. |
| [84](../ai-service/rag_app/meal_generation.py#L84) | `draft["date"] = requested_date.isoformat()` | Lưu vào `draft['date']` kết quả đổi ngày hoặc giờ sang chuỗi dạng ISO qua `requested_date.isoformat()`. |
| [85](../ai-service/rag_app/meal_generation.py#L85) | `if count := re.search(r"\b(\d+) ngay\b", text):` | Chạy nhánh thụt vào bên dưới khi gán `count` bằng `re.search('\\b(\\d+) ngay\\b', text)` ngay trong điều kiện rồi kiểm giá trị đó. |
| [86](../ai-service/rag_app/meal_generation.py#L86) | `if interval and draft["days"] != int(count[1]):` | Chạy nhánh thụt vào bên dưới khi `interval` có giá trị được Python coi là đúng và `draft['days']` khác `int(count[1])`. |
| [87](../ai-service/rag_app/meal_generation.py#L87) | `return None, "Số ngày và khoảng ngày bạn chọn chưa khớp. Bạn muốn tạo cho khoảng n…` | Kết thúc hàm và trả bộ giá trị `(None, 'Số ngày và khoảng ngày bạn chọn chưa khớp. Bạn muốn tạo cho khoảng nào?')`. |
| [88](../ai-service/rag_app/meal_generation.py#L88) | `draft["days"] = int(count[1])` | Lưu vào `draft['days']` kết quả của lời gọi `int(count[1])`. |
| [89–91](../ai-service/rag_app/meal_generation.py#L89) | `elif not interval and (WEEK_DURATION.search(text) or (` | Chạy nhánh thụt vào bên dưới khi `interval` rỗng hoặc sai theo cách Python đánh giá và (`WEEK_DURATION.search(text)` cho kết quả đúng hoặc tìm được dữ liệu hoặc (`WEEKDAY.search(text)` rỗng hoặc sai theo cách Python đánh giá và `text` có đoạn khớp mẫu `'\\b(?:tuan (?:toi\|sau\|nay)\|next week)\\b'`)). |
| [92](../ai-service/rag_app/meal_generation.py#L92) | `draft["days"] = 7` | Lưu vào `draft['days']` `7`. |
| [93](../ai-service/rag_app/meal_generation.py#L93) | `if target := re.search(r"\b(\d{1,2}(?:[., ]\d{3})\|\d+)\s*(?:kcal\|calo)\b", text):` | Chạy nhánh thụt vào bên dưới khi gán `target` bằng `re.search('\\b(\\d{1,2}(?:[., ]\\d{3})\|\\d+)\\s*(?:kcal\|calo)\\b', te…` ngay trong điều kiện rồi kiểm giá trị đó. |
| [94](../ai-service/rag_app/meal_generation.py#L94) | `value = int(re.sub(r"\D", "", target[1]))` | Lưu vào `value` kết quả của lời gọi `int(re.sub('\\D', '', target[1]))`. |
| [95](../ai-service/rag_app/meal_generation.py#L95) | `if not 1000 <= value <= 3500:` | Chỉ chấp nhận mục tiêu trong giới hạn cấu hình của bộ tạo. Nếu vượt, bỏ mục tiêu vừa nhập và hỏi lại. |
| [96](../ai-service/rag_app/meal_generation.py#L96) | `draft.pop("target", None)` | Lấy và loại phần tử hoặc khóa tương ứng bằng `draft.pop('target', None)`. |
| [97](../ai-service/rag_app/meal_generation.py#L97) | `return draft, "Bộ tạo thực đơn nhận mục tiêu từ 1.000 đến 3.500 kcal/ngày. Bạn muố…` | Kết thúc hàm và trả bộ giá trị `(draft, 'Bộ tạo thực đơn nhận mục tiêu từ 1.000 đến 3.500 kcal/ngày. Bạn muốn nhập mục tiêu nào trong kh…`. |
| [98](../ai-service/rag_app/meal_generation.py#L98) | `draft["target"] = value` | Gán `draft['target']` bằng `value`. |
| [99](../ai-service/rag_app/meal_generation.py#L99) | `if re.search(r"\b(?:pho thong\|tham khao chung)\b", text):` | Nhận một trong hai tên chế độ từ câu chữ. Tầng Java nhận request thực tế có logic cấu hình riêng. |
| [100](../ai-service/rag_app/meal_generation.py#L100) | `draft["planningMode"] = "GENERAL_REFERENCE"` | Lưu vào `draft['planningMode']` `'GENERAL_REFERENCE'`. |
| [101](../ai-service/rag_app/meal_generation.py#L101) | `elif MEDICAL_MENU.search(text):` | Chạy nhánh thụt vào bên dưới khi `MEDICAL_MENU.search(text)` cho kết quả đúng hoặc tìm được dữ liệu. |
| [102](../ai-service/rag_app/meal_generation.py#L102) | `draft["planningMode"] = "COMBINED_TYPE2"` | Lưu vào `draft['planningMode']` `'COMBINED_TYPE2'`. |
| [103](../ai-service/rag_app/meal_generation.py#L103) | `if draft.get("days", 1) not in (1, 7):` | Nếu số ngày ngoài 1 hoặc 7, bỏ giá trị đó khỏi bản nháp và đề nghị chọn khoảng mà hệ thống hỗ trợ. |
| [104](../ai-service/rag_app/meal_generation.py#L104) | `draft.pop("days", None)` | Lấy và loại phần tử hoặc khóa tương ứng bằng `draft.pop('days', None)`. |
| [105](../ai-service/rag_app/meal_generation.py#L105) | `return draft, "Hệ thống tạo được 1 ngày hoặc 7 ngày liên tiếp. Bạn muốn chọn khoản…` | Kết thúc hàm và trả bộ giá trị `(draft, 'Hệ thống tạo được 1 ngày hoặc 7 ngày liên tiếp. Bạn muốn chọn khoảng nào?')`. |
| [106](../ai-service/rag_app/meal_generation.py#L106) | `if re.search(r"\b(?:re\|tiet kiem\|ngan sach\|gia tien\|\d+\s*(?:k\|nghin\|ngan\|dong\|vnd…` | Khi câu yêu cầu ngân sách, báo giới hạn do bộ tạo chưa có giá món và hỏi người dùng có muốn tiếp tục theo điều kiện khác. |
| [107](../ai-service/rag_app/meal_generation.py#L107) | `return None, "Danh mục món hiện chưa có giá, nên mình chưa thể tạo thực đơn theo n…` | Kết thúc hàm và trả bộ giá trị `(None, 'Danh mục món hiện chưa có giá, nên mình chưa thể tạo thực đơn theo ngân sách. Bạn có muốn chọn n…`. |
| [108](../ai-service/rag_app/meal_generation.py#L108) | `restrictions = re.sub(r"\b(?:4 bua\|bon bua\|(?:tranh\|khong) lap mon trong ngay)\b",…` | Lưu vào `restrictions` văn bản sau khi tìm và thay theo mẫu qua `re.sub('\\b(?:4 bua\|bon bua\|(?:tranh\|khong) lap mon trong ngay)\\b', '', text)`. |
| [109](../ai-service/rag_app/meal_generation.py#L109) | `if re.search(r"\b(?:chay\|khong (?:an\|dung\|chua)\|khong (?:co \|can )?bua phu\|bo bua\|…` | Chạy nhánh thụt vào bên dưới khi `restrictions` có đoạn khớp mẫu `'\\b(?:chay\|khong (?:an\|dung\|chua)\|khong (?:co \|can )?bua phu\|bo bua\|tranh\|di ung\|\\d+ (?:phut…`. |
| [110–111](../ai-service/rag_app/meal_generation.py#L110) | `return None, ("Mẫu đang tạo gồm bữa sáng, trưa, tối và bữa phụ. Điều kiện loại trừ…` | Kết thúc hàm và trả bộ giá trị `(None, 'Mẫu đang tạo gồm bữa sáng, trưa, tối và bữa phụ. Điều kiện loại trừ món và dị ứng lấy từ hồ sơ đ…`. |
| [112](../ai-service/rag_app/meal_generation.py#L112) | `draft.setdefault("date", today.isoformat())` | Đặt ngày mặc định là hôm nay nếu câu hỏi chưa đưa ngày. Hai dòng sau làm tương tự cho số ngày và chế độ. |
| [113](../ai-service/rag_app/meal_generation.py#L113) | `draft.setdefault("days", 1)` | Lấy giá trị hiện có hoặc tạo giá trị mặc định cho khóa bằng `draft.setdefault('days', 1)`. |
| [114](../ai-service/rag_app/meal_generation.py#L114) | `draft.setdefault("planningMode", "COMBINED_TYPE2")` | Lấy giá trị hiện có hoặc tạo giá trị mặc định cho khóa bằng `draft.setdefault('planningMode', 'COMBINED_TYPE2')`. |
| [115](../ai-service/rag_app/meal_generation.py#L115) | `return draft, None` | Trả bộ thiết lập đã hoàn thiện cùng `None` ở vị trí lý do lỗi để hàm gọi biết có thể tiếp tục. |

[Về tài liệu chính](../HUONG_DAN_BAO_VE_CHATBOT.md)

<a id="module-meal_requests"></a>

## `meal_requests.py`

Đọc ví dụ “giảm còn nửa suất” hoặc “đổi món bữa trưa giảm kcal”. File này tách tên bữa, món, chất, hướng và đơn vị. Việc biết người dùng muốn gì là bước riêng so với kiểm món mới có thật sự đáp ứng được yêu cầu.

[Mở file gốc](../ai-service/rag_app/meal_requests.py) · 177 dòng trong bản được đọc.

[`nutrient_fields`](#meal_requests-l32) · [`missing_nutrients`](#meal_requests-l36) · [`decimal`](#meal_requests-l48) · [`plain_name`](#meal_requests-l52) · [`SwapReference`](#meal_requests-l57) · [`swap_reference`](#meal_requests-l63) · [`MealChange`](#meal_requests-l92) · [`MealChange.matches`](#meal_requests-l104) · [`MealChange.requested_amount`](#meal_requests-l124) · [`parse_meal_change`](#meal_requests-l132)

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [1](../ai-service/rag_app/meal_requests.py#L1) | `"""Describe and verify changes that can be checked against a saved meal."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [3](../ai-service/rag_app/meal_requests.py#L3) | `import re` | Nạp `re` để dùng trong file này. |
| [4](../ai-service/rag_app/meal_requests.py#L4) | `import unicodedata` | Nạp `unicodedata` để dùng trong file này. |
| [5](../ai-service/rag_app/meal_requests.py#L5) | `from dataclasses import dataclass` | Lấy `dataclass` từ `dataclasses` để các đoạn bên dưới gọi trực tiếp. |
| [6](../ai-service/rag_app/meal_requests.py#L6) | `from decimal import Decimal` | Lấy `Decimal` từ `decimal` để các đoạn bên dưới gọi trực tiếp. |
| [8](../ai-service/rag_app/meal_requests.py#L8) | `from rag_app.retrieval import fold` | Lấy `fold` từ [`retrieval.py`](../ai-service/rag_app/retrieval.py) để các đoạn bên dưới gọi trực tiếp. |
| [10–17](../ai-service/rag_app/meal_requests.py#L10) | `NUTRIENTS = { "energy_kcal": ("Năng lượng", "kcal", r"calo\|kcal\|calorie[s]?\|nang l…` | Bảng ánh xạ cụm từ người dùng hay gõ thành khóa số liệu mà Python nhận trong dữ liệu thực đơn. |
| [11](../ai-service/rag_app/meal_requests.py#L11) | `"energy_kcal": ("Năng lượng", "kcal", r"calo\|kcal\|calorie[s]?\|nang luong"),` | ↳ Trường `'energy_kcal'` nhận bộ giá trị `('Năng lượng', 'kcal', 'calo\|kcal\|calorie[s]?\|nang luong')`. |
| [12](../ai-service/rag_app/meal_requests.py#L12) | `"carbohydrate_g": ("Carbohydrate (carb)", "g", r"carb[s]?\|carbohydrate[s]?\|glucid\|…` | ↳ Trường `'carbohydrate_g'` nhận bộ giá trị `('Carbohydrate (carb)', 'g', 'carb[s]?\|carbohydrate[s]?\|glucid\|tinh bot')`. |
| [13](../ai-service/rag_app/meal_requests.py#L13) | `"protein_g": ("Chất đạm", "g", r"protein\|dam"),` | ↳ Trường `'protein_g'` nhận bộ giá trị `('Chất đạm', 'g', 'protein\|dam')`. |
| [14](../ai-service/rag_app/meal_requests.py#L14) | `"fat_g": ("Chất béo", "g", r"lipid\|chat beo\|fat"),` | ↳ Trường `'fat_g'` nhận bộ giá trị `('Chất béo', 'g', 'lipid\|chat beo\|fat')`. |
| [15](../ai-service/rag_app/meal_requests.py#L15) | `"fiber_g": ("Chất xơ", "g", r"chat xo\|fiber"),` | ↳ Trường `'fiber_g'` nhận bộ giá trị `('Chất xơ', 'g', 'chat xo\|fiber')`. |
| [16](../ai-service/rag_app/meal_requests.py#L16) | `"sodium_mg": ("Natri", "mg", r"natri\|sodium"),` | ↳ Trường `'sodium_mg'` nhận bộ giá trị `('Natri', 'mg', 'natri\|sodium')`. |
| [18–21](../ai-service/rag_app/meal_requests.py#L18) | `UNAVAILABLE = { "đường tổng": r"duong", "muối": r"muoi", "cholesterol": r"choleste…` | Bảng các loại chỉ số thiếu hoặc chưa có số tin cậy trong hợp đồng hiện tại. Tầng chat dùng để báo giới hạn đúng chỉ số được hỏi. |
| [22](../ai-service/rag_app/meal_requests.py#L22) | `MEAL_QUALIFIER = r"(?:bua\|mon\|buoi) (?:sang\|trua\|toi\|phu)"` | Lưu vào `MEAL_QUALIFIER` `'(?:bua\|mon\|buoi) (?:sang\|trua\|toi\|phu)'`. |
| [23](../ai-service/rag_app/meal_requests.py#L23) | `AMOUNT_PATTERN = r"\b(?:con\|xuong\|len\|o muc\|thanh)\s*(\d+(?:[.,]\d+)?)\s*(mg\|g\|gam…` | Lưu vào `AMOUNT_PATTERN` `'\\b(?:con\|xuong\|len\|o muc\|thanh)\\s*(\\d+(?:[.,]\\d+)?)\\s*(mg\|g\|gam…`. |
| [24](../ai-service/rag_app/meal_requests.py#L24) | `RELATIVE_AMOUNT_PATTERN = r"\b(giam\|bot\|tang)(?: them\| di)?\s*(\d+(?:[.,]\d+)?)\s*…` | Lưu vào `RELATIVE_AMOUNT_PATTERN` `'\\b(giam\|bot\|tang)(?: them\| di)?\\s*(\\d+(?:[.,]\\d+)?)\\s*%'`. |
| [25](../ai-service/rag_app/meal_requests.py#L25) | `PORTION_PATTERN = r"\b(?:khau phan\|luong (?:an\|com)\|giam (?:luong\|phan)\|tang (?:lu…` | Lưu vào `PORTION_PATTERN` chuỗi bắt đầu bằng `'\\b(?:khau phan\|luong (?:an\|com)\|giam (?:luong\|phan)\|tang (?:luong\|p…`. |
| [26–29](../ai-service/rag_app/meal_requests.py#L26) | `DIRECTION_PATTERNS = { -1: r"(?:it\|thap\|giam\|bot\|nho\|giam bot\|cat bot\|ha)",` | Lưu vào `DIRECTION_PATTERNS` từ điển có `-1` lấy từ `'(?:it\|thap\|giam\|bot\|nho\|giam bot\|cat bot\|h…`, `1` lấy từ `'(?:nhieu\|cao\|tang\|them\|lon\|bo sung)'`. |

<a id="meal_requests-l32"></a>

### `nutrient_fields` ở dòng 32

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [32](../ai-service/rag_app/meal_requests.py#L32) | `def nutrient_fields(text):` | Khai báo hàm `nutrient_fields()`. Đầu vào gồm `text`. |
| [33](../ai-service/rag_app/meal_requests.py#L33) | `return [field for field, (_, _, pattern) in NUTRIENTS.items() if re.search(rf"\b(?…` | Kết thúc hàm và trả danh sách tạo từ giá trị `field` khi duyệt `(field, (_, _, pattern))` trong `NUTRIENTS.items()` và chỉ lấy phần thỏa `text` có đoạn khớp mẫu `f'\\b(?:{pattern})\\b'`. |

<a id="meal_requests-l36"></a>

### `missing_nutrients` ở dòng 36

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [36](../ai-service/rag_app/meal_requests.py#L36) | `def missing_nutrients(message):` | Tìm chất được nhắc nhưng thiếu dữ liệu phù hợp để trả hoặc yêu cầu điều chỉnh. Khai báo hàm `missing_nutrients()`. Đầu vào gồm `message`. |
| [37–40](../ai-service/rag_app/meal_requests.py#L37) | `text = re.sub( r"\b(?:dinh duong\|duong huyet\|duong mau\|tieu duong\|dai thao duong\|(…` | Lưu vào `text` văn bản sau khi tìm và thay theo mẫu qua `re.sub('\\b(?:dinh duong\|duong huyet\|duong mau\|tieu duong\|dai thao duong\|(?:chat )?bot duong\|duong…`. |
| [41](../ai-service/rag_app/meal_requests.py#L41) | `# "gì" (what) and GI collapse to the same string without accents.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [42](../ai-service/rag_app/meal_requests.py#L42) | `text = re.sub(r"(?<!\w)gi(?!\w)", "gi" if re.search(r"\bGI\b\|\bgi cua\b", message)…` | Lưu vào `text` văn bản sau khi tìm và thay theo mẫu qua `re.sub('(?<!\\w)gi(?!\\w)', 'gi' if re.search('\\bGI\\b\|\\bgi cua\\b', message) else '', text)`. |
| [43](../ai-service/rag_app/meal_requests.py#L43) | `if re.search(r"\bchi so duong huyet\b", fold(message)):` | Chạy nhánh thụt vào bên dưới khi `fold(message)` có đoạn khớp mẫu `'\\bchi so duong huyet\\b'`. |
| [44](../ai-service/rag_app/meal_requests.py#L44) | `text += " gl"` | Cập nhật ngay `text` bằng cách cộng hoặc nối với `' gl'`. |
| [45](../ai-service/rag_app/meal_requests.py#L45) | `return [label for label, pattern in UNAVAILABLE.items() if re.search(rf"\b(?:{patt…` | Kết thúc hàm và trả danh sách tạo từ giá trị `label` khi duyệt `(label, pattern)` trong `UNAVAILABLE.items()` và chỉ lấy phần thỏa `text` có đoạn khớp mẫu `f'\\b(?:{pattern})\\b'`. |

<a id="meal_requests-l48"></a>

### `decimal` ở dòng 48

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [48](../ai-service/rag_app/meal_requests.py#L48) | `def decimal(text):` | Khai báo hàm `decimal()`. Đầu vào gồm `text`. |
| [49](../ai-service/rag_app/meal_requests.py#L49) | `return Decimal(str(text).replace(",", "."))` | Kết thúc hàm và trả đối tượng `Decimal(str(text).replace(',', '.'))`. |

<a id="meal_requests-l52"></a>

### `plain_name` ở dòng 52

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [52](../ai-service/rag_app/meal_requests.py#L52) | `def plain_name(item):` | Khai báo hàm `plain_name()`. Đầu vào gồm `item` là một món hoặc một bản ghi. |
| [53](../ai-service/rag_app/meal_requests.py#L53) | `return fold(item.name.split("(")[0].strip())` | Kết thúc hàm và trả kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(item.name.split('(')[0].strip())`. |
| [56](../ai-service/rag_app/meal_requests.py#L56) | `@dataclass(frozen=True)` | Python tự tạo tiện ích cho lớp dữ liệu, như hàm khởi tạo dựa trên các trường. |

<a id="meal_requests-l57"></a>

### `SwapReference` ở dòng 57

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [57](../ai-service/rag_app/meal_requests.py#L57) | `class SwapReference:` | Khai báo lớp `SwapReference` để nhóm trường dữ liệu hoặc các hàm liên quan. |
| [58](../ai-service/rag_app/meal_requests.py#L58) | `source: str` | Khai báo trường `source` kiểu `str`. Dòng này chưa đặt giá trị mặc định. |
| [59](../ai-service/rag_app/meal_requests.py#L59) | `replacement: str` | Khai báo trường `replacement` kiểu `str`. Dòng này chưa đặt giá trị mặc định. |
| [60](../ai-service/rag_app/meal_requests.py#L60) | `ambiguous_connector: bool` | Khai báo trường `ambiguous_connector` kiểu `bool`. Dòng này chưa đặt giá trị mặc định. |

<a id="meal_requests-l63"></a>

### `swap_reference` ở dòng 63

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [63](../ai-service/rag_app/meal_requests.py#L63) | `def swap_reference(message):` | Tách đối tượng được đổi khỏi món hoặc bữa đích. Các nhánh nhận dạng phải giữ cả trường hợp câu có từ nối mơ hồ. Khai báo hàm `swap_reference()`. Đầu vào gồm `message`. |
| [64–68](../ai-service/rag_app/meal_requests.py#L64) | `"""Separate the old dish from the replacement, retaining accented intent.` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [69–73](../ai-service/rag_app/meal_requests.py#L69) | `match = re.search( r"\b(?:đổi\|doi\|thay)\s+(?P<source>.+)\s+"` | Lưu vào `match` kết quả tìm mẫu `'\\b(?:đổi\|doi\|thay)\\s+(?P<source>.+)\\s+(?P<link>sang\|sáng\|bằng\|bang\|thành\|thanh\|qua)\\s+(?P…` ở bất kỳ vị trí nào trong `unicodedata.normalize('NFC', message)`. |
| [74](../ai-service/rag_app/meal_requests.py#L74) | `if not match:` | Chạy nhánh thụt vào bên dưới khi `match` rỗng hoặc sai theo cách Python đánh giá. |
| [75](../ai-service/rag_app/meal_requests.py#L75) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [76–77](../ai-service/rag_app/meal_requests.py#L76) | `# A meal qualifier such as 'bữa sáng giúp mình' has no replacement` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [78](../ai-service/rag_app/meal_requests.py#L78) | `if fold(match['source']).split()[-1] in {'bua', 'buoi', 'mon'} and fold(match['lin…` | Chạy nhánh thụt vào bên dưới khi `fold(match['source']).split()[-1]` nằm trong `{'bua', 'buoi', 'mon'}` và `fold(match['link'])` bằng `'sang'`. |
| [79](../ai-service/rag_app/meal_requests.py#L79) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [80](../ai-service/rag_app/meal_requests.py#L80) | `source = re.sub(MEAL_QUALIFIER, ' ', fold(match['source']))` | Lưu vào `source` văn bản sau khi tìm và thay theo mẫu qua `re.sub(MEAL_QUALIFIER, ' ', fold(match['source']))`. |
| [81](../ai-service/rag_app/meal_requests.py#L81) | `source = re.sub(r'\b(?:sang\|trua\|toi) (?:nay\|mai)\b', ' ', source)` | Lưu vào `source` văn bản sau khi tìm và thay theo mẫu qua `re.sub('\\b(?:sang\|trua\|toi) (?:nay\|mai)\\b', ' ', source)`. |
| [82](../ai-service/rag_app/meal_requests.py#L82) | `source = re.sub(r'^(?:(?:giup\|cho\|minh\|toi\|em\|mon\|mot\|phan\|khau phan)\s+)+', '', s…` | Lưu vào `source` văn bản sau khi tìm và thay theo mẫu qua `re.sub('^(?:(?:giup\|cho\|minh\|toi\|em\|mon\|mot\|phan\|khau phan)\\s+)+', '', source.strip())`. |
| [83](../ai-service/rag_app/meal_requests.py#L83) | `source = re.sub(r'\b(?:o\|vao\|cho\|cua)\s*$', '', source).strip()` | Lưu vào `source` kết quả bỏ khoảng trắng hai đầu theo mặc định qua `re.sub('\\b(?:o\|vao\|cho\|cua)\\s*$', '', source).strip()`. |
| [84](../ai-service/rag_app/meal_requests.py#L84) | `source = re.sub(r'\s+', ' ', source)` | Lưu vào `source` văn bản sau khi tìm và thay theo mẫu qua `re.sub('\\s+', ' ', source)`. |
| [85](../ai-service/rag_app/meal_requests.py#L85) | `replacement = re.split(r'\s+(?:cho\|giúp\|giup\|với điều kiện\|voi dieu kien)\b', matc…` | Lưu vào `replacement` phần tử có khóa hoặc chỉ số `0` trong `re.split('\\s+(?:cho\|giúp\|giup\|với điều kiện\|voi dieu kien)\\b', matc…`. |
| [86](../ai-service/rag_app/meal_requests.py#L86) | `replacement = re.sub(r'^(?:món\|mon\|loại\|loai)\s+', '', replacement, flags=re.I)` | Lưu vào `replacement` văn bản sau khi tìm và thay theo mẫu qua `re.sub('^(?:món\|mon\|loại\|loai)\\s+', '', replacement, flags=re.I)`. |
| [87](../ai-service/rag_app/meal_requests.py#L87) | `replacement = re.sub(r'\s+(?:được không\|duoc khong\|nhé\|nhe\|nha\|đi\|di\|với\|voi\|thôi\|…` | Lưu vào `replacement` kết quả bỏ khoảng trắng hai đầu theo mặc định qua `re.sub('\\s+(?:được không\|duoc khong\|nhé\|nhe\|nha\|đi\|di\|với\|voi\|thôi\|thoi)\\s*$', '', replacement, f…`. |
| [88](../ai-service/rag_app/meal_requests.py#L88) | `return SwapReference(source, replacement, match['link'].casefold() == 'sáng')` | Kết thúc hàm và trả đối tượng `SwapReference(source, replacement, match['link'].casefold() == 'sáng')`. |
| [91](../ai-service/rag_app/meal_requests.py#L91) | `@dataclass(frozen=True)` | Python tự tạo tiện ích cho lớp dữ liệu, như hàm khởi tạo dựa trên các trường. |

<a id="meal_requests-l92"></a>

### `MealChange` ở dòng 92

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [92](../ai-service/rag_app/meal_requests.py#L92) | `class MealChange:` | Khai báo lớp `MealChange` để nhóm trường dữ liệu hoặc các hàm liên quan. |
| [93](../ai-service/rag_app/meal_requests.py#L93) | `dish: str \| None` | Khai báo trường `dish` kiểu `str \| None`. Dòng này chưa đặt giá trị mặc định. |
| [94](../ai-service/rag_app/meal_requests.py#L94) | `nutrient_directions: tuple[tuple[str, int], ...]` | Khai báo trường `nutrient_directions` kiểu `tuple[tuple[str, int], ...]`. Dòng này chưa đặt giá trị mặc định. |
| [95](../ai-service/rag_app/meal_requests.py#L95) | `whole_day: bool` | Khai báo trường `whole_day` kiểu `bool`. Dòng này chưa đặt giá trị mặc định. |
| [96](../ai-service/rag_app/meal_requests.py#L96) | `keep_recipe: bool` | Khai báo trường `keep_recipe` kiểu `bool`. Dòng này chưa đặt giá trị mặc định. |
| [97](../ai-service/rag_app/meal_requests.py#L97) | `amount_direction: int` | Khai báo trường `amount_direction` kiểu `int`. Dòng này chưa đặt giá trị mặc định. |
| [98](../ai-service/rag_app/meal_requests.py#L98) | `amount: tuple[Decimal, str] \| None` | Khai báo trường `amount` kiểu `tuple[Decimal, str] \| None`. Dòng này chưa đặt giá trị mặc định. |
| [99](../ai-service/rag_app/meal_requests.py#L99) | `relative_amount: Decimal \| None` | Khai báo trường `relative_amount` kiểu `Decimal \| None`. Dòng này chưa đặt giá trị mặc định. |
| [100](../ai-service/rag_app/meal_requests.py#L100) | `unknown: tuple[str, ...]` | Khai báo trường `unknown` kiểu `tuple[str, ...]`. Dòng này chưa đặt giá trị mặc định. |
| [101](../ai-service/rag_app/meal_requests.py#L101) | `numeric_nutrient: bool` | Khai báo trường `numeric_nutrient` kiểu `bool`. Dòng này chưa đặt giá trị mặc định. |
| [102](../ai-service/rag_app/meal_requests.py#L102) | `exclusion: bool` | Khai báo trường `exclusion` kiểu `bool`. Dòng này chưa đặt giá trị mặc định. |

<a id="meal_requests-l104"></a>

### `MealChange.matches` ở dòng 104

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [104](../ai-service/rag_app/meal_requests.py#L104) | `def matches(self, original, replacement, before, after):` | So kết quả mới với món ban đầu và tổng trước/sau. Hướng tăng giảm, mức lượng và những yêu cầu giữ nguyên được kiểm theo `MealChange`. Khai báo hàm `matches()`. Đầu vào gồm `original`, `replacement`, `before`, `after`. |
| [105](../ai-service/rag_app/meal_requests.py#L105) | `if self.unknown or self.numeric_nutrient or self.exclusion:` | Chạy nhánh thụt vào bên dưới khi `self.unknown` có giá trị được Python coi là đúng hoặc `self.numeric_nutrient` có giá trị được Python coi là đúng hoặc `self.exclusion` có giá trị được Python coi là đúng. |
| [106](../ai-service/rag_app/meal_requests.py#L106) | `return False` | Kết thúc hàm và trả `False`. |
| [107](../ai-service/rag_app/meal_requests.py#L107) | `if self.dish and self.dish not in {plain_name(replacement), fold(replacement.name)…` | Chạy nhánh thụt vào bên dưới khi `self.dish` có giá trị được Python coi là đúng và `self.dish` không nằm trong `{plain_name(replacement), fold(replacement.name), fold(replacement.re…`. |
| [108](../ai-service/rag_app/meal_requests.py#L108) | `return False` | Kết thúc hàm và trả `False`. |
| [109](../ai-service/rag_app/meal_requests.py#L109) | `if self.keep_recipe and (original.recipe_id, original.recipe_version, original.uni…` | Chạy nhánh thụt vào bên dưới khi `self.keep_recipe` có giá trị được Python coi là đúng và `(original.recipe_id, original.recipe_version, original.unit)` khác `(replacement.recipe_id, replacement.recipe_version, replacement.unit)`. |
| [110](../ai-service/rag_app/meal_requests.py#L110) | `return False` | Kết thúc hàm và trả `False`. |
| [111](../ai-service/rag_app/meal_requests.py#L111) | `if self.amount_direction and (original.unit != replacement.unit or self.amount_dir…` | Chạy nhánh thụt vào bên dưới khi `self.amount_direction` có giá trị được Python coi là đúng và (`original.unit` khác `replacement.unit` hoặc `self.amount_direction * (decimal(replacement.amount) - decimal(origin…` nhỏ hơn hoặc bằng `0`). |
| [112](../ai-service/rag_app/meal_requests.py#L112) | `return False` | Kết thúc hàm và trả `False`. |
| [113](../ai-service/rag_app/meal_requests.py#L113) | `if self.amount and (decimal(replacement.amount), replacement.unit) != self.amount:` | Chạy nhánh thụt vào bên dưới khi `self.amount` có giá trị được Python coi là đúng và `(decimal(replacement.amount), replacement.unit)` khác `self.amount`. |
| [114](../ai-service/rag_app/meal_requests.py#L114) | `return False` | Kết thúc hàm và trả `False`. |
| [115](../ai-service/rag_app/meal_requests.py#L115) | `if self.relative_amount is not None and (original.unit != replacement.unit or deci…` | Chạy nhánh thụt vào bên dưới khi `self.relative_amount` khác giá trị `None` và (`original.unit` khác `replacement.unit` hoặc `decimal(replacement.amount)` khác `decimal(original.amount) * self.relative_amount`). |
| [116](../ai-service/rag_app/meal_requests.py#L116) | `return False` | Kết thúc hàm và trả `False`. |
| [117](../ai-service/rag_app/meal_requests.py#L117) | `a, b = (before.totals, after.totals) if self.whole_day else (original.nutrients, r…` | Lưu vào `(a, b)` `(before.totals, after.totals)` khi `self.whole_day` có giá trị được Python coi là đúng, ngược lại lấy `(original.nutrients, replacement.nutrients)`. |
| [118](../ai-service/rag_app/meal_requests.py#L118) | `for field, direction in self.nutrient_directions:` | Lần lượt lấy `(field, direction)` từ `self.nutrient_directions` và chạy cùng khối lệnh cho mỗi lượt. |
| [119](../ai-service/rag_app/meal_requests.py#L119) | `old, new = getattr(a, field), getattr(b, field)` | Lưu vào `(old, new)` bộ giá trị `(getattr(a, field), getattr(b, field))`. |
| [120](../ai-service/rag_app/meal_requests.py#L120) | `if old is None or new is None or direction * (decimal(new) - decimal(old)) <= 0:` | Chạy nhánh thụt vào bên dưới khi `old` chính là `None` hoặc `new` chính là `None` hoặc `direction * (decimal(new) - decimal(old))` nhỏ hơn hoặc bằng `0`. |
| [121](../ai-service/rag_app/meal_requests.py#L121) | `return False` | Kết thúc hàm và trả `False`. |
| [122](../ai-service/rag_app/meal_requests.py#L122) | `return True` | Kết thúc hàm và trả `True`. |

<a id="meal_requests-l124"></a>

### `MealChange.requested_amount` ở dòng 124

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [124](../ai-service/rag_app/meal_requests.py#L124) | `def requested_amount(self, item):` | Tính lượng đích từ yêu cầu trực tiếp hoặc phần trăm so với khẩu phần cũ khi số liệu cho phép. Khai báo hàm `requested_amount()`. Đầu vào gồm `item` là một món hoặc một bản ghi. |
| [125](../ai-service/rag_app/meal_requests.py#L125) | `if self.amount and self.amount[1] == item.unit:` | Chạy nhánh thụt vào bên dưới khi `self.amount` có giá trị được Python coi là đúng và `self.amount[1]` bằng `item.unit`. |
| [126](../ai-service/rag_app/meal_requests.py#L126) | `return self.amount[0]` | Kết thúc hàm và trả phần tử có khóa hoặc chỉ số `0` trong `self.amount`. |
| [127](../ai-service/rag_app/meal_requests.py#L127) | `if self.relative_amount is not None:` | Chạy nhánh thụt vào bên dưới khi `self.relative_amount` khác giá trị `None`. |
| [128](../ai-service/rag_app/meal_requests.py#L128) | `return decimal(item.amount) * self.relative_amount` | Kết thúc hàm và trả `decimal(item.amount)` nhân với `self.relative_amount`. |
| [129](../ai-service/rag_app/meal_requests.py#L129) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |

<a id="meal_requests-l132"></a>

### `parse_meal_change` ở dòng 132

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [132](../ai-service/rag_app/meal_requests.py#L132) | `def parse_meal_change(message):` | Phân tích câu sau chuẩn hóa, rút ra trường của `MealChange`. Nếu một loại thay đổi không được hỗ trợ, kết quả giữ thông tin để nhánh thực đơn hỏi lại hoặc báo giới hạn. Khai báo hàm `parse_meal_change()`. Đầu vào gồm `message`. |
| [133](../ai-service/rag_app/meal_requests.py#L133) | `text = fold(message)` | Lưu vào `text` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(message)`. |
| [134](../ai-service/rag_app/meal_requests.py#L134) | `cleaned = re.sub(MEAL_QUALIFIER, "", text)` | Lưu vào `cleaned` văn bản sau khi tìm và thay theo mẫu qua `re.sub(MEAL_QUALIFIER, '', text)`. |
| [135](../ai-service/rag_app/meal_requests.py#L135) | `named = re.search(r"\b(?:doi\|thay)\b.*?\b(?:bang\|thanh\|sang\|qua)\s+([^,;.!?]+)", c…` | Lưu vào `named` kết quả tìm mẫu `'\\b(?:doi\|thay)\\b.*?\\b(?:bang\|thanh\|sang\|qua)\\s+([^,;.!?]+)'` ở bất kỳ vị trí nào trong `cleaned`. |
| [136](../ai-service/rag_app/meal_requests.py#L136) | `dish = None` | Lưu vào `dish` `None`, tức chưa có giá trị. |
| [137](../ai-service/rag_app/meal_requests.py#L137) | `if named:` | Chạy nhánh thụt vào bên dưới khi `named` có giá trị được Python coi là đúng. |
| [138](../ai-service/rag_app/meal_requests.py#L138) | `name = re.split(r"\s+\b(?:cho\|minh nhe\|giup\|voi dieu kien\|nhung\|va\|de)\b", named[1…` | Lưu vào `name` phần tử có khóa hoặc chỉ số `0` trong `re.split('\\s+\\b(?:cho\|minh nhe\|giup\|voi dieu kien\|nhung\|va\|de)\\b',…`. |
| [139](../ai-service/rag_app/meal_requests.py#L139) | `name = re.sub(r"\s+\b(?:duoc khong\|nhe\|nha\|di\|voi\|thoi)\s*$", "", name).strip()` | Lưu vào `name` kết quả bỏ khoảng trắng hai đầu theo mặc định qua `re.sub('\\s+\\b(?:duoc khong\|nhe\|nha\|di\|voi\|thoi)\\s*$', '', name).strip()`. |
| [140](../ai-service/rag_app/meal_requests.py#L140) | `if re.fullmatch(r"(?:mon\|mon an\|lua chon\|phuong an)\s*(?:khac\|moi)?", name):` | Chạy nhánh thụt vào bên dưới khi `name` khớp toàn bộ mẫu `'(?:mon\|mon an\|lua chon\|phuong an)\\s*(?:khac\|moi)?'`. |
| [141](../ai-service/rag_app/meal_requests.py#L141) | `name = ""` | Lưu vào `name` `''`. |
| [142](../ai-service/rag_app/meal_requests.py#L142) | `qualifier = re.sub(r"^(?:mon an\|mon\|lua chon\|phuong an)\s+", "", name)` | Lưu vào `qualifier` văn bản sau khi tìm và thay theo mẫu qua `re.sub('^(?:mon an\|mon\|lua chon\|phuong an)\\s+', '', name)`. |
| [143](../ai-service/rag_app/meal_requests.py#L143) | `if qualifier and not re.match(r"(?:mot \|[0-9]\|it \|nhieu \|cao \|thap \|loai khac\|phan…` | Chạy nhánh thụt vào bên dưới khi `qualifier` có giá trị được Python coi là đúng và `re.match('(?:mot \|[0-9]\|it \|nhieu \|cao \|thap \|loai khac\|phan khac)',…` rỗng hoặc sai theo cách Python đánh giá. |
| [144](../ai-service/rag_app/meal_requests.py#L144) | `dish = name` | Gán `dish` bằng `name`. |
| [145](../ai-service/rag_app/meal_requests.py#L145) | `direction_text = re.sub(r"\bbao nhieu\b", "", text)` | Lưu vào `direction_text` văn bản sau khi tìm và thay theo mẫu qua `re.sub('\\bbao nhieu\\b', '', text)`. |
| [146](../ai-service/rag_app/meal_requests.py#L146) | `nutrient_directions = []` | Lưu vào `nutrient_directions` danh sách rỗng. |
| [147](../ai-service/rag_app/meal_requests.py#L147) | `for field, (_, _, metric) in NUTRIENTS.items():` | Lần lượt lấy `(field, (_, _, metric))` từ `NUTRIENTS.items()` và chạy cùng khối lệnh cho mỗi lượt. |
| [148](../ai-service/rag_app/meal_requests.py#L148) | `for direction, action in DIRECTION_PATTERNS.items():` | Lần lượt lấy `(direction, action)` từ `DIRECTION_PATTERNS.items()` và chạy cùng khối lệnh cho mỗi lượt. |
| [149](../ai-service/rag_app/meal_requests.py#L149) | `if re.search(rf"\b{action}\s+(?:hon\s+)?(?:(?:{metric})\b)\|\b(?:{metric})\s+{actio…` | Chạy nhánh thụt vào bên dưới khi `direction_text` có đoạn khớp mẫu `f'\\b{action}\\s+(?:hon\\s+)?(?:(?:{metric})\\b)\|\\b(?:{metric})\\s+{action}(?:\\s+hon)?\\b'`. |
| [150](../ai-service/rag_app/meal_requests.py#L150) | `nutrient_directions.append((field, direction))` | Thêm một phần tử vào cuối danh sách bằng `nutrient_directions.append((field, direction))`. |
| [151](../ai-service/rag_app/meal_requests.py#L151) | `amount_match = re.search(AMOUNT_PATTERN, text)` | Lưu vào `amount_match` kết quả tìm mẫu `AMOUNT_PATTERN` ở bất kỳ vị trí nào trong `text`. |
| [152](../ai-service/rag_app/meal_requests.py#L152) | `amount = None` | Lưu vào `amount` `None`, tức chưa có giá trị. |
| [153](../ai-service/rag_app/meal_requests.py#L153) | `if amount_match and amount_match[2] != "mg" and not re.search(rf"\b(?:{'\|'.join(va…` | Chạy nhánh thụt vào bên dưới khi `amount_match` có giá trị được Python coi là đúng và `amount_match[2]` khác `'mg'` và `re.search(f"\\b(?:{'\|'.join((value[2] for value in NUTRIENTS.values()…` rỗng hoặc sai theo cách Python đánh giá. |
| [154](../ai-service/rag_app/meal_requests.py#L154) | `unit = {"gam": "g", "gram": "g", "suat": "serving", "phan": "serving"}.get(amount_…` | Lưu vào `unit` giá trị của khóa `amount_match[2]` trong `{'gam': 'g', 'gram': 'g', 'suat': 'serving', 'phan': 'serving'}`, dùng `amount_match[2]` nếu thiếu khóa. |
| [155](../ai-service/rag_app/meal_requests.py#L155) | `amount = (decimal(amount_match[1]), unit)` | Lưu vào `amount` bộ giá trị `(decimal(amount_match[1]), unit)`. |
| [156](../ai-service/rag_app/meal_requests.py#L156) | `relative = re.search(RELATIVE_AMOUNT_PATTERN, text)` | Lưu vào `relative` kết quả tìm mẫu `RELATIVE_AMOUNT_PATTERN` ở bất kỳ vị trí nào trong `text`. |
| [157](../ai-service/rag_app/meal_requests.py#L157) | `relative_amount = None` | Lưu vào `relative_amount` `None`, tức chưa có giá trị. |
| [158](../ai-service/rag_app/meal_requests.py#L158) | `if re.search(r"\b(?:nua suat\|nua phan\|mot nua)\b", cleaned) and not re.search(r"\b…` | Chạy nhánh thụt vào bên dưới khi `cleaned` có đoạn khớp mẫu `'\\b(?:nua suat\|nua phan\|mot nua)\\b'` và `re.search('\\b(?:calo\|kcal\|carb\|dam\|beo)\\s+(?:di\\s+)?(?:mot\\s+)?nu…` rỗng hoặc sai theo cách Python đánh giá. |
| [159](../ai-service/rag_app/meal_requests.py#L159) | `amount = (Decimal("0.5"), "serving") if "mot nua" not in cleaned else amount` | Lưu vào `amount` `(Decimal('0.5'), 'serving')` khi `'mot nua'` không nằm trong `cleaned`, ngược lại lấy `amount`. |
| [160](../ai-service/rag_app/meal_requests.py#L160) | `relative_amount = Decimal("0.5") if "mot nua" in cleaned else None` | Lưu vào `relative_amount` `Decimal('0.5')` khi `'mot nua'` nằm trong `cleaned`, ngược lại lấy `None`. |
| [161](../ai-service/rag_app/meal_requests.py#L161) | `elif relative and (re.search(PORTION_PATTERN, text) or not nutrient_fields(text)):` | Chạy nhánh thụt vào bên dưới khi `relative` có giá trị được Python coi là đúng và (`text` có đoạn khớp mẫu `PORTION_PATTERN` hoặc `nutrient_fields(text)` rỗng hoặc sai theo cách Python đánh giá). |
| [162](../ai-service/rag_app/meal_requests.py#L162) | `delta = decimal(relative[2]) / 100` | Lưu vào `delta` `decimal(relative[2])` chia cho `100`. |
| [163](../ai-service/rag_app/meal_requests.py#L163) | `relative_amount = 1 + delta if relative[1] == "tang" else 1 - delta` | Lưu vào `relative_amount` `1 + delta` khi `relative[1]` bằng `'tang'`, ngược lại lấy `1 - delta`. |
| [164](../ai-service/rag_app/meal_requests.py#L164) | `portion = bool(amount or relative_amount is not None or re.search(PORTION_PATTERN,…` | Lưu vào `portion` kết quả đổi giá trị thành đúng hoặc sai qua `bool(amount or relative_amount is not None or re.search(PORTION_PATTERN, text))`. |
| [165](../ai-service/rag_app/meal_requests.py#L165) | `amount_direction = -1 if portion and re.search(r"\b(?:giam\|bot\|nho hon\|it hon\|xuon…` | Lưu vào `amount_direction` `-1` khi `portion` có giá trị được Python coi là đúng và `text` có đoạn khớp mẫu `'\\b(?:giam\|bot\|nho hon\|it hon\|xuong)\\b'`, ngược lại lấy `1 if portion and re.search('\\b(?:tang\|them\|lon hon\|nhieu hon\|len)\\b…`. |
| [166](../ai-service/rag_app/meal_requests.py#L166) | `whole_day = bool(re.search(r"\b(?:ca ngay\|toan ngay\|tong (?:calo\|kcal\|nang luong)?…` | Lưu vào `whole_day` kết quả đổi giá trị thành đúng hoặc sai qua `bool(re.search('\\b(?:ca ngay\|toan ngay\|tong (?:calo\|kcal\|nang luong)?\\s*(?:hom nay\|trong ngay))\\…`. |
| [167](../ai-service/rag_app/meal_requests.py#L167) | `unknown = tuple(missing_nutrients(message))` | Lưu vào `unknown` kết quả của lời gọi `tuple(missing_nutrients(message))`. |
| [168–169](../ai-service/rag_app/meal_requests.py#L168) | `# Amounts of nutrients and arbitrary ingredient constraints are not quantities` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [170](../ai-service/rag_app/meal_requests.py#L170) | `numeric_nutrient = bool(re.search(r"\d+(?:[.,]\d+)?\s*(?:kcal\|calo)\b", text) or n…` | Lưu vào `numeric_nutrient` kết quả đổi giá trị thành đúng hoặc sai qua `bool(re.search('\\d+(?:[.,]\\d+)?\\s*(?:kcal\|calo)\\b', text) or (nutrient_fields(text) and (amount…`. |
| [171–174](../ai-service/rag_app/meal_requests.py#L171) | `exclusion = bool(re.search( r"\b(?:khong (?:an\|co\|dung\|chua\|lay\|cay\|dau\|them)\|tran…` | Lưu vào `exclusion` kết quả đổi giá trị thành đúng hoặc sai qua `bool(re.search('\\b(?:khong (?:an\|co\|dung\|chua\|lay\|cay\|dau\|them)\|tranh\|loai bo\|bo nguyen lieu\|it da…`. |
| [175](../ai-service/rag_app/meal_requests.py#L175) | `keep_recipe = portion and not dish and not re.search(r"\b(?:doi\|thay)\s+(?:mon\|bua…` | Lưu vào `keep_recipe` kết quả của `portion`, `not dish`, `not re.search('\\b(?:doi\|thay)\\s+(?:mon\|bua)\\b.*\\b(?:khac\|moi)\\b', tex…` theo thứ tự, dừng khi gặp vế rỗng hoặc sai. |
| [176–177](../ai-service/rag_app/meal_requests.py#L176) | `return MealChange(dish, tuple(nutrient_directions), whole_day, keep_recipe, amount…` | Kết thúc hàm và trả đối tượng `MealChange(dish, tuple(nutrient_directions), whole_day, keep_recipe, amount_direction, amount, rela…`. |

[Về tài liệu chính](../HUONG_DAN_BAO_VE_CHATBOT.md)
