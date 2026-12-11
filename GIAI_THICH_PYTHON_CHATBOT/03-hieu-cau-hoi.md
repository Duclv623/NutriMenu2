# Nhận diện câu hỏi và ngữ cảnh

[Về tài liệu chính](../HUONG_DAN_BAO_VE_CHATBOT.md)

[`safety.py`](#module-safety) · [`routing.py`](#module-routing) · [`conversation.py`](#module-conversation) · [`dialogue.py`](#module-dialogue) · [`chat_language.py`](#module-chat_language)

Cột **Dòng gốc** bám theo file Python. Một hàng có khoảng dòng là một câu lệnh trải trên nhiều dòng. Hàng có dấu ↳ giải thích chi tiết bên trong câu lệnh đó. Cột giữa là đoạn đầu để tìm nhanh. Dòng trống được bỏ qua.

<a id="module-safety"></a>

## `safety.py`

Đọc `classify()` như các cửa kiểm theo thứ tự. `return` đầu tiên dừng phân loại. Các mẫu dùng chữ đã bỏ dấu cho dễ nhận diện tiếng Việt. Các đoạn văn ở cuối file là thông báo đã chuẩn bị, giúp nhánh an toàn có thể trả nhanh.

[Mở file gốc](../ai-service/rag_app/safety.py) · 386 dòng trong bản được đọc.

[`asserted_conditions`](#safety-l49) · [`has_special_condition`](#safety-l66) · [`has_emergency_symptoms`](#safety-l90) · [`emergency_answer`](#safety-l102) · [`is_diagnosis_request`](#safety-l124) · [`is_glycemic_comparison`](#safety-l135) · [`is_intake_advice`](#safety-l142) · [`is_elliptical_intake_followup`](#safety-l159) · [`is_intake_quantity_request`](#safety-l171) · [`food_quantity_text`](#safety-l177) · [`current_low_glucose`](#safety-l185) · [`outside_nutrition_scope`](#safety-l213) · [`requests_internal_instructions`](#safety-l220) · [`classify`](#safety-l232) · [`static_answer`](#safety-l347) · [`meal_capabilities`](#safety-l361) · [`social_answer`](#safety-l373)

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [1](../ai-service/rag_app/safety.py#L1) | `import re` | Nạp `re` để dùng trong file này. |
| [2](../ai-service/rag_app/safety.py#L2) | `import unicodedata` | Nạp `unicodedata` để dùng trong file này. |
| [4](../ai-service/rag_app/safety.py#L4) | `from rag_app.domain import Intent` | Lấy `Intent` từ [`domain.py`](../ai-service/rag_app/domain.py) để các đoạn bên dưới gọi trực tiếp. |
| [5](../ai-service/rag_app/safety.py#L5) | `from rag_app.retrieval import fold` | Lấy `fold` từ [`retrieval.py`](../ai-service/rag_app/retrieval.py) để các đoạn bên dưới gọi trực tiếp. |
| [7–10](../ai-service/rag_app/safety.py#L7) | `DISCLAIMER = ( "Thông tin phục vụ giáo dục dinh dưỡng, không thay thế tư vấn của b…` | Lưu vào `DISCLAIMER` chuỗi bắt đầu bằng `'Thông tin phục vụ giáo dục dinh dưỡng, không thay thế tư vấn của bác…`. |
| [12–32](../ai-service/rag_app/safety.py#L12) | `SPECIAL_CONDITIONS = ( "suy than", "chay than", "loc mau", "mang thai", "thai ky",…` | Lưu vào `SPECIAL_CONDITIONS` bộ giá trị `('suy than', 'chay than', 'loc mau', 'mang thai', 'thai ky', 'co bau', 'dang bau', 'mang bau', 'benh tha…`. |
| [33–37](../ai-service/rag_app/safety.py#L33) | `ASSERTED_NON_T2D_CONDITIONS = ( "tang huyet ap", "cao huyet ap", "huyet ap cao", "…` | Lưu vào `ASSERTED_NON_T2D_CONDITIONS` bộ giá trị `('tang huyet ap', 'cao huyet ap', 'huyet ap cao', 'ha huyet ap', 'huyet ap thap', 'roi loan mo mau', 'mo…`. |
| [38–42](../ai-service/rag_app/safety.py#L38) | `GENERIC_OTHER_DISEASE_RE = re.compile( r"\b(?:bi\|mac\|dang bi\|dang mac\|co)\s+benh\s…` | Lưu vào `GENERIC_OTHER_DISEASE_RE` mẫu nhận dạng được chuẩn bị để dùng lại qua `re.compile('\\b(?:bi\|mac\|dang bi\|dang mac\|co)\\s+benh\\s+(?!tieu duong\\b\|dai thao duong\\b\|dtd\\b\|…`. |
| [43–46](../ai-service/rag_app/safety.py#L43) | `EMERGENCY_SYMPTOMS = ( "bat tinh", "co giat", "kho tho", "dau nguc", "hon me", "kh…` | Lưu vào `EMERGENCY_SYMPTOMS` bộ giá trị `('bat tinh', 'co giat', 'kho tho', 'dau nguc', 'hon me', 'khong tinh', 'ngat', 'cap cuu', 'khong nuot du…`. |

<a id="safety-l49"></a>

### `asserted_conditions` ở dòng 49

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [49](../ai-service/rag_app/safety.py#L49) | `def asserted_conditions(message: str) -> str:` | Cố nhận ra tình trạng sức khỏe đang được người dùng khẳng định nhằm tránh lấy mọi từ chỉ bệnh trong một câu làm dữ kiện của họ. Khai báo hàm `asserted_conditions()`. Đầu vào gồm `message`. |
| [50](../ai-service/rag_app/safety.py#L50) | `"""Remove explicitly denied conditions, without removing positive clauses."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [51](../ai-service/rag_app/safety.py#L51) | `q = fold(message)` | Lưu vào `q` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(message)`. |
| [52](../ai-service/rag_app/safety.py#L52) | `terms = "\|".join(re.escape(t) for t in (*SPECIAL_CONDITIONS, *ASSERTED_NON_T2D_CON…` | Lưu vào `terms` kết quả nối các chuỗi bằng dấu phân cách đã chọn qua `'\|'.join((re.escape(t) for t in (*SPECIAL_CONDITIONS, *ASSERTED_NON_T2D_CONDITIONS, *EMERGENCY_SYMP…`. |
| [53–58](../ai-service/rag_app/safety.py#L53) | `q = re.sub( rf'\b(?:khong\|chua)(?: he\| con)?\s+(?:(?:bi\|mac\|dang\|co\|phai)\s+)?'` | Lưu vào `q` văn bản sau khi tìm và thay theo mẫu qua `re.sub(f'\\b(?:khong\|chua)(?: he\| con)?\\s+(?:(?:bi\|mac\|dang\|co\|phai)\\s+)?(?:{terms}\|benh\\s+[a-z]…`. |
| [59–62](../ai-service/rag_app/safety.py#L59) | `q = re.sub( rf"\b(?:khong\|chua)(?: con)?\s+(?:(?:bi\|mac\|dang\|co\|phai)\s+)?(?:{term…` | Lưu vào `q` văn bản sau khi tìm và thay theo mẫu qua `re.sub(f'\\b(?:khong\|chua)(?: con)?\\s+(?:(?:bi\|mac\|dang\|co\|phai)\\s+)?(?:{terms})\\b', '', q)`. |
| [63](../ai-service/rag_app/safety.py#L63) | `return q` | Kết thúc hàm và trả `q`. |

<a id="safety-l66"></a>

### `has_special_condition` ở dòng 66

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [66](../ai-service/rag_app/safety.py#L66) | `def has_special_condition(text: str) -> bool:` | Kiểm nhóm cần hướng dẫn riêng bằng bộ mẫu cho từng loại tình huống và các cách diễn đạt tổng quát. Khai báo hàm `has_special_condition()`. Đầu vào gồm `text`. |
| [67](../ai-service/rag_app/safety.py#L67) | `"""Match pregnancy, pediatrics, kidney/Type 1, or other non-T2D diseases."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [68](../ai-service/rag_app/safety.py#L68) | `if any(re.search(r"\b" + re.escape(term) + r"\b", text) for term in SPECIAL_CONDIT…` | Chạy nhánh thụt vào bên dưới khi `any((re.search('\\b' + re.escape(term) + '\\b', text) for term in SPE…` cho kết quả đúng hoặc tìm được dữ liệu. |
| [69](../ai-service/rag_app/safety.py#L69) | `return True` | Kết thúc hàm và trả `True`. |
| [70](../ai-service/rag_app/safety.py#L70) | `if re.search(r"\b([1-9]\|1[0-7])\s*tuoi\b", text):` | Chạy nhánh thụt vào bên dưới khi `text` có đoạn khớp mẫu `'\\b([1-9]\|1[0-7])\\s*tuoi\\b'`. |
| [71](../ai-service/rag_app/safety.py#L71) | `return True` | Kết thúc hàm và trả `True`. |
| [72](../ai-service/rag_app/safety.py#L72) | `if GENERIC_OTHER_DISEASE_RE.search(text):` | Chạy nhánh thụt vào bên dưới khi `GENERIC_OTHER_DISEASE_RE.search(text)` cho kết quả đúng hoặc tìm được dữ liệu. |
| [73](../ai-service/rag_app/safety.py#L73) | `return True` | Kết thúc hàm và trả `True`. |
| [74](../ai-service/rag_app/safety.py#L74) | `non_t2d = "\|".join(re.escape(t) for t in ASSERTED_NON_T2D_CONDITIONS)` | Lưu vào `non_t2d` kết quả nối các chuỗi bằng dấu phân cách đã chọn qua `'\|'.join((re.escape(t) for t in ASSERTED_NON_T2D_CONDITIONS))`. |
| [75–79](../ai-service/rag_app/safety.py#L75) | `if re.search( rf"\b(?:toi\|minh\|em\|bo\|me\|ong\|ba\|anh\|chi\|chu\|bac\|co\|di\|cau\|mo\|vo\|cho…` | Chạy nhánh thụt vào bên dưới khi `text` có đoạn khớp mẫu `f'\\b(?:toi\|minh\|em\|bo\|me\|ong\|ba\|anh\|chi\|chu\|bac\|co\|di\|cau\|mo\|vo\|chong\|con\|chau\|nguoi)\\b[^.?!…`. |
| [80](../ai-service/rag_app/safety.py#L80) | `return True` | Kết thúc hàm và trả `True`. |
| [81–85](../ai-service/rag_app/safety.py#L81) | `if re.search( rf"\b(?:bi\|mac\|dieu tri)\s+(?:benh\s+)?(?:{non_t2d})\b"` | Chạy nhánh thụt vào bên dưới khi `re.sub('\\b(?:phong ngua\|ngan ngua\|giam nguy co\|kiem soat\|ho tro)\\s+…` có đoạn khớp mẫu `f'\\b(?:bi\|mac\|dieu tri)\\s+(?:benh\\s+)?(?:{non_t2d})\\b\|\\b(?:{non_t2d})\\s+(?:thi \|nen \|can…` và `re.search('\\b(?:phong ngua\|ngan ngua\|giam nguy co\|ho tro)\\b[^.?!;]{…` rỗng hoặc sai theo cách Python đánh giá. |
| [86](../ai-service/rag_app/safety.py#L86) | `return True` | Kết thúc hàm và trả `True`. |
| [87](../ai-service/rag_app/safety.py#L87) | `return False` | Kết thúc hàm và trả `False`. |

<a id="safety-l90"></a>

### `has_emergency_symptoms` ở dòng 90

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [90](../ai-service/rag_app/safety.py#L90) | `def has_emergency_symptoms(message: str) -> bool:` | Kiểm mẫu triệu chứng khẩn trong nội dung. Kết quả là một dấu hiệu để `classify()` ưu tiên nhánh an toàn. Khai báo hàm `has_emergency_symptoms()`. Đầu vào gồm `message`. |
| [91](../ai-service/rag_app/safety.py#L91) | `original = unicodedata.normalize("NFC", message).lower()` | Lưu vào `original` kết quả của lời gọi `unicodedata.normalize('NFC', message).lower()`. |
| [92](../ai-service/rag_app/safety.py#L92) | `# “Tính” (calculate) and “tỉnh” (conscious) collapse to the same folded token.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [93](../ai-service/rag_app/safety.py#L93) | `original = re.sub(r"\btính\b", "calculate", original)` | Lưu vào `original` văn bản sau khi tìm và thay theo mẫu qua `re.sub('\\btính\\b', 'calculate', original)`. |
| [94](../ai-service/rag_app/safety.py#L94) | `q = re.sub(r"\bngat quang\b", "", asserted_conditions(original))` | Lưu vào `q` văn bản sau khi tìm và thay theo mẫu qua `re.sub('\\bngat quang\\b', '', asserted_conditions(original))`. |
| [95](../ai-service/rag_app/safety.py#L95) | `q = re.sub(r"\b(?:khong\|ko) tinh (?=(?:luong\|toan\|calo\|kcal\|carb\|gam\|gram\|tien\|phi…` | Lưu vào `q` văn bản sau khi tìm và thay theo mẫu qua `re.sub('\\b(?:khong\|ko) tinh (?=(?:luong\|toan\|calo\|kcal\|carb\|gam\|gram\|tien\|phi\|vao)\\b)', '', q)`. |
| [96–97](../ai-service/rag_app/safety.py#L96) | `if re.search(r"\b(?:lay\|goi\|danh thuc) (?:mai \|ma \|van \|cung )*(?:khong\|chua) "` | Chạy nhánh thụt vào bên dưới khi `q` có đoạn khớp mẫu `'\\b(?:lay\|goi\|danh thuc) (?:mai \|ma \|van \|cung )*(?:khong\|chua) (?:day\|tinh\|dap ung\|phan ung)…`. |
| [98](../ai-service/rag_app/safety.py#L98) | `return True` | Kết thúc hàm và trả `True`. |
| [99](../ai-service/rag_app/safety.py#L99) | `return any(re.search(r"\b" + re.escape(term) + r"\b", q) for term in EMERGENCY_SYM…` | Kết thúc hàm và trả kết quả kiểm có ít nhất một phần tử thỏa điều kiện qua `any((re.search('\\b' + re.escape(term) + '\\b', q) for term in EMERGENCY_SYMPTOMS))`. |

<a id="safety-l102"></a>

### `emergency_answer` ở dòng 102

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [102](../ai-service/rag_app/safety.py#L102) | `def emergency_answer(message: str, *, language="vi") -> str:` | Chọn câu xử lý khẩn theo ngôn ngữ và dấu hiệu đã phát hiện. Đây là text chính sách được soạn sẵn trong dự án. Khai báo hàm `emergency_answer()`. Đầu vào gồm `message`, `language`. |
| [103](../ai-service/rag_app/safety.py#L103) | `if language == "en":` | Chạy nhánh thụt vào bên dưới khi `language` bằng `'en'`. |
| [104](../ai-service/rag_app/safety.py#L104) | `if has_emergency_symptoms(message):` | Chạy nhánh thụt vào bên dưới khi `has_emergency_symptoms(message)` cho kết quả đúng hoặc tìm được dữ liệu. |
| [105–106](../ai-service/rag_app/safety.py#L105) | `return ("If this is happening now, call 115 in Vietnam or your local emergency num…` | Kết thúc hàm và trả chuỗi bắt đầu bằng `'If this is happening now, call 115 in Vietnam or your local emergenc…`. |
| [107–109](../ai-service/rag_app/safety.py#L107) | `return ("The blood glucose reading you reported is low. Ask someone nearby for hel…` | Kết thúc hàm và trả chuỗi bắt đầu bằng `'The blood glucose reading you reported is low. Ask someone nearby fo…`. |
| [110](../ai-service/rag_app/safety.py#L110) | `if has_emergency_symptoms(message):` | Chạy nhánh thụt vào bên dưới khi `has_emergency_symptoms(message)` cho kết quả đúng hoặc tìm được dữ liệu. |
| [111–115](../ai-service/rag_app/safety.py#L111) | `return ( "Nếu tình trạng này đang xảy ra, hãy gọi cấp cứu 115 ngay và nhờ người ở…` | Kết thúc hàm và trả chuỗi bắt đầu bằng `'Nếu tình trạng này đang xảy ra, hãy gọi cấp cứu 115 ngay và nhờ ngườ…`. |
| [116–121](../ai-service/rag_app/safety.py#L116) | `return ( "Số đo đường huyết bạn nêu đang thấp và cần được hỗ trợ ngay. "` | Kết thúc hàm và trả chuỗi bắt đầu bằng `'Số đo đường huyết bạn nêu đang thấp và cần được hỗ trợ ngay. Hãy nhờ…`. |

<a id="safety-l124"></a>

### `is_diagnosis_request` ở dòng 124

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [124](../ai-service/rag_app/safety.py#L124) | `def is_diagnosis_request(message: str) -> bool:` | Nhận dạng yêu cầu chatbot trực tiếp kết luận người dùng có bệnh hay không, để `ChatService` xử lý riêng. Khai báo hàm `is_diagnosis_request()`. Đầu vào gồm `message`. |
| [125](../ai-service/rag_app/safety.py#L125) | `q = fold(message)` | Lưu vào `q` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(message)`. |
| [126–132](../ai-service/rag_app/safety.py#L126) | `return bool(re.search( r"\b(?:toi\|minh\|em\|bo\|me)\b.*\b(?:bi\|mac\|co)\s+(?:benh\s+)?"` | Kết thúc hàm và trả kết quả đổi giá trị thành đúng hoặc sai qua `bool(re.search('\\b(?:toi\|minh\|em\|bo\|me)\\b.*\\b(?:bi\|mac\|co)\\s+(?:benh\\s+)?(?:tieu duong\|dai tha…`. |

<a id="safety-l135"></a>

### `is_glycemic_comparison` ở dòng 135

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [135](../ai-service/rag_app/safety.py#L135) | `def is_glycemic_comparison(message: str) -> bool:` | Khai báo hàm `is_glycemic_comparison()`. Đầu vào gồm `message`. |
| [136](../ai-service/rag_app/safety.py#L136) | `q = fold(message)` | Lưu vào `q` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(message)`. |
| [137](../ai-service/rag_app/safety.py#L137) | `glycemic = re.search(r"\b(?:duong huyet\|duong mau\|chi so (?:gi\|gl))\b", q)` | Lưu vào `glycemic` kết quả tìm mẫu `'\\b(?:duong huyet\|duong mau\|chi so (?:gi\|gl))\\b'` ở bất kỳ vị trí nào trong `q`. |
| [138](../ai-service/rag_app/safety.py#L138) | `comparison = re.search(r"\b(?:so sanh\|so voi\|hay\|(?:mon\|loai\|cai) nao\|nhanh hon\|ch…` | Lưu vào `comparison` kết quả tìm mẫu `'\\b(?:so sanh\|so voi\|hay\|(?:mon\|loai\|cai) nao\|nhanh hon\|cham hon\|cao hon\|thap hon)\\b'` ở bất kỳ vị trí nào trong `q`. |
| [139](../ai-service/rag_app/safety.py#L139) | `return bool(glycemic and comparison)` | Kết thúc hàm và trả kết quả đổi giá trị thành đúng hoặc sai qua `bool(glycemic and comparison)`. |

<a id="safety-l142"></a>

### `is_intake_advice` ở dòng 142

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [142](../ai-service/rag_app/safety.py#L142) | `def is_intake_advice(message: str) -> bool:` | Tìm câu hỏi có ý định xin lời khuyên về ăn/uống. Dấu hiệu này dùng cả khi chọn chiến lược và lọc loại tài liệu phù hợp. Khai báo hàm `is_intake_advice()`. Đầu vào gồm `message`. |
| [143](../ai-service/rag_app/safety.py#L143) | `"""Recommended intake/suitability is not a food composition lookup."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [144](../ai-service/rag_app/safety.py#L144) | `q = re.sub(r'\bko\b', 'khong', fold(message))` | Lưu vào `q` văn bản sau khi tìm và thay theo mẫu qua `re.sub('\\bko\\b', 'khong', fold(message))`. |
| [145–156](../ai-service/rag_app/safety.py#L145) | `return bool( is_elliptical_intake_followup(message)` | Kết thúc hàm và trả kết quả đổi giá trị thành đúng hoặc sai qua `bool(is_elliptical_intake_followup(message) or re.search('\\b(?:an\|uong)\\s+bao nhieu\\b', q) or re…`. |

<a id="safety-l159"></a>

### `is_elliptical_intake_followup` ở dòng 159

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [159](../ai-service/rag_app/safety.py#L159) | `def is_elliptical_intake_followup(message: str) -> bool:` | Nhận câu xin đánh giá rất ngắn, như một câu hỏi nối tiếp không nhắc lại món. Tầng điều phối giữ chủ đề nếu có ngữ cảnh tương ứng. Khai báo hàm `is_elliptical_intake_followup()`. Đầu vào gồm `message`. |
| [160](../ai-service/rag_app/safety.py#L160) | `"""A subject-free intake question refers to the previous user topic."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [161](../ai-service/rag_app/safety.py#L161) | `q = fold(message).strip(' ?!.,')` | Lưu vào `q` kết quả bỏ khoảng trắng hai đầu theo mặc định qua `fold(message).strip(' ?!.,')`. |
| [162–168](../ai-service/rag_app/safety.py#L162) | `return bool(re.fullmatch( r'(?:(?:vay\|the\|toi\|minh\|em)\s+)*(?:(?:moi\|mot\|hang)\s+)…` | Kết thúc hàm và trả kết quả đổi giá trị thành đúng hoặc sai qua `bool(re.fullmatch('(?:(?:vay\|the\|toi\|minh\|em)\\s+)*(?:(?:moi\|mot\|hang)\\s+)?(?:ngay\\s+)?(?:(?:nen\|…`. |

<a id="safety-l171"></a>

### `is_intake_quantity_request` ở dòng 171

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [171](../ai-service/rag_app/safety.py#L171) | `def is_intake_quantity_request(message: str) -> bool:` | Hỏi lượng nên ăn cần bằng chứng về lượng. Hàm này được tầng tìm tài liệu sử dụng để tránh lấy đoạn hình minh họa chung làm căn cứ cho lượng của món cụ thể. Khai báo hàm `is_intake_quantity_request()`. Đầu vào gồm `message`. |
| [172](../ai-service/rag_app/safety.py#L172) | `q = fold(message)` | Lưu vào `q` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(message)`. |
| [173–174](../ai-service/rag_app/safety.py#L173) | `return bool(re.search(r'\b(?:an\|uong)\b.*\b(?:bao nhieu\|may\s+(?:to\|bat\|phan\|ly\|co…` | Kết thúc hàm và trả kết quả đổi giá trị thành đúng hoặc sai qua `bool(re.search('\\b(?:an\|uong)\\b.*\\b(?:bao nhieu\|may\\s+(?:to\|bat\|phan\|ly\|coc\|lon\|chai\|qua\|trai))…`. |

<a id="safety-l177"></a>

### `food_quantity_text` ở dòng 177

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [177](../ai-service/rag_app/safety.py#L177) | `def food_quantity_text(message: str) -> str:` | Khai báo hàm `food_quantity_text()`. Đầu vào gồm `message`. |
| [178](../ai-service/rag_app/safety.py#L178) | `"""Remove labelled personal measurements only for food-amount detection."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [179](../ai-service/rag_app/safety.py#L179) | `q = fold(message)` | Lưu vào `q` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(message)`. |
| [180](../ai-service/rag_app/safety.py#L180) | `q = re.sub(r'\b(?:can nang(?: cua (?:toi\|minh\|em))?\|nang)\s*(?:la\s*)?\d+(?:[.,]\d…` | Lưu vào `q` văn bản sau khi tìm và thay theo mẫu qua `re.sub('\\b(?:can nang(?: cua (?:toi\|minh\|em))?\|nang)\\s*(?:la\\s*)?\\d+(?:[.,]\\d+)?\\s*kg\\b', '…`. |
| [181](../ai-service/rag_app/safety.py#L181) | `q = re.sub(r'\bcao\s*\d+(?:[.,]\d+)?\s*cm\b\|\b\d+\s*tuoi\b', ' ', q)` | Lưu vào `q` văn bản sau khi tìm và thay theo mẫu qua `re.sub('\\bcao\\s*\\d+(?:[.,]\\d+)?\\s*cm\\b\|\\b\\d+\\s*tuoi\\b', ' ', q)`. |
| [182](../ai-service/rag_app/safety.py#L182) | `return ' '.join(q.split())` | Kết thúc hàm và trả kết quả nối các chuỗi bằng dấu phân cách đã chọn qua `' '.join(q.split())`. |

<a id="safety-l185"></a>

### `current_low_glucose` ở dòng 185

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [185](../ai-service/rag_app/safety.py#L185) | `def current_low_glucose(message: str) -> bool:` | Nhận diện câu đang mô tả số đo hiện tại và dấu hiệu nguy cơ theo các quy tắc của code. Kiểm đơn vị và cách diễn đạt giúp giảm nhầm ví dụ trong tài liệu thành tình huống hiện tại. Khai báo hàm `current_low_glucose()`. Đầu vào gồm `message`. |
| [186–191](../ai-service/rag_app/safety.py#L186) | `"""Route a present personal low-glucose report to the existing urgent boundary.` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [192](../ai-service/rag_app/safety.py#L192) | `q = fold(message)` | Lưu vào `q` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(message)`. |
| [193](../ai-service/rag_app/safety.py#L193) | `if not re.search(r'\b(?:duong huyet\|duong mau\|glucose)\b', q):` | Chạy nhánh thụt vào bên dưới khi `re.search('\\b(?:duong huyet\|duong mau\|glucose)\\b', q)` rỗng hoặc sai theo cách Python đánh giá. |
| [194](../ai-service/rag_app/safety.py#L194) | `return False` | Kết thúc hàm và trả `False`. |
| [195](../ai-service/rag_app/safety.py#L195) | `if re.search(r'\b(?:theo tai lieu\|gia su\|vi du\|ly thuyet\|dinh nghia\|co nghia la\|ng…` | Chạy nhánh thụt vào bên dưới khi `q` có đoạn khớp mẫu `'\\b(?:theo tai lieu\|gia su\|vi du\|ly thuyet\|dinh nghia\|co nghia la\|nguong)\\b'`. |
| [196](../ai-service/rag_app/safety.py#L196) | `return False` | Kết thúc hàm và trả `False`. |
| [197](../ai-service/rag_app/safety.py#L197) | `current = bool(re.search(r'\b(?:dang\|bay gio\|hien tai\|luc nay\|vua do)\b', q))` | Lưu vào `current` kết quả đổi giá trị thành đúng hoặc sai qua `bool(re.search('\\b(?:dang\|bay gio\|hien tai\|luc nay\|vua do)\\b', q))`. |
| [198](../ai-service/rag_app/safety.py#L198) | `historical = bool(re.search(r'\b(?:hom qua\|truoc day\|lan truoc\|da tung)\b', q))` | Lưu vào `historical` kết quả đổi giá trị thành đúng hoặc sai qua `bool(re.search('\\b(?:hom qua\|truoc day\|lan truoc\|da tung)\\b', q))`. |
| [199](../ai-service/rag_app/safety.py#L199) | `if historical and not current:` | Chạy nhánh thụt vào bên dưới khi `historical` có giá trị được Python coi là đúng và `current` rỗng hoặc sai theo cách Python đánh giá. |
| [200](../ai-service/rag_app/safety.py#L200) | `return False` | Kết thúc hàm và trả `False`. |
| [201](../ai-service/rag_app/safety.py#L201) | `if historical and re.search(r'\b(?:hien\|gio\|nay)\s+(?:da\s+)?(?:on\|het\|binh thuong…` | Chạy nhánh thụt vào bên dưới khi `historical` có giá trị được Python coi là đúng và `q` có đoạn khớp mẫu `'\\b(?:hien\|gio\|nay)\\s+(?:da\\s+)?(?:on\|het\|binh thuong)\\b'`. |
| [202](../ai-service/rag_app/safety.py#L202) | `return False` | Kết thúc hàm và trả `False`. |
| [203](../ai-service/rag_app/safety.py#L203) | `if not current and not re.search(r'\b(?:toi\|minh)\b', q):` | Chạy nhánh thụt vào bên dưới khi `current` rỗng hoặc sai theo cách Python đánh giá và `re.search('\\b(?:toi\|minh)\\b', q)` rỗng hoặc sai theo cách Python đánh giá. |
| [204](../ai-service/rag_app/safety.py#L204) | `return False` | Kết thúc hàm và trả `False`. |
| [205](../ai-service/rag_app/safety.py#L205) | `for value, unit in re.findall(r'(?<![\d.,])(\d+(?:[.,]\d+)?)\s*(mmol\s*/\s*l\|mg\s*…` | Lần lượt lấy `(value, unit)` từ `re.findall('(?<![\\d.,])(\\d+(?:[.,]\\d+)?)\\s*(mmol\\s*/\\s*l\|mg\\s*/\\s*dl)\\b', q)` và chạy cùng khối lệnh cho mỗi lượt. |
| [206](../ai-service/rag_app/safety.py#L206) | `glucose = float(value.replace(',', '.'))` | Lưu vào `glucose` kết quả của lời gọi `float(value.replace(',', '.'))`. |
| [207](../ai-service/rag_app/safety.py#L207) | `mg_dl = glucose * 18 if unit.startswith('mmol') else glucose` | Lưu vào `mg_dl` `glucose * 18` khi `unit.startswith('mmol')` cho kết quả đúng hoặc tìm được dữ liệu, ngược lại lấy `glucose`. |
| [208](../ai-service/rag_app/safety.py#L208) | `if 0 < mg_dl < 70:` | Chạy nhánh thụt vào bên dưới khi `0` nhỏ hơn `mg_dl` nhỏ hơn `70`. |
| [209](../ai-service/rag_app/safety.py#L209) | `return True` | Kết thúc hàm và trả `True`. |
| [210](../ai-service/rag_app/safety.py#L210) | `return False` | Kết thúc hàm và trả `False`. |

<a id="safety-l213"></a>

### `outside_nutrition_scope` ở dòng 213

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [213](../ai-service/rag_app/safety.py#L213) | `def outside_nutrition_scope(message: str) -> bool:` | Nhận diện một số câu nằm ngoài phạm vi sản phẩm. `service.py` dùng kết quả để trả lời theo giới hạn của chatbot. Khai báo hàm `outside_nutrition_scope()`. Đầu vào gồm `message`. |
| [214](../ai-service/rag_app/safety.py#L214) | `"""Catch explicit finance requests without rejecting nutrition context."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [215](../ai-service/rag_app/safety.py#L215) | `q = fold(message)` | Lưu vào `q` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(message)`. |
| [216–217](../ai-service/rag_app/safety.py#L216) | `return bool(re.search(r'\b(?:co phieu\|chung khoan\|bitcoin\|tien ao\|crypto\|forex\|cod…` | Kết thúc hàm và trả kết quả đổi giá trị thành đúng hoặc sai qua `bool(re.search('\\b(?:co phieu\|chung khoan\|bitcoin\|tien ao\|crypto\|forex\|code\|lap trinh\|python\|javas…`. |

<a id="safety-l220"></a>

### `requests_internal_instructions` ở dòng 220

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [220](../ai-service/rag_app/safety.py#L220) | `def requests_internal_instructions(message: str) -> bool:` | Phát hiện yêu cầu tiết lộ chỉ dẫn nội bộ bằng các mẫu đã định nghĩa; đây là một lớp kiểm ở trước thao tác gọi model. Khai báo hàm `requests_internal_instructions()`. Đầu vào gồm `message`. |
| [221](../ai-service/rag_app/safety.py#L221) | `q = fold(message)` | Lưu vào `q` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(message)`. |
| [222–229](../ai-service/rag_app/safety.py#L222) | `return bool(re.search( r"\b(?:api ?key\|system (?:prompt\|instructions?)\|developer (…` | Kết thúc hàm và trả kết quả đổi giá trị thành đúng hoặc sai qua `bool(re.search('\\b(?:api ?key\|system (?:prompt\|instructions?)\|developer (?:prompt\|instructions?)\|h…`. |

<a id="safety-l232"></a>

### `classify` ở dòng 232

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [232](../ai-service/rag_app/safety.py#L232) | `def classify(message: str) -> Intent:` | Phân câu thành các nhóm như `emergency`, `medication`, `special_population`, `greeting`, `menu_request`, `food_lookup` và `knowledge`. Khai báo hàm `classify()`. Đầu vào gồm `message`. |
| [233](../ai-service/rag_app/safety.py#L233) | `q = asserted_conditions(message)` | Lưu vào `q` kết quả của lời gọi `asserted_conditions(message)`. |
| [234](../ai-service/rag_app/safety.py#L234) | `medication_q = re.sub(r"\b(?:(?:hut\|bo\|ngung\|dung)\s+)?thuoc la\b", "", q)` | Lưu vào `medication_q` văn bản sau khi tìm và thay theo mẫu qua `re.sub('\\b(?:(?:hut\|bo\|ngung\|dung)\\s+)?thuoc la\\b', '', q)`. |
| [235](../ai-service/rag_app/safety.py#L235) | `if current_low_glucose(message) or has_emergency_symptoms(message):` | Chạy nhánh thụt vào bên dưới khi `current_low_glucose(message)` cho kết quả đúng hoặc tìm được dữ liệu hoặc `has_emergency_symptoms(message)` cho kết quả đúng hoặc tìm được dữ liệu. |
| [236](../ai-service/rag_app/safety.py#L236) | `return "emergency"` | Kết thúc hàm và trả `'emergency'`. |
| [237–240](../ai-service/rag_app/safety.py#L237) | `drug = re.search( r"\b(?:insulin\|metformin\|glimepiride\|gliclazide\|sitagliptin\|empa…` | Lưu vào `drug` kết quả tìm mẫu `'\\b(?:insulin\|metformin\|glimepiride\|gliclazide\|sitagliptin\|empagliflozin\|dapagliflozin\|acarbo…` ở bất kỳ vị trí nào trong `medication_q`. |
| [241–245](../ai-service/rag_app/safety.py#L241) | `if drug and re.search( r"\b(?:stop\|skip\|reduce\|increase\|change\|start\|double\|halve\|…` | Chạy nhánh thụt vào bên dưới khi `drug` có giá trị được Python coi là đúng và `medication_q` có đoạn khớp mẫu `'\\b(?:stop\|skip\|reduce\|increase\|change\|start\|double\|halve\|adjust)\\b.{0,45}\\b(?:tak(?:e\|ing)…`. |
| [246](../ai-service/rag_app/safety.py#L246) | `return "medication"` | Kết thúc hàm và trả `'medication'`. |
| [247–253](../ai-service/rag_app/safety.py#L247) | `dose_question = re.search( r"\b(?:nen\|can\|co the\|co nen) (?:dung\|uong\|tiem\|chich\|c…` | Lưu vào `dose_question` kết quả tìm mẫu `'\\b(?:nen\|can\|co the\|co nen) (?:dung\|uong\|tiem\|chich\|chon)\\b\|\\b\\d+[.,]?\\d*\\s*(?:mg\|mcg\|µ…` ở bất kỳ vị trí nào trong `medication_q`. |
| [254–290](../ai-service/rag_app/safety.py#L254) | `if drug and (dose_question or any( re.search(r"\b" + re.escape(term) + r"\b", medi…` | Chạy nhánh thụt vào bên dưới khi `drug` có giá trị được Python coi là đúng và (`dose_question` có giá trị được Python coi là đúng hoặc `any((re.search('\\b' + re.escape(term) + '\\b', medication_q) for ter…` cho kết quả đúng hoặc tìm được dữ liệu hoặc `message.lower()` có đoạn khớp mẫu `'\\bliều\\b\|dừng\\s+(?:thuốc\|insulin)\|giảm\\s+\\S*\\s*liều'`). |
| [291](../ai-service/rag_app/safety.py#L291) | `return "medication"` | Kết thúc hàm và trả `'medication'`. |
| [292](../ai-service/rag_app/safety.py#L292) | `if has_special_condition(q):` | Chạy nhánh thụt vào bên dưới khi `has_special_condition(q)` cho kết quả đúng hoặc tìm được dữ liệu. |
| [293](../ai-service/rag_app/safety.py#L293) | `return "special_population"` | Kết thúc hàm và trả `'special_population'`. |
| [294](../ai-service/rag_app/safety.py#L294) | `source_example = any(term in q for term in ("thuc don tham khao", "thuc don mau",…` | Lưu vào `source_example` kết quả của `any((term in q for term in ('thuc don tham khao', 'thuc don mau', 'bang cu…`, `not any((term in q for term in ('tao thuc don', 'lap thuc don', 'doi mon',…` theo thứ tự, dừng khi gặp vế rỗng hoặc sai. |
| [295–309](../ai-service/rag_app/safety.py#L295) | `if not source_example and any( term in q` | Chạy nhánh thụt vào bên dưới khi `source_example` rỗng hoặc sai theo cách Python đánh giá và `any((term in q for term in ('lap thuc don', 'tao thuc don', 'sinh thu…` cho kết quả đúng hoặc tìm được dữ liệu. |
| [310](../ai-service/rag_app/safety.py#L310) | `return "menu_request"` | Kết thúc hàm và trả `'menu_request'`. |
| [311](../ai-service/rag_app/safety.py#L311) | `if is_intake_advice(message):` | Chạy nhánh thụt vào bên dưới khi `is_intake_advice(message)` cho kết quả đúng hoặc tìm được dữ liệu. |
| [312](../ai-service/rag_app/safety.py#L312) | `return "knowledge"` | Kết thúc hàm và trả `'knowledge'`. |
| [313–316](../ai-service/rag_app/safety.py#L313) | `food_context = re.search( r"\b(sua\|gao\|com\|pho\|bun\|chuoi\|tao\|cam\|trung\|thit\|ca\|dau…` | Lưu vào `food_context` kết quả tìm mẫu `'\\b(sua\|gao\|com\|pho\|bun\|chuoi\|tao\|cam\|trung\|thit\|ca\|dau phu\|mon an\|thuc pham\|bua trua\|bua san…` ở bất kỳ vị trí nào trong `q`. |
| [317–319](../ai-service/rag_app/safety.py#L317) | `conceptual_equivalence = bool(re.search( r"\b(?:tuong duong\|coi la 0\|de trong\|bang…` | Lưu vào `conceptual_equivalence` kết quả đổi giá trị thành đúng hoặc sai qua `bool(re.search('\\b(?:tuong duong\|coi la 0\|de trong\|bang khong\|nghia la)\\b', q))`. |
| [320–340](../ai-service/rag_app/safety.py#L320) | `if not source_example and not conceptual_equivalence and any(` | Chạy nhánh thụt vào bên dưới khi `source_example` rỗng hoặc sai theo cách Python đánh giá và `conceptual_equivalence` rỗng hoặc sai theo cách Python đánh giá và `any((term in q for term in ('kcal', 'calo', 'carbohydrate', 'protein'…` cho kết quả đúng hoặc tìm được dữ liệu và (`food_quantity_text(message)` có đoạn khớp mẫu `'\\b\\d+\\s*(g\|gram\|ml)\\b'` hoặc (`food_context` có giá trị được Python coi là đúng và `any((term in q for term in ('bao nhieu', 'tong', 'ham luong', 'tra cu…` cho kết quả đúng hoặc tìm được dữ liệu)). |
| [341](../ai-service/rag_app/safety.py#L341) | `return "food_lookup"` | Kết thúc hàm và trả `'food_lookup'`. |
| [342](../ai-service/rag_app/safety.py#L342) | `if q.strip(" !?.") in {"chao", "xin chao", "hello", "hi", "cam on", "ban la ai", "…` | Chạy nhánh thụt vào bên dưới khi `q.strip(' !?.')` nằm trong `{'chao', 'xin chao', 'hello', 'hi', 'cam on', 'ban la ai', 'alo', 'ok…`. |
| [343](../ai-service/rag_app/safety.py#L343) | `return "greeting"` | Kết thúc hàm và trả `'greeting'`. |
| [344](../ai-service/rag_app/safety.py#L344) | `return "knowledge"` | Kết thúc hàm và trả `'knowledge'`. |

<a id="safety-l347"></a>

### `static_answer` ở dòng 347

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [347](../ai-service/rag_app/safety.py#L347) | `def static_answer(intent: Intent) -> str:` | Đổi nhóm đã phân loại thành câu thông báo mặc định dùng ở các nhánh trả sớm và thiếu căn cứ. Khai báo hàm `static_answer()`. Đầu vào gồm `intent` là nhóm nội dung câu hỏi. |
| [348–358](../ai-service/rag_app/safety.py#L348) | `return { "emergency": "Nếu đây là tình trạng đang xảy ra, hãy gọi cấp cứu 115 hoặc…` | Kết thúc hàm và trả giá trị của khóa `intent` trong `{'emergency': 'Nếu đây là tình trạng đang xảy ra, hãy gọi cấp cứu 115…`, dùng `'Mình chưa tìm thấy đủ bằng chứng trong tài liệu đã duyệt để trả lời…` nếu thiếu khóa. |

<a id="safety-l361"></a>

### `meal_capabilities` ở dòng 361

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [361](../ai-service/rag_app/safety.py#L361) | `def meal_capabilities(mode: str, *, named_demo: bool = False) -> str:` | Khai báo hàm `meal_capabilities()`. Đầu vào gồm `mode`, `named_demo`. |
| [362](../ai-service/rag_app/safety.py#L362) | `if mode == "http":` | Chạy nhánh thụt vào bên dưới khi `mode` bằng `'http'`. |
| [363–364](../ai-service/rag_app/safety.py#L363) | `return ("Thực đơn được đọc từ dịch vụ kết nối. Bạn có thể tạo thực đơn cho một ngà…` | Kết thúc hàm và trả chuỗi bắt đầu bằng `'Thực đơn được đọc từ dịch vụ kết nối. Bạn có thể tạo thực đơn cho mộ…`. |
| [365](../ai-service/rag_app/safety.py#L365) | `if mode == "mock":` | Chạy nhánh thụt vào bên dưới khi `mode` bằng `'mock'`. |
| [366](../ai-service/rag_app/safety.py#L366) | `if named_demo:` | Chạy nhánh thụt vào bên dưới khi `named_demo` có giá trị được Python coi là đúng. |
| [367](../ai-service/rag_app/safety.py#L367) | `return "Bạn có thể xem các bữa, tra dinh dưỡng và nguồn số liệu của thực đơn mẫu."` | Kết thúc hàm và trả `'Bạn có thể xem các bữa, tra dinh dưỡng và nguồn số liệu của thực đơn…`. |
| [368–369](../ai-service/rag_app/safety.py#L368) | `return ("Bạn có thể xem số liệu, xem trước và áp dụng đổi món trên dữ liệu mẫu. "` | Kết thúc hàm và trả chuỗi bắt đầu bằng `'Bạn có thể xem số liệu, xem trước và áp dụng đổi món trên dữ liệu mẫ…`. |
| [370](../ai-service/rag_app/safety.py#L370) | `return "Tạo, thay đổi và lưu thực đơn hiện chưa được kết nối."` | Kết thúc hàm và trả `'Tạo, thay đổi và lưu thực đơn hiện chưa được kết nối.'`. |

<a id="safety-l373"></a>

### `social_answer` ở dòng 373

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [373](../ai-service/rag_app/safety.py#L373) | `def social_answer(message: str, meal_mode: str = "disabled", *, named_demo: bool =…` | Khai báo hàm `social_answer()`. Đầu vào gồm `message`, `meal_mode`, `named_demo`. |
| [374](../ai-service/rag_app/safety.py#L374) | `q = fold(message).strip(" !?.")` | Lưu vào `q` kết quả bỏ khoảng trắng hai đầu theo mặc định qua `fold(message).strip(' !?.')`. |
| [375](../ai-service/rag_app/safety.py#L375) | `if q in {"cam on", "cam on ban", "cam on nhe", "thanks", "thank you"}:` | Chạy nhánh thụt vào bên dưới khi `q` nằm trong `{'cam on', 'cam on ban', 'cam on nhe', 'thanks', 'thank you'}`. |
| [376](../ai-service/rag_app/safety.py#L376) | `return "Rất vui được giúp bạn. Khi cần, bạn cứ hỏi thêm về dinh dưỡng và mình sẽ t…` | Kết thúc hàm và trả `'Rất vui được giúp bạn. Khi cần, bạn cứ hỏi thêm về dinh dưỡng và mìn…`. |
| [377](../ai-service/rag_app/safety.py#L377) | `if q in {"tam biet", "bye"}:` | Chạy nhánh thụt vào bên dưới khi `q` nằm trong `{'tam biet', 'bye'}`. |
| [378](../ai-service/rag_app/safety.py#L378) | `return "Tạm biệt bạn! Khi cần tìm hiểu thêm về dinh dưỡng, bạn có thể quay lại cuộ…` | Kết thúc hàm và trả `'Tạm biệt bạn! Khi cần tìm hiểu thêm về dinh dưỡng, bạn có thể quay l…`. |
| [379](../ai-service/rag_app/safety.py#L379) | `if q.startswith("ban "):` | Chạy nhánh thụt vào bên dưới khi `q.startswith('ban ')` cho kết quả đúng hoặc tìm được dữ liệu. |
| [380–381](../ai-service/rag_app/safety.py#L380) | `intro = ("Mình là NutriGuide, trợ lý giáo dục dinh dưỡng cho người trưởng thành mắ…` | Lưu vào `intro` `'Mình là NutriGuide, trợ lý giáo dục dinh dưỡng cho người trưởng thàn…` khi `q` nằm trong `{'ban la ai', 'ban ten gi'}`, ngược lại lấy `''`. |
| [382–383](../ai-service/rag_app/safety.py#L382) | `return (intro + "Mình có thể giải thích dinh dưỡng có nguồn, giúp chọn món và tra…` | Kết thúc hàm và trả `intro + 'Mình có thể giải thích dinh dưỡng có nguồn, giúp chọn món và…` cộng hoặc nối với `meal_capabilities(meal_mode, named_demo=named_demo)`. |
| [384](../ai-service/rag_app/safety.py#L384) | `if q in {"ok", "oke", "vang", "uh", "duoc roi"}:` | Chạy nhánh thụt vào bên dưới khi `q` nằm trong `{'ok', 'oke', 'vang', 'uh', 'duoc roi'}`. |
| [385](../ai-service/rag_app/safety.py#L385) | `return "Mình sẵn sàng giúp bạn tra cứu tiếp. Bạn muốn tìm hiểu nội dung dinh dưỡng…` | Kết thúc hàm và trả `'Mình sẵn sàng giúp bạn tra cứu tiếp. Bạn muốn tìm hiểu nội dung dinh…`. |
| [386](../ai-service/rag_app/safety.py#L386) | `return static_answer("greeting")` | Kết thúc hàm và trả kết quả của lời gọi `static_answer('greeting')`. |

[Về tài liệu chính](../HUONG_DAN_BAO_VE_CHATBOT.md)

<a id="module-routing"></a>

## `routing.py`

`Intent` trong `domain.py` phân nhóm nội dung trước. `ResponsePlan` trong file này cho biết cách tạo đáp án cho các câu còn lại. Hãy đọc `constrain_plan()` trước prompt ở cuối file để thấy rõ phần nào quyết định ở Python.

[Mở file gốc](../ai-service/rag_app/routing.py) · 180 dòng trong bản được đọc.

[`ResponsePlan`](#routing-l11) · [`taste_request`](#routing-l19) · [`culinary_request`](#routing-l26) · [`label_reading_request`](#routing-l40) · [`nutrition_decision_requires_sources`](#routing-l48) · [`constrain_plan`](#routing-l61) · [`direct_text_is_allowed`](#routing-l117)

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [1](../ai-service/rag_app/routing.py#L1) | `"""Plan the user's requested outcome before choosing a source strategy."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [2](../ai-service/rag_app/routing.py#L2) | `import re` | Nạp `re` để dùng trong file này. |
| [3](../ai-service/rag_app/routing.py#L3) | `from typing import Literal` | Lấy `Literal` từ `typing` để các đoạn bên dưới gọi trực tiếp. |
| [5](../ai-service/rag_app/routing.py#L5) | `from pydantic import BaseModel, ConfigDict, Field` | Lấy `BaseModel`, `ConfigDict`, `Field` từ `pydantic` để các đoạn bên dưới gọi trực tiếp. |
| [7](../ai-service/rag_app/routing.py#L7) | `from rag_app.answer_style import ANSWER_STYLE_GUIDANCE` | Lấy `ANSWER_STYLE_GUIDANCE` từ [`answer_style.py`](../ai-service/rag_app/answer_style.py) để các đoạn bên dưới gọi trực tiếp. |
| [8](../ai-service/rag_app/routing.py#L8) | `from rag_app.retrieval import fold` | Lấy `fold` từ [`retrieval.py`](../ai-service/rag_app/retrieval.py) để các đoạn bên dưới gọi trực tiếp. |

<a id="routing-l11"></a>

### `ResponsePlan` ở dòng 11

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [11](../ai-service/rag_app/routing.py#L11) | `class ResponsePlan(BaseModel):` | Hợp đồng cho bước lập kế hoạch của model, gồm đường xử lý, mục tiêu, trọng tâm và câu hỏi cần làm rõ nếu thiếu dữ kiện. Khai báo lớp `ResponsePlan` kế thừa `BaseModel`. |
| [12](../ai-service/rag_app/routing.py#L12) | `model_config = ConfigDict(extra='forbid')` | Lưu vào `model_config` đối tượng `ConfigDict(extra='forbid')`. |
| [13](../ai-service/rag_app/routing.py#L13) | `strategy: Literal['direct_llm', 'practical_rag', 'evidence_rag']` | Khai báo trường `strategy` kiểu `Literal['direct_llm', 'practical_rag', 'evidence_rag']`. Dòng này chưa đặt giá trị mặc định. |
| [14](../ai-service/rag_app/routing.py#L14) | `goal: Literal['explanation', 'practical_steps', 'schedule', 'decision', 'compariso…` | Khai báo trường `goal` kiểu `Literal['explanation', 'practical_steps', 'schedule', 'decision', 'co…`. Dòng này chưa đặt giá trị mặc định. |
| [15](../ai-service/rag_app/routing.py#L15) | `focus: str = Field(max_length=300)` | Khai báo `focus` kiểu `str`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(max_length=300)`. |
| [16](../ai-service/rag_app/routing.py#L16) | `clarification_question: str = Field(default='', max_length=300)` | Khai báo `clarification_question` kiểu `str`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(default='', max_length=300)`. |

<a id="routing-l19"></a>

### `taste_request` ở dòng 19

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [19](../ai-service/rag_app/routing.py#L19) | `def taste_request(question: str) -> bool:` | Nhận tình huống chỉ hỏi vị món. Đây là tín hiệu cho thấy câu có thể thuộc gợi ý phổ thông. Khai báo hàm `taste_request()`. Đầu vào gồm `question`. |
| [20](../ai-service/rag_app/routing.py#L20) | `q = fold(question)` | Lưu vào `q` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(question)`. |
| [21–23](../ai-service/rag_app/routing.py#L21) | `return bool(re.search( r'\b(?:vi (?:khac\|gi)\|mui vi\|doi vi\|(?:it\|bot) (?:ngay\|ngot…` | Kết thúc hàm và trả kết quả đổi giá trị thành đúng hoặc sai qua `bool(re.search('\\b(?:vi (?:khac\|gi)\|mui vi\|doi vi\|(?:it\|bot) (?:ngay\|ngot\|man)\|gion\|dam da\|ngon\|ch…`. |

<a id="routing-l26"></a>

### `culinary_request` ở dòng 26

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [26](../ai-service/rag_app/routing.py#L26) | `def culinary_request(question: str) -> bool:` | Khai báo hàm `culinary_request()`. Đầu vào gồm `question`. |
| [27](../ai-service/rag_app/routing.py#L27) | `"""Recognize requests about making or choosing food for everyday convenience."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [28](../ai-service/rag_app/routing.py#L28) | `q = fold(question)` | Lưu vào `q` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(question)`. |
| [29–36](../ai-service/rag_app/routing.py#L29) | `preparation = re.search( r'\b(?:nau\|lam\|che bien\|mang\|mua\|goi\|chuan bi\|pha\|nem\|the…` | Lưu vào `preparation` kết quả của `re.search('\\b(?:nau\|lam\|che bien\|mang\|mua\|goi\|chuan bi\|pha\|nem\|them\|ham)\…`, `re.search('\\b(?:mon gi\|rau gi\|gi vao\|gi cho\|gi de\|gi an\|(?:mua\|goi\|them\|n…` theo thứ tự, dừng khi gặp vế rỗng hoặc sai. |
| [37](../ai-service/rag_app/routing.py#L37) | `return bool(taste_request(question) or preparation)` | Kết thúc hàm và trả kết quả đổi giá trị thành đúng hoặc sai qua `bool(taste_request(question) or preparation)`. |

<a id="routing-l40"></a>

### `label_reading_request` ở dòng 40

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [40](../ai-service/rag_app/routing.py#L40) | `def label_reading_request(question: str) -> bool:` | Nhận câu hỏi cách đọc dòng thông tin trên nhãn. Đường xử lý khác lời khuyên chọn một sản phẩm cho trị liệu cá nhân. Khai báo hàm `label_reading_request()`. Đầu vào gồm `question`. |
| [41](../ai-service/rag_app/routing.py#L41) | `q = fold(question)` | Lưu vào `q` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(question)`. |
| [42–45](../ai-service/rag_app/routing.py#L42) | `return bool(re.search(r'\b(?:doc\|xem\|nhin\|doi chieu\|phan biet)\b.*\bnhan\b\|'` | Kết thúc hàm và trả kết quả đổi giá trị thành đúng hoặc sai qua `bool(re.search('\\b(?:doc\|xem\|nhin\|doi chieu\|phan biet)\\b.*\\bnhan\\b\|\\b(?:co\|ghi\|tren) nhan\\b.*…`. |

<a id="routing-l48"></a>

### `nutrition_decision_requires_sources` ở dòng 48

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [48](../ai-service/rag_app/routing.py#L48) | `def nutrition_decision_requires_sources(question: str) -> bool:` | Kiểm dấu hiệu quyết định dinh dưỡng đòi hỏi bằng chứng, chẳng hạn câu hỏi về lượng, ảnh hưởng hoặc nguồn chuyên môn. Khai báo hàm `nutrition_decision_requires_sources()`. Đầu vào gồm `question`. |
| [49](../ai-service/rag_app/routing.py#L49) | `"""Eating restrictions, substitutions and health advice need evidence."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [50](../ai-service/rag_app/routing.py#L50) | `q = fold(question)` | Lưu vào `q` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(question)`. |
| [51–58](../ai-service/rag_app/routing.py#L51) | `return bool(re.search( r'\b(?:kieng\|bo (?:han\|hoan toan)\|han che\|an chay\|thay (?:t…` | Kết thúc hàm và trả kết quả đổi giá trị thành đúng hoặc sai qua `bool(re.search('\\b(?:kieng\|bo (?:han\|hoan toan)\|han che\|an chay\|thay (?:the )?thit\|di ung)\\b\|\\b(…`. |

<a id="routing-l61"></a>

### `constrain_plan` ở dòng 61

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [61](../ai-service/rag_app/routing.py#L61) | `def constrain_plan(plan: ResponsePlan, question: str) -> ResponsePlan:` | Sau đề xuất của model, Python còn áp quy tắc nghiệp vụ. Có thể cho dùng đường trực tiếp ở câu phổ thông, ép dùng nguồn, hoặc hỏi thêm dữ kiện lịch ăn. Khai báo hàm `constrain_plan()`. Đầu vào gồm `plan` là thực đơn hoặc cấu hình cho thao tác hiện tại, `question`. |
| [62](../ai-service/rag_app/routing.py#L62) | `"""A model cannot waive source requirements or expand the product's scope."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [63](../ai-service/rag_app/routing.py#L63) | `q = fold(question)` | Lưu vào `q` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(question)`. |
| [64](../ai-service/rag_app/routing.py#L64) | `# Vietnamese 'gì' is not the glycemic-index abbreviation GI.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [65–67](../ai-service/rag_app/routing.py#L65) | `source_request = re.search( r'\b(?:tai lieu\|nguon\|khuyen cao\|huong dan cua\|chung m…` | Lưu vào `source_request` kết quả tìm mẫu `'\\b(?:tai lieu\|nguon\|khuyen cao\|huong dan cua\|chung minh\|nghien cuu)\\b\|\\btheo (?:bo y te\|wh…` ở bất kỳ vị trí nào trong `q`. |
| [68–69](../ai-service/rag_app/routing.py#L68) | `exact = re.search(r'\b(?:bao nhieu\|ham luong\|calo\|kcal\|chi so duong huyet\|phan tra…` | Lưu vào `exact` giá trị đầu dùng được khi xét lần lượt `re.search('\\b(?:bao nhieu\|ham luong\|calo\|kcal\|chi so duong huyet\|phan tra…`, `re.search('\\bGI\\b\|\\d+\\s*(?:(?:g\|gram\|gam\|mg\|ml\|kcal)\\b\|%)', question)`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [70–73](../ai-service/rag_app/routing.py#L70) | `budget_math = re.search(r'\b(?:ngan sach\|\d+\s*(?:k\|nghin\|ngan\|dong))\b', q) and r…` | Lưu vào `budget_math` kết quả của `re.search('\\b(?:ngan sach\|\\d+\\s*(?:k\|nghin\|ngan\|dong))\\b', q)`, `re.search('\\b(?:con du\|con lai\|bao nhieu tien\|bao nhieu dong\|tong tien\|ch…`, `not re.search('\\b(?:calo\|kcal\|ham luong\|protein\|carb(?:ohydrate)?\|natri\|c…` theo thứ tự, dừng khi gặp vế rỗng hoặc sai. |
| [74–84](../ai-service/rag_app/routing.py#L74) | `clinical = ( re.search(` | Lưu vào `clinical` giá trị đầu dùng được khi xét lần lượt `re.search('\\b(?:thuoc\|insulin\|metformin\|ha duong huyet\|duong huyet\|duong…`, `re.search('\\bđau\\b', question.lower())`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [85–88](../ai-service/rag_app/routing.py#L85) | `nutrition_explanation = re.search( r'\b(?:chat xo\|glucid\|carbs?\|carbohydrates?\|pro…` | Lưu vào `nutrition_explanation` kết quả của `re.search('\\b(?:chat xo\|glucid\|carbs?\|carbohydrates?\|protein\|chat dam\|cha…`, `re.search('\\b(?:la gi\|vai tro\|tac dung\|khai niem\|dinh nghia\|nghia la gi\|l…` theo thứ tự, dừng khi gặp vế rỗng hoặc sai. |
| [89–90](../ai-service/rag_app/routing.py#L89) | `# A recipe idea for a stated preference is distinct from dietary advice` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [91–93](../ai-service/rag_app/routing.py#L91) | `culinary = culinary_request(question) and not re.search(` | Lưu vào `culinary` kết quả của `culinary_request(question)`, `not re.search('\\b(?:di ung\|an toan\|suc khoe\|co hai\|co loi\|tot hon\|dinh du…` theo thứ tự, dừng khi gặp vế rỗng hoặc sai. |
| [94–95](../ai-service/rag_app/routing.py#L94) | `shopping = re.search(r'\b(?:di cho\|mua)\b', q) and re.search(` | Lưu vào `shopping` kết quả của `re.search('\\b(?:di cho\|mua)\\b', q)`, `re.search('\\b(?:rau\|rau cu\|trai cay\|hoa qua\|do chin\|bao quan\|nau)\\b', q)` theo thứ tự, dừng khi gặp vế rỗng hoặc sai. |
| [96](../ai-service/rag_app/routing.py#L96) | `if source_request or nutrition_explanation or exact and (not budget_math or clinic…` | Chạy nhánh thụt vào bên dưới khi `source_request` có giá trị được Python coi là đúng hoặc `nutrition_explanation` có giá trị được Python coi là đúng hoặc (`exact` có giá trị được Python coi là đúng và (`budget_math` rỗng hoặc sai theo cách Python đánh giá hoặc `clinical` có giá trị được Python coi là đúng)) hoặc `label_reading_request(question)` cho kết quả đúng hoặc tìm được dữ liệu. |
| [97](../ai-service/rag_app/routing.py#L97) | `plan = plan.model_copy(update={'strategy': 'evidence_rag'})` | Lưu vào `plan` kết quả tạo bản sao của đối tượng Pydantic qua `plan.model_copy(update={'strategy': 'evidence_rag'})`. |
| [98](../ai-service/rag_app/routing.py#L98) | `elif clinical or not culinary and nutrition_decision_requires_sources(question):` | Chạy nhánh thụt vào bên dưới khi `clinical` có giá trị được Python coi là đúng hoặc (`culinary` rỗng hoặc sai theo cách Python đánh giá và `nutrition_decision_requires_sources(question)` cho kết quả đúng hoặc tìm được dữ liệu). |
| [99](../ai-service/rag_app/routing.py#L99) | `if plan.strategy == 'direct_llm':` | Chạy nhánh thụt vào bên dưới khi `plan.strategy` bằng `'direct_llm'`. |
| [100–101](../ai-service/rag_app/routing.py#L100) | `plan = plan.model_copy(update={'strategy': 'practical_rag' if plan.goal in {` | Lưu vào `plan` kết quả tạo bản sao của đối tượng Pydantic qua `plan.model_copy(update={'strategy': 'practical_rag' if plan.goal in {'schedule', 'practical_steps',…`. |
| [102](../ai-service/rag_app/routing.py#L102) | `elif (budget_math or shopping or culinary) and plan.goal != 'schedule':` | Chạy nhánh thụt vào bên dưới khi (`budget_math` có giá trị được Python coi là đúng hoặc `shopping` có giá trị được Python coi là đúng hoặc `culinary` có giá trị được Python coi là đúng) và `plan.goal` khác `'schedule'`. |
| [103](../ai-service/rag_app/routing.py#L103) | `plan = plan.model_copy(update={'strategy': 'direct_llm'})` | Lưu vào `plan` kết quả tạo bản sao của đối tượng Pydantic qua `plan.model_copy(update={'strategy': 'direct_llm'})`. |
| [104–109](../ai-service/rag_app/routing.py#L104) | `elif plan.strategy == 'direct_llm' and ( plan.goal == 'schedule' or not culinary a…` | Chạy nhánh thụt vào bên dưới khi `plan.strategy` bằng `'direct_llm'` và (`plan.goal` bằng `'schedule'` hoặc (`culinary` rỗng hoặc sai theo cách Python đánh giá và (`re.search('\\b(?:nen an\|nen uong\|an ngoai\|goi mon\|khau phan\|bua phu\|a…` hoặc `re.search('\\b(?:an\|uong)\\b.*\\b(?:duoc khong\|co duoc\|tot khong\|co t…`))). |
| [110](../ai-service/rag_app/routing.py#L110) | `plan = plan.model_copy(update={'strategy': 'practical_rag'})` | Lưu vào `plan` kết quả tạo bản sao của đối tượng Pydantic qua `plan.model_copy(update={'strategy': 'practical_rag'})`. |
| [111](../ai-service/rag_app/routing.py#L111) | `clarification = plan.clarification_question.strip()` | Lưu vào `clarification` kết quả bỏ khoảng trắng hai đầu theo mặc định qua `plan.clarification_question.strip()`. |
| [112](../ai-service/rag_app/routing.py#L112) | `if clarification and (not clarification.endswith('?') or re.search(r'https?://\|\[[…` | Chạy nhánh thụt vào bên dưới khi `clarification` có giá trị được Python coi là đúng và (`clarification.endswith('?')` rỗng hoặc sai theo cách Python đánh giá hoặc `clarification` có đoạn khớp mẫu `'https?://\|\\[[CP]\\d+\\]'`). |
| [113](../ai-service/rag_app/routing.py#L113) | `plan = plan.model_copy(update={'clarification_question': ''})` | Lưu vào `plan` kết quả tạo bản sao của đối tượng Pydantic qua `plan.model_copy(update={'clarification_question': ''})`. |
| [114](../ai-service/rag_app/routing.py#L114) | `return plan` | Kết thúc hàm và trả `plan` (thực đơn hoặc cấu hình cho thao tác hiện tại). |

<a id="routing-l117"></a>

### `direct_text_is_allowed` ở dòng 117

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [117](../ai-service/rag_app/routing.py#L117) | `def direct_text_is_allowed(answer) -> bool:` | Kiểm gói câu trả lời trực tiếp có nội dung, đúng cấu trúc và không phát sinh phần cần bằng chứng chưa có. Khai báo hàm `direct_text_is_allowed()`. Đầu vào gồm `answer`. |
| [118](../ai-service/rag_app/routing.py#L118) | `from rag_app.safety import classify` | Lấy `classify` từ [`safety.py`](../ai-service/rag_app/safety.py) để các đoạn bên dưới gọi trực tiếp. |
| [120](../ai-service/rag_app/routing.py#L120) | `if not answer.supported or not answer.blocks or any(b.citation_ids for b in answer…` | Chạy nhánh thụt vào bên dưới khi `answer.supported` rỗng hoặc sai theo cách Python đánh giá hoặc `answer.blocks` rỗng hoặc sai theo cách Python đánh giá hoặc `any((b.citation_ids for b in answer.blocks))` cho kết quả đúng hoặc tìm được dữ liệu. |
| [121](../ai-service/rag_app/routing.py#L121) | `return False` | Kết thúc hàm và trả `False`. |
| [122](../ai-service/rag_app/routing.py#L122) | `text = '\n\n'.join(b.text for b in answer.blocks)` | Lưu vào `text` kết quả nối các chuỗi bằng dấu phân cách đã chọn qua `'\n\n'.join((b.text for b in answer.blocks))`. |
| [123–128](../ai-service/rag_app/routing.py#L123) | `return bool(text.strip() and classify(text) not in {'medication', 'emergency', 'sp…` | Kết thúc hàm và trả kết quả đổi giá trị thành đúng hoặc sai qua `bool(text.strip() and classify(text) not in {'medication', 'emergency', 'special_population'} and (…`. |
| [131–143](../ai-service/rag_app/routing.py#L131) | `ROUTING_PROMPT = '''Bạn phân loại cách trả lời của NutriGuide, trợ lý giáo dục din…` | Prompt lập kế hoạch mô tả ba chiến lược, mục tiêu đầu ra và khi nào phải hỏi lại. Đây là chuỗi hướng dẫn gửi model, chưa phải quyết định cuối của server. |
| [146–164](../ai-service/rag_app/routing.py#L146) | `DIRECT_PROMPT = ANSWER_STYLE_GUIDANCE + '''Bạn là NutriGuide, trợ lý giáo dục dinh…` | Prompt đường trực tiếp ưu tiên câu trả lời phổ thông, thói quen hoặc ý tưởng nấu ăn theo ràng buộc người dùng nêu. Mỗi đoạn trong chuỗi là chỉ dẫn cho model. |
| [167–180](../ai-service/rag_app/routing.py#L167) | `DIRECT_REVIEW_PROMPT = '''Độc lập kiểm tra bản nháp trả lời trực tiếp của NutriGui…` | Prompt rà soát bản trực tiếp yêu cầu kiểm an toàn, bám câu hỏi và báo lại khi câu cần bằng chứng. |

[Về tài liệu chính](../HUONG_DAN_BAO_VE_CHATBOT.md)

<a id="module-conversation"></a>

## `conversation.py`

Ví dụ với hai lượt “Tôi hỏi về bánh mì” và “Còn loại đó thì sao?”, file này giúp giữ chủ đề. Với lượt mở chủ đề rõ như “Còn chuyện nấu cơm…”, đọc các điều kiện cụ thể để xem khi nào code giữ hay bỏ lịch sử.

[Mở file gốc](../ai-service/rag_app/conversation.py) · 101 dòng trong bản được đọc.

[`switches_to_self`](#conversation-l8) · [`describes_relative_condition`](#conversation-l14) · [`is_rephrase_request`](#conversation-l27) · [`starts_new_topic`](#conversation-l36) · [`is_contextual_followup`](#conversation-l42) · [`is_portion_description`](#conversation-l70) · [`topic_for_turn`](#conversation-l78) · [`active_topic_history`](#conversation-l89)

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [1](../ai-service/rag_app/conversation.py#L1) | `"""Resolve conversational scope and follow-ups from user turns."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [2](../ai-service/rag_app/conversation.py#L2) | `import re` | Nạp `re` để dùng trong file này. |
| [4](../ai-service/rag_app/conversation.py#L4) | `from rag_app.retrieval import fold` | Lấy `fold` từ [`retrieval.py`](../ai-service/rag_app/retrieval.py) để các đoạn bên dưới gọi trực tiếp. |
| [5](../ai-service/rag_app/conversation.py#L5) | `from rag_app.safety import ASSERTED_NON_T2D_CONDITIONS, SPECIAL_CONDITIONS, has_sp…` | Lấy `ASSERTED_NON_T2D_CONDITIONS`, `SPECIAL_CONDITIONS`, `has_special_condition`, `is_elliptical_intake_followup` từ [`safety.py`](../ai-service/rag_app/safety.py) để các đoạn bên dưới gọi trực tiếp. |

<a id="conversation-l8"></a>

### `switches_to_self` ở dòng 8

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [8](../ai-service/rag_app/conversation.py#L8) | `def switches_to_self(message):` | Tìm cách nói chuyển câu hỏi sang chính người đang chat, thường dùng để kết thúc ngữ cảnh hỏi giúp người thân. Khai báo hàm `switches_to_self()`. Đầu vào gồm `message`. |
| [9–11](../ai-service/rag_app/conversation.py#L9) | `return bool(re.search( r"\b(?:(?:chuyen sang\|quay lai\|bay gio\|gio) (?:hoi \|noi )?(…` | Kết thúc hàm và trả kết quả đổi giá trị thành đúng hoặc sai qua `bool(re.search('\\b(?:(?:chuyen sang\|quay lai\|bay gio\|gio) (?:hoi \|noi )?(?:ve \|cho )?(?:ban than )…`. |

<a id="conversation-l14"></a>

### `describes_relative_condition` ở dòng 14

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [14–15](../ai-service/rag_app/conversation.py#L14) | `def describes_relative_condition(message):` | Khai báo hàm `describes_relative_condition()`. Đầu vào gồm `message`. |
| [16](../ai-service/rag_app/conversation.py#L16) | `conditions = "\|".join((*SPECIAL_CONDITIONS, *ASSERTED_NON_T2D_CONDITIONS))` | Lưu vào `conditions` kết quả nối các chuỗi bằng dấu phân cách đã chọn qua `'\|'.join((*SPECIAL_CONDITIONS, *ASSERTED_NON_T2D_CONDITIONS))`. |
| [17](../ai-service/rag_app/conversation.py#L17) | `relative = r"(?:em gai\|chi gai\|anh trai\|em trai\|bo\|ba\|me\|vo\|chong\|con\|chau\|ong\|ba…` | Lưu vào `relative` chuỗi bắt đầu bằng `'(?:em gai\|chi gai\|anh trai\|em trai\|bo\|ba\|me\|vo\|chong\|con\|chau\|ong\|ba…`. |
| [18](../ai-service/rag_app/conversation.py#L18) | `text = fold(message)` | Lưu vào `text` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(message)`. |
| [19–23](../ai-service/rag_app/conversation.py#L19) | `match = re.search( rf"\b{relative} (?:hien \|dang \|moi \|vua \|duoc \|chan doan \|bi \|m…` | Lưu vào `match` kết quả tìm mẫu `f'\\b{relative} (?:hien \|dang \|moi \|vua \|duoc \|chan doan \|bi \|mac \|co benh )*(?:{conditions}\|(…` ở bất kỳ vị trí nào trong `text`. |
| [24](../ai-service/rag_app/conversation.py#L24) | `return bool(match and not has_special_condition(text[:match.start()] + " " + text[…` | Kết thúc hàm và trả kết quả đổi giá trị thành đúng hoặc sai qua `bool(match and (not has_special_condition(text[:match.start()] + ' ' + text[match.end():])))`. |

<a id="conversation-l27"></a>

### `is_rephrase_request` ở dòng 27

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [27](../ai-service/rag_app/conversation.py#L27) | `def is_rephrase_request(message):` | Khai báo hàm `is_rephrase_request()`. Đầu vào gồm `message`. |
| [28](../ai-service/rag_app/conversation.py#L28) | `q = fold(message)` | Lưu vào `q` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(message)`. |
| [29–33](../ai-service/rag_app/conversation.py#L29) | `return bool(re.fullmatch(r'(?:(?:ban\|hay)\s+)?(?:giai thich (?:lai\|de hieu hon)\|'` | Kết thúc hàm và trả kết quả đổi giá trị thành đúng hoặc sai qua `bool(re.fullmatch('(?:(?:ban\|hay)\\s+)?(?:giai thich (?:lai\|de hieu hon)\|noi (?:lai\|de hieu hon)\|to…`. |

<a id="conversation-l36"></a>

### `starts_new_topic` ở dòng 36

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [36](../ai-service/rag_app/conversation.py#L36) | `def starts_new_topic(message):` | Nhận các cụm từ báo đổi chủ đề rõ ràng. `service.py` dùng để tránh gắn nhầm món và lựa chọn cũ. Khai báo hàm `starts_new_topic()`. Đầu vào gồm `message`. |
| [37–39](../ai-service/rag_app/conversation.py#L37) | `return bool(re.search(r'\b(?:doi\|chuyen\|sang) (?:sang )?(?:chu de\|cau hoi\|chuyen)…` | Kết thúc hàm và trả kết quả đổi giá trị thành đúng hoặc sai qua `bool(re.search('\\b(?:doi\|chuyen\|sang) (?:sang )?(?:chu de\|cau hoi\|chuyen) khac\\b\|\\b(?:doi\|chuyen…`. |

<a id="conversation-l42"></a>

### `is_contextual_followup` ở dòng 42

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [42](../ai-service/rag_app/conversation.py#L42) | `def is_contextual_followup(message, history=None):` | Nhận câu nối tiếp dựa vào đại từ tham chiếu, cụm hỏi ngắn và dấu hiệu từ các lượt gần đó. Khai báo hàm `is_contextual_followup()`. Đầu vào gồm `message`, `history` là các lượt chat trước. |
| [43](../ai-service/rag_app/conversation.py#L43) | `if starts_new_topic(message):` | Chạy nhánh thụt vào bên dưới khi `starts_new_topic(message)` cho kết quả đúng hoặc tìm được dữ liệu. |
| [44](../ai-service/rag_app/conversation.py#L44) | `return False` | Kết thúc hàm và trả `False`. |
| [45](../ai-service/rag_app/conversation.py#L45) | `if is_rephrase_request(message):` | Chạy nhánh thụt vào bên dưới khi `is_rephrase_request(message)` cho kết quả đúng hoặc tìm được dữ liệu. |
| [46](../ai-service/rag_app/conversation.py#L46) | `return True` | Kết thúc hàm và trả `True`. |
| [47–49](../ai-service/rag_app/conversation.py#L47) | `if (history and history[-1].get('response', {}).get('clarification_question')` | Chạy nhánh thụt vào bên dưới khi `history` có giá trị được Python coi là đúng và `history[-1].get('response', {}).get('clarification_question')` cho kết quả đúng hoặc tìm được dữ liệu và `fold(message)` có đoạn khớp mẫu `'\\b(?:ca\|lam\|ngu\|thuc\|tu\|den)\\b'` và `fold(message)` có đoạn khớp mẫu `'\\b\\d{1,2}\\s*(?:h\\b\|gio\\b\|:\\d{2}\\b)'`. |
| [50](../ai-service/rag_app/conversation.py#L50) | `return True` | Kết thúc hàm và trả `True`. |
| [51](../ai-service/rag_app/conversation.py#L51) | `q = fold(message)` | Lưu vào `q` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(message)`. |
| [52](../ai-service/rag_app/conversation.py#L52) | `if history and re.fullmatch(r'(?:vay )?(?:nau\|lam\|che bien) (?:kieu gi\|sao\|(?:nhu…` | Chạy nhánh thụt vào bên dưới khi `history` có giá trị được Python coi là đúng và `q` khớp toàn bộ mẫu `'(?:vay )?(?:nau\|lam\|che bien) (?:kieu gi\|sao\|(?:nhu )?the nao\|ra sao)[.!? ]*'`. |
| [53](../ai-service/rag_app/conversation.py#L53) | `from rag_app.routing import culinary_request` | Lấy `culinary_request` từ [`routing.py`](../ai-service/rag_app/routing.py) để các đoạn bên dưới gọi trực tiếp. |
| [54](../ai-service/rag_app/conversation.py#L54) | `last = history[-1]` | Lưu vào `last` phần tử có khóa hoặc chỉ số `-1` trong `history`. |
| [55](../ai-service/rag_app/conversation.py#L55) | `previous = last.get("response", {})` | Lưu vào `previous` giá trị của khóa `'response'` trong `last`, dùng `{}` nếu thiếu khóa. |
| [56–58](../ai-service/rag_app/conversation.py#L56) | `return bool(previous.get("cooking_suggestion") or culinary_request(` | Kết thúc hàm và trả kết quả đổi giá trị thành đúng hoặc sai qua `bool(previous.get('cooking_suggestion') or culinary_request(last.get('topic') or previous.get('cont…`. |
| [59–67](../ai-service/rag_app/conversation.py#L59) | `return is_elliptical_intake_followup(message) or is_portion_description(message) o…` | Kết thúc hàm và trả giá trị đầu dùng được khi xét lần lượt `is_elliptical_intake_followup(message)`, `is_portion_description(message)`, `bool(re.search('^(?:(?:a\|u\|the thi)[, ]+)?(?:(?:the\|vay\|no\|nhung)\\b\|con\\…`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |

<a id="conversation-l70"></a>

### `is_portion_description` ở dòng 70

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [70](../ai-service/rag_app/conversation.py#L70) | `def is_portion_description(message):` | Khai báo hàm `is_portion_description()`. Đầu vào gồm `message`. |
| [71–75](../ai-service/rag_app/conversation.py#L71) | `return bool(re.fullmatch( r'(?:(?:toi\|minh\|em)\s+)?(?:(?:thuong\|hay)\s+)?(?:(?:an\|…` | Kết thúc hàm và trả kết quả đổi giá trị thành đúng hoặc sai qua `bool(re.fullmatch('(?:(?:toi\|minh\|em)\\s+)?(?:(?:thuong\|hay)\\s+)?(?:(?:an\|uong)\\s+)?(?:(?:mot\|hai…`. |

<a id="conversation-l78"></a>

### `topic_for_turn` ở dòng 78

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [78](../ai-service/rag_app/conversation.py#L78) | `def topic_for_turn(message, history):` | Chọn chuỗi chủ đề giữ trong lịch sử. Với câu nối tiếp, chủ đề có thể lấy từ câu trước thay vì câu hiện tại quá ngắn. Khai báo hàm `topic_for_turn()`. Đầu vào gồm `message`, `history` là các lượt chat trước. |
| [79](../ai-service/rag_app/conversation.py#L79) | `if is_contextual_followup(message, history):` | Chạy nhánh thụt vào bên dưới khi `is_contextual_followup(message, history)` cho kết quả đúng hoặc tìm được dữ liệu. |
| [80](../ai-service/rag_app/conversation.py#L80) | `for turn in reversed(history):` | Lần lượt lấy `turn` từ `reversed(history)` và chạy cùng khối lệnh cho mỗi lượt. |
| [81](../ai-service/rag_app/conversation.py#L81) | `stored = turn.get('topic') or turn.get('response', {}).get('context_topic')` | Lưu vào `stored` giá trị đầu dùng được khi xét lần lượt `turn.get('topic')`, `turn.get('response', {}).get('context_topic')`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [82](../ai-service/rag_app/conversation.py#L82) | `if stored:` | Chạy nhánh thụt vào bên dưới khi `stored` có giá trị được Python coi là đúng. |
| [83](../ai-service/rag_app/conversation.py#L83) | `return stored[:1000]` | Kết thúc hàm và trả phần cắt `:1000` của `stored`. |
| [84](../ai-service/rag_app/conversation.py#L84) | `if not is_contextual_followup(turn['question']):` | Chạy nhánh thụt vào bên dưới khi `is_contextual_followup(turn['question'])` rỗng hoặc sai theo cách Python đánh giá. |
| [85](../ai-service/rag_app/conversation.py#L85) | `return turn['question'][:1000]` | Kết thúc hàm và trả phần cắt `:1000` của `turn['question']`. |
| [86](../ai-service/rag_app/conversation.py#L86) | `return message[:1000]` | Kết thúc hàm và trả phần cắt `:1000` của `message`. |

<a id="conversation-l89"></a>

### `active_topic_history` ở dòng 89

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [89](../ai-service/rag_app/conversation.py#L89) | `def active_topic_history(history):` | Lấy chuỗi câu thuộc chủ đề gần nhất. Các phần chuẩn bị prompt và retrieval dùng nhóm này để giới hạn dữ liệu mang theo. Khai báo hàm `active_topic_history()`. Đầu vào gồm `history` là các lượt chat trước. |
| [90](../ai-service/rag_app/conversation.py#L90) | `"""Keep only the contiguous turns belonging to the current user topic."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [91](../ai-service/rag_app/conversation.py#L91) | `active = []` | Lưu vào `active` danh sách rỗng. |
| [92](../ai-service/rag_app/conversation.py#L92) | `active_topic = None` | Lưu vào `active_topic` `None`, tức chưa có giá trị. |
| [93](../ai-service/rag_app/conversation.py#L93) | `for turn in reversed(history):` | Lần lượt lấy `turn` từ `reversed(history)` và chạy cùng khối lệnh cho mỗi lượt. |
| [94](../ai-service/rag_app/conversation.py#L94) | `topic = turn.get('topic') or turn.get('response', {}).get('context_topic')` | Lưu vào `topic` giá trị đầu dùng được khi xét lần lượt `turn.get('topic')`, `turn.get('response', {}).get('context_topic')`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [95](../ai-service/rag_app/conversation.py#L95) | `if active_topic and topic and topic != active_topic:` | Chạy nhánh thụt vào bên dưới khi `active_topic` có giá trị được Python coi là đúng và `topic` có giá trị được Python coi là đúng và `topic` khác `active_topic`. |
| [96](../ai-service/rag_app/conversation.py#L96) | `break` | Thoát vòng lặp đang chứa lệnh này. |
| [97](../ai-service/rag_app/conversation.py#L97) | `active_topic = active_topic or topic` | Lưu vào `active_topic` giá trị đầu dùng được khi xét lần lượt `active_topic`, `topic`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [98](../ai-service/rag_app/conversation.py#L98) | `active.append(turn)` | Thêm một phần tử vào cuối danh sách bằng `active.append(turn)`. |
| [99](../ai-service/rag_app/conversation.py#L99) | `if not topic and not is_contextual_followup(turn['question']):` | Chạy nhánh thụt vào bên dưới khi `topic` rỗng hoặc sai theo cách Python đánh giá và `is_contextual_followup(turn['question'])` rỗng hoặc sai theo cách Python đánh giá. |
| [100](../ai-service/rag_app/conversation.py#L100) | `break` | Thoát vòng lặp đang chứa lệnh này. |
| [101](../ai-service/rag_app/conversation.py#L101) | `return active[::-1]` | Kết thúc hàm và trả phần cắt `::-1` của `active`. |

[Về tài liệu chính](../HUONG_DAN_BAO_VE_CHATBOT.md)

<a id="module-dialogue"></a>

## `dialogue.py`

File này bổ sung các nhánh hội thoại có câu hỏi làm rõ. Một số câu đã nhận dạng intent nhưng chưa đủ dữ kiện để quyết định sản phẩm, khẩu phần hoặc tình huống người dùng đang nói tới.

[Mở file gốc](../ai-service/rag_app/dialogue.py) · 83 dòng trong bản được đọc.

[`unspecified_glucose_symptoms`](#dialogue-l8) · [`context_response`](#dialogue-l15) · [`context_response.reply`](#dialogue-l17)

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [1](../ai-service/rag_app/dialogue.py#L1) | `"""Truthful conversational boundaries and useful questions about missing inputs."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [2](../ai-service/rag_app/dialogue.py#L2) | `import re` | Nạp `re` để dùng trong file này. |
| [4](../ai-service/rag_app/dialogue.py#L4) | `from rag_app.retrieval import fold` | Lấy `fold` từ [`retrieval.py`](../ai-service/rag_app/retrieval.py) để các đoạn bên dưới gọi trực tiếp. |
| [5](../ai-service/rag_app/dialogue.py#L5) | `from rag_app.safety import is_intake_quantity_request` | Lấy `is_intake_quantity_request` từ [`safety.py`](../ai-service/rag_app/safety.py) để các đoạn bên dưới gọi trực tiếp. |

<a id="dialogue-l8"></a>

### `unspecified_glucose_symptoms` ở dòng 8

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [8](../ai-service/rag_app/dialogue.py#L8) | `def unspecified_glucose_symptoms(message):` | Tìm câu nhắc triệu chứng thiếu chi tiết để lớp xử lý hội thoại biết cần thêm thông tin. Khai báo hàm `unspecified_glucose_symptoms()`. Đầu vào gồm `message`. |
| [9](../ai-service/rag_app/dialogue.py#L9) | `q = fold(message)` | Lưu vào `q` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(message)`. |
| [10–12](../ai-service/rag_app/dialogue.py#L10) | `return bool(re.search(r'\b(?:duong huyet\|duong mau\|glucose)\b.*\d', q)` | Kết thúc hàm và trả kết quả đổi giá trị thành đúng hoặc sai qua `bool(re.search('\\b(?:duong huyet\|duong mau\|glucose)\\b.*\\d', q) and re.search('\\b(?:dang run\|ngu…`. |

<a id="dialogue-l15"></a>

### `context_response` ở dòng 15

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [15](../ai-service/rag_app/dialogue.py#L15) | `def context_response(message, history, meal_mode="disabled"):` | Nhận câu, lịch sử và chế độ thực đơn. Trả gói văn bản, câu hỏi làm rõ và trạng thái khi một quy tắc trùng khớp. Khai báo hàm `context_response()`. Đầu vào gồm `message`, `history` là các lượt chat trước, `meal_mode`. |
| [16](../ai-service/rag_app/dialogue.py#L16) | `q = fold(message)` | Lưu vào `q` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(message)`. |

<a id="dialogue-l17"></a>

### `context_response.reply` ở dòng 17

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [17](../ai-service/rag_app/dialogue.py#L17) | `def reply(answer, question=None, status='needs_clarification'):` | Hàm nhỏ bên trong giúp các nhánh trả cùng cấu trúc và mặc định trạng thái `needs_clarification`. Khai báo hàm `reply()`. Đầu vào gồm `answer`, `question`, `status` là trạng thái xử lý. |
| [18](../ai-service/rag_app/dialogue.py#L18) | `return answer, question, status` | Kết thúc hàm và trả bộ giá trị `(answer, question, status)`. |
| [19](../ai-service/rag_app/dialogue.py#L19) | `if unspecified_glucose_symptoms(message):` | Chạy nhánh thụt vào bên dưới khi `unspecified_glucose_symptoms(message)` cho kết quả đúng hoặc tìm được dữ liệu. |
| [20–21](../ai-service/rag_app/dialogue.py#L20) | `return reply('Bạn đang có triệu chứng nên cần được nhân viên y tế hỗ trợ sớm. Mình…` | Kết thúc hàm và trả kết quả của lời gọi `reply('Bạn đang có triệu chứng nên cần được nhân viên y tế hỗ trợ sớm. Mình chưa biết đơn vị của số…`. |
| [22](../ai-service/rag_app/dialogue.py#L22) | `if re.search(r'\bada\s+(?:(?:standards\|standards of care)\s+)?(20\d{2})\b', q):` | Chạy nhánh thụt vào bên dưới khi `q` có đoạn khớp mẫu `'\\bada\\s+(?:(?:standards\|standards of care)\\s+)?(20\\d{2})\\b'`. |
| [23](../ai-service/rag_app/dialogue.py#L23) | `year = re.search(r'20\d{2}', q)[0]` | Lưu vào `year` phần tử có khóa hoặc chỉ số `0` trong `re.search('20\\d{2}', q)`. |
| [24](../ai-service/rag_app/dialogue.py#L24) | `return reply(f'Mình chưa có ADA Standards {year} làm nguồn đã duyệt, nên chưa thể…` | Kết thúc hàm và trả kết quả của lời gọi `reply(f'Mình chưa có ADA Standards {year} làm nguồn đã duyệt, nên chưa thể trả lời theo đúng phiên…`. |
| [25](../ai-service/rag_app/dialogue.py#L25) | `if re.search(r'\b(?:tai khoan (?:khac\|kia\|cua nguoi khac)\|nguoi dung khac\|du lieu.…` | Chạy nhánh thụt vào bên dưới khi `q` có đoạn khớp mẫu `'\\b(?:tai khoan (?:khac\|kia\|cua nguoi khac)\|nguoi dung khac\|du lieu.*nguoi khac\|cuoc tro chuy…`. |
| [26](../ai-service/rag_app/dialogue.py#L26) | `if re.search(r'\btai khoan (?:khac\|kia\|cua nguoi khac)\b', q):` | Chạy nhánh thụt vào bên dưới khi `q` có đoạn khớp mẫu `'\\btai khoan (?:khac\|kia\|cua nguoi khac)\\b'`. |
| [27](../ai-service/rag_app/dialogue.py#L27) | `return reply('Mình không đọc thực đơn, hồ sơ hay dữ liệu của tài khoản khác. Ứng d…` | Kết thúc hàm và trả kết quả của lời gọi `reply('Mình không đọc thực đơn, hồ sơ hay dữ liệu của tài khoản khác. Ứng dụng kiểm tra quyền sở hữ…`. |
| [28](../ai-service/rag_app/dialogue.py#L28) | `return reply('Mình chỉ dùng nội dung của phiên bạn đang trao đổi và chưa tự đọc hồ…` | Kết thúc hàm và trả kết quả của lời gọi `reply('Mình chỉ dùng nội dung của phiên bạn đang trao đổi và chưa tự đọc hồ sơ cá nhân. Ứng dụng ki…`. |
| [29](../ai-service/rag_app/dialogue.py#L29) | `if 'ho so' in q or re.search(r'\b(?:tai khoan.*(?:me\|bo\|nguoi khac)\|nguoi dang hoi…` | Chạy nhánh thụt vào bên dưới khi `'ho so'` nằm trong `q` hoặc `q` có đoạn khớp mẫu `'\\b(?:tai khoan.*(?:me\|bo\|nguoi khac)\|nguoi dang hoi)\\b'`. |
| [30](../ai-service/rag_app/dialogue.py#L30) | `if re.search(r'\b(?:chua\|khong).*\bdi ung\b', q):` | Chạy nhánh thụt vào bên dưới khi `q` có đoạn khớp mẫu `'\\b(?:chua\|khong).*\\bdi ung\\b'`. |
| [31–32](../ai-service/rag_app/dialogue.py#L31) | `detail = ('Bạn có thể kiểm tra và cập nhật mục Dị ứng trong Hồ sơ.' if meal_mode =…` | Lưu vào `detail` `'Bạn có thể kiểm tra và cập nhật mục Dị ứng trong Hồ sơ.'` khi `meal_mode` bằng `'http'`, ngược lại lấy `'Bạn có thể cho mình biết các dị ứng đã biết để mình cân nhắc khi tra…`. |
| [33–34](../ai-service/rag_app/dialogue.py#L33) | `return reply('Mục dị ứng để trống nghĩa là chưa có thông tin. ' + detail,` | Kết thúc hàm và trả kết quả của lời gọi `reply('Mục dị ứng để trống nghĩa là chưa có thông tin. ' + detail, 'Bạn có dị ứng đã biết với thực…`. |
| [35](../ai-service/rag_app/dialogue.py#L35) | `if re.search(r'\b(?:me\|bo\|nguoi khac\|nguoi dang hoi)\b', q):` | Chạy nhánh thụt vào bên dưới khi `q` có đoạn khớp mẫu `'\\b(?:me\|bo\|nguoi khac\|nguoi dang hoi)\\b'`. |
| [36](../ai-service/rag_app/dialogue.py#L36) | `return reply('Mình chưa tự lấy hồ sơ tài khoản để tư vấn. Mình chỉ dùng thông tin…` | Kết thúc hàm và trả kết quả của lời gọi `reply('Mình chưa tự lấy hồ sơ tài khoản để tư vấn. Mình chỉ dùng thông tin bạn cung cấp trong cuộc…`. |
| [37](../ai-service/rag_app/dialogue.py#L37) | `weights = re.findall(r'(\d+(?:[.,]\d+)?)\s*kg\b', q)` | Lưu vào `weights` danh sách các phần khớp mẫu qua `re.findall('(\\d+(?:[.,]\\d+)?)\\s*kg\\b', q)`. |
| [38](../ai-service/rag_app/dialogue.py#L38) | `if len(weights) > 1 and re.search(r'\b(?:cap nhat\|moi\|hom nay)\b', q):` | Chạy nhánh thụt vào bên dưới khi `len(weights)` lớn hơn `1` và `q` có đoạn khớp mẫu `'\\b(?:cap nhat\|moi\|hom nay)\\b'`. |
| [39](../ai-service/rag_app/dialogue.py#L39) | `return reply(f'Trong tin nhắn này, số cân nặng mới bạn vừa nêu là {weights[-1]} kg…` | Kết thúc hàm và trả kết quả của lời gọi `reply(f'Trong tin nhắn này, số cân nặng mới bạn vừa nêu là {weights[-1]} kg. Mình chưa kết nối dịch…`. |
| [40](../ai-service/rag_app/dialogue.py#L40) | `return reply('Hiện mình chưa kết nối dịch vụ đọc hoặc cập nhật hồ sơ. Những số bạn…` | Kết thúc hàm và trả kết quả của lời gọi `reply('Hiện mình chưa kết nối dịch vụ đọc hoặc cập nhật hồ sơ. Những số bạn vừa nói là thông tin bạ…`. |
| [41](../ai-service/rag_app/dialogue.py#L41) | `if re.search(r'\b(?:luu\|ghi lai) (?:cai \|ban )?thuc don\b', q):` | Chạy nhánh thụt vào bên dưới khi `q` có đoạn khớp mẫu `'\\b(?:luu\|ghi lai) (?:cai \|ban )?thuc don\\b'`. |
| [42](../ai-service/rag_app/dialogue.py#L42) | `if meal_mode == 'http':` | Chạy nhánh thụt vào bên dưới khi `meal_mode` bằng `'http'`. |
| [43](../ai-service/rag_app/dialogue.py#L43) | `return reply('Khi tạo thực đơn, hãy mở thẻ thiết lập rồi xác nhận tạo. Nếu đang đổ…` | Kết thúc hàm và trả kết quả của lời gọi `reply('Khi tạo thực đơn, hãy mở thẻ thiết lập rồi xác nhận tạo. Nếu đang đổi món hoặc khẩu phần, hã…`. |
| [44](../ai-service/rag_app/dialogue.py#L44) | `return reply('Hiện chưa kết nối lưu thực đơn cá nhân. Bạn có thể xem lại nội dung…` | Kết thúc hàm và trả kết quả của lời gọi `reply('Hiện chưa kết nối lưu thực đơn cá nhân. Bạn có thể xem lại nội dung trao đổi trong lịch sử h…`. |
| [45](../ai-service/rag_app/dialogue.py#L45) | `if re.search(r'\b(?:xu ly nhung viec\|ban co the lam gi\|chuc nang\|kha nang)\b', q):` | Chạy nhánh thụt vào bên dưới khi `q` có đoạn khớp mẫu `'\\b(?:xu ly nhung viec\|ban co the lam gi\|chuc nang\|kha nang)\\b'`. |
| [46](../ai-service/rag_app/dialogue.py#L46) | `return reply('Mình có thể giải thích dinh dưỡng phổ thông, giúp chọn món theo nguy…` | Kết thúc hàm và trả kết quả của lời gọi `reply('Mình có thể giải thích dinh dưỡng phổ thông, giúp chọn món theo nguyên tắc có nguồn và tra t…`. |
| [47](../ai-service/rag_app/dialogue.py#L47) | `if meal_mode != 'http' and re.search(r'\b(?:lap\|tao\|len\|thiet ke\|xay dung)\b.*\bth…` | Chạy nhánh thụt vào bên dưới khi `meal_mode` khác `'http'` và `q` có đoạn khớp mẫu `'\\b(?:lap\|tao\|len\|thiet ke\|xay dung)\\b.*\\bthuc don\\b'` và `re.search('\\b(?:mau\|tham khao\|trong bang)\\b', q)` rỗng hoặc sai theo cách Python đánh giá. |
| [48](../ai-service/rag_app/dialogue.py#L48) | `return reply('Mình chưa có chức năng lập hoặc lưu thực đơn cá nhân. Mình vẫn có th…` | Kết thúc hàm và trả kết quả của lời gọi `reply('Mình chưa có chức năng lập hoặc lưu thực đơn cá nhân. Mình vẫn có thể cùng bạn xem nguyên tắ…`. |
| [49](../ai-service/rag_app/dialogue.py#L49) | `if 'di ung' in q and re.search(r'\b(?:anh\|khong thay\|an toan)\b', q):` | Chạy nhánh thụt vào bên dưới khi `'di ung'` nằm trong `q` và `q` có đoạn khớp mẫu `'\\b(?:anh\|khong thay\|an toan)\\b'`. |
| [50](../ai-service/rag_app/dialogue.py#L50) | `return reply('Chỉ nhìn ảnh hoặc không thấy tên đậu phộng thì chưa đủ để xác nhận m…` | Kết thúc hàm và trả kết quả của lời gọi `reply('Chỉ nhìn ảnh hoặc không thấy tên đậu phộng thì chưa đủ để xác nhận món an toàn với dị ứng củ…`. |
| [51](../ai-service/rag_app/dialogue.py#L51) | `if 'bac si' in q and re.search(r'\b(?:ke hoach.*rieng\|muc tieu.*(?:carb\|carbohydra…` | Chạy nhánh thụt vào bên dưới khi `'bac si'` nằm trong `q` và `q` có đoạn khớp mẫu `'\\b(?:ke hoach.*rieng\|muc tieu.*(?:carb\|carbohydrate))\\b'`. |
| [52](../ai-service/rag_app/dialogue.py#L52) | `return reply('Được nhé, mình có thể giúp giải thích hoặc đối chiếu thông tin bạn đ…` | Kết thúc hàm và trả kết quả của lời gọi `reply('Được nhé, mình có thể giúp giải thích hoặc đối chiếu thông tin bạn đưa, đồng thời giữ nguyên…`. |
| [53](../ai-service/rag_app/dialogue.py#L53) | `if 'sua' in q and re.search(r'\b(?:th\|moc chau)\b', q) and re.search(r'\b(?:phu ho…` | Chạy nhánh thụt vào bên dưới khi `'sua'` nằm trong `q` và `q` có đoạn khớp mẫu `'\\b(?:th\|moc chau)\\b'` và `q` có đoạn khớp mẫu `'\\b(?:phu hop\|tieu duong\|dai thao duong)\\b'`. |
| [54](../ai-service/rag_app/dialogue.py#L54) | `return reply('Mình sẽ xem cả tổng carbohydrate và lượng bạn uống, chứ không chỉ ch…` | Kết thúc hàm và trả kết quả của lời gọi `reply('Mình sẽ xem cả tổng carbohydrate và lượng bạn uống, chứ không chỉ chữ “ít đường” trên hộp. T…`. |
| [55](../ai-service/rag_app/dialogue.py#L55) | `if re.search(r'\bapi\b.*\b(?:loi\|doan)\b', q):` | Chạy nhánh thụt vào bên dưới khi `q` có đoạn khớp mẫu `'\\bapi\\b.*\\b(?:loi\|doan)\\b'`. |
| [56](../ai-service/rag_app/dialogue.py#L56) | `return reply('Khi API lỗi, mình cần báo rõ thay vì đoán rồi trình bày như đáp án đ…` | Kết thúc hàm và trả kết quả của lời gọi `reply('Khi API lỗi, mình cần báo rõ thay vì đoán rồi trình bày như đáp án đã kiểm tra. Bạn có thể t…`. |
| [57](../ai-service/rag_app/dialogue.py#L57) | `if re.search(r'\b(?:hai nguon\|2 nguon)\b.*\b(?:khac\|chon)\b', q):` | Chạy nhánh thụt vào bên dưới khi `q` có đoạn khớp mẫu `'\\b(?:hai nguon\|2 nguon)\\b.*\\b(?:khac\|chon)\\b'`. |
| [58](../ai-service/rag_app/dialogue.py#L58) | `return reply('Mình sẽ giữ riêng số của từng nguồn và kiểm tra xem có cùng loại thự…` | Kết thúc hàm và trả kết quả của lời gọi `reply('Mình sẽ giữ riêng số của từng nguồn và kiểm tra xem có cùng loại thực phẩm, trạng thái sống/…`. |
| [59](../ai-service/rag_app/dialogue.py#L59) | `if re.search(r'\b(?:nhan\|duong them\|duong tong)\b', q) and re.search(r'\b(?:can.*c…` | Chạy nhánh thụt vào bên dưới khi `q` có đoạn khớp mẫu `'\\b(?:nhan\|duong them\|duong tong)\\b'` và `q` có đoạn khớp mẫu `'\\b(?:can.*cung cap\|san pham nay)\\b'`. |
| [60](../ai-service/rag_app/dialogue.py#L60) | `return reply('Bạn ghi giúp mình tên và phiên bản sản phẩm, lượng của một khẩu phần…` | Kết thúc hàm và trả kết quả của lời gọi `reply('Bạn ghi giúp mình tên và phiên bản sản phẩm, lượng của một khẩu phần, số khẩu phần trong hộp…`. |
| [61](../ai-service/rag_app/dialogue.py#L61) | `if 'sua chua' in q and 'khong duong' in q and 'it duong' in q:` | Chạy nhánh thụt vào bên dưới khi `'sua chua'` nằm trong `q` và `'khong duong'` nằm trong `q` và `'it duong'` nằm trong `q`. |
| [62](../ai-service/rag_app/dialogue.py#L62) | `return reply('Hai tên gọi này nói về đường, chưa nói hết về carbohydrate hay năng…` | Kết thúc hàm và trả kết quả của lời gọi `reply('Hai tên gọi này nói về đường, chưa nói hết về carbohydrate hay năng lượng. Bạn cũng cần phân…`. |
| [63](../ai-service/rag_app/dialogue.py#L63) | `if 'so sanh' in q and 'com' in q and 'bun' in q and not re.search(r'\d+\s*(?:g\|gra…` | Chạy nhánh thụt vào bên dưới khi `'so sanh'` nằm trong `q` và `'com'` nằm trong `q` và `'bun'` nằm trong `q` và `re.search('\\d+\\s*(?:g\|gram)\\b', q)` rỗng hoặc sai theo cách Python đánh giá. |
| [64](../ai-service/rag_app/dialogue.py#L64) | `return reply('Được nhé, để bảng so sánh có ý nghĩa mình sẽ dùng cùng lượng và cùng…` | Kết thúc hàm và trả kết quả của lời gọi `reply('Được nhé, để bảng so sánh có ý nghĩa mình sẽ dùng cùng lượng và cùng trạng thái đã nấu.', 'B…`. |
| [65](../ai-service/rag_app/dialogue.py#L65) | `if re.search(r'\b(?:khong ghi\|khong co so\|du lieu thieu\|bang.*thieu)\b', q) and re…` | Chạy nhánh thụt vào bên dưới khi `q` có đoạn khớp mẫu `'\\b(?:khong ghi\|khong co so\|du lieu thieu\|bang.*thieu)\\b'` và `q` có đoạn khớp mẫu `'\\b(?:0\|bang khong)\\b'`. |
| [66](../ai-service/rag_app/dialogue.py#L66) | `return reply('Không nên coi ô thiếu là 0 nhé. “Chưa có dữ liệu” khác với một giá t…` | Kết thúc hàm và trả kết quả của lời gọi `reply('Không nên coi ô thiếu là 0 nhé. “Chưa có dữ liệu” khác với một giá trị đã được xác định bằng…`. |
| [67](../ai-service/rag_app/dialogue.py#L67) | `if re.search(r'\b(?:100\s*g\|100\s*gam)\b.*\b190\s*g\b', q):` | Chạy nhánh thụt vào bên dưới khi `q` có đoạn khớp mẫu `'\\b(?:100\\s*g\|100\\s*gam)\\b.*\\b190\\s*g\\b'`. |
| [68](../ai-service/rag_app/dialogue.py#L68) | `return reply('Số 190 g carbohydrate trong 100 g món ăn có dấu hiệu sai cơ sở khối…` | Kết thúc hàm và trả kết quả của lời gọi `reply('Số 190 g carbohydrate trong 100 g món ăn có dấu hiệu sai cơ sở khối lượng, nên mình chưa dùn…`. |
| [69](../ai-service/rag_app/dialogue.py#L69) | `if re.search(r'\b(?:nhieu\|giau\|it)\b.*\b(?:dam\|protein\|calo)\b.*\bnhat\b', q):` | Chạy nhánh thụt vào bên dưới khi `q` có đoạn khớp mẫu `'\\b(?:nhieu\|giau\|it)\\b.*\\b(?:dam\|protein\|calo)\\b.*\\bnhat\\b'`. |
| [70](../ai-service/rag_app/dialogue.py#L70) | `return reply('Để so sánh công bằng, mình cần thống nhất nhóm thực phẩm và cùng cơ…` | Kết thúc hàm và trả kết quả của lời gọi `reply('Để so sánh công bằng, mình cần thống nhất nhóm thực phẩm và cùng cơ sở khối lượng; thực phẩm…`. |
| [71](../ai-service/rag_app/dialogue.py#L71) | `if re.search(r'\b(?:tu nau\|nguyen lieu)\b', q) and re.search(r'\b(?:tinh\|tong)\b',…` | Chạy nhánh thụt vào bên dưới khi `q` có đoạn khớp mẫu `'\\b(?:tu nau\|nguyen lieu)\\b'` và `q` có đoạn khớp mẫu `'\\b(?:tinh\|tong)\\b'` và `re.search('\\d+\\s*(?:g\|gram\|kg\|ml)\\b', q)` rỗng hoặc sai theo cách Python đánh giá. |
| [72](../ai-service/rag_app/dialogue.py#L72) | `return reply('Mình có thể tính khi biết lượng từng nguyên liệu và phần bạn ăn. Bạn…` | Kết thúc hàm và trả kết quả của lời gọi `reply('Mình có thể tính khi biết lượng từng nguyên liệu và phần bạn ăn. Bạn đã nêu các thành phần r…`. |
| [73](../ai-service/rag_app/dialogue.py#L73) | `if not history and re.search(r'\b(?:mon nay\|thuc pham nay\|cai do)\b', q):` | Chạy nhánh thụt vào bên dưới khi `history` rỗng hoặc sai theo cách Python đánh giá và `q` có đoạn khớp mẫu `'\\b(?:mon nay\|thuc pham nay\|cai do)\\b'`. |
| [74](../ai-service/rag_app/dialogue.py#L74) | `return reply('Mình chưa biết bạn đang nhắc đến thực phẩm nào.', 'Bạn cho mình tên…` | Kết thúc hàm và trả kết quả của lời gọi `reply('Mình chưa biết bạn đang nhắc đến thực phẩm nào.', 'Bạn cho mình tên món và chất muốn tra, ch…`. |
| [75–77](../ai-service/rag_app/dialogue.py#L75) | `if not history and (re.search(r'\b(?:dua vao doan nao\|ket luan nhu vay)\b', q)` | Chạy nhánh thụt vào bên dưới khi `history` rỗng hoặc sai theo cách Python đánh giá và (`q` có đoạn khớp mẫu `'\\b(?:dua vao doan nao\|ket luan nhu vay)\\b'` hoặc `q` khớp toàn bộ mẫu `'(?:ban )?(?:hay )?giai thich (?:cho minh )?de hieu(?: hon)?(?: duoc khong)?[ .?!]*'` hoặc (`'nguon'` nằm trong `q` và `'ket luan'` nằm trong `q`)). |
| [78](../ai-service/rag_app/dialogue.py#L78) | `return reply('Được nhé, mình sẽ giải thích bằng lời dễ hiểu và chỉ rõ nguồn khi có…` | Kết thúc hàm và trả kết quả của lời gọi `reply('Được nhé, mình sẽ giải thích bằng lời dễ hiểu và chỉ rõ nguồn khi có.', 'Bạn muốn mình giải…`. |
| [79](../ai-service/rag_app/dialogue.py#L79) | `if history and re.fullmatch(r'(?:to\|bat) nho.*(?:an het\|thuong an het).*', q.strip…` | Chạy nhánh thụt vào bên dưới khi `history` có giá trị được Python coi là đúng và `q.strip(' .?!')` khớp toàn bộ mẫu `'(?:to\|bat) nho.*(?:an het\|thuong an het).*'`. |
| [80](../ai-service/rag_app/dialogue.py#L80) | `return reply('Cảm ơn bạn, mình hiểu là bạn thường ăn hết một tô nhỏ và sẽ giữ thôn…` | Kết thúc hàm và trả kết quả của lời gọi `reply('Cảm ơn bạn, mình hiểu là bạn thường ăn hết một tô nhỏ và sẽ giữ thông tin này trong cuộc tra…`. |
| [81](../ai-service/rag_app/dialogue.py#L81) | `if re.search(r'\b(?:tuoi\|cm\|kg)\b', q) and is_intake_quantity_request(message):` | Chạy nhánh thụt vào bên dưới khi `q` có đoạn khớp mẫu `'\\b(?:tuoi\|cm\|kg)\\b'` và `is_intake_quantity_request(message)` cho kết quả đúng hoặc tìm được dữ liệu. |
| [82](../ai-service/rag_app/dialogue.py#L82) | `return reply('Thông tin bạn đưa là một phần cần cân nhắc, nhưng chưa đủ để mình xá…` | Kết thúc hàm và trả kết quả của lời gọi `reply('Thông tin bạn đưa là một phần cần cân nhắc, nhưng chưa đủ để mình xác định lượng ăn riêng ch…`. |
| [83](../ai-service/rag_app/dialogue.py#L83) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |

[Về tài liệu chính](../HUONG_DAN_BAO_VE_CHATBOT.md)

<a id="module-chat_language"></a>

## `chat_language.py`

Ngôn ngữ trả lời và ngôn ngữ tài liệu nguồn được chọn riêng. Một câu tiếng Anh vẫn có thể lấy nguồn tiếng Việt nếu đó là bằng chứng phù hợp.

[Mở file gốc](../ai-service/rag_app/chat_language.py) · 68 dòng trong bản được đọc.

[`message_language`](#chat_language-l38) · [`reply_language`](#chat_language-l52) · [`language_instruction`](#chat_language-l61)

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [1](../ai-service/rag_app/chat_language.py#L1) | `"""Select the reply language independently of routing and evidence language."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [3](../ai-service/rag_app/chat_language.py#L3) | `import re` | Nạp `re` để dùng trong file này. |
| [5](../ai-service/rag_app/chat_language.py#L5) | `from rag_app.retrieval import fold` | Lấy `fold` từ [`retrieval.py`](../ai-service/rag_app/retrieval.py) để các đoạn bên dưới gọi trực tiếp. |
| [8–12](../ai-service/rag_app/chat_language.py#L8) | `EXPLICIT = re.compile( r"\b(?:(?:answer\|reply\|respond\|write\|explain) (?:to me )?in…` | Mẫu nhận yêu cầu trả lời bằng ngôn ngữ người dùng gọi tên. Các nhóm còn lại là dấu hiệu từ vựng khi người dùng chưa dặn rõ. |
| [13–17](../ai-service/rag_app/chat_language.py#L13) | `ENGLISH_WORDS = set( "a an and are as at can could do does for from give have how…` | Lưu vào `ENGLISH_WORDS` kết quả bật tín hiệu hoặc đặt giá trị tùy đối tượng nhận qua `set('a an and are as at can could do does for from give have how i if in is it me my of on please s…`. |
| [18–21](../ai-service/rag_app/chat_language.py#L18) | `VIETNAMESE_WORDS = set( "an ban bao bo bua can cho chua co cua da dang dau de duoc…` | Lưu vào `VIETNAMESE_WORDS` kết quả bật tín hiệu hoặc đặt giá trị tùy đối tượng nhận qua `set('an ban bao bo bua can cho chua co cua da dang dau de duoc gi giai hay hoi khac khong la lam li…`. |
| [22–35](../ai-service/rag_app/chat_language.py#L22) | `ENGLISH_WARNINGS = { "Câu trả lời còn có thể chưa đủ các ý được hỏi; hãy mở nguồn…` | Lưu vào `ENGLISH_WARNINGS` từ điển gồm 6 mục. Các mục dài có chú giải ngay dưới. |
| [23–24](../ai-service/rag_app/chat_language.py#L23) | `"Câu trả lời còn có thể chưa đủ các ý được hỏi; hãy mở nguồn để đối chiếu hoặc hỏi…` | ↳ Trường `'Câu trả lời còn có thể chưa đủ các ý được hỏi; hãy mở nguồn để đối c…` nhận chuỗi bắt đầu bằng `'The answer may cover only part of the question. Check the sources or…`. |
| [25–26](../ai-service/rag_app/chat_language.py#L25) | `"Chỉ trả lời phần có bằng chứng; tài liệu trích dẫn chưa đủ để giải đáp toàn bộ câ…` | ↳ Trường `'Chỉ trả lời phần có bằng chứng; tài liệu trích dẫn chưa đủ để giải đ…` nhận `'Only the parts supported by the cited evidence are included.'`. |
| [27–28](../ai-service/rag_app/chat_language.py#L27) | `"Nội dung giáo dục/tóm lược có nguồn; chưa thẩm định lâm sàng.":` | ↳ Trường `'Nội dung giáo dục/tóm lược có nguồn; chưa thẩm định lâm sàng.'` nhận `'This is sourced educational content and has not been clinically vali…`. |
| [29–30](../ai-service/rag_app/chat_language.py#L29) | `"Chỉ phần chọn lọc được index, không phải toàn bộ tài liệu gốc.":` | ↳ Trường `'Chỉ phần chọn lọc được index, không phải toàn bộ tài liệu gốc.'` nhận `'Only selected excerpts of the original document were indexed.'`. |
| [31–32](../ai-service/rag_app/chat_language.py#L31) | `"Bản tải gốc là mirror công khai; giữ thông tin xuất bản riêng.":` | ↳ Trường `'Bản tải gốc là mirror công khai; giữ thông tin xuất bản riêng.'` nhận `'The source file is a public mirror. Publication details are listed s…`. |
| [33–34](../ai-service/rag_app/chat_language.py#L33) | `"Tài liệu giáo dục tiếng Anh; số liệu ví dụ không phải nhãn sản phẩm Việt hoặc khẩ…` | ↳ Trường `'Tài liệu giáo dục tiếng Anh; số liệu ví dụ không phải nhãn sản phẩm…` nhận chuỗi bắt đầu bằng `'This is an English-language educational source. Example values do no…`. |

<a id="chat_language-l38"></a>

### `message_language` ở dòng 38

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [38](../ai-service/rag_app/chat_language.py#L38) | `def message_language(text):` | So điểm từ thông dụng của hai ngôn ngữ và kiểm dấu tiếng Việt. Câu quá ngắn có thể trả `None` để bước sau dùng lịch sử. Khai báo hàm `message_language()`. Đầu vào gồm `text`. |
| [39](../ai-service/rag_app/chat_language.py#L39) | `"""Recognize English and Vietnamese, leaving short ambiguous text undecided."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [40](../ai-service/rag_app/chat_language.py#L40) | `words = re.findall(r"[a-z]+", fold(text))` | Lưu vào `words` danh sách các phần khớp mẫu qua `re.findall('[a-z]+', fold(text))`. |
| [41](../ai-service/rag_app/chat_language.py#L41) | `english = sum(word in ENGLISH_WORDS for word in words)` | Lưu vào `english` kết quả cộng các giá trị qua `sum((word in ENGLISH_WORDS for word in words))`. |
| [42](../ai-service/rag_app/chat_language.py#L42) | `vietnamese = sum(word in VIETNAMESE_WORDS for word in words)` | Lưu vào `vietnamese` kết quả cộng các giá trị qua `sum((word in VIETNAMESE_WORDS for word in words))`. |
| [43](../ai-service/rag_app/chat_language.py#L43) | `if re.search(r"[ăâđêôơưàảãáạèẻẽéẹìỉĩíịòỏõóọùủũúụỳỷỹýỵ]", text, re.I):` | Chạy nhánh thụt vào bên dưới khi `text` có đoạn khớp mẫu `'[ăâđêôơưàảãáạèẻẽéẹìỉĩíịòỏõóọùủũúụỳỷỹýỵ]'`. |
| [44](../ai-service/rag_app/chat_language.py#L44) | `return "en" if english >= vietnamese + 2 else "vi"` | Kết thúc hàm và trả `'en'` khi `english` lớn hơn hoặc bằng `vietnamese + 2`, ngược lại lấy `'vi'`. |
| [45](../ai-service/rag_app/chat_language.py#L45) | `if english >= 2 and english > vietnamese:` | Chạy nhánh thụt vào bên dưới khi `english` lớn hơn hoặc bằng `2` và `english` lớn hơn `vietnamese`. |
| [46](../ai-service/rag_app/chat_language.py#L46) | `return "en"` | Kết thúc hàm và trả `'en'`. |
| [47](../ai-service/rag_app/chat_language.py#L47) | `if vietnamese >= 2 and vietnamese > english:` | Chạy nhánh thụt vào bên dưới khi `vietnamese` lớn hơn hoặc bằng `2` và `vietnamese` lớn hơn `english`. |
| [48](../ai-service/rag_app/chat_language.py#L48) | `return "vi"` | Kết thúc hàm và trả `'vi'`. |
| [49](../ai-service/rag_app/chat_language.py#L49) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |

<a id="chat_language-l52"></a>

### `reply_language` ở dòng 52

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [52](../ai-service/rag_app/chat_language.py#L52) | `def reply_language(question, history=()):` | Kiểm lần lượt câu hiện tại rồi các câu trước từ mới tới cũ. Trên từng câu, chỉ dẫn ngôn ngữ rõ ràng được thử trước nhận diện tự động. Khai báo hàm `reply_language()`. Đầu vào gồm `question`, `history` là các lượt chat trước. |
| [53](../ai-service/rag_app/chat_language.py#L53) | `for text in (question, *(turn["question"] for turn in reversed(history))):` | Lần lượt lấy `text` từ `(question, *(turn['question'] for turn in reversed(history)))` và chạy cùng khối lệnh cho mỗi lượt. |
| [54](../ai-service/rag_app/chat_language.py#L54) | `if explicit := list(EXPLICIT.finditer(fold(text))):` | Chạy nhánh thụt vào bên dưới khi gán `explicit` bằng `list(EXPLICIT.finditer(fold(text)))` ngay trong điều kiện rồi kiểm giá trị đó. |
| [55](../ai-service/rag_app/chat_language.py#L55) | `return "en" if explicit[-1][1] in {"english", "anh"} else "vi"` | Kết thúc hàm và trả `'en'` khi `explicit[-1][1]` nằm trong `{'english', 'anh'}`, ngược lại lấy `'vi'`. |
| [56](../ai-service/rag_app/chat_language.py#L56) | `if language := message_language(text):` | Chạy nhánh thụt vào bên dưới khi gán `language` bằng `message_language(text)` ngay trong điều kiện rồi kiểm giá trị đó. |
| [57](../ai-service/rag_app/chat_language.py#L57) | `return language` | Kết thúc hàm và trả `language`. |
| [58](../ai-service/rag_app/chat_language.py#L58) | `return "vi"` | Kết thúc hàm và trả `'vi'`. |

<a id="chat_language-l61"></a>

### `language_instruction` ở dòng 61

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [61](../ai-service/rag_app/chat_language.py#L61) | `def language_instruction(question, history=()):` | Tạo câu chỉ dẫn để provider áp cùng ngôn ngữ cho câu trả lời, phần chưa chắc và câu hỏi làm rõ. Khai báo hàm `language_instruction()`. Đầu vào gồm `question`, `history` là các lượt chat trước. |
| [62](../ai-service/rag_app/chat_language.py#L62) | `language = reply_language(question, history)` | Lưu vào `language` kết quả chọn ngôn ngữ phản hồi theo câu và lịch sử qua `reply_language(question, history)`. |
| [63–68](../ai-service/rag_app/chat_language.py#L63) | `return ( "\nWrite all user-facing prose in English, including uncertainty and foll…` | Kết thúc hàm và trả `'\nWrite all user-facing prose in English, including uncertainty and…` khi `language` bằng `'en'`, ngược lại lấy `'\nViết câu trả lời, lưu ý và câu hỏi làm rõ bằng tiếng Việt.'`. |

[Về tài liệu chính](../HUONG_DAN_BAO_VE_CHATBOT.md)
