# Tìm tài liệu và chuẩn bị chỉ mục

[Về tài liệu chính](../HUONG_DAN_BAO_VE_CHATBOT.md)

[`retrieval.py`](#module-retrieval) · [`chroma_index.py`](#module-chroma_index) · [`ingestion.py`](#module-ingestion) · [`documents.py`](#module-documents) · [`cli.py`](#module-cli)

Cột **Dòng gốc** bám theo file Python. Một hàng có khoảng dòng là một câu lệnh trải trên nhiều dòng. Hàng có dấu ↳ giải thích chi tiết bên trong câu lệnh đó. Cột giữa là đoạn đầu để tìm nhanh. Dòng trống được bỏ qua.

<a id="module-retrieval"></a>

## `retrieval.py`

Hình dung có hai bảng xếp hạng cho cùng câu hỏi. BM25 ưu tiên từ phù hợp. Vector ưu tiên ý nghĩa gần. `search()` lọc đoạn được phép rồi cộng điểm theo thứ hạng, giữ thêm ngữ cảnh liên quan nếu đã khai báo trong tài liệu.

[Mở file gốc](../ai-service/rag_app/retrieval.py) · 259 dòng trong bản được đọc.

[`fold`](#retrieval-l21) · [`tokens`](#retrieval-l26) · [`is_noodle_meal_advice`](#retrieval-l37) · [`expand_query`](#retrieval-l46) · [`Retriever`](#retrieval-l86) · [`Retriever.__init__`](#retrieval-l87) · [`Retriever.search`](#retrieval-l101)

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [1](../ai-service/rag_app/retrieval.py#L1) | `import re` | Nạp `re` để dùng trong file này. |
| [2](../ai-service/rag_app/retrieval.py#L2) | `import unicodedata` | Nạp `unicodedata` để dùng trong file này. |
| [3](../ai-service/rag_app/retrieval.py#L3) | `from pathlib import Path` | Lấy `Path` từ `pathlib` để các đoạn bên dưới gọi trực tiếp. |
| [5](../ai-service/rag_app/retrieval.py#L5) | `import numpy as np` | Nạp `numpy` với tên ngắn `np` để dùng trong file này. |
| [6](../ai-service/rag_app/retrieval.py#L6) | `from rank_bm25 import BM25Okapi` | Lấy `BM25Okapi` từ `rank_bm25` để các đoạn bên dưới gọi trực tiếp. |
| [8](../ai-service/rag_app/retrieval.py#L8) | `from rag_app.chroma_index import ChromaIndexError, ChromaVectorIndex` | Lấy `ChromaIndexError`, `ChromaVectorIndex` từ [`chroma_index.py`](../ai-service/rag_app/chroma_index.py) để các đoạn bên dưới gọi trực tiếp. |
| [9](../ai-service/rag_app/retrieval.py#L9) | `from rag_app.domain import Hit` | Lấy `Hit` từ [`domain.py`](../ai-service/rag_app/domain.py) để các đoạn bên dưới gọi trực tiếp. |
| [10](../ai-service/rag_app/retrieval.py#L10) | `from rag_app.store import Store` | Lấy `Store` từ [`store.py`](../ai-service/rag_app/store.py) để các đoạn bên dưới gọi trực tiếp. |
| [12–14](../ai-service/rag_app/retrieval.py#L12) | `STOPWORDS = set( "toi ban minh la va cua co cho thi voi duoc nen nhu nao gi nhung…` | Lưu vào `STOPWORDS` kết quả bật tín hiệu hoặc đặt giá trị tùy đối tượng nhận qua `set('toi ban minh la va cua co cho thi voi duoc nen nhu nao gi nhung cac mot ve trong khi hay khong…`. |
| [16](../ai-service/rag_app/retrieval.py#L16) | `# Explicitly curated qualifications supplement, rather than displace, top-k hits.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [17](../ai-service/rag_app/retrieval.py#L17) | `MAX_RELATED_CHUNKS = 2` | Lưu vào `MAX_RELATED_CHUNKS` `2`. |
| [18](../ai-service/rag_app/retrieval.py#L18) | `MAX_RELATED_TOKENS = 840` | Lưu vào `MAX_RELATED_TOKENS` `840`. |

<a id="retrieval-l21"></a>

### `fold` ở dòng 21

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [21](../ai-service/rag_app/retrieval.py#L21) | `def fold(text: str) -> str:` | Chuẩn hóa dấu và chữ thường phục vụ khớp từ. Đoạn gốc giữ nguyên để trích dẫn và hiển thị. Khai báo hàm `fold()`. Đầu vào gồm `text`. |
| [22](../ai-service/rag_app/retrieval.py#L22) | `text = text.lower().replace("đ", "d")` | Lưu vào `text` kết quả tạo bản thay giá trị hoặc thành phần chỉ định, giữ bản gốc qua `text.lower().replace('đ', 'd')`. |
| [23](../ai-service/rag_app/retrieval.py#L23) | `return "".join(c for c in unicodedata.normalize("NFD", text) if not unicodedata.co…` | Kết thúc hàm và trả kết quả nối các chuỗi bằng dấu phân cách đã chọn qua `''.join((c for c in unicodedata.normalize('NFD', text) if not unicodedata.combining(c)))`. |

<a id="retrieval-l26"></a>

### `tokens` ở dòng 26

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [26](../ai-service/rag_app/retrieval.py#L26) | `def tokens(text: str) -> list[str]:` | Tạo từ đơn và cặp từ liền nhau. Từ thông dụng được giảm ảnh hưởng; cụm có từ quan trọng vẫn có thể dùng để tìm. Khai báo hàm `tokens()`. Đầu vào gồm `text`. |
| [27](../ai-service/rag_app/retrieval.py#L27) | `words = re.findall(r"[a-z0-9]+", fold(text))` | Lưu vào `words` danh sách các phần khớp mẫu qua `re.findall('[a-z0-9]+', fold(text))`. |
| [28](../ai-service/rag_app/retrieval.py#L28) | `unigrams = [w for w in words if w not in STOPWORDS]` | Lưu vào `unigrams` danh sách tạo từ giá trị `w` khi duyệt `w` trong `words` và chỉ lấy phần thỏa `w` không nằm trong `STOPWORDS`. |
| [29–33](../ai-service/rag_app/retrieval.py#L29) | `bigrams = [ a + "_" + b` | Lưu vào `bigrams` danh sách tạo từ giá trị `a + '_' + b` khi duyệt `(a, b)` trong `zip(words, words[1:], strict=False)` và chỉ lấy phần thỏa `a` không nằm trong `STOPWORDS` hoặc `b` không nằm trong `STOPWORDS`. |
| [34](../ai-service/rag_app/retrieval.py#L34) | `return unigrams + bigrams` | Kết thúc hàm và trả `unigrams` cộng hoặc nối với `bigrams`. |

<a id="retrieval-l37"></a>

### `is_noodle_meal_advice` ở dòng 37

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [37](../ai-service/rag_app/retrieval.py#L37) | `def is_noodle_meal_advice(query: str) -> bool:` | Khai báo hàm `is_noodle_meal_advice()`. Đầu vào gồm `query` là câu đang dùng để xử lý. |
| [38](../ai-service/rag_app/retrieval.py#L38) | `q = fold(query)` | Lưu vào `q` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(query)`. |
| [39–43](../ai-service/rag_app/retrieval.py#L39) | `return bool( re.search(r'\b(?:an\|bua sang\|sang)\b.*\b(?:pho\|bun\|(?<!banh )mi\|mien\|…` | Kết thúc hàm và trả kết quả đổi giá trị thành đúng hoặc sai qua `bool(re.search('\\b(?:an\|bua sang\|sang)\\b.*\\b(?:pho\|bun\|(?<!banh )mi\|mien\|hu tieu)\\b', q) and (n…`. |

<a id="retrieval-l46"></a>

### `expand_query` ở dòng 46

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [46](../ai-service/rag_app/retrieval.py#L46) | `def expand_query(query: str) -> str:` | Mở rộng bằng từ đồng nghĩa và cách viết gần nhau để câu dùng “carb” vẫn tìm được đoạn ghi “glucid”. Khai báo hàm `expand_query()`. Đầu vào gồm `query` là câu đang dùng để xử lý. |
| [47–67](../ai-service/rag_app/retrieval.py#L47) | `terms = { "carb": "glucid carbohydrate chất bột đường",` | Lưu vào `terms` từ điển gồm 19 mục. Các mục dài có chú giải ngay dưới. |
| [48](../ai-service/rag_app/retrieval.py#L48) | `"carb": "glucid carbohydrate chất bột đường",` | ↳ Trường `'carb'` nhận `'glucid carbohydrate chất bột đường'`. |
| [49](../ai-service/rag_app/retrieval.py#L49) | `"calo": "năng lượng kcal",` | ↳ Trường `'calo'` nhận `'năng lượng kcal'`. |
| [50](../ai-service/rag_app/retrieval.py#L50) | `"đạm": "protein protid",` | ↳ Trường `'đạm'` nhận `'protein protid'`. |
| [51](../ai-service/rag_app/retrieval.py#L51) | `"tiểu đường": "đái tháo đường",` | ↳ Trường `'tiểu đường'` nhận `'đái tháo đường'`. |
| [52](../ai-service/rag_app/retrieval.py#L52) | `"ăn vặt": "bữa phụ",` | ↳ Trường `'ăn vặt'` nhận `'bữa phụ'`. |
| [53](../ai-service/rag_app/retrieval.py#L53) | `"mỡ": "lipid chất béo",` | ↳ Trường `'mỡ'` nhận `'lipid chất béo'`. |
| [54](../ai-service/rag_app/retrieval.py#L54) | `"chất xơ": "rau ngũ cốc",` | ↳ Trường `'chất xơ'` nhận `'rau ngũ cốc'`. |
| [55](../ai-service/rag_app/retrieval.py#L55) | `"không thêm đường": "no added sugar",` | ↳ Trường `'không thêm đường'` nhận `'no added sugar'`. |
| [56](../ai-service/rag_app/retrieval.py#L56) | `"không đường": "sugar free sugar substitutes moderation",` | ↳ Trường `'không đường'` nhận `'sugar free sugar substitutes moderation'`. |
| [57](../ai-service/rag_app/retrieval.py#L57) | `"zero sugar": "sugar free sugar substitutes moderation",` | ↳ Trường `'zero sugar'` nhận `'sugar free sugar substitutes moderation'`. |
| [58](../ai-service/rag_app/retrieval.py#L58) | `"đường ăn kiêng": "sugar substitutes sugar alcohols",` | ↳ Trường `'đường ăn kiêng'` nhận `'sugar substitutes sugar alcohols'`. |
| [59](../ai-service/rag_app/retrieval.py#L59) | `"chất tạo ngọt": "sugar substitutes sugar alcohols",` | ↳ Trường `'chất tạo ngọt'` nhận `'sugar substitutes sugar alcohols'`. |
| [60](../ai-service/rag_app/retrieval.py#L60) | `"polyol": "sugar alcohols",` | ↳ Trường `'polyol'` nhận `'sugar alcohols'`. |
| [61](../ai-service/rag_app/retrieval.py#L61) | `"đọc nhãn": "food labels serving size total carbs added sugars",` | ↳ Trường `'đọc nhãn'` nhận `'food labels serving size total carbs added sugars'`. |
| [62](../ai-service/rag_app/retrieval.py#L62) | `"khẩu phần": "serving size servings per container",` | ↳ Trường `'khẩu phần'` nhận `'serving size servings per container'`. |
| [63](../ai-service/rag_app/retrieval.py#L63) | `"ngũ cốc": "cereals whole grain fiber added sugar",` | ↳ Trường `'ngũ cốc'` nhận `'cereals whole grain fiber added sugar'`. |
| [64](../ai-service/rag_app/retrieval.py#L64) | `"nêm": "seasoning herbs spices sodium",` | ↳ Trường `'nêm'` nhận `'seasoning herbs spices sodium'`. |
| [65](../ai-service/rag_app/retrieval.py#L65) | `"sữa chua": "yogurt dairy carbohydrates",` | ↳ Trường `'sữa chua'` nhận `'yogurt dairy carbohydrates'`. |
| [66](../ai-service/rag_app/retrieval.py#L66) | `"sữa không đường": "unsweetened dairy carbohydrates nutrition facts label",` | ↳ Trường `'sữa không đường'` nhận `'unsweetened dairy carbohydrates nutrition facts label'`. |
| [68](../ai-service/rag_app/retrieval.py#L68) | `q = fold(query)` | Lưu vào `q` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(query)`. |
| [69](../ai-service/rag_app/retrieval.py#L69) | `if re.search(r'\b(?:ca nhan hoa\|nhu cau)\b', q) and "nang luong" in q:` | Chạy nhánh thụt vào bên dưới khi `q` có đoạn khớp mẫu `'\\b(?:ca nhan hoa\|nhu cau)\\b'` và `'nang luong'` nằm trong `q`. |
| [70](../ai-service/rag_app/retrieval.py#L70) | `terms.pop("khẩu phần")` | Lấy và loại phần tử hoặc khóa tương ứng bằng `terms.pop('khẩu phần')`. |
| [71](../ai-service/rag_app/retrieval.py#L71) | `terms["năng lượng"] = "cân nặng thói quen ăn uống tình trạng sức khỏe mức năng lượ…` | Lưu vào `terms['năng lượng']` `'cân nặng thói quen ăn uống tình trạng sức khỏe mức năng lượng cá nhâ…`. |
| [72](../ai-service/rag_app/retrieval.py#L72) | `if "protein" in q and re.search(r'\b(?:ty le\|phan tram\|tong nang luong)\b', q):` | Chạy nhánh thụt vào bên dưới khi `'protein'` nằm trong `q` và `q` có đoạn khớp mẫu `'\\b(?:ty le\|phan tram\|tong nang luong)\\b'`. |
| [73](../ai-service/rag_app/retrieval.py#L73) | `terms["protein"] = "chất đạm protein nhu cầu tổng năng lượng"` | Lưu vào `terms['protein']` `'chất đạm protein nhu cầu tổng năng lượng'`. |
| [74](../ai-service/rag_app/retrieval.py#L74) | `if re.search(r'\b(?:natri\|sodium)\b', q) and "muoi" in q:` | Chạy nhánh thụt vào bên dưới khi `q` có đoạn khớp mẫu `'\\b(?:natri\|sodium)\\b'` và `'muoi'` nằm trong `q`. |
| [75](../ai-service/rag_app/retrieval.py#L75) | `terms["muối"] = "mg Na natri muối ăn nhạt chứa nhiều muối"` | Lưu vào `terms['muối']` `'mg Na natri muối ăn nhạt chứa nhiều muối'`. |
| [76](../ai-service/rag_app/retrieval.py#L76) | `expanded = query + " " + " ".join(v for k, v in terms.items() if re.search(r'\b' +…` | Lưu vào `expanded` `query + ' '` cộng hoặc nối với `' '.join((v for k, v in terms.items() if re.search('\\b' + fold(k) +…`. |
| [77–79](../ai-service/rag_app/retrieval.py#L77) | `if re.search(r'\b(?:an\|bua sang\|sang)\b.*\b(?:pho\|bun\|mi\|mien\|hu tieu)\b', fold(qu…` | Chạy nhánh thụt vào bên dưới khi `fold(query)` có đoạn khớp mẫu `'\\b(?:an\|bua sang\|sang)\\b.*\\b(?:pho\|bun\|mi\|mien\|hu tieu)\\b'`. |
| [80](../ai-service/rag_app/retrieval.py#L80) | `expanded += " meal planning portion size eating out carbohydrate"` | Cập nhật ngay `expanded` bằng cách cộng hoặc nối với `' meal planning portion size eating out carbohydrate'`. |
| [81](../ai-service/rag_app/retrieval.py#L81) | `if is_noodle_meal_advice(query):` | Chạy nhánh thụt vào bên dưới khi `is_noodle_meal_advice(query)` cho kết quả đúng hoặc tìm được dữ liệu. |
| [82](../ai-service/rag_app/retrieval.py#L82) | `expanded += " noodle dishes less noodles more vegetables clear soup lean meat"` | Cập nhật ngay `expanded` bằng cách cộng hoặc nối với `' noodle dishes less noodles more vegetables clear soup lean meat'`. |
| [83](../ai-service/rag_app/retrieval.py#L83) | `return expanded` | Kết thúc hàm và trả `expanded`. |

<a id="retrieval-l86"></a>

### `Retriever` ở dòng 86

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [86](../ai-service/rag_app/retrieval.py#L86) | `class Retriever:` | Khai báo lớp `Retriever` để nhóm trường dữ liệu hoặc các hàm liên quan. |

<a id="retrieval-l87"></a>

### `Retriever.__init__` ở dòng 87

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [87](../ai-service/rag_app/retrieval.py#L87) | `def __init__(self, store: Store, *, chroma_path: Path \| None = None):` | Nạp đoạn và metadata. Dựng BM25 theo phần tiêu đề và văn bản. Với Chroma hybrid, tạo thêm bộ tìm vector theo bản index tương ứng. Khai báo hàm `__init__()`. Đầu vào gồm `store` là đầu mối làm việc với kho dữ liệu, `chroma_path`. |
| [88–90](../ai-service/rag_app/retrieval.py#L88) | `self.chunks, self.vectors, self.metadata = ( store.load_index() if chroma_path is…` | Lưu vào `(self.chunks, self.vectors, self.metadata)` `store.load_index()` khi `chroma_path` chính là `None`, ngược lại lấy `store.load_index(include_vectors=False)`. |
| [91](../ai-service/rag_app/retrieval.py#L91) | `self.chroma = None` | Lưu vào `self.chroma` `None`, tức chưa có giá trị. |
| [92](../ai-service/rag_app/retrieval.py#L92) | `if chroma_path is not None and self.chunks and self.metadata.get('mode') == 'hybri…` | Chạy nhánh thụt vào bên dưới khi `chroma_path` khác giá trị `None` và `self.chunks` có giá trị được Python coi là đúng và `self.metadata.get('mode')` bằng `'hybrid'`. |
| [93](../ai-service/rag_app/retrieval.py#L93) | `self.chroma = ChromaVectorIndex(chroma_path, self.metadata, len(self.chunks), clie…` | Lưu vào `self.chroma` đối tượng `ChromaVectorIndex(chroma_path, self.metadata, len(self.chunks), client=store.client)`. |
| [94](../ai-service/rag_app/retrieval.py#L94) | `self.chunk_positions = {chunk.id: position for position, chunk in enumerate(self.c…` | Lưu vào `self.chunk_positions` từ điển tạo từ khóa `chunk.id` và giá trị `position` khi duyệt `(position, chunk)` trong `enumerate(self.chunks)`. |
| [95–99](../ai-service/rag_app/retrieval.py#L95) | `self.bm25 = ( BM25Okapi([tokens(c.section + "\n" + c.text) for c in self.chunks])` | Lưu vào `self.bm25` `BM25Okapi([tokens(c.section + '\n' + c.text) for c in self.chunks])` khi `self.chunks` có giá trị được Python coi là đúng, ngược lại lấy `None`. |

<a id="retrieval-l101"></a>

### `Retriever.search` ở dòng 101

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [101–108](../ai-service/rag_app/retrieval.py#L101) | `def search( self,` | Nhận câu, giới hạn số đoạn chính, vector và ngưỡng nếu có. Khi không có đoạn hoặc câu sau tách từ bị rỗng thì trả danh sách trống. Khai báo hàm `search()`. Đầu vào gồm `query` là câu đang dùng để xử lý, `top_k`, `query_vector`, `min_dense`, `mode`. |
| [109](../ai-service/rag_app/retrieval.py#L109) | `if not self.chunks or not tokens(query):` | Chạy nhánh thụt vào bên dưới khi `self.chunks` rỗng hoặc sai theo cách Python đánh giá hoặc `tokens(query)` rỗng hoặc sai theo cách Python đánh giá. |
| [110](../ai-service/rag_app/retrieval.py#L110) | `return []` | Kết thúc hàm và trả danh sách rỗng. |
| [111](../ai-service/rag_app/retrieval.py#L111) | `lexical_query = fold(expand_query(query))` | Lưu vào `lexical_query` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(expand_query(query))`. |
| [112–113](../ai-service/rag_app/retrieval.py#L112) | `# Source names constrain the source, but should not outrank the actual` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [114](../ai-service/rag_app/retrieval.py#L114) | `lexical_query = re.sub(r"\b(?:benh vien noi tiet(?: trung uong)?\|vien dinh duong\|b…` | Lưu vào `lexical_query` văn bản sau khi tìm và thay theo mẫu qua `re.sub('\\b(?:benh vien noi tiet(?: trung uong)?\|vien dinh duong\|bo y te\|niddk\|qd 5481\|5481)\\b', '…`. |
| [115](../ai-service/rag_app/retrieval.py#L115) | `lexical = np.asarray(self.bm25.get_scores(tokens(lexical_query)), dtype=float)` | Tính một điểm BM25 cho mỗi đoạn. Bước dưới phân tích tên nguồn người dùng nêu để hạn chế tập đoạn được xét. |
| [116](../ai-service/rag_app/retrieval.py#L116) | `named = []` | Lưu vào `named` danh sách rỗng. |
| [117](../ai-service/rag_app/retrieval.py#L117) | `query_folded = fold(query)` | Lưu vào `query_folded` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(query)`. |
| [118–124](../ai-service/rag_app/retrieval.py#L118) | `for source, aliases in { "byt5481-nutrition": ("bo y te", "5481"),` | Lần lượt lấy `(source, aliases)` từ `{'byt5481-nutrition': ('bo y te', '5481'), 'nin-healthy-meals': ('vien dinh duong',), 'endocri…` và chạy cùng khối lệnh cho mỗi lượt. |
| [125](../ai-service/rag_app/retrieval.py#L125) | `if any(alias in query_folded for alias in aliases):` | Chạy nhánh thụt vào bên dưới khi `any((alias in query_folded for alias in aliases))` cho kết quả đúng hoặc tìm được dữ liệu. |
| [126](../ai-service/rag_app/retrieval.py#L126) | `named.append(source)` | Thêm một phần tử vào cuối danh sách bằng `named.append(source)`. |
| [127–128](../ai-service/rag_app/retrieval.py#L127) | `allowed = {i for i, c in enumerate(self.chunks) if not named or c.source_id in nam…` | `allowed` chứa chỉ số các đoạn được xét, dựa theo nguồn có nêu trong câu. Các điều kiện sau tiếp tục thu hẹp tập theo chủ đề và yêu cầu. |
| [129–130](../ai-service/rag_app/retrieval.py#L129) | `# Requested intake quantities need portion evidence; a plate-area diagram` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [131](../ai-service/rag_app/retrieval.py#L131) | `from rag_app.safety import is_intake_quantity_request` | Lấy `is_intake_quantity_request` từ [`safety.py`](../ai-service/rag_app/safety.py) để các đoạn bên dưới gọi trực tiếp. |
| [132](../ai-service/rag_app/retrieval.py#L132) | `current_question = query.rsplit('\nCâu hỏi tiếp: ', 1)[-1]` | Lưu vào `current_question` phần tử có khóa hoặc chỉ số `-1` trong `query.rsplit('\nCâu hỏi tiếp: ', 1)`. |
| [133](../ai-service/rag_app/retrieval.py#L133) | `if is_intake_quantity_request(current_question) and not re.search(r'\bdia\b\|\bplat…` | Chạy nhánh thụt vào bên dưới khi `is_intake_quantity_request(current_question)` cho kết quả đúng hoặc tìm được dữ liệu và `re.search('\\bdia\\b\|\\bplate\\b', query_folded)` rỗng hoặc sai theo cách Python đánh giá. |
| [134–135](../ai-service/rag_app/retrieval.py#L134) | `allowed = {i for i in allowed if not re.search( r'phuong phap dia\|the plate method…` | Khi câu xin lượng cụ thể, có thể loại đoạn hình chia đĩa chung vì hình đó chưa đủ dữ kiện để xác định số lượng của món người dùng nhắc. |
| [136](../ai-service/rag_app/retrieval.py#L136) | `if named == ['nin-healthy-meals']:` | Chạy nhánh thụt vào bên dưới khi `named` bằng `['nin-healthy-meals']`. |
| [137](../ai-service/rag_app/retrieval.py#L137) | `allowed={i for i,c in enumerate(self.chunks) if c.source_id.startswith('nin-')}` | Lưu vào `allowed` tập hợp tạo từ giá trị `i` khi duyệt `(i, c)` trong `enumerate(self.chunks)` và chỉ lấy phần thỏa `c.source_id.startswith('nin-')` cho kết quả đúng hoặc tìm được dữ liệu. |
| [138](../ai-service/rag_app/retrieval.py#L138) | `# Snack-specific evidence cannot decide a breakfast/general-food query.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [139](../ai-service/rag_app/retrieval.py#L139) | `snack_question = re.search(r"\b(?:bua phu\|an vat\|giua (?:cac )?bua\|ha duong huyet\|…` | Lưu vào `snack_question` kết quả tìm mẫu `'\\b(?:bua phu\|an vat\|giua (?:cac )?bua\|ha duong huyet\|truoc khi (?:di )?ngu)\\b'` ở bất kỳ vị trí nào trong `fold(expand_query(query))`. |
| [140](../ai-service/rag_app/retrieval.py#L140) | `if not snack_question:` | Chạy nhánh thụt vào bên dưới khi `snack_question` rỗng hoặc sai theo cách Python đánh giá. |
| [141](../ai-service/rag_app/retrieval.py#L141) | `allowed = {i for i in allowed if 'b) su dung bua phu' not in fold(self.chunks[i].s…` | Lưu vào `allowed` tập hợp tạo từ giá trị `i` khi duyệt `i` trong `allowed` và chỉ lấy phần thỏa `'b) su dung bua phu'` không nằm trong `fold(self.chunks[i].section)`. |
| [142–143](../ai-service/rag_app/retrieval.py#L142) | `# A sugar claim on a food label asks how to account for that food,` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [144–148](../ai-service/rag_app/retrieval.py#L144) | `label_carb_question = ( re.search(r'\b(?:tinh\|dem)\b.*\b(?:carb\|carbohydrate)\b',…` | Lưu vào `label_carb_question` kết quả của `re.search('\\b(?:tinh\|dem)\\b.*\\b(?:carb\|carbohydrate)\\b', query_folded)`, `re.search('\\b(?:khong duong\|khong them duong\|zero sugar\|nhan)\\b', query_…`, `'insulin' not in query_folded` theo thứ tự, dừng khi gặp vế rỗng hoặc sai. |
| [149](../ai-service/rag_app/retrieval.py#L149) | `if label_carb_question:` | Chạy nhánh thụt vào bên dưới khi `label_carb_question` có giá trị được Python coi là đúng. |
| [150–153](../ai-service/rag_app/retrieval.py#L150) | `allowed = {i for i in allowed if not ( re.search(r'\bdem (?:luong )?(?:carbohydrat…` | Lưu vào `allowed` tập hợp tạo từ giá trị `i` khi duyệt `i` trong `allowed` và chỉ lấy phần thỏa `re.search('\\bdem (?:luong )?(?:carbohydrate\|carb)\\b', fold(self.chu…` rỗng hoặc sai theo cách Python đánh giá. |
| [154](../ai-service/rag_app/retrieval.py#L154) | `table_request = re.search(r"\b(?:bang\|thuc don\|tham khao\|mau\|thu [2-7]\|chu nhat)\b…` | Lưu vào `table_request` kết quả tìm mẫu `'\\b(?:bang\|thuc don\|tham khao\|mau\|thu [2-7]\|chu nhat)\\b'` ở bất kỳ vị trí nào trong `query_folded`. |
| [155](../ai-service/rag_app/retrieval.py#L155) | `meal_slot = re.search(r"\b(?:bua\|buoi) (?:sang\|trua\|toi)\b", query_folded)` | Lưu vào `meal_slot` kết quả tìm mẫu `'\\b(?:bua\|buoi) (?:sang\|trua\|toi)\\b'` ở bất kỳ vị trí nào trong `query_folded`. |
| [156](../ai-service/rag_app/retrieval.py#L156) | `suitability = re.search(r"\b(?:an\|uong)\b.*\b(?:duoc (?:khong\|ko)\|nhu the nao\|the…` | Lưu vào `suitability` kết quả tìm mẫu `'\\b(?:an\|uong)\\b.*\\b(?:duoc (?:khong\|ko)\|nhu the nao\|the nao\|co on)\\b'` ở bất kỳ vị trí nào trong `query_folded`. |
| [157](../ai-service/rag_app/retrieval.py#L157) | `if meal_slot and not suitability:` | Chạy nhánh thụt vào bên dưới khi `meal_slot` có giá trị được Python coi là đúng và `suitability` rỗng hoặc sai theo cách Python đánh giá. |
| [158](../ai-service/rag_app/retrieval.py#L158) | `table_request = True` | Lưu vào `table_request` `True`. |
| [159–160](../ai-service/rag_app/retrieval.py#L159) | `# Naming breakfast while asking suitability is not a request for a` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [161–163](../ai-service/rag_app/retrieval.py#L161) | `if not table_request:` | Chạy nhánh thụt vào bên dưới khi `table_request` rỗng hoặc sai theo cách Python đánh giá. |
| [164](../ai-service/rag_app/retrieval.py#L164) | `allowed = {i for i in allowed if not any(loc.startswith('t') for loc in self.chunk…` | Lưu vào `allowed` tập hợp tạo từ giá trị `i` khi duyệt `i` trong `allowed` và chỉ lấy phần thỏa `any((loc.startswith('t') for loc in self.chunks[i].locators))` rỗng hoặc sai theo cách Python đánh giá. |
| [165–166](../ai-service/rag_app/retrieval.py#L165) | `# Explicit narrow subjects should retain their own evidence, rather than` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [167](../ai-service/rag_app/retrieval.py#L167) | `subjects = [term for term in ("bua phu", "can bang nang luong", "can nang ly tuong…` | Lưu vào `subjects` danh sách tạo từ giá trị `term` khi duyệt `term` trong `('bua phu', 'can bang nang luong', 'can nang ly tuong')` và chỉ lấy phần thỏa `term` nằm trong `query_folded`. |
| [168](../ai-service/rag_app/retrieval.py#L168) | `if subjects:` | Chạy nhánh thụt vào bên dưới khi `subjects` có giá trị được Python coi là đúng. |
| [169](../ai-service/rag_app/retrieval.py#L169) | `matching = {i for i in allowed if any(term in fold(self.chunks[i].text) for term i…` | Lưu vào `matching` tập hợp tạo từ giá trị `i` khi duyệt `i` trong `allowed` và chỉ lấy phần thỏa `any((term in fold(self.chunks[i].text) for term in subjects))` cho kết quả đúng hoặc tìm được dữ liệu. |
| [170](../ai-service/rag_app/retrieval.py#L170) | `if matching:` | Chạy nhánh thụt vào bên dưới khi `matching` có giá trị được Python coi là đúng. |
| [171](../ai-service/rag_app/retrieval.py#L171) | `allowed = matching` | Gán `allowed` bằng `matching`. |
| [172–173](../ai-service/rag_app/retrieval.py#L172) | `# A request naming a subsection needs evidence from that subsection.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [174](../ai-service/rag_app/retrieval.py#L174) | `heading = re.search(r"\bmuc (chat beo\|nang luong\|chat dam\|glucid\|protein\|protid\|li…` | Lưu vào `heading` kết quả tìm mẫu `'\\bmuc (chat beo\|nang luong\|chat dam\|glucid\|protein\|protid\|lipid\|chat xo)\\b'` ở bất kỳ vị trí nào trong `query_folded`. |
| [175](../ai-service/rag_app/retrieval.py#L175) | `# "Mức năng lượng" describes an amount; only "mục" names a heading.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [176](../ai-service/rag_app/retrieval.py#L176) | `level_request = re.search(r'\bmức\s+', unicodedata.normalize('NFC', query).lower())` | Lưu vào `level_request` kết quả tìm mẫu `'\\bmức\\s+'` ở bất kỳ vị trí nào trong `unicodedata.normalize('NFC', query).lower()`. |
| [177](../ai-service/rag_app/retrieval.py#L177) | `if heading and not level_request:` | Chạy nhánh thụt vào bên dưới khi `heading` có giá trị được Python coi là đúng và `level_request` rỗng hoặc sai theo cách Python đánh giá. |
| [178](../ai-service/rag_app/retrieval.py#L178) | `label = heading.group(1)` | Lưu vào `label` kết quả của lời gọi `heading.group(1)`. |
| [179](../ai-service/rag_app/retrieval.py#L179) | `aliases = {"lipid": "chat beo", "protein": "chat dam", "protid": "chat dam"}` | Lưu vào `aliases` từ điển có `'lipid'` lấy từ `'chat beo'`, `'protein'` lấy từ `'chat dam'`, `'protid'` lấy từ `'chat dam'`. |
| [180](../ai-service/rag_app/retrieval.py#L180) | `matching = {i for i in allowed if aliases.get(label, label) in fold(self.chunks[i]…` | Lưu vào `matching` tập hợp tạo từ giá trị `i` khi duyệt `i` trong `allowed` và chỉ lấy phần thỏa `aliases.get(label, label)` nằm trong `fold(self.chunks[i].section)`. |
| [181](../ai-service/rag_app/retrieval.py#L181) | `if matching:` | Chạy nhánh thụt vào bên dưới khi `matching` có giá trị được Python coi là đúng. |
| [182](../ai-service/rag_app/retrieval.py#L182) | `allowed = matching` | Gán `allowed` bằng `matching`. |
| [183](../ai-service/rag_app/retrieval.py#L183) | `dense = None` | Lưu vào `dense` `None`, tức chưa có giá trị. |
| [184](../ai-service/rag_app/retrieval.py#L184) | `if query_vector is not None and self.chroma is not None and mode != 'lexical':` | Chạy nhánh thụt vào bên dưới khi `query_vector` khác giá trị `None` và `self.chroma` khác giá trị `None` và `mode` khác `'lexical'`. |
| [185](../ai-service/rag_app/retrieval.py#L185) | `dense = np.full(len(self.chunks), np.nan)` | Lưu vào `dense` kết quả của lời gọi `np.full(len(self.chunks), np.nan)`. |
| [186](../ai-service/rag_app/retrieval.py#L186) | `ids = [self.chunks[i].id for i in sorted(allowed)]` | Lưu vào `ids` danh sách tạo từ giá trị `self.chunks[i].id` khi duyệt `i` trong `sorted(allowed)`. |
| [187](../ai-service/rag_app/retrieval.py#L187) | `for chunk_id, score in self.chroma.search(query_vector, ids, limit=30).items():` | Lần lượt lấy `(chunk_id, score)` từ `self.chroma.search(query_vector, ids, limit=30).items()` và chạy cùng khối lệnh cho mỗi lượt. |
| [188](../ai-service/rag_app/retrieval.py#L188) | `position = self.chunk_positions.get(chunk_id)` | Lưu vào `position` giá trị của khóa `chunk_id` trong `self.chunk_positions`, thiếu khóa thì nhận `None`. |
| [189](../ai-service/rag_app/retrieval.py#L189) | `if position not in allowed or not np.isfinite(score):` | Chạy nhánh thụt vào bên dưới khi `position` không nằm trong `allowed` hoặc `np.isfinite(score)` rỗng hoặc sai theo cách Python đánh giá. |
| [190](../ai-service/rag_app/retrieval.py#L190) | `raise ChromaIndexError("Kết quả ChromaDB không khớp các đoạn nguồn đang tìm.")` | Dừng đường chạy bình thường và phát lỗi `ChromaIndexError('Kết quả ChromaDB không khớp các đoạn nguồn đang tìm.')`. |
| [191](../ai-service/rag_app/retrieval.py#L191) | `dense[position] = score` | Gán `dense[position]` bằng `score`. |
| [192](../ai-service/rag_app/retrieval.py#L192) | `elif query_vector is not None and self.vectors is not None:` | Chạy nhánh thụt vào bên dưới khi `query_vector` khác giá trị `None` và `self.vectors` khác giá trị `None`. |
| [193](../ai-service/rag_app/retrieval.py#L193) | `q = np.asarray(query_vector, dtype=np.float32)` | Lưu vào `q` kết quả của lời gọi `np.asarray(query_vector, dtype=np.float32)`. |
| [194](../ai-service/rag_app/retrieval.py#L194) | `if q.ndim != 1 or len(q) != self.vectors.shape[1] or not np.isfinite(q).all():` | Chạy nhánh thụt vào bên dưới khi `q.ndim` khác `1` hoặc `len(q)` khác `self.vectors.shape[1]` hoặc `np.isfinite(q).all()` rỗng hoặc sai theo cách Python đánh giá. |
| [195](../ai-service/rag_app/retrieval.py#L195) | `raise ValueError("Embedding model/dimension mismatch; cần index lại")` | Dừng đường chạy bình thường và phát lỗi `ValueError('Embedding model/dimension mismatch; cần index lại')`. |
| [196](../ai-service/rag_app/retrieval.py#L196) | `norms = np.maximum(np.linalg.norm(self.vectors, axis=1) * np.linalg.norm(q), 1e-10)` | Lưu vào `norms` kết quả của lời gọi `np.maximum(np.linalg.norm(self.vectors, axis=1) * np.linalg.norm(q), 1e-10)`. |
| [197](../ai-service/rag_app/retrieval.py#L197) | `dense = (self.vectors @ q) / norms` | Lưu vào `dense` `self.vectors @ q` chia cho `norms`. |
| [198](../ai-service/rag_app/retrieval.py#L198) | `ranks = []` | Tạo các bảng thứ hạng. Chế độ `dense` có thể bỏ BM25, chế độ `lexical` bỏ vector, `hybrid` lấy các bảng có dữ liệu phù hợp. |
| [199](../ai-service/rag_app/retrieval.py#L199) | `if mode != "dense":` | Chạy nhánh thụt vào bên dưới khi `mode` khác `'dense'`. |
| [200](../ai-service/rag_app/retrieval.py#L200) | `ranks.append([int(i) for i in np.argsort(-lexical) if i in allowed and lexical[i]…` | Thêm một phần tử vào cuối danh sách bằng `ranks.append([int(i) for i in np.argsort(-lexical) if i in allowed and lexical[i] > 0])`. |
| [201](../ai-service/rag_app/retrieval.py#L201) | `if dense is not None and mode != "lexical":` | Chạy nhánh thụt vào bên dưới khi `dense` khác giá trị `None` và `mode` khác `'lexical'`. |
| [202](../ai-service/rag_app/retrieval.py#L202) | `ranks.append([int(i) for i in np.argsort(-dense) if i in allowed and dense[i] >= m…` | Thêm một phần tử vào cuối danh sách bằng `ranks.append([int(i) for i in np.argsort(-dense) if i in allowed and dense[i] >= min_dense])`. |
| [203](../ai-service/rag_app/retrieval.py#L203) | `scores: dict[int, float] = {}` | Khai báo `scores` kiểu `dict[int, float]`, đặt giá trị hoặc quy tắc mặc định từ từ điển rỗng `{}`. |
| [204](../ai-service/rag_app/retrieval.py#L204) | `for ranked in ranks:` | Lần lượt lấy `ranked` từ `ranks` và chạy cùng khối lệnh cho mỗi lượt. |
| [205](../ai-service/rag_app/retrieval.py#L205) | `for rank, i in enumerate(ranked[:30], start=1):` | Lần lượt lấy `(rank, i)` từ `enumerate(ranked[:30], start=1)` và chạy cùng khối lệnh cho mỗi lượt. |
| [206](../ai-service/rag_app/retrieval.py#L206) | `scores[i] = scores.get(i, 0) + 1 / (60 + rank)` | Điểm của mỗi đoạn tăng theo `1 / (60 + rank)` ở từng bảng. Hạng 1 đóng góp nhiều hơn hạng thấp. Một đoạn lọt cả hai bảng được cộng cả hai. |
| [207](../ai-service/rag_app/retrieval.py#L207) | `selected = sorted(scores, key=lambda i: (-scores[i], self.chunks[i].id))[:top_k]` | Sắp theo điểm giảm dần, dùng ID để chốt thứ tự khi bằng điểm và cắt lấy `top_k` đoạn chính. |
| [208](../ai-service/rag_app/retrieval.py#L208) | `if len(named) > 1:` | Chạy nhánh thụt vào bên dưới khi `len(named)` lớn hơn `1`. |
| [209](../ai-service/rag_app/retrieval.py#L209) | `representatives = []` | Lưu vào `representatives` danh sách rỗng. |
| [210](../ai-service/rag_app/retrieval.py#L210) | `for source in named:` | Lần lượt lấy `source` từ `named` và chạy cùng khối lệnh cho mỗi lượt. |
| [211](../ai-service/rag_app/retrieval.py#L211) | `candidates = [i for i in allowed if self.chunks[i].source_id == source and lexical…` | Lưu vào `candidates` danh sách tạo từ giá trị `i` khi duyệt `i` trong `allowed` và chỉ lấy phần thỏa `self.chunks[i].source_id` bằng `source` và `lexical[i]` lớn hơn `0`. |
| [212](../ai-service/rag_app/retrieval.py#L212) | `if candidates:` | Chạy nhánh thụt vào bên dưới khi `candidates` có giá trị được Python coi là đúng. |
| [213](../ai-service/rag_app/retrieval.py#L213) | `representative = max(candidates, key=lambda i: scores.get(i, 0) + lexical[i] * 0.0…` | Lưu vào `representative` kết quả của lời gọi `max(candidates, key=lambda i: scores.get(i, 0) + lexical[i] * 1e-06)`. |
| [214](../ai-service/rag_app/retrieval.py#L214) | `representatives.append(representative)` | Thêm một phần tử vào cuối danh sách bằng `representatives.append(representative)`. |
| [215](../ai-service/rag_app/retrieval.py#L215) | `selected = list(dict.fromkeys(representatives + selected))[:top_k]` | Lưu vào `selected` phần cắt `:top_k` của `list(dict.fromkeys(representatives + selected))`. |
| [216–217](../ai-service/rag_app/retrieval.py#L216) | `# RRF can crowd out the strongest keyword match when broad dense matches` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [218](../ai-service/rag_app/retrieval.py#L218) | `if mode == "hybrid" and dense is not None and ranks and ranks[0]:` | Trong tìm hybrid, giữ lại ứng viên từ khóa đứng đầu nếu kết hợp điểm làm nó rơi khỏi danh sách. |
| [219](../ai-service/rag_app/retrieval.py#L219) | `best_lexical = ranks[0][0]` | Lưu vào `best_lexical` phần tử có khóa hoặc chỉ số `0` trong `ranks[0]`. |
| [220](../ai-service/rag_app/retrieval.py#L220) | `if best_lexical not in selected:` | Chạy nhánh thụt vào bên dưới khi `best_lexical` không nằm trong `selected`. |
| [221](../ai-service/rag_app/retrieval.py#L221) | `selected = selected[: max(0, top_k - 1)] + [best_lexical]` | Lưu vào `selected` `selected[:max(0, top_k - 1)]` cộng hoặc nối với `[best_lexical]`. |
| [222–224](../ai-service/rag_app/retrieval.py#L222) | `# Preserve component-level ordering advice alongside generic portion` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [225](../ai-service/rag_app/retrieval.py#L225) | `if is_noodle_meal_advice(query):` | Chạy nhánh thụt vào bên dưới khi `is_noodle_meal_advice(query)` cho kết quả đúng hoặc tìm được dữ liệu. |
| [226](../ai-service/rag_app/retrieval.py#L226) | `practical = [i for i in allowed if self.chunks[i].source_id == 'singhealth-noodle-…` | Lưu vào `practical` danh sách tạo từ giá trị `i` khi duyệt `i` trong `allowed` và chỉ lấy phần thỏa `self.chunks[i].source_id` bằng `'singhealth-noodle-choices'`. |
| [227](../ai-service/rag_app/retrieval.py#L227) | `if practical:` | Chạy nhánh thụt vào bên dưới khi `practical` có giá trị được Python coi là đúng. |
| [228](../ai-service/rag_app/retrieval.py#L228) | `representative = max(practical, key=lambda i: lexical[i])` | Lưu vào `representative` kết quả của lời gọi `max(practical, key=lambda i: lexical[i])`. |
| [229](../ai-service/rag_app/retrieval.py#L229) | `if representative not in selected:` | Chạy nhánh thụt vào bên dưới khi `representative` không nằm trong `selected`. |
| [230](../ai-service/rag_app/retrieval.py#L230) | `selected = selected[:max(0, top_k - 1)] + [representative]` | Lưu vào `selected` `selected[:max(0, top_k - 1)]` cộng hoặc nối với `[representative]`. |
| [231–233](../ai-service/rag_app/retrieval.py#L231) | `# Keep a source's explicitly linked qualification with its definition.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [234](../ai-service/rag_app/retrieval.py#L234) | `companions = []` | Khởi tạo danh sách đoạn bổ sung. Các đoạn phải được gắn quan hệ, chưa bị trùng và nằm trong ngân sách số đoạn, số token. |
| [235](../ai-service/rag_app/retrieval.py#L235) | `seen_ids = {self.chunks[i].id for i in selected}` | Lưu vào `seen_ids` tập hợp tạo từ giá trị `self.chunks[i].id` khi duyệt `i` trong `selected`. |
| [236](../ai-service/rag_app/retrieval.py#L236) | `remaining_tokens = MAX_RELATED_TOKENS` | Gán `remaining_tokens` bằng `MAX_RELATED_TOKENS`. |
| [237](../ai-service/rag_app/retrieval.py#L237) | `for i in selected:` | Lần lượt lấy `i` từ `selected` và chạy cùng khối lệnh cho mỗi lượt. |
| [238](../ai-service/rag_app/retrieval.py#L238) | `chunk = self.chunks[i]` | Lưu vào `chunk` phần tử có khóa hoặc chỉ số `i` trong `self.chunks`. |
| [239](../ai-service/rag_app/retrieval.py#L239) | `for j in sorted(allowed):` | Lần lượt lấy `j` từ `sorted(allowed)` và chạy cùng khối lệnh cho mỗi lượt. |
| [240](../ai-service/rag_app/retrieval.py#L240) | `other = self.chunks[j]` | Lưu vào `other` phần tử có khóa hoặc chỉ số `j` trong `self.chunks`. |
| [241–242](../ai-service/rag_app/retrieval.py#L241) | `related = (other.source_id == chunk.source_id and other.section in chunk.related_s…` | Lưu vào `related` giá trị đầu dùng được khi xét lần lượt `other.source_id == chunk.source_id and other.section in chunk.related_sect…`, `f'{other.source_id}::{other.section}' in chunk.related_sections`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [243–245](../ai-service/rag_app/retrieval.py#L243) | `if (related and other.id not in seen_ids and 0 < other.token_count <= remaining_to…` | Chạy nhánh thụt vào bên dưới khi `related` có giá trị được Python coi là đúng và `other.id` không nằm trong `seen_ids` và `0` nhỏ hơn `other.token_count` nhỏ hơn hoặc bằng `remaining_tokens` và `len(companions)` nhỏ hơn `MAX_RELATED_CHUNKS`. |
| [246](../ai-service/rag_app/retrieval.py#L246) | `companions.append(j)` | Thêm một phần tử vào cuối danh sách bằng `companions.append(j)`. |
| [247](../ai-service/rag_app/retrieval.py#L247) | `seen_ids.add(other.id)` | Thêm phần tử hoặc dữ liệu vào đối tượng nhận bằng `seen_ids.add(other.id)`. |
| [248](../ai-service/rag_app/retrieval.py#L248) | `remaining_tokens -= other.token_count` | Cập nhật ngay `remaining_tokens` bằng cách trừ hoặc loại các phần tử trong `other.token_count`. |
| [249](../ai-service/rag_app/retrieval.py#L249) | `# Expand only the original primary hits: no recursive neighbour traversal.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [250](../ai-service/rag_app/retrieval.py#L250) | `selected.extend(companions)` | Nối phần bổ sung sau các kết quả chính. Vì duyệt danh sách chính trước khi nối, các đoạn bổ sung không sinh thêm một vòng tìm đoạn bổ sung khác. |
| [251–259](../ai-service/rag_app/retrieval.py#L251) | `return [ Hit(` | Kết thúc hàm và trả danh sách tạo từ giá trị `Hit(chunk=self.chunks[i], score=scores.get(i, 0), lexical_score=float…` khi duyệt `i` trong `selected`. |
| [253](../ai-service/rag_app/retrieval.py#L253) | `chunk=self.chunks[i],` | ↳ Đưa tham số `chunk` vào cùng lời gọi. Giá trị là phần tử có khóa hoặc chỉ số `i` trong `self.chunks`. |
| [254](../ai-service/rag_app/retrieval.py#L254) | `score=scores.get(i, 0),` | ↳ Đưa tham số `score` vào cùng lời gọi. Giá trị là giá trị của khóa `i` trong `scores`, dùng `0` nếu thiếu khóa. |
| [255](../ai-service/rag_app/retrieval.py#L255) | `lexical_score=float(lexical[i]),` | ↳ Đưa tham số `lexical_score` vào cùng lời gọi. Giá trị là kết quả của lời gọi `float(lexical[i])`. |
| [256](../ai-service/rag_app/retrieval.py#L256) | `dense_score=None if dense is None or not np.isfinite(dense[i]) else float(dense[i]…` | ↳ Đưa tham số `dense_score` vào cùng lời gọi. Giá trị là `None` khi `dense` chính là `None` hoặc `np.isfinite(dense[i])` rỗng hoặc sai theo cách Python đánh giá, ngược lại lấy `float(dense[i])`. |

[Về tài liệu chính](../HUONG_DAN_BAO_VE_CHATBOT.md)

<a id="module-chroma_index"></a>

## `chroma_index.py`

Chroma giữ bộ đoạn nguồn và vector. `ACTIVE` giống nhãn chỉ bản index hiện dùng. `replace_index()` ghi bản mới rồi mới cập nhật nhãn sau bước kiểm tra.

[Mở file gốc](../ai-service/rag_app/chroma_index.py) · 214 dòng trong bản được đọc.

[`ChromaIndexError`](#chroma_index-l13) · [`_client`](#chroma_index-l17) · [`_collection_identity`](#chroma_index-l29) · [`_check_collection`](#chroma_index-l38) · [`ChromaCorpus`](#chroma_index-l48) · [`ChromaCorpus.__init__`](#chroma_index-l52) · [`ChromaCorpus.client`](#chroma_index-l57) · [`ChromaCorpus.close`](#chroma_index-l62) · [`ChromaCorpus.__enter__`](#chroma_index-l67) · [`ChromaCorpus.__exit__`](#chroma_index-l70) · [`ChromaCorpus._active`](#chroma_index-l73) · [`ChromaCorpus.index_revision`](#chroma_index-l83) · [`ChromaCorpus.replace_index`](#chroma_index-l87) · [`ChromaCorpus.load_index`](#chroma_index-l131) · [`ChromaCorpus.cached_vector`](#chroma_index-l161) · [`ChromaCorpus.cache_vector`](#chroma_index-l166) · [`ChromaVectorIndex`](#chroma_index-l174) · [`ChromaVectorIndex.__init__`](#chroma_index-l175) · [`ChromaVectorIndex.close`](#chroma_index-l194) · [`ChromaVectorIndex.search`](#chroma_index-l199)

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [1](../ai-service/rag_app/chroma_index.py#L1) | `"""Persistent Chroma corpus and vector search over the same published revision."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [3](../ai-service/rag_app/chroma_index.py#L3) | `import json` | Nạp `json` để dùng trong file này. |
| [4](../ai-service/rag_app/chroma_index.py#L4) | `from datetime import UTC, datetime` | Lấy `UTC`, `datetime` từ `datetime` để các đoạn bên dưới gọi trực tiếp. |
| [5](../ai-service/rag_app/chroma_index.py#L5) | `from pathlib import Path` | Lấy `Path` từ `pathlib` để các đoạn bên dưới gọi trực tiếp. |
| [6](../ai-service/rag_app/chroma_index.py#L6) | `from uuid import UUID, uuid4` | Lấy `UUID`, `uuid4` từ `uuid` để các đoạn bên dưới gọi trực tiếp. |
| [8](../ai-service/rag_app/chroma_index.py#L8) | `import numpy as np` | Nạp `numpy` với tên ngắn `np` để dùng trong file này. |
| [10](../ai-service/rag_app/chroma_index.py#L10) | `from rag_app.domain import Chunk` | Lấy `Chunk` từ [`domain.py`](../ai-service/rag_app/domain.py) để các đoạn bên dưới gọi trực tiếp. |

<a id="chroma_index-l13"></a>

### `ChromaIndexError` ở dòng 13

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [13](../ai-service/rag_app/chroma_index.py#L13) | `class ChromaIndexError(RuntimeError):` | Khai báo lớp `ChromaIndexError` kế thừa `RuntimeError`. |
| [14](../ai-service/rag_app/chroma_index.py#L14) | `"""The selected vector index could not be opened or queried."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |

<a id="chroma_index-l17"></a>

### `_client` ở dòng 17

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [17](../ai-service/rag_app/chroma_index.py#L17) | `def _client(path: Path):` | Khai báo hàm `_client()`. Đầu vào gồm `path`. |
| [18](../ai-service/rag_app/chroma_index.py#L18) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [19](../ai-service/rag_app/chroma_index.py#L19) | `import chromadb` | Nạp `chromadb` để dùng trong file này. |
| [20](../ai-service/rag_app/chroma_index.py#L20) | `from chromadb.config import Settings` | Lấy `Settings` từ `chromadb.config` để các đoạn bên dưới gọi trực tiếp. |
| [21](../ai-service/rag_app/chroma_index.py#L21) | `except ImportError as error:` | Đón lỗi `ImportError` và gán lỗi vào `error`, rồi chạy phần xử lý bên dưới. |
| [22](../ai-service/rag_app/chroma_index.py#L22) | `raise ChromaIndexError("Chưa cài ChromaDB. Hãy cài lại requirements.txt.") from er…` | Dừng đường chạy bình thường và phát lỗi `ChromaIndexError('Chưa cài ChromaDB. Hãy cài lại requirements.txt.')`, giữ lỗi gốc `error` làm nguyên nhân. |
| [23](../ai-service/rag_app/chroma_index.py#L23) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [24](../ai-service/rag_app/chroma_index.py#L24) | `return chromadb.PersistentClient(path=str(path), settings=Settings(anonymized_tele…` | Kết thúc hàm và trả đối tượng `chromadb.PersistentClient(path=str(path), settings=Settings(anonymized_telemetry=False))`. |
| [25](../ai-service/rag_app/chroma_index.py#L25) | `except Exception as error:` | Đón lỗi `Exception` và gán lỗi vào `error`, rồi chạy phần xử lý bên dưới. |
| [26](../ai-service/rag_app/chroma_index.py#L26) | `raise ChromaIndexError("Không mở được thư mục chỉ mục ChromaDB.") from error` | Dừng đường chạy bình thường và phát lỗi `ChromaIndexError('Không mở được thư mục chỉ mục ChromaDB.')`, giữ lỗi gốc `error` làm nguyên nhân. |

<a id="chroma_index-l29"></a>

### `_collection_identity` ở dòng 29

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [29](../ai-service/rag_app/chroma_index.py#L29) | `def _collection_identity(metadata: dict, count: int) -> tuple[str, dict]:` | Tạo tên collection theo revision và metadata cần khớp. `chunk_count` và định danh embedding giúp phát hiện mở nhầm bản. Khai báo hàm `_collection_identity()`. Đầu vào gồm `metadata` là thông tin mô tả dữ liệu, `count`. |
| [30](../ai-service/rag_app/chroma_index.py#L30) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [31](../ai-service/rag_app/chroma_index.py#L31) | `revision = UUID(metadata['revision']).hex` | Gán `revision` bằng `UUID(metadata['revision']).hex` để giữ phiên bản chỉ mục. |
| [32](../ai-service/rag_app/chroma_index.py#L32) | `except (KeyError, ValueError, TypeError, AttributeError) as error:` | Đón lỗi `(KeyError, ValueError, TypeError, AttributeError)` và gán lỗi vào `error`, rồi chạy phần xử lý bên dưới. |
| [33](../ai-service/rag_app/chroma_index.py#L33) | `raise ChromaIndexError("Chỉ mục nguồn thiếu phiên bản hợp lệ.") from error` | Dừng đường chạy bình thường và phát lỗi `ChromaIndexError('Chỉ mục nguồn thiếu phiên bản hợp lệ.')`, giữ lỗi gốc `error` làm nguyên nhân. |
| [34](../ai-service/rag_app/chroma_index.py#L34) | `model = metadata.get('embedding_identity') or metadata.get('embedding_model')` | Lưu vào `model` giá trị đầu dùng được khi xét lần lượt `metadata.get('embedding_identity')`, `metadata.get('embedding_model')`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [35](../ai-service/rag_app/chroma_index.py#L35) | `return f'nutriguide-{revision}', {'embedding_identity': model or 'unconfigured', '…` | Kết thúc hàm và trả bộ giá trị `(f'nutriguide-{revision}', {'embedding_identity': model or 'unconfigured', 'chunk_count': count})`. |

<a id="chroma_index-l38"></a>

### `_check_collection` ở dòng 38

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [38](../ai-service/rag_app/chroma_index.py#L38) | `def _check_collection(collection, identity: dict) -> int:` | Kiểm số lượng hoặc thông tin định danh hiện tại theo kỳ vọng. Khi không khớp, báo lỗi thay vì trả kết quả từ bản sai. Khai báo hàm `_check_collection()`. Đầu vào gồm `collection`, `identity`. |
| [39](../ai-service/rag_app/chroma_index.py#L39) | `metadata = collection.metadata or {}` | Lưu vào `metadata` giá trị đầu dùng được khi xét lần lượt `collection.metadata`, `{}`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [40](../ai-service/rag_app/chroma_index.py#L40) | `dimension = metadata.get('dimension')` | Lưu vào `dimension` giá trị của khóa `'dimension'` trong `metadata`, thiếu khóa thì nhận `None`. |
| [41](../ai-service/rag_app/chroma_index.py#L41) | `metric = (collection.configuration.get('hnsw') or {}).get('space')` | Lưu vào `metric` giá trị của khóa `'space'` trong `collection.configuration.get('hnsw') or {}`, thiếu khóa thì nhận `None`. |
| [42–43](../ai-service/rag_app/chroma_index.py#L42) | `if (any(metadata.get(key) != value for key, value in identity.items())` | Chạy nhánh thụt vào bên dưới khi `any((metadata.get(key) != value for key, value in identity.items()))` cho kết quả đúng hoặc tìm được dữ liệu hoặc `isinstance(dimension, int)` rỗng hoặc sai theo cách Python đánh giá hoặc `dimension` nhỏ hơn hoặc bằng `0` hoặc `metric` khác `'cosine'`. |
| [44](../ai-service/rag_app/chroma_index.py#L44) | `raise ChromaIndexError("Collection ChromaDB không khớp chỉ mục hoặc cấu hình cosin…` | Dừng đường chạy bình thường và phát lỗi `ChromaIndexError('Collection ChromaDB không khớp chỉ mục hoặc cấu hình cosine.')`. |
| [45](../ai-service/rag_app/chroma_index.py#L45) | `return dimension` | Kết thúc hàm và trả `dimension`. |

<a id="chroma_index-l48"></a>

### `ChromaCorpus` ở dòng 48

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [48](../ai-service/rag_app/chroma_index.py#L48) | `class ChromaCorpus:` | Khai báo lớp `ChromaCorpus` để nhóm trường dữ liệu hoặc các hàm liên quan. |
| [49](../ai-service/rag_app/chroma_index.py#L49) | `ACTIVE = 'nutriguide-active'` | Lưu vào `ACTIVE` `'nutriguide-active'`. |
| [50](../ai-service/rag_app/chroma_index.py#L50) | `EMBEDDING_CACHE = 'nutriguide-embedding-cache'` | Lưu vào `EMBEDDING_CACHE` `'nutriguide-embedding-cache'`. |

<a id="chroma_index-l52"></a>

### `ChromaCorpus.__init__` ở dòng 52

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [52](../ai-service/rag_app/chroma_index.py#L52) | `def __init__(self, path):` | Khai báo hàm `__init__()`. Đầu vào gồm `path`. |
| [53](../ai-service/rag_app/chroma_index.py#L53) | `self.path = path` | Gán `self.path` bằng `path`. |
| [54](../ai-service/rag_app/chroma_index.py#L54) | `self._client = None` | Lưu vào `self._client` `None`, tức chưa có giá trị. |
| [56](../ai-service/rag_app/chroma_index.py#L56) | `@property` | Cho phép đọc kết quả hàm như một thuộc tính, chẳng hạn `obj.gia_tri`. |

<a id="chroma_index-l57"></a>

### `ChromaCorpus.client` ở dòng 57

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [57](../ai-service/rag_app/chroma_index.py#L57) | `def client(self):` | Khai báo hàm `client()`. |
| [58](../ai-service/rag_app/chroma_index.py#L58) | `if self._client is None:` | Chạy nhánh thụt vào bên dưới khi `self._client` chính là `None`. |
| [59](../ai-service/rag_app/chroma_index.py#L59) | `self._client = _client(self.path)` | Lưu vào `self._client` kết quả của lời gọi `_client(self.path)`. |
| [60](../ai-service/rag_app/chroma_index.py#L60) | `return self._client` | Kết thúc hàm và trả `self._client`. |

<a id="chroma_index-l62"></a>

### `ChromaCorpus.close` ở dòng 62

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [62](../ai-service/rag_app/chroma_index.py#L62) | `def close(self):` | Khai báo hàm `close()`. |
| [63](../ai-service/rag_app/chroma_index.py#L63) | `if self._client is not None:` | Chạy nhánh thụt vào bên dưới khi `self._client` khác giá trị `None`. |
| [64](../ai-service/rag_app/chroma_index.py#L64) | `self._client.close()` | Đóng tài nguyên đang dùng bằng `self._client.close()`. |
| [65](../ai-service/rag_app/chroma_index.py#L65) | `self._client = None` | Lưu vào `self._client` `None`, tức chưa có giá trị. |

<a id="chroma_index-l67"></a>

### `ChromaCorpus.__enter__` ở dòng 67

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [67](../ai-service/rag_app/chroma_index.py#L67) | `def __enter__(self):` | Khai báo hàm `__enter__()`. |
| [68](../ai-service/rag_app/chroma_index.py#L68) | `return self` | Kết thúc hàm và trả `self`. |

<a id="chroma_index-l70"></a>

### `ChromaCorpus.__exit__` ở dòng 70

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [70](../ai-service/rag_app/chroma_index.py#L70) | `def __exit__(self, *_):` | Khai báo hàm `__exit__()`. |
| [71](../ai-service/rag_app/chroma_index.py#L71) | `self.close()` | Đóng tài nguyên đang dùng bằng `self.close()`. |

<a id="chroma_index-l73"></a>

### `ChromaCorpus._active` ở dòng 73

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [73](../ai-service/rag_app/chroma_index.py#L73) | `def _active(self):` | Đọc collection làm con trỏ hiện hành. Hàm cũng có đường xử lý khi chưa có index để tầng gọi báo trạng thái phù hợp. Khai báo hàm `_active()`. |
| [74](../ai-service/rag_app/chroma_index.py#L74) | `from chromadb.errors import NotFoundError` | Lấy `NotFoundError` từ `chromadb.errors` để các đoạn bên dưới gọi trực tiếp. |
| [76](../ai-service/rag_app/chroma_index.py#L76) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [77](../ai-service/rag_app/chroma_index.py#L77) | `return self.client.get_collection(self.ACTIVE, embedding_function=None)` | Kết thúc hàm và trả kết quả của lời gọi `self.client.get_collection(self.ACTIVE, embedding_function=None)`. |
| [78](../ai-service/rag_app/chroma_index.py#L78) | `except NotFoundError:` | Đón lỗi `NotFoundError`, rồi chạy phần xử lý bên dưới. |
| [79](../ai-service/rag_app/chroma_index.py#L79) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [80](../ai-service/rag_app/chroma_index.py#L80) | `except Exception as error:` | Đón lỗi `Exception` và gán lỗi vào `error`, rồi chạy phần xử lý bên dưới. |
| [81](../ai-service/rag_app/chroma_index.py#L81) | `raise ChromaIndexError('Không mở được danh mục đang dùng trong ChromaDB.') from er…` | Dừng đường chạy bình thường và phát lỗi `ChromaIndexError('Không mở được danh mục đang dùng trong ChromaDB.')`, giữ lỗi gốc `error` làm nguyên nhân. |

<a id="chroma_index-l83"></a>

### `ChromaCorpus.index_revision` ở dòng 83

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [83](../ai-service/rag_app/chroma_index.py#L83) | `def index_revision(self):` | Khai báo hàm `index_revision()`. |
| [84](../ai-service/rag_app/chroma_index.py#L84) | `active = self._active()` | Lưu vào `active` kết quả của lời gọi `self._active()`. |
| [85](../ai-service/rag_app/chroma_index.py#L85) | `return active.metadata['revision'] if active else None` | Kết thúc hàm và trả `active.metadata['revision']` khi `active` có giá trị được Python coi là đúng, ngược lại lấy `None`. |

<a id="chroma_index-l87"></a>

### `ChromaCorpus.replace_index` ở dòng 87

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [87](../ai-service/rag_app/chroma_index.py#L87) | `def replace_index(self, chunks, metadata, vectors=None, *, revision=None):` | Ghi bộ đoạn mới theo lô, tạo định danh revision và kiểm dữ liệu trước khi trỏ sang bản mới. Vector được kiểm số chiều và giá trị. Khai báo hàm `replace_index()`. Đầu vào gồm `chunks` là các đoạn tài liệu, `metadata` là thông tin mô tả dữ liệu, `vectors`, `revision` là phiên bản chỉ mục. |
| [88](../ai-service/rag_app/chroma_index.py#L88) | `"""Switch the active collection only after the new corpus is complete."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [89–90](../ai-service/rag_app/chroma_index.py#L89) | `metadata = {**metadata, 'revision': revision or str(uuid4()), 'chunk_count': len(c…` | Lưu vào `metadata` từ điển có gộp từ `metadata`, `'revision'` lấy từ `revision or str(uuid4())`, `'chunk_count'` lấy từ `len(chunks)`, `'created_at'` lấy từ `datetime.now(UTC).isoformat()`. |
| [91](../ai-service/rag_app/chroma_index.py#L91) | `name, identity = _collection_identity(metadata, len(chunks))` | Lưu vào `(name, identity)` kết quả của lời gọi `_collection_identity(metadata, len(chunks))`. |
| [92](../ai-service/rag_app/chroma_index.py#L92) | `if len({chunk.id for chunk in chunks}) != len(chunks):` | Chạy nhánh thụt vào bên dưới khi `len({chunk.id for chunk in chunks})` khác `len(chunks)`. |
| [93](../ai-service/rag_app/chroma_index.py#L93) | `raise ValueError('Chỉ mục nguồn có ID đoạn trùng.')` | Dừng đường chạy bình thường và phát lỗi `ValueError('Chỉ mục nguồn có ID đoạn trùng.')`. |
| [94](../ai-service/rag_app/chroma_index.py#L94) | `if vectors is None:` | Chạy nhánh thụt vào bên dưới khi `vectors` chính là `None`. |
| [95](../ai-service/rag_app/chroma_index.py#L95) | `if metadata.get('mode') == 'hybrid' and chunks:` | Chạy nhánh thụt vào bên dưới khi `metadata.get('mode')` bằng `'hybrid'` và `chunks` có giá trị được Python coi là đúng. |
| [96](../ai-service/rag_app/chroma_index.py#L96) | `raise ValueError('Chỉ mục hybrid cần vector cho từng đoạn.')` | Dừng đường chạy bình thường và phát lỗi `ValueError('Chỉ mục hybrid cần vector cho từng đoạn.')`. |
| [97–98](../ai-service/rag_app/chroma_index.py#L97) | `# Chroma requires an embedding for every record. Lexical snapshots` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [99](../ai-service/rag_app/chroma_index.py#L99) | `matrix = np.ones((len(chunks), 1), dtype=np.float32)` | Lưu vào `matrix` kết quả của lời gọi `np.ones((len(chunks), 1), dtype=np.float32)`. |
| [100](../ai-service/rag_app/chroma_index.py#L100) | `else:` | Chạy nhánh này khi điều kiện hoặc các nhánh ở trên không chọn khối khác. |
| [101](../ai-service/rag_app/chroma_index.py#L101) | `matrix = np.asarray(vectors, dtype=np.float32)` | Lưu vào `matrix` kết quả của lời gọi `np.asarray(vectors, dtype=np.float32)`. |
| [102–103](../ai-service/rag_app/chroma_index.py#L102) | `if (matrix.ndim != 2 or matrix.shape[0] != len(chunks) or not matrix.shape[1]` | Chạy nhánh thụt vào bên dưới khi `matrix.ndim` khác `2` hoặc `matrix.shape[0]` khác `len(chunks)` hoặc `matrix.shape[1]` rỗng hoặc sai theo cách Python đánh giá hoặc `np.isfinite(matrix).all()` rỗng hoặc sai theo cách Python đánh giá hoặc `(np.linalg.norm(matrix, axis=1) == 0).any()` cho kết quả đúng hoặc tìm được dữ liệu. |
| [104](../ai-service/rag_app/chroma_index.py#L104) | `raise ValueError('Vector tài liệu thiếu hoặc không hợp lệ.')` | Dừng đường chạy bình thường và phát lỗi `ValueError('Vector tài liệu thiếu hoặc không hợp lệ.')`. |
| [105](../ai-service/rag_app/chroma_index.py#L105) | `identity['dimension'] = matrix.shape[1]` | Lưu vào `identity['dimension']` phần tử có khóa hoặc chỉ số `1` trong `matrix.shape`. |
| [106](../ai-service/rag_app/chroma_index.py#L106) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [107–110](../ai-service/rag_app/chroma_index.py#L107) | `collection = self.client.create_collection( name=name, metadata={**identity, 'inde…` | Lưu vào `collection` kết quả của lời gọi `self.client.create_collection(name=name, metadata={**identity, 'index_metadata': json.dumps(metadat…`. |
| [111](../ai-service/rag_app/chroma_index.py#L111) | `for start in range(0, len(chunks), 256):` | Lần lượt lấy `start` từ `range(0, len(chunks), 256)` và chạy cùng khối lệnh cho mỗi lượt. |
| [112](../ai-service/rag_app/chroma_index.py#L112) | `batch = chunks[start:start + 256]` | Lưu vào `batch` phần cắt `start:start + 256` của `chunks`. |
| [113–119](../ai-service/rag_app/chroma_index.py#L113) | `collection.add( ids=[chunk.id for chunk in batch], embeddings=matrix[start:start +…` | Thêm phần tử hoặc dữ liệu vào đối tượng nhận bằng `collection.add(ids=[chunk.id for chunk in batch], embeddings=matrix[start:start + len(batch)], docu…`. |
| [114](../ai-service/rag_app/chroma_index.py#L114) | `ids=[chunk.id for chunk in batch], embeddings=matrix[start:start + len(batch)],` | ↳ Đưa tham số `ids` vào cùng lời gọi. Giá trị là danh sách tạo từ giá trị `chunk.id` khi duyệt `chunk` trong `batch`. |
| [114](../ai-service/rag_app/chroma_index.py#L114) | `ids=[chunk.id for chunk in batch], embeddings=matrix[start:start + len(batch)],` | ↳ Đưa tham số `embeddings` vào cùng lời gọi. Giá trị là phần cắt `start:start + len(batch)` của `matrix`. |
| [115](../ai-service/rag_app/chroma_index.py#L115) | `documents=[chunk.text for chunk in batch],` | ↳ Đưa tham số `documents` vào cùng lời gọi. Giá trị là danh sách tạo từ giá trị `chunk.text` khi duyệt `chunk` trong `batch`. |
| [116–118](../ai-service/rag_app/chroma_index.py#L116) | `metadatas=[{'source_id': chunk.source_id, 'section': chunk.section,` | ↳ Đưa tham số `metadatas` vào cùng lời gọi. Giá trị là danh sách tạo từ giá trị `{'source_id': chunk.source_id, 'section': chunk.section, 'chunk_metad…` khi duyệt `chunk` trong `batch`. |
| [120](../ai-service/rag_app/chroma_index.py#L120) | `if collection.count() != len(chunks):` | Chạy nhánh thụt vào bên dưới khi `collection.count()` khác `len(chunks)`. |
| [121](../ai-service/rag_app/chroma_index.py#L121) | `raise ChromaIndexError('Collection ChromaDB chưa có đủ đoạn tài liệu.')` | Dừng đường chạy bình thường và phát lỗi `ChromaIndexError('Collection ChromaDB chưa có đủ đoạn tài liệu.')`. |
| [122](../ai-service/rag_app/chroma_index.py#L122) | `pointer = {'collection': name, 'revision': metadata['revision']}` | Lưu vào `pointer` từ điển có `'collection'` lấy từ `name`, `'revision'` lấy từ `metadata['revision']`. |
| [123](../ai-service/rag_app/chroma_index.py#L123) | `active = self.client.get_or_create_collection(self.ACTIVE, embedding_function=None…` | Lưu vào `active` kết quả của lời gọi `self.client.get_or_create_collection(self.ACTIVE, embedding_function=None, metadata=pointer)`. |
| [124](../ai-service/rag_app/chroma_index.py#L124) | `active.modify(metadata=pointer)` | Chuyển metadata của con trỏ sang collection mới sau khi đã ghi đủ. Người tra tiếp theo có thể thấy revision mới. |
| [125](../ai-service/rag_app/chroma_index.py#L125) | `except ChromaIndexError:` | Đón lỗi `ChromaIndexError`, rồi chạy phần xử lý bên dưới. |
| [126](../ai-service/rag_app/chroma_index.py#L126) | `raise` | Dừng đường chạy bình thường và phát lại lỗi đang xử lý. |
| [127](../ai-service/rag_app/chroma_index.py#L127) | `except Exception as error:` | Đón lỗi `Exception` và gán lỗi vào `error`, rồi chạy phần xử lý bên dưới. |
| [128](../ai-service/rag_app/chroma_index.py#L128) | `raise ChromaIndexError('Không ghi được kho tài liệu ChromaDB.') from error` | Dừng đường chạy bình thường và phát lỗi `ChromaIndexError('Không ghi được kho tài liệu ChromaDB.')`, giữ lỗi gốc `error` làm nguyên nhân. |
| [129](../ai-service/rag_app/chroma_index.py#L129) | `return name` | Kết thúc hàm và trả `name`. |

<a id="chroma_index-l131"></a>

### `ChromaCorpus.load_index` ở dòng 131

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [131](../ai-service/rag_app/chroma_index.py#L131) | `def load_index(self, *, include_vectors=True):` | Đọc bộ đoạn và metadata hiện hành. Tùy nhu cầu mà có thể bỏ qua việc tải toàn bộ vector về RAM. Khai báo hàm `load_index()`. Đầu vào gồm `include_vectors`. |
| [132](../ai-service/rag_app/chroma_index.py#L132) | `active = self._active()` | Lưu vào `active` kết quả của lời gọi `self._active()`. |
| [133](../ai-service/rag_app/chroma_index.py#L133) | `if active is None:` | Chạy nhánh thụt vào bên dưới khi `active` chính là `None`. |
| [134](../ai-service/rag_app/chroma_index.py#L134) | `return [], None, {}` | Kết thúc hàm và trả bộ giá trị `([], None, {})`. |
| [135](../ai-service/rag_app/chroma_index.py#L135) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [136](../ai-service/rag_app/chroma_index.py#L136) | `collection = self.client.get_collection(active.metadata['collection'], embedding_f…` | Lưu vào `collection` kết quả của lời gọi `self.client.get_collection(active.metadata['collection'], embedding_function=None)`. |
| [137](../ai-service/rag_app/chroma_index.py#L137) | `metadata = json.loads(collection.metadata['index_metadata'])` | Lưu vào `metadata` kết quả của lời gọi `json.loads(collection.metadata['index_metadata'])`. |
| [138](../ai-service/rag_app/chroma_index.py#L138) | `count = collection.count()` | Lưu vào `count` kết quả của lời gọi `collection.count()`. |
| [139](../ai-service/rag_app/chroma_index.py#L139) | `if metadata['revision'] != active.metadata['revision'] or metadata['chunk_count']…` | Chạy nhánh thụt vào bên dưới khi `metadata['revision']` khác `active.metadata['revision']` hoặc `metadata['chunk_count']` khác `count`. |
| [140](../ai-service/rag_app/chroma_index.py#L140) | `raise ChromaIndexError('Phiên bản hoặc số đoạn trong ChromaDB không khớp.')` | Dừng đường chạy bình thường và phát lỗi `ChromaIndexError('Phiên bản hoặc số đoạn trong ChromaDB không khớp.')`. |
| [141](../ai-service/rag_app/chroma_index.py#L141) | `want_vectors = include_vectors and metadata.get('mode') == 'hybrid'` | Lưu vào `want_vectors` kết quả của `include_vectors`, `metadata.get('mode') == 'hybrid'` theo thứ tự, dừng khi gặp vế rỗng hoặc sai. |
| [142](../ai-service/rag_app/chroma_index.py#L142) | `include = ['documents', 'metadatas'] + (['embeddings'] if want_vectors else [])` | Lưu vào `include` `['documents', 'metadatas']` cộng hoặc nối với `['embeddings'] if want_vectors else []`. |
| [143](../ai-service/rag_app/chroma_index.py#L143) | `rows = []` | Lưu vào `rows` danh sách rỗng. |
| [144](../ai-service/rag_app/chroma_index.py#L144) | `for offset in range(0, count, 256):` | Lần lượt lấy `offset` từ `range(0, count, 256)` và chạy cùng khối lệnh cho mỗi lượt. |
| [145](../ai-service/rag_app/chroma_index.py#L145) | `batch = collection.get(limit=256, offset=offset, include=include)` | Lưu vào `batch` kết quả của lời gọi `collection.get(limit=256, offset=offset, include=include)`. |
| [146](../ai-service/rag_app/chroma_index.py#L146) | `vectors = batch['embeddings'] if want_vectors else [None] * len(batch['ids'])` | Lưu vào `vectors` `batch['embeddings']` khi `want_vectors` có giá trị được Python coi là đúng, ngược lại lấy `[None] * len(batch['ids'])`. |
| [147–148](../ai-service/rag_app/chroma_index.py#L147) | `for cid, text, fields, vector in zip(batch['ids'], batch['documents'], batch['meta…` | Lần lượt lấy `(cid, text, fields, vector)` từ `zip(batch['ids'], batch['documents'], batch['metadatas'], vectors, strict=True)` và chạy cùng khối lệnh cho mỗi lượt. |
| [149](../ai-service/rag_app/chroma_index.py#L149) | `chunk = Chunk(id=cid, text=text, **json.loads(fields['chunk_metadata']))` | Lưu vào `chunk` đối tượng `Chunk(id=cid, text=text, **json.loads(fields['chunk_metadata']))`. |
| [150](../ai-service/rag_app/chroma_index.py#L150) | `rows.append((chunk, vector))` | Thêm một phần tử vào cuối danh sách bằng `rows.append((chunk, vector))`. |
| [151](../ai-service/rag_app/chroma_index.py#L151) | `if len(rows) != count:` | Chạy nhánh thụt vào bên dưới khi `len(rows)` khác `count`. |
| [152](../ai-service/rag_app/chroma_index.py#L152) | `raise ChromaIndexError('Không đọc đủ đoạn tài liệu từ ChromaDB.')` | Dừng đường chạy bình thường và phát lỗi `ChromaIndexError('Không đọc đủ đoạn tài liệu từ ChromaDB.')`. |
| [153](../ai-service/rag_app/chroma_index.py#L153) | `rows.sort(key=lambda pair: pair[0].id)` | Gọi `rows.sort(key=lambda pair: pair[0].id)`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [154](../ai-service/rag_app/chroma_index.py#L154) | `matrix = np.asarray([row[1] for row in rows], dtype=np.float32) if want_vectors an…` | Lưu vào `matrix` `np.asarray([row[1] for row in rows], dtype=np.float32)` khi `want_vectors` có giá trị được Python coi là đúng và `rows` có giá trị được Python coi là đúng, ngược lại lấy `None`. |
| [155](../ai-service/rag_app/chroma_index.py#L155) | `return [row[0] for row in rows], matrix, metadata` | Kết thúc hàm và trả bộ giá trị `([row[0] for row in rows], matrix, metadata)`. |
| [156](../ai-service/rag_app/chroma_index.py#L156) | `except ChromaIndexError:` | Đón lỗi `ChromaIndexError`, rồi chạy phần xử lý bên dưới. |
| [157](../ai-service/rag_app/chroma_index.py#L157) | `raise` | Dừng đường chạy bình thường và phát lại lỗi đang xử lý. |
| [158](../ai-service/rag_app/chroma_index.py#L158) | `except Exception as error:` | Đón lỗi `Exception` và gán lỗi vào `error`, rồi chạy phần xử lý bên dưới. |
| [159](../ai-service/rag_app/chroma_index.py#L159) | `raise ChromaIndexError('Không đọc được kho tài liệu ChromaDB.') from error` | Dừng đường chạy bình thường và phát lỗi `ChromaIndexError('Không đọc được kho tài liệu ChromaDB.')`, giữ lỗi gốc `error` làm nguyên nhân. |

<a id="chroma_index-l161"></a>

### `ChromaCorpus.cached_vector` ở dòng 161

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [161](../ai-service/rag_app/chroma_index.py#L161) | `def cached_vector(self, key):` | Khai báo hàm `cached_vector()`. Đầu vào gồm `key`. |
| [162](../ai-service/rag_app/chroma_index.py#L162) | `cache = self.client.get_or_create_collection(self.EMBEDDING_CACHE, embedding_funct…` | Lưu vào `cache` kết quả của lời gọi `self.client.get_or_create_collection(self.EMBEDDING_CACHE, embedding_function=None)`. |
| [163](../ai-service/rag_app/chroma_index.py#L163) | `values = cache.get(ids=[key], include=['documents'])['documents']` | Lưu vào `values` phần tử có khóa hoặc chỉ số `'documents'` trong `cache.get(ids=[key], include=['documents'])`. |
| [164](../ai-service/rag_app/chroma_index.py#L164) | `return json.loads(values[0]) if values else None` | Kết thúc hàm và trả `json.loads(values[0])` khi `values` có giá trị được Python coi là đúng, ngược lại lấy `None`. |

<a id="chroma_index-l166"></a>

### `ChromaCorpus.cache_vector` ở dòng 166

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [166](../ai-service/rag_app/chroma_index.py#L166) | `def cache_vector(self, key, vector):` | Khai báo hàm `cache_vector()`. Đầu vào gồm `key`, `vector` là dãy số biểu diễn ý nghĩa của văn bản. |
| [167](../ai-service/rag_app/chroma_index.py#L167) | `values = np.asarray(vector, dtype=np.float32)` | Lưu vào `values` kết quả của lời gọi `np.asarray(vector, dtype=np.float32)`. |
| [168](../ai-service/rag_app/chroma_index.py#L168) | `if values.ndim != 1 or not len(values) or not np.isfinite(values).all():` | Chạy nhánh thụt vào bên dưới khi `values.ndim` khác `1` hoặc `len(values)` rỗng hoặc sai theo cách Python đánh giá hoặc `np.isfinite(values).all()` rỗng hoặc sai theo cách Python đánh giá. |
| [169](../ai-service/rag_app/chroma_index.py#L169) | `raise ValueError('Embedding không hợp lệ')` | Dừng đường chạy bình thường và phát lỗi `ValueError('Embedding không hợp lệ')`. |
| [170](../ai-service/rag_app/chroma_index.py#L170) | `cache = self.client.get_or_create_collection(self.EMBEDDING_CACHE, embedding_funct…` | Lưu vào `cache` kết quả của lời gọi `self.client.get_or_create_collection(self.EMBEDDING_CACHE, embedding_function=None)`. |
| [171](../ai-service/rag_app/chroma_index.py#L171) | `cache.upsert(ids=[key], embeddings=[[1.0]], documents=[json.dumps(values.tolist())…` | Gọi `cache.upsert(ids=[key], embeddings=[[1.0]], documents=[json.dumps(values.tolist())])`. Đoạn này không gán lại giá trị trả về của lời gọi. |

<a id="chroma_index-l174"></a>

### `ChromaVectorIndex` ở dòng 174

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [174](../ai-service/rag_app/chroma_index.py#L174) | `class ChromaVectorIndex:` | Khai báo lớp `ChromaVectorIndex` để nhóm trường dữ liệu hoặc các hàm liên quan. |

<a id="chroma_index-l175"></a>

### `ChromaVectorIndex.__init__` ở dòng 175

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [175](../ai-service/rag_app/chroma_index.py#L175) | `def __init__(self, path: Path, metadata: dict, count: int, *, client=None):` | Khai báo hàm `__init__()`. Đầu vào gồm `path`, `metadata` là thông tin mô tả dữ liệu, `count`, `client`. |
| [176](../ai-service/rag_app/chroma_index.py#L176) | `self.name, identity = _collection_identity(metadata, count)` | Lưu vào `(self.name, identity)` kết quả của lời gọi `_collection_identity(metadata, count)`. |
| [177](../ai-service/rag_app/chroma_index.py#L177) | `self._owned_client = _client(path) if client is None else None` | Lưu vào `self._owned_client` `_client(path)` khi `client` chính là `None`, ngược lại lấy `None`. |
| [178](../ai-service/rag_app/chroma_index.py#L178) | `client = self._owned_client if client is None else client` | Lưu vào `client` `self._owned_client` khi `client` chính là `None`, ngược lại lấy `client`. |
| [179](../ai-service/rag_app/chroma_index.py#L179) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [180](../ai-service/rag_app/chroma_index.py#L180) | `self.collection = client.get_collection(self.name, embedding_function=None)` | Lưu vào `self.collection` kết quả của lời gọi `client.get_collection(self.name, embedding_function=None)`. |
| [181](../ai-service/rag_app/chroma_index.py#L181) | `self.dimension = _check_collection(self.collection, identity)` | Lưu vào `self.dimension` kết quả của lời gọi `_check_collection(self.collection, identity)`. |
| [182](../ai-service/rag_app/chroma_index.py#L182) | `if self.collection.count() != count:` | Chạy nhánh thụt vào bên dưới khi `self.collection.count()` khác `count`. |
| [183](../ai-service/rag_app/chroma_index.py#L183) | `raise ChromaIndexError("Collection ChromaDB chưa có đủ vector tài liệu.")` | Dừng đường chạy bình thường và phát lỗi `ChromaIndexError('Collection ChromaDB chưa có đủ vector tài liệu.')`. |
| [184](../ai-service/rag_app/chroma_index.py#L184) | `except ChromaIndexError:` | Đón lỗi `ChromaIndexError`, rồi chạy phần xử lý bên dưới. |
| [185](../ai-service/rag_app/chroma_index.py#L185) | `self.close()` | Đóng tài nguyên đang dùng bằng `self.close()`. |
| [186](../ai-service/rag_app/chroma_index.py#L186) | `raise` | Dừng đường chạy bình thường và phát lại lỗi đang xử lý. |
| [187](../ai-service/rag_app/chroma_index.py#L187) | `except Exception as error:` | Đón lỗi `Exception` và gán lỗi vào `error`, rồi chạy phần xử lý bên dưới. |
| [188](../ai-service/rag_app/chroma_index.py#L188) | `self.close()` | Đóng tài nguyên đang dùng bằng `self.close()`. |
| [189–192](../ai-service/rag_app/chroma_index.py#L189) | `raise ChromaIndexError( "Chưa mở được collection ChromaDB của chỉ mục hiện tại. "` | Dừng đường chạy bình thường và phát lỗi `ChromaIndexError('Chưa mở được collection ChromaDB của chỉ mục hiện tại. Chạy rag_app.cli migrate-sqlite…`, giữ lỗi gốc `error` làm nguyên nhân. |

<a id="chroma_index-l194"></a>

### `ChromaVectorIndex.close` ở dòng 194

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [194](../ai-service/rag_app/chroma_index.py#L194) | `def close(self):` | Khai báo hàm `close()`. |
| [195](../ai-service/rag_app/chroma_index.py#L195) | `if self._owned_client is not None:` | Chạy nhánh thụt vào bên dưới khi `self._owned_client` khác giá trị `None`. |
| [196](../ai-service/rag_app/chroma_index.py#L196) | `self._owned_client.close()` | Đóng tài nguyên đang dùng bằng `self._owned_client.close()`. |
| [197](../ai-service/rag_app/chroma_index.py#L197) | `self._owned_client = None` | Lưu vào `self._owned_client` `None`, tức chưa có giá trị. |

<a id="chroma_index-l199"></a>

### `ChromaVectorIndex.search` ở dòng 199

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [199](../ai-service/rag_app/chroma_index.py#L199) | `def search(self, vector, allowed_ids: list[str], limit: int) -> dict[str, float]:` | Dùng vector câu hỏi và tập ID đã lọc để hỏi Chroma theo độ gần, sau đó đổi khoảng cách thành điểm dùng ở `retrieval.py`. Khai báo hàm `search()`. Đầu vào gồm `vector` là dãy số biểu diễn ý nghĩa của văn bản, `allowed_ids` là các mã nguồn được phép sử dụng, `limit`. |
| [200](../ai-service/rag_app/chroma_index.py#L200) | `if not allowed_ids:` | Chạy nhánh thụt vào bên dưới khi `allowed_ids` rỗng hoặc sai theo cách Python đánh giá. |
| [201](../ai-service/rag_app/chroma_index.py#L201) | `return {}` | Kết thúc hàm và trả từ điển rỗng `{}`. |
| [202](../ai-service/rag_app/chroma_index.py#L202) | `query = np.asarray(vector, dtype=np.float32)` | Lưu vào `query` kết quả của lời gọi `np.asarray(vector, dtype=np.float32)`. |
| [203–204](../ai-service/rag_app/chroma_index.py#L203) | `if (query.shape != (self.dimension,) or not np.isfinite(query).all()` | Chạy nhánh thụt vào bên dưới khi `query.shape` khác `(self.dimension,)` hoặc `np.isfinite(query).all()` rỗng hoặc sai theo cách Python đánh giá hoặc `np.linalg.norm(query)` bằng `0`. |
| [205](../ai-service/rag_app/chroma_index.py#L205) | `raise ChromaIndexError("Vector câu hỏi không khớp kích thước chỉ mục ChromaDB.")` | Dừng đường chạy bình thường và phát lỗi `ChromaIndexError('Vector câu hỏi không khớp kích thước chỉ mục ChromaDB.')`. |
| [206](../ai-service/rag_app/chroma_index.py#L206) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [207–210](../ai-service/rag_app/chroma_index.py#L207) | `result = self.collection.query( query_embeddings=[query.tolist()], ids=allowed_ids,` | Lưu vào `result` kết quả của lời gọi `self.collection.query(query_embeddings=[query.tolist()], ids=allowed_ids, n_results=min(limit, len(…`. |
| [211–212](../ai-service/rag_app/chroma_index.py#L211) | `return {chunk_id: 1 - float(distance) for chunk_id, distance in` | Kết thúc hàm và trả từ điển tạo từ khóa `chunk_id` và giá trị `1 - float(distance)` khi duyệt `(chunk_id, distance)` trong `zip(result['ids'][0], result['distances'][0], strict=True)`. |
| [213](../ai-service/rag_app/chroma_index.py#L213) | `except Exception as error:` | Đón lỗi `Exception` và gán lỗi vào `error`, rồi chạy phần xử lý bên dưới. |
| [214](../ai-service/rag_app/chroma_index.py#L214) | `raise ChromaIndexError("Không truy vấn được chỉ mục ChromaDB.") from error` | Dừng đường chạy bình thường và phát lỗi `ChromaIndexError('Không truy vấn được chỉ mục ChromaDB.')`, giữ lỗi gốc `error` làm nguyên nhân. |

[Về tài liệu chính](../HUONG_DAN_BAO_VE_CHATBOT.md)

<a id="module-ingestion"></a>

## `ingestion.py`

Phần này chạy khi nạp kho tài liệu. `sources.json` là danh sách nguồn và phạm vi đọc. Mỗi chunk mang ID, tên nguồn, mục và vị trí để mở lại ở phần trích dẫn chat.

[Mở file gốc](../ai-service/rag_app/ingestion.py) · 363 dòng trong bản được đọc.

[`original_source_path`](#ingestion-l17) · [`load_manifest`](#ingestion-l26) · [`corpus_fingerprint`](#ingestion-l45) · [`clean_text`](#ingestion-l68) · [`split_units`](#ingestion-l81) · [`chunk_unit`](#ingestion-l107) · [`build_chunks`](#ingestion-l156) · [`build_docx_chunks`](#ingestion-l312)

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [1](../ai-service/rag_app/ingestion.py#L1) | `"""Approved PDF/DOCX ingestion. Physical pages and paragraph/table locators stay d…` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [3](../ai-service/rag_app/ingestion.py#L3) | `import hashlib` | Nạp `hashlib` để dùng trong file này. |
| [4](../ai-service/rag_app/ingestion.py#L4) | `import json` | Nạp `json` để dùng trong file này. |
| [5](../ai-service/rag_app/ingestion.py#L5) | `import re` | Nạp `re` để dùng trong file này. |
| [6](../ai-service/rag_app/ingestion.py#L6) | `import unicodedata` | Nạp `unicodedata` để dùng trong file này. |
| [7](../ai-service/rag_app/ingestion.py#L7) | `from pathlib import Path` | Lấy `Path` từ `pathlib` để các đoạn bên dưới gọi trực tiếp. |
| [9](../ai-service/rag_app/ingestion.py#L9) | `import tiktoken` | Nạp `tiktoken` để dùng trong file này. |
| [10](../ai-service/rag_app/ingestion.py#L10) | `from pypdf import PdfReader` | Lấy `PdfReader` từ `pypdf` để các đoạn bên dưới gọi trực tiếp. |
| [12](../ai-service/rag_app/ingestion.py#L12) | `from rag_app.config import ROOT, Settings` | Lấy `ROOT`, `Settings` từ [`config.py`](../ai-service/rag_app/config.py) để các đoạn bên dưới gọi trực tiếp. |
| [13](../ai-service/rag_app/ingestion.py#L13) | `from rag_app.documents import prepare_docx` | Lấy `prepare_docx` từ [`documents.py`](../ai-service/rag_app/documents.py) để các đoạn bên dưới gọi trực tiếp. |
| [14](../ai-service/rag_app/ingestion.py#L14) | `from rag_app.domain import Chunk` | Lấy `Chunk` từ [`domain.py`](../ai-service/rag_app/domain.py) để các đoạn bên dưới gọi trực tiếp. |

<a id="ingestion-l17"></a>

### `original_source_path` ở dòng 17

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [17](../ai-service/rag_app/ingestion.py#L17) | `def original_source_path(source):` | Tìm file gốc theo thông tin nguồn. Đường dẫn được giới hạn theo cấu trúc dự án để dùng đúng tài liệu đã khai báo. Khai báo hàm `original_source_path()`. Đầu vào gồm `source`. |
| [18](../ai-service/rag_app/ingestion.py#L18) | `collection = source.get('original_collection', 'rag_supplements_2026-10-08')` | Lưu vào `collection` giá trị của khóa `'original_collection'` trong `source`, dùng `'rag_supplements_2026-10-08'` nếu thiếu khóa. |
| [19](../ai-service/rag_app/ingestion.py#L19) | `base = (ROOT / 'data/collected' / collection).resolve()` | Lưu vào `base` kết quả của lời gọi `(ROOT / 'data/collected' / collection).resolve()`. |
| [20](../ai-service/rag_app/ingestion.py#L20) | `path = (base / source['original_raw_file']).resolve()` | Lưu vào `path` kết quả của lời gọi `(base / source['original_raw_file']).resolve()`. |
| [21](../ai-service/rag_app/ingestion.py#L21) | `if not base.is_relative_to((ROOT / 'data/collected').resolve()) or not path.is_rel…` | Chạy nhánh thụt vào bên dưới khi `base.is_relative_to((ROOT / 'data/collected').resolve())` rỗng hoặc sai theo cách Python đánh giá hoặc `path.is_relative_to(base)` rỗng hoặc sai theo cách Python đánh giá. |
| [22](../ai-service/rag_app/ingestion.py#L22) | `raise ValueError('Original source path outside collection')` | Dừng đường chạy bình thường và phát lỗi `ValueError('Original source path outside collection')`. |
| [23](../ai-service/rag_app/ingestion.py#L23) | `return path` | Kết thúc hàm và trả `path`. |

<a id="ingestion-l26"></a>

### `load_manifest` ở dòng 26

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [26](../ai-service/rag_app/ingestion.py#L26) | `def load_manifest(path: Path) -> dict:` | Đọc manifest cấu hình. Đây là dữ liệu đầu vào cho quá trình chọn nguồn và xử lý theo định dạng. Khai báo hàm `load_manifest()`. Đầu vào gồm `path`. |
| [27](../ai-service/rag_app/ingestion.py#L27) | `manifest = json.loads(path.read_text(encoding="utf-8"))` | Lưu vào `manifest` kết quả của lời gọi `json.loads(path.read_text(encoding='utf-8'))`. |
| [28](../ai-service/rag_app/ingestion.py#L28) | `if manifest.get("schema_version") != 1 or not isinstance(manifest.get("sources"),…` | Chạy nhánh thụt vào bên dưới khi `manifest.get('schema_version')` khác `1` hoặc `isinstance(manifest.get('sources'), list)` rỗng hoặc sai theo cách Python đánh giá. |
| [29](../ai-service/rag_app/ingestion.py#L29) | `raise ValueError("Manifest phải có schema_version=1 và sources")` | Dừng đường chạy bình thường và phát lỗi `ValueError('Manifest phải có schema_version=1 và sources')`. |
| [30](../ai-service/rag_app/ingestion.py#L30) | `ids = set()` | Lưu vào `ids` tập hợp rỗng. |
| [31](../ai-service/rag_app/ingestion.py#L31) | `for source in manifest["sources"]:` | Lần lượt lấy `source` từ `manifest['sources']` và chạy cùng khối lệnh cho mỗi lượt. |
| [32](../ai-service/rag_app/ingestion.py#L32) | `if source["id"] in ids or not re.fullmatch(r"[a-z0-9-]+", source["id"]):` | Chạy nhánh thụt vào bên dưới khi `source['id']` nằm trong `ids` hoặc `re.fullmatch('[a-z0-9-]+', source['id'])` rỗng hoặc sai theo cách Python đánh giá. |
| [33](../ai-service/rag_app/ingestion.py#L33) | `raise ValueError("ID nguồn trùng hoặc không hợp lệ")` | Dừng đường chạy bình thường và phát lỗi `ValueError('ID nguồn trùng hoặc không hợp lệ')`. |
| [34](../ai-service/rag_app/ingestion.py#L34) | `ids.add(source["id"])` | Thêm phần tử hoặc dữ liệu vào đối tượng nhận bằng `ids.add(source['id'])`. |
| [35](../ai-service/rag_app/ingestion.py#L35) | `name = source["filename"]` | Lưu vào `name` phần tử có khóa hoặc chỉ số `'filename'` trong `source`. |
| [36](../ai-service/rag_app/ingestion.py#L36) | `if Path(name).name != name or "/" in name or "\\" in name:` | Chạy nhánh thụt vào bên dưới khi `Path(name).name` khác `name` hoặc `'/'` nằm trong `name` hoặc `'\\'` nằm trong `name`. |
| [37](../ai-service/rag_app/ingestion.py#L37) | `raise ValueError("filename phải là tên file trong data, không phải đường dẫn")` | Dừng đường chạy bình thường và phát lỗi `ValueError('filename phải là tên file trong data, không phải đường dẫn')`. |
| [38–40](../ai-service/rag_app/ingestion.py#L38) | `if source.get("enabled") and ( source.get("role") not in {"knowledge", "structured…` | Chạy nhánh thụt vào bên dưới khi `source.get('enabled')` cho kết quả đúng hoặc tìm được dữ liệu và (`source.get('role')` không nằm trong `{'knowledge', 'structured_food_data'}` hoặc `source.get('segments')` rỗng hoặc sai theo cách Python đánh giá). |
| [41](../ai-service/rag_app/ingestion.py#L41) | `raise ValueError("Chỉ nguồn knowledge có segments đã duyệt được index")` | Dừng đường chạy bình thường và phát lỗi `ValueError('Chỉ nguồn knowledge có segments đã duyệt được index')`. |
| [42](../ai-service/rag_app/ingestion.py#L42) | `return manifest` | Kết thúc hàm và trả `manifest`. |

<a id="ingestion-l45"></a>

### `corpus_fingerprint` ở dòng 45

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [45](../ai-service/rag_app/ingestion.py#L45) | `def corpus_fingerprint(settings: Settings) -> str:` | Tạo dấu nhận diện corpus từ manifest và các file nguồn. Nguồn thay đổi thì dấu nhận diện cũng thay đổi, phục vụ phát hiện index cũ. Khai báo hàm `corpus_fingerprint()`. Đầu vào gồm `settings` là cấu hình dịch vụ. |
| [46](../ai-service/rag_app/ingestion.py#L46) | `"""Check original files and identify all inputs that require rebuilding the index.…` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [47](../ai-service/rag_app/ingestion.py#L47) | `manifest = load_manifest(settings.source_manifest)` | Lưu vào `manifest` kết quả của lời gọi `load_manifest(settings.source_manifest)`. |
| [48–49](../ai-service/rag_app/ingestion.py#L48) | `inputs = {'manifest': manifest, 'chunk_tokens': settings.chunk_tokens,` | Lưu vào `inputs` từ điển có `'manifest'` lấy từ `manifest`, `'chunk_tokens'` lấy từ `settings.chunk_tokens`, `'chunk_overlap'` lấy từ `settings.chunk_overlap`, `'files'` lấy từ `{}`. |
| [50](../ai-service/rag_app/ingestion.py#L50) | `for source in manifest['sources']:` | Lần lượt lấy `source` từ `manifest['sources']` và chạy cùng khối lệnh cho mỗi lượt. |
| [51](../ai-service/rag_app/ingestion.py#L51) | `if not source.get('enabled'):` | Chạy nhánh thụt vào bên dưới khi `source.get('enabled')` rỗng hoặc sai theo cách Python đánh giá. |
| [52](../ai-service/rag_app/ingestion.py#L52) | `continue` | Bỏ phần còn lại của lượt lặp hiện tại và sang phần tử tiếp theo. |
| [53](../ai-service/rag_app/ingestion.py#L53) | `path = ROOT / 'data' / source['filename']` | Lưu vào `path` `ROOT / 'data'` chia cho `source['filename']`. |
| [54](../ai-service/rag_app/ingestion.py#L54) | `if not path.is_file():` | Chạy nhánh thụt vào bên dưới khi `path.is_file()` rỗng hoặc sai theo cách Python đánh giá. |
| [55](../ai-service/rag_app/ingestion.py#L55) | `raise ValueError(f"Thiếu file nguồn {source['id']}: {source['filename']}; kiểm tra…` | Dừng đường chạy bình thường và phát lỗi `ValueError(f"Thiếu file nguồn {source['id']}: {source['filename']}; kiểm tra manifest.")`. |
| [56](../ai-service/rag_app/ingestion.py#L56) | `digest = hashlib.sha256(path.read_bytes()).hexdigest()` | Lưu vào `digest` kết quả của lời gọi `hashlib.sha256(path.read_bytes()).hexdigest()`. |
| [57](../ai-service/rag_app/ingestion.py#L57) | `if source.get('sha256') and digest != source['sha256']:` | Chạy nhánh thụt vào bên dưới khi `source.get('sha256')` cho kết quả đúng hoặc tìm được dữ liệu và `digest` khác `source['sha256']`. |
| [58](../ai-service/rag_app/ingestion.py#L58) | `raise ValueError(f"Nguồn {source['id']} đã đổi; cần đối chiếu nội dung trước khi c…` | Dừng đường chạy bình thường và phát lỗi `ValueError(f"Nguồn {source['id']} đã đổi; cần đối chiếu nội dung trước khi cập nhật SHA256.")`. |
| [59](../ai-service/rag_app/ingestion.py#L59) | `inputs['files'][source['id']] = digest` | Gán `inputs['files'][source['id']]` bằng `digest`. |
| [60](../ai-service/rag_app/ingestion.py#L60) | `if source.get('original_raw_file'):` | Chạy nhánh thụt vào bên dưới khi `source.get('original_raw_file')` cho kết quả đúng hoặc tìm được dữ liệu. |
| [61](../ai-service/rag_app/ingestion.py#L61) | `original_digest = hashlib.sha256(original_source_path(source).read_bytes()).hexdig…` | Lưu vào `original_digest` kết quả của lời gọi `hashlib.sha256(original_source_path(source).read_bytes()).hexdigest()`. |
| [62](../ai-service/rag_app/ingestion.py#L62) | `if original_digest != source['original_sha256']:` | Chạy nhánh thụt vào bên dưới khi `original_digest` khác `source['original_sha256']`. |
| [63](../ai-service/rag_app/ingestion.py#L63) | `raise ValueError('Original source changed: ' + source['id'])` | Dừng đường chạy bình thường và phát lỗi `ValueError('Original source changed: ' + source['id'])`. |
| [64](../ai-service/rag_app/ingestion.py#L64) | `inputs['files'][source['id'] + ':original'] = original_digest` | Gán `inputs['files'][source['id'] + ':original']` bằng `original_digest`. |
| [65](../ai-service/rag_app/ingestion.py#L65) | `return hashlib.sha256(json.dumps(inputs, sort_keys=True, ensure_ascii=False).encod…` | Kết thúc hàm và trả kết quả của lời gọi `hashlib.sha256(json.dumps(inputs, sort_keys=True, ensure_ascii=False).encode()).hexdigest()`. |

<a id="ingestion-l68"></a>

### `clean_text` ở dòng 68

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [68](../ai-service/rag_app/ingestion.py#L68) | `def clean_text(text: str) -> str:` | Chuẩn hóa văn bản trước khi tách đoạn. Chất liệu đầu vào có thể chứa dòng xuống hàng, ký tự lạ hoặc bố cục lấy trực tiếp từ PDF. Khai báo hàm `clean_text()`. Đầu vào gồm `text`. |
| [69](../ai-service/rag_app/ingestion.py#L69) | `text = unicodedata.normalize("NFC", text).replace("\x00", "")` | Lưu vào `text` kết quả tạo bản thay giá trị hoặc thành phần chỉ định, giữ bản gốc qua `unicodedata.normalize('NFC', text).replace('\x00', '')`. |
| [70](../ai-service/rag_app/ingestion.py#L70) | `lines = [re.sub(r"[ \t]+", " ", line).strip() for line in text.splitlines()]` | Lưu vào `lines` danh sách tạo từ giá trị `re.sub('[ \\t]+', ' ', line).strip()` khi duyệt `line` trong `text.splitlines()`. |
| [71](../ai-service/rag_app/ingestion.py#L71) | `# PDF printed page numbers are not content. Never change numerical rules/units.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [72](../ai-service/rag_app/ingestion.py#L72) | `if lines and re.fullmatch(r"\d{1,4}", lines[0]):` | Chạy nhánh thụt vào bên dưới khi `lines` có giá trị được Python coi là đúng và `lines[0]` khớp toàn bộ mẫu `'\\d{1,4}'`. |
| [73](../ai-service/rag_app/ingestion.py#L73) | `lines.pop(0)` | Lấy và loại phần tử hoặc khóa tương ứng bằng `lines.pop(0)`. |
| [74](../ai-service/rag_app/ingestion.py#L74) | `if lines and re.fullmatch(r"\d{1,4}", lines[-1]):` | Chạy nhánh thụt vào bên dưới khi `lines` có giá trị được Python coi là đúng và `lines[-1]` khớp toàn bộ mẫu `'\\d{1,4}'`. |
| [75](../ai-service/rag_app/ingestion.py#L75) | `lines.pop()` | Lấy và loại phần tử hoặc khóa tương ứng bằng `lines.pop()`. |
| [76](../ai-service/rag_app/ingestion.py#L76) | `text = "\n".join(lines)` | Lưu vào `text` kết quả nối các chuỗi bằng dấu phân cách đã chọn qua `'\n'.join(lines)`. |
| [77](../ai-service/rag_app/ingestion.py#L77) | `# One visually verified font defect in this particular guideline.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [78](../ai-service/rag_app/ingestion.py#L78) | `return text.replace("dinh dư ng", "dinh dưỡng")` | Kết thúc hàm và trả kết quả tạo bản thay giá trị hoặc thành phần chỉ định, giữ bản gốc qua `text.replace('dinh dư ng', 'dinh dưỡng')`. |

<a id="ingestion-l81"></a>

### `split_units` ở dòng 81

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [81–83](../ai-service/rag_app/ingestion.py#L81) | `def split_units( lines: list[tuple[str, int]], parent: str` | Khai báo hàm `split_units()`. Đầu vào gồm `lines`, `parent`. |
| [84](../ai-service/rag_app/ingestion.py#L84) | `units = []` | Lưu vào `units` danh sách rỗng. |
| [85](../ai-service/rag_app/ingestion.py#L85) | `current = []` | Lưu vào `current` danh sách rỗng. |
| [86](../ai-service/rag_app/ingestion.py#L86) | `section = parent` | Gán `section` bằng `parent`. |
| [87](../ai-service/rag_app/ingestion.py#L87) | `subsection = parent` | Gán `subsection` bằng `parent`. |
| [88](../ai-service/rag_app/ingestion.py#L88) | `for line, page in lines:` | Lần lượt lấy `(line, page)` từ `lines` và chạy cùng khối lệnh cho mỗi lượt. |
| [89](../ai-service/rag_app/ingestion.py#L89) | `if re.match(r"^5\.2\.\d+\.", line):` | Chạy nhánh thụt vào bên dưới khi `line` bắt đầu khớp mẫu `'^5\\.2\\.\\d+\\.'`. |
| [90](../ai-service/rag_app/ingestion.py#L90) | `if current:` | Chạy nhánh thụt vào bên dưới khi `current` có giá trị được Python coi là đúng. |
| [91](../ai-service/rag_app/ingestion.py#L91) | `units.append((section, current))` | Thêm một phần tử vào cuối danh sách bằng `units.append((section, current))`. |
| [92](../ai-service/rag_app/ingestion.py#L92) | `subsection = line` | Gán `subsection` bằng `line`. |
| [93](../ai-service/rag_app/ingestion.py#L93) | `section = line` | Gán `section` bằng `line`. |
| [94](../ai-service/rag_app/ingestion.py#L94) | `current = [(line, page)]` | Lưu vào `current` danh sách `[(line, page)]`. |
| [95](../ai-service/rag_app/ingestion.py#L95) | `elif re.match(r"^[a-g]\)\s", line) or line == "Trái cây":` | Chạy nhánh thụt vào bên dưới khi `line` bắt đầu khớp mẫu `'^[a-g]\\)\\s'` hoặc `line` bằng `'Trái cây'`. |
| [96](../ai-service/rag_app/ingestion.py#L96) | `if current:` | Chạy nhánh thụt vào bên dưới khi `current` có giá trị được Python coi là đúng. |
| [97](../ai-service/rag_app/ingestion.py#L97) | `units.append((section, current))` | Thêm một phần tử vào cuối danh sách bằng `units.append((section, current))`. |
| [98](../ai-service/rag_app/ingestion.py#L98) | `section = subsection + " / " + line` | Lưu vào `section` `subsection + ' / '` cộng hoặc nối với `line`. |
| [99](../ai-service/rag_app/ingestion.py#L99) | `current = [(line, page)]` | Lưu vào `current` danh sách `[(line, page)]`. |
| [100](../ai-service/rag_app/ingestion.py#L100) | `else:` | Chạy nhánh này khi điều kiện hoặc các nhánh ở trên không chọn khối khác. |
| [101](../ai-service/rag_app/ingestion.py#L101) | `current.append((line, page))` | Thêm một phần tử vào cuối danh sách bằng `current.append((line, page))`. |
| [102](../ai-service/rag_app/ingestion.py#L102) | `if current:` | Chạy nhánh thụt vào bên dưới khi `current` có giá trị được Python coi là đúng. |
| [103](../ai-service/rag_app/ingestion.py#L103) | `units.append((section, current))` | Thêm một phần tử vào cuối danh sách bằng `units.append((section, current))`. |
| [104](../ai-service/rag_app/ingestion.py#L104) | `return units` | Kết thúc hàm và trả `units`. |

<a id="ingestion-l107"></a>

### `chunk_unit` ở dòng 107

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [107](../ai-service/rag_app/ingestion.py#L107) | `def chunk_unit(text: str, limit: int, overlap: int) -> list[str]:` | Chia các phần dài thành đoạn trong giới hạn và giữ một phần nối giữa hai đoạn. Điều này giúp một câu gần mép đoạn vẫn có ngữ cảnh khi được tìm lại. Khai báo hàm `chunk_unit()`. Đầu vào gồm `text`, `limit`, `overlap`. |
| [108](../ai-service/rag_app/ingestion.py#L108) | `"""Token windows within a section, never splitting UTF-8 characters."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [109](../ai-service/rag_app/ingestion.py#L109) | `encoding = tiktoken.get_encoding("cl100k_base")` | Lưu vào `encoding` kết quả của lời gọi `tiktoken.get_encoding('cl100k_base')`. |
| [110](../ai-service/rag_app/ingestion.py#L110) | `tokens = encoding.encode(text)` | Lưu vào `tokens` kết quả của lời gọi `encoding.encode(text)`. |
| [111](../ai-service/rag_app/ingestion.py#L111) | `result = []` | Lưu vào `result` danh sách rỗng. |
| [112](../ai-service/rag_app/ingestion.py#L112) | `start = 0` | Lưu vào `start` `0`. |
| [113](../ai-service/rag_app/ingestion.py#L113) | `while start < len(tokens):` | Lặp khối bên dưới trong khi `start` nhỏ hơn `len(tokens)`. |
| [114](../ai-service/rag_app/ingestion.py#L114) | `end = min(start + limit, len(tokens))` | Lưu vào `end` kết quả của lời gọi `min(start + limit, len(tokens))`. |
| [115](../ai-service/rag_app/ingestion.py#L115) | `# Adjust boundaries to complete code points instead of emitting replacement chars.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [116](../ai-service/rag_app/ingestion.py#L116) | `while end > start:` | Lặp khối bên dưới trong khi `end` lớn hơn `start`. |
| [117](../ai-service/rag_app/ingestion.py#L117) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [118](../ai-service/rag_app/ingestion.py#L118) | `piece = encoding.decode_bytes(tokens[start:end]).decode("utf-8")` | Lưu vào `piece` kết quả của lời gọi `encoding.decode_bytes(tokens[start:end]).decode('utf-8')`. |
| [119](../ai-service/rag_app/ingestion.py#L119) | `if len(encoding.encode(piece.strip())) > limit:` | Chạy nhánh thụt vào bên dưới khi `len(encoding.encode(piece.strip()))` lớn hơn `limit`. |
| [120](../ai-service/rag_app/ingestion.py#L120) | `end -= 1` | Cập nhật ngay `end` bằng cách trừ hoặc loại các phần tử trong `1`. |
| [121](../ai-service/rag_app/ingestion.py#L121) | `continue` | Bỏ phần còn lại của lượt lặp hiện tại và sang phần tử tiếp theo. |
| [122](../ai-service/rag_app/ingestion.py#L122) | `break` | Thoát vòng lặp đang chứa lệnh này. |
| [123](../ai-service/rag_app/ingestion.py#L123) | `except UnicodeDecodeError:` | Đón lỗi `UnicodeDecodeError`, rồi chạy phần xử lý bên dưới. |
| [124](../ai-service/rag_app/ingestion.py#L124) | `end -= 1` | Cập nhật ngay `end` bằng cách trừ hoặc loại các phần tử trong `1`. |
| [125](../ai-service/rag_app/ingestion.py#L125) | `if end == start:` | Chạy nhánh thụt vào bên dưới khi `end` bằng `start`. |
| [126](../ai-service/rag_app/ingestion.py#L126) | `raise ValueError("Không thể chia token Unicode")` | Dừng đường chạy bình thường và phát lỗi `ValueError('Không thể chia token Unicode')`. |
| [127–129](../ai-service/rag_app/ingestion.py#L127) | `if end < len(tokens):` | Chạy nhánh thụt vào bên dưới khi `end` nhỏ hơn `len(tokens)`. |
| [130](../ai-service/rag_app/ingestion.py#L130) | `boundaries = [m.end() for m in re.finditer(r"\n\|(?<=[.!?])\s+", piece)]` | Lưu vào `boundaries` danh sách tạo từ giá trị `m.end()` khi duyệt `m` trong `re.finditer('\\n\|(?<=[.!?])\\s+', piece)`. |
| [131](../ai-service/rag_app/ingestion.py#L131) | `viable = [b for b in boundaries if b >= len(piece) // 2]` | Lưu vào `viable` danh sách tạo từ giá trị `b` khi duyệt `b` trong `boundaries` và chỉ lấy phần thỏa `b` lớn hơn hoặc bằng `len(piece) // 2`. |
| [132](../ai-service/rag_app/ingestion.py#L132) | `if not viable:` | Chạy nhánh thụt vào bên dưới khi `viable` rỗng hoặc sai theo cách Python đánh giá. |
| [133–134](../ai-service/rag_app/ingestion.py#L133) | `viable = [m.start() for m in re.finditer(r"\s+", piece)` | Lưu vào `viable` danh sách tạo từ giá trị `m.start()` khi duyệt `m` trong `re.finditer('\\s+', piece)` và chỉ lấy phần thỏa `m.start()` lớn hơn hoặc bằng `len(piece) // 2`. |
| [135](../ai-service/rag_app/ingestion.py#L135) | `if viable:` | Chạy nhánh thụt vào bên dưới khi `viable` có giá trị được Python coi là đúng. |
| [136](../ai-service/rag_app/ingestion.py#L136) | `piece = piece[:viable[-1]]` | Lưu vào `piece` phần cắt `:viable[-1]` của `piece`. |
| [137](../ai-service/rag_app/ingestion.py#L137) | `end = start + len(encoding.encode(piece))` | Lưu vào `end` `start` cộng hoặc nối với `len(encoding.encode(piece))`. |
| [138](../ai-service/rag_app/ingestion.py#L138) | `if piece.strip():` | Chạy nhánh thụt vào bên dưới khi `piece.strip()` cho kết quả đúng hoặc tìm được dữ liệu. |
| [139](../ai-service/rag_app/ingestion.py#L139) | `result.append(piece.strip())` | Thêm một phần tử vào cuối danh sách bằng `result.append(piece.strip())`. |
| [140](../ai-service/rag_app/ingestion.py#L140) | `if end == len(tokens):` | Chạy nhánh thụt vào bên dưới khi `end` bằng `len(tokens)`. |
| [141](../ai-service/rag_app/ingestion.py#L141) | `break` | Thoát vòng lặp đang chứa lệnh này. |
| [142](../ai-service/rag_app/ingestion.py#L142) | `next_start = max(start + 1, end - overlap)` | Lưu vào `next_start` kết quả của lời gọi `max(start + 1, end - overlap)`. |
| [143](../ai-service/rag_app/ingestion.py#L143) | `while next_start < end:` | Lặp khối bên dưới trong khi `next_start` nhỏ hơn `end`. |
| [144](../ai-service/rag_app/ingestion.py#L144) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [145](../ai-service/rag_app/ingestion.py#L145) | `prefix = encoding.decode_bytes(tokens[:next_start]).decode("utf-8")` | Lưu vào `prefix` kết quả của lời gọi `encoding.decode_bytes(tokens[:next_start]).decode('utf-8')`. |
| [146](../ai-service/rag_app/ingestion.py#L146) | `suffix = encoding.decode_bytes(tokens[next_start:end]).decode("utf-8")` | Lưu vào `suffix` kết quả của lời gọi `encoding.decode_bytes(tokens[next_start:end]).decode('utf-8')`. |
| [147](../ai-service/rag_app/ingestion.py#L147) | `if not prefix or not suffix or prefix[-1].isspace() or suffix[0].isspace():` | Chạy nhánh thụt vào bên dưới khi `prefix` rỗng hoặc sai theo cách Python đánh giá hoặc `suffix` rỗng hoặc sai theo cách Python đánh giá hoặc `prefix[-1].isspace()` cho kết quả đúng hoặc tìm được dữ liệu hoặc `suffix[0].isspace()` cho kết quả đúng hoặc tìm được dữ liệu. |
| [148](../ai-service/rag_app/ingestion.py#L148) | `break` | Thoát vòng lặp đang chứa lệnh này. |
| [149](../ai-service/rag_app/ingestion.py#L149) | `next_start += 1` | Cập nhật ngay `next_start` bằng cách cộng hoặc nối với `1`. |
| [150](../ai-service/rag_app/ingestion.py#L150) | `except UnicodeDecodeError:` | Đón lỗi `UnicodeDecodeError`, rồi chạy phần xử lý bên dưới. |
| [151](../ai-service/rag_app/ingestion.py#L151) | `next_start += 1` | Cập nhật ngay `next_start` bằng cách cộng hoặc nối với `1`. |
| [152](../ai-service/rag_app/ingestion.py#L152) | `start = next_start` | Gán `start` bằng `next_start`. |
| [153](../ai-service/rag_app/ingestion.py#L153) | `return result` | Kết thúc hàm và trả `result`. |

<a id="ingestion-l156"></a>

### `build_chunks` ở dòng 156

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [156](../ai-service/rag_app/ingestion.py#L156) | `def build_chunks(settings: Settings) -> tuple[list[Chunk], dict]:` | Đi qua các nguồn bật trong manifest, chọn bộ đọc phù hợp và gắn chi tiết vị trí. Trả danh sách đoạn và báo cáo nạp cho CLI. Khai báo hàm `build_chunks()`. Đầu vào gồm `settings` là cấu hình dịch vụ. |
| [157](../ai-service/rag_app/ingestion.py#L157) | `fingerprint = corpus_fingerprint(settings)` | Lưu vào `fingerprint` kết quả của lời gọi `corpus_fingerprint(settings)`. |
| [158](../ai-service/rag_app/ingestion.py#L158) | `manifest = load_manifest(settings.source_manifest)` | Lưu vào `manifest` kết quả của lời gọi `load_manifest(settings.source_manifest)`. |
| [159](../ai-service/rag_app/ingestion.py#L159) | `encoding = tiktoken.get_encoding("cl100k_base")` | Lưu vào `encoding` kết quả của lời gọi `tiktoken.get_encoding('cl100k_base')`. |
| [160](../ai-service/rag_app/ingestion.py#L160) | `chunks = []` | Lưu vào `chunks` danh sách rỗng. |
| [161](../ai-service/rag_app/ingestion.py#L161) | `reports = []` | Lưu vào `reports` danh sách rỗng. |
| [162](../ai-service/rag_app/ingestion.py#L162) | `for source in manifest["sources"]:` | Lần lượt lấy `source` từ `manifest['sources']` và chạy cùng khối lệnh cho mỗi lượt. |
| [163](../ai-service/rag_app/ingestion.py#L163) | `if not source.get("enabled"):` | Chạy nhánh thụt vào bên dưới khi `source.get('enabled')` rỗng hoặc sai theo cách Python đánh giá. |
| [164](../ai-service/rag_app/ingestion.py#L164) | `continue` | Bỏ phần còn lại của lượt lặp hiện tại và sang phần tử tiếp theo. |
| [165](../ai-service/rag_app/ingestion.py#L165) | `path = (ROOT / "data" / source["filename"]).resolve()` | Lưu vào `path` kết quả của lời gọi `(ROOT / 'data' / source['filename']).resolve()`. |
| [166](../ai-service/rag_app/ingestion.py#L166) | `if not path.is_relative_to((ROOT / "data").resolve()):` | Chạy nhánh thụt vào bên dưới khi `path.is_relative_to((ROOT / 'data').resolve())` rỗng hoặc sai theo cách Python đánh giá. |
| [167](../ai-service/rag_app/ingestion.py#L167) | `raise ValueError("Nguồn nằm ngoài data")` | Dừng đường chạy bình thường và phát lỗi `ValueError('Nguồn nằm ngoài data')`. |
| [168](../ai-service/rag_app/ingestion.py#L168) | `digest = hashlib.sha256(path.read_bytes()).hexdigest()` | Lưu vào `digest` kết quả của lời gọi `hashlib.sha256(path.read_bytes()).hexdigest()`. |
| [169](../ai-service/rag_app/ingestion.py#L169) | `if source.get("sha256") and digest != source["sha256"]:` | Chạy nhánh thụt vào bên dưới khi `source.get('sha256')` cho kết quả đúng hoặc tìm được dữ liệu và `digest` khác `source['sha256']`. |
| [170](../ai-service/rag_app/ingestion.py#L170) | `raise ValueError(f"PDF {source['id']} đã đổi; cần duyệt lại manifest")` | Dừng đường chạy bình thường và phát lỗi `ValueError(f"PDF {source['id']} đã đổi; cần duyệt lại manifest")`. |
| [171](../ai-service/rag_app/ingestion.py#L171) | `if source['id']=='vtn-fct-2007':` | Chạy nhánh thụt vào bên dưới khi `source['id']` bằng `'vtn-fct-2007'`. |
| [172](../ai-service/rag_app/ingestion.py#L172) | `from rag_app.food_data import verify_fct` | Lấy `verify_fct` từ [`food_data.py`](../ai-service/rag_app/food_data.py) để các đoạn bên dưới gọi trực tiếp. |
| [173](../ai-service/rag_app/ingestion.py#L173) | `folder=ROOT/'data/structured/fct2007'` | Lưu vào `folder` `ROOT` chia cho `'data/structured/fct2007'`. |
| [174](../ai-service/rag_app/ingestion.py#L174) | `audit=verify_fct(folder)` | Lưu vào `audit` kết quả của lời gọi `verify_fct(folder)`. |
| [175](../ai-service/rag_app/ingestion.py#L175) | `if audit['source_sha256']!=digest or audit['food_records']!=526 or audit['issues']:` | Chạy nhánh thụt vào bên dưới khi `audit['source_sha256']` khác `digest` hoặc `audit['food_records']` khác `526` hoặc `audit['issues']` có giá trị được Python coi là đúng. |
| [176](../ai-service/rag_app/ingestion.py#L176) | `raise ValueError('FCT chưa vượt kiểm tra trích bảng; chạy scripts/extract_fct2007.…` | Dừng đường chạy bình thường và phát lỗi `ValueError('FCT chưa vượt kiểm tra trích bảng; chạy scripts/extract_fct2007.py')`. |
| [177](../ai-service/rag_app/ingestion.py#L177) | `pages=json.loads((folder/'pages.json').read_text(encoding='utf-8'))` | Lưu vào `pages` kết quả của lời gọi `json.loads((folder / 'pages.json').read_text(encoding='utf-8'))`. |
| [178](../ai-service/rag_app/ingestion.py#L178) | `before=len(chunks)` | Lưu vào `before` kết quả đếm số phần tử hoặc số ký tự qua `len(chunks)`. |
| [179](../ai-service/rag_app/ingestion.py#L179) | `for page in pages:` | Lần lượt lấy `page` từ `pages` và chạy cùng khối lệnh cho mỗi lượt. |
| [180](../ai-service/rag_app/ingestion.py#L180) | `if page['kind']=='food_record':` | Chạy nhánh thụt vào bên dưới khi `page['kind']` bằng `'food_record'`. |
| [181](../ai-service/rag_app/ingestion.py#L181) | `continue` | Bỏ phần còn lại của lượt lặp hiện tại và sang phần tử tiếp theo. |
| [182](../ai-service/rag_app/ingestion.py#L182) | `for i,piece in enumerate(chunk_unit(page['text'],settings.chunk_tokens,settings.ch…` | Lần lượt lấy `(i, piece)` từ `enumerate(chunk_unit(page['text'], settings.chunk_tokens, settings.chunk_overlap))` và chạy cùng khối lệnh cho mỗi lượt. |
| [183–187](../ai-service/rag_app/ingestion.py#L183) | `chunks.append(Chunk(id=hashlib.sha256(f"fct:{digest}:{page['page']}:{i}:{piece}".e…` | Thêm một phần tử vào cuối danh sách bằng `chunks.append(Chunk(id=hashlib.sha256(f"fct:{digest}:{page['page']}:{i}:{piece}".encode()).hexdiges…`. |
| [188–190](../ai-service/rag_app/ingestion.py#L188) | `reports.append({'source_id':source['id'],'sha256':digest,'chunks':len(chunks)-befo…` | Thêm một phần tử vào cuối danh sách bằng `reports.append({'source_id': source['id'], 'sha256': digest, 'chunks': len(chunks) - before, 'all_p…`. |
| [191](../ai-service/rag_app/ingestion.py#L191) | `continue` | Bỏ phần còn lại của lượt lặp hiện tại và sang phần tử tiếp theo. |
| [192](../ai-service/rag_app/ingestion.py#L192) | `if source.get("format") == "docx":` | Chạy nhánh thụt vào bên dưới khi `source.get('format')` bằng `'docx'`. |
| [193](../ai-service/rag_app/ingestion.py#L193) | `doc_chunks, details = build_docx_chunks(path, source, settings, digest)` | Lưu vào `(doc_chunks, details)` kết quả của lời gọi `build_docx_chunks(path, source, settings, digest)`. |
| [194](../ai-service/rag_app/ingestion.py#L194) | `chunks.extend(doc_chunks)` | Nối nhiều phần tử vào danh sách bằng `chunks.extend(doc_chunks)`. |
| [195–196](../ai-service/rag_app/ingestion.py#L195) | `reports.append({"source_id": source["id"], "sha256": digest,` | Thêm một phần tử vào cuối danh sách bằng `reports.append({'source_id': source['id'], 'sha256': digest, 'chunks': len(doc_chunks), 'format': '…`. |
| [197](../ai-service/rag_app/ingestion.py#L197) | `continue` | Bỏ phần còn lại của lượt lặp hiện tại và sang phần tử tiếp theo. |
| [198](../ai-service/rag_app/ingestion.py#L198) | `if source.get('format') == 'curated':` | Chạy nhánh thụt vào bên dưới khi `source.get('format')` bằng `'curated'`. |
| [199](../ai-service/rag_app/ingestion.py#L199) | `prepared=json.loads(path.read_text(encoding='utf-8'))` | Lưu vào `prepared` kết quả của lời gọi `json.loads(path.read_text(encoding='utf-8'))`. |
| [200](../ai-service/rag_app/ingestion.py#L200) | `if prepared.get('source_id')!=source['id'] or prepared.get('original_sha256')!=sou…` | Chạy nhánh thụt vào bên dưới khi `prepared.get('source_id')` khác `source['id']` hoặc `prepared.get('original_sha256')` khác `source['original_sha256']`. |
| [201](../ai-service/rag_app/ingestion.py#L201) | `raise ValueError('Curated provenance mismatch: '+source['id'])` | Dừng đường chạy bình thường và phát lỗi `ValueError('Curated provenance mismatch: ' + source['id'])`. |
| [202](../ai-service/rag_app/ingestion.py#L202) | `original=original_source_path(source)` | Lưu vào `original` kết quả của lời gọi `original_source_path(source)`. |
| [203](../ai-service/rag_app/ingestion.py#L203) | `if not original.is_relative_to((ROOT/'data/collected').resolve()) or hashlib.sha25…` | Chạy nhánh thụt vào bên dưới khi `original.is_relative_to((ROOT / 'data/collected').resolve())` rỗng hoặc sai theo cách Python đánh giá hoặc `hashlib.sha256(original.read_bytes()).hexdigest()` khác `source['original_sha256']`. |
| [204](../ai-service/rag_app/ingestion.py#L204) | `raise ValueError('Curated original source changed: '+source['id'])` | Dừng đường chạy bình thường và phát lỗi `ValueError('Curated original source changed: ' + source['id'])`. |
| [205](../ai-service/rag_app/ingestion.py#L205) | `before=len(chunks)` | Lưu vào `before` kết quả đếm số phần tử hoặc số ký tự qua `len(chunks)`. |
| [206](../ai-service/rag_app/ingestion.py#L206) | `for segment in prepared['segments']:` | Lần lượt lấy `segment` từ `prepared['segments']` và chạy cùng khối lệnh cho mỗi lượt. |
| [207](../ai-service/rag_app/ingestion.py#L207) | `if not segment.get('locators') or not segment.get('text','').strip():` | Chạy nhánh thụt vào bên dưới khi `segment.get('locators')` rỗng hoặc sai theo cách Python đánh giá hoặc `segment.get('text', '').strip()` rỗng hoặc sai theo cách Python đánh giá. |
| [208](../ai-service/rag_app/ingestion.py#L208) | `raise ValueError('Curated segment missing source locator/text')` | Dừng đường chạy bình thường và phát lỗi `ValueError('Curated segment missing source locator/text')`. |
| [209](../ai-service/rag_app/ingestion.py#L209) | `for i,piece in enumerate(chunk_unit(segment['text'],settings.chunk_tokens,settings…` | Lần lượt lấy `(i, piece)` từ `enumerate(chunk_unit(segment['text'], settings.chunk_tokens, settings.chunk_overlap))` và chạy cùng khối lệnh cho mỗi lượt. |
| [210–215](../ai-service/rag_app/ingestion.py#L210) | `chunks.append(Chunk(id=hashlib.sha256((source['id']+digest+segment['section']+str(…` | Thêm một phần tử vào cuối danh sách bằng `chunks.append(Chunk(id=hashlib.sha256((source['id'] + digest + segment['section'] + str(i) + piece)…`. |
| [216–217](../ai-service/rag_app/ingestion.py#L216) | `reports.append({'source_id':source['id'],'sha256':digest,'chunks':len(chunks)-befo…` | Thêm một phần tử vào cuối danh sách bằng `reports.append({'source_id': source['id'], 'sha256': digest, 'chunks': len(chunks) - before, 'forma…`. |
| [218](../ai-service/rag_app/ingestion.py#L218) | `continue` | Bỏ phần còn lại của lượt lặp hiện tại và sang phần tử tiếp theo. |
| [219](../ai-service/rag_app/ingestion.py#L219) | `reader = PdfReader(path)` | Lưu vào `reader` đối tượng `PdfReader(path)`. |
| [220](../ai-service/rag_app/ingestion.py#L220) | `if len(reader.pages) != source.get("expected_pages", len(reader.pages)):` | Chạy nhánh thụt vào bên dưới khi `len(reader.pages)` khác `source.get('expected_pages', len(reader.pages))`. |
| [221](../ai-service/rag_app/ingestion.py#L221) | `raise ValueError(f"Số trang {source['id']} thay đổi; cần duyệt lại phạm vi")` | Dừng đường chạy bình thường và phát lỗi `ValueError(f"Số trang {source['id']} thay đổi; cần duyệt lại phạm vi")`. |
| [222](../ai-service/rag_app/ingestion.py#L222) | `count_before = len(chunks)` | Lưu vào `count_before` kết quả đếm số phần tử hoặc số ký tự qua `len(chunks)`. |
| [223](../ai-service/rag_app/ingestion.py#L223) | `for segment in source["segments"]:` | Lần lượt lấy `segment` từ `source['segments']` và chạy cùng khối lệnh cho mỗi lượt. |
| [224](../ai-service/rag_app/ingestion.py#L224) | `lines: list[tuple[str, int]] = []` | Khai báo `lines` kiểu `list[tuple[str, int]]`, đặt giá trị hoặc quy tắc mặc định từ danh sách rỗng. |
| [225](../ai-service/rag_app/ingestion.py#L225) | `for page in segment["pages"]:` | Lần lượt lấy `page` từ `segment['pages']` và chạy cùng khối lệnh cho mỗi lượt. |
| [226](../ai-service/rag_app/ingestion.py#L226) | `if page < 1 or page > len(reader.pages):` | Chạy nhánh thụt vào bên dưới khi `page` nhỏ hơn `1` hoặc `page` lớn hơn `len(reader.pages)`. |
| [227](../ai-service/rag_app/ingestion.py#L227) | `raise ValueError("Trang ngoài PDF")` | Dừng đường chạy bình thường và phát lỗi `ValueError('Trang ngoài PDF')`. |
| [228–234](../ai-service/rag_app/ingestion.py#L228) | `text = clean_text( reader.pages[page - 1].extract_text(` | Lưu vào `text` kết quả của lời gọi `clean_text(reader.pages[page - 1].extract_text(extraction_mode=source.get('extraction_mode', 'plain…`. |
| [235](../ai-service/rag_app/ingestion.py#L235) | `if len(text.strip()) < 80:` | Chạy nhánh thụt vào bên dưới khi `len(text.strip())` nhỏ hơn `80`. |
| [236–238](../ai-service/rag_app/ingestion.py#L236) | `raise ValueError( f"{source['id']} trang {page}: text quá ít; cần OCR/rà soát, khô…` | Dừng đường chạy bình thường và phát lỗi `ValueError(f"{source['id']} trang {page}: text quá ít; cần OCR/rà soát, không index im lặng")`. |
| [239](../ai-service/rag_app/ingestion.py#L239) | `lines.extend((line, page) for line in text.splitlines() if line)` | Nối nhiều phần tử vào danh sách bằng `lines.extend(((line, page) for line in text.splitlines() if line))`. |
| [240](../ai-service/rag_app/ingestion.py#L240) | `# Anchor markers must match; failure is explicit, never fall back to the whole pag…` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [241](../ai-service/rag_app/ingestion.py#L241) | `joined = "\n".join(line for line, _ in lines)` | Lưu vào `joined` kết quả nối các chuỗi bằng dấu phân cách đã chọn qua `'\n'.join((line for line, _ in lines))`. |
| [242–244](../ai-service/rag_app/ingestion.py#L242) | `start_match = ( re.search(segment["start_regex"], joined) if segment.get("start_re…` | Lưu vào `start_match` `re.search(segment['start_regex'], joined)` khi `segment.get('start_regex')` cho kết quả đúng hoặc tìm được dữ liệu, ngược lại lấy `None`. |
| [245–247](../ai-service/rag_app/ingestion.py#L245) | `end_match = ( re.search(segment["end_regex"], joined) if segment.get("end_regex")…` | Lưu vào `end_match` `re.search(segment['end_regex'], joined)` khi `segment.get('end_regex')` cho kết quả đúng hoặc tìm được dữ liệu, ngược lại lấy `None`. |
| [248](../ai-service/rag_app/ingestion.py#L248) | `if segment.get("start_regex") and start_match is None:` | Chạy nhánh thụt vào bên dưới khi `segment.get('start_regex')` cho kết quả đúng hoặc tìm được dữ liệu và `start_match` chính là `None`. |
| [249](../ai-service/rag_app/ingestion.py#L249) | `raise ValueError("Không tìm thấy mốc đầu mục đã duyệt")` | Dừng đường chạy bình thường và phát lỗi `ValueError('Không tìm thấy mốc đầu mục đã duyệt')`. |
| [250](../ai-service/rag_app/ingestion.py#L250) | `if segment.get("end_regex") and end_match is None:` | Chạy nhánh thụt vào bên dưới khi `segment.get('end_regex')` cho kết quả đúng hoặc tìm được dữ liệu và `end_match` chính là `None`. |
| [251](../ai-service/rag_app/ingestion.py#L251) | `raise ValueError("Không tìm thấy mốc cuối mục đã duyệt")` | Dừng đường chạy bình thường và phát lỗi `ValueError('Không tìm thấy mốc cuối mục đã duyệt')`. |
| [252](../ai-service/rag_app/ingestion.py#L252) | `start_line = joined[: start_match.start()].count("\n") if start_match else 0` | Lưu vào `start_line` `joined[:start_match.start()].count('\n')` khi `start_match` có giá trị được Python coi là đúng, ngược lại lấy `0`. |
| [253](../ai-service/rag_app/ingestion.py#L253) | `end_line = joined[: end_match.start()].count("\n") if end_match else len(lines)` | Lưu vào `end_line` `joined[:end_match.start()].count('\n')` khi `end_match` có giá trị được Python coi là đúng, ngược lại lấy `len(lines)`. |
| [254](../ai-service/rag_app/ingestion.py#L254) | `if end_line <= start_line:` | Chạy nhánh thụt vào bên dưới khi `end_line` nhỏ hơn hoặc bằng `start_line`. |
| [255](../ai-service/rag_app/ingestion.py#L255) | `raise ValueError("Mốc đầu/cuối sai thứ tự")` | Dừng đường chạy bình thường và phát lỗi `ValueError('Mốc đầu/cuối sai thứ tự')`. |
| [256](../ai-service/rag_app/ingestion.py#L256) | `selected = lines[start_line:end_line]` | Lưu vào `selected` phần cắt `start_line:end_line` của `lines`. |
| [257](../ai-service/rag_app/ingestion.py#L257) | `for section, unit_lines in split_units(selected, segment["section"]):` | Lần lượt lấy `(section, unit_lines)` từ `split_units(selected, segment['section'])` và chạy cùng khối lệnh cho mỗi lượt. |
| [258](../ai-service/rag_app/ingestion.py#L258) | `text = "\n".join(line for line, _ in unit_lines)` | Lưu vào `text` kết quả nối các chuỗi bằng dấu phân cách đã chọn qua `'\n'.join((line for line, _ in unit_lines))`. |
| [259](../ai-service/rag_app/ingestion.py#L259) | `if len(encoding.encode(text)) < 30:` | Chạy nhánh thụt vào bên dưới khi `len(encoding.encode(text))` nhỏ hơn `30`. |
| [260](../ai-service/rag_app/ingestion.py#L260) | `continue # Heading-only units carry no answer evidence.` | Bỏ phần còn lại của lượt lặp hiện tại và sang phần tử tiếp theo. |
| [261](../ai-service/rag_app/ingestion.py#L261) | `char_pages = []` | Lưu vào `char_pages` danh sách rỗng. |
| [262](../ai-service/rag_app/ingestion.py#L262) | `for line, page in unit_lines:` | Lần lượt lấy `(line, page)` từ `unit_lines` và chạy cùng khối lệnh cho mỗi lượt. |
| [263](../ai-service/rag_app/ingestion.py#L263) | `char_pages.extend([page] * (len(line) + 1))` | Nối nhiều phần tử vào danh sách bằng `char_pages.extend([page] * (len(line) + 1))`. |
| [264](../ai-service/rag_app/ingestion.py#L264) | `cursor = 0` | Lưu vào `cursor` `0`. |
| [265–267](../ai-service/rag_app/ingestion.py#L265) | `for n, piece in enumerate( chunk_unit(text, settings.chunk_tokens, settings.chunk_…` | Lần lượt lấy `(n, piece)` từ `enumerate(chunk_unit(text, settings.chunk_tokens, settings.chunk_overlap))` và chạy cùng khối lệnh cho mỗi lượt. |
| [268](../ai-service/rag_app/ingestion.py#L268) | `position = text.find(piece, cursor)` | Lưu vào `position` kết quả của lời gọi `text.find(piece, cursor)`. |
| [269](../ai-service/rag_app/ingestion.py#L269) | `if position < 0:` | Chạy nhánh thụt vào bên dưới khi `position` nhỏ hơn `0`. |
| [270](../ai-service/rag_app/ingestion.py#L270) | `raise ValueError("Không ánh xạ được chunk về trang gốc")` | Dừng đường chạy bình thường và phát lỗi `ValueError('Không ánh xạ được chunk về trang gốc')`. |
| [271](../ai-service/rag_app/ingestion.py#L271) | `pages = sorted(set(char_pages[position : position + len(piece)]))` | Lưu vào `pages` kết quả tạo danh sách sắp xếp mới qua `sorted(set(char_pages[position:position + len(piece)]))`. |
| [272](../ai-service/rag_app/ingestion.py#L272) | `cursor = position + 1` | Lưu vào `cursor` `position` cộng với `1`. |
| [273–275](../ai-service/rag_app/ingestion.py#L273) | `chunk_id = hashlib.sha256( (source["id"] + digest + section + str(n) + piece).enco…` | Lưu vào `chunk_id` phần cắt `:24` của `hashlib.sha256((source['id'] + digest + section + str(n) + piece).enc…`. |
| [276–295](../ai-service/rag_app/ingestion.py#L276) | `chunks.append( Chunk(` | Thêm một phần tử vào cuối danh sách bằng `chunks.append(Chunk(id=chunk_id, source_id=source['id'], title=source['title'], text=piece, section…`. |
| [296–298](../ai-service/rag_app/ingestion.py#L296) | `reports.append( {"source_id": source["id"], "sha256": digest, "chunks": len(chunks…` | Thêm một phần tử vào cuối danh sách bằng `reports.append({'source_id': source['id'], 'sha256': digest, 'chunks': len(chunks) - count_before})`. |
| [299](../ai-service/rag_app/ingestion.py#L299) | `if not chunks:` | Chạy nhánh thụt vào bên dưới khi `chunks` rỗng hoặc sai theo cách Python đánh giá. |
| [300](../ai-service/rag_app/ingestion.py#L300) | `raise ValueError("Corpus không có chunk; cần ít nhất một nguồn knowledge được duyệ…` | Dừng đường chạy bình thường và phát lỗi `ValueError('Corpus không có chunk; cần ít nhất một nguồn knowledge được duyệt')`. |
| [301–309](../ai-service/rag_app/ingestion.py#L301) | `return chunks, { "corpus_fingerprint": fingerprint,` | Kết thúc hàm và trả bộ giá trị `(chunks, {'corpus_fingerprint': fingerprint, 'enabled_sources': len(reports), 'chunk_count': len(chunks)…`. |

<a id="ingestion-l312"></a>

### `build_docx_chunks` ở dòng 312

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [312](../ai-service/rag_app/ingestion.py#L312) | `def build_docx_chunks(path, source, settings, digest):` | Dựng chunk từ các đoạn và bảng Word, gắn locator để người dùng mở đúng mục khi xem nguồn. Khai báo hàm `build_docx_chunks()`. Đầu vào gồm `path`, `source`, `settings` là cấu hình dịch vụ, `digest`. |
| [313](../ai-service/rag_app/ingestion.py#L313) | `blocks, details = prepare_docx(path, source)` | Lưu vào `(blocks, details)` kết quả của lời gọi `prepare_docx(path, source)`. |
| [314](../ai-service/rag_app/ingestion.py#L314) | `headings = set(source.get("headings", []))` | Lưu vào `headings` kết quả bật tín hiệu hoặc đặt giá trị tùy đối tượng nhận qua `set(source.get('headings', []))`. |
| [315](../ai-service/rag_app/ingestion.py#L315) | `units, current, section = [], [], source["title"]` | Lưu vào `(units, current, section)` bộ giá trị `([], [], source['title'])`. |
| [316](../ai-service/rag_app/ingestion.py#L316) | `for block in blocks:` | Lần lượt lấy `block` từ `blocks` và chạy cùng khối lệnh cho mỗi lượt. |
| [317](../ai-service/rag_app/ingestion.py#L317) | `if block["text"] in headings or "table_title" in block:` | Chạy nhánh thụt vào bên dưới khi `block['text']` nằm trong `headings` hoặc `'table_title'` nằm trong `block`. |
| [318](../ai-service/rag_app/ingestion.py#L318) | `if current:` | Chạy nhánh thụt vào bên dưới khi `current` có giá trị được Python coi là đúng. |
| [319](../ai-service/rag_app/ingestion.py#L319) | `units.append((section, current))` | Thêm một phần tử vào cuối danh sách bằng `units.append((section, current))`. |
| [320](../ai-service/rag_app/ingestion.py#L320) | `section = block.get("table_title", block["text"])` | Lưu vào `section` giá trị của khóa `'table_title'` trong `block`, dùng `block['text']` nếu thiếu khóa. |
| [321](../ai-service/rag_app/ingestion.py#L321) | `current = [block]` | Lưu vào `current` danh sách `[block]`. |
| [322](../ai-service/rag_app/ingestion.py#L322) | `else:` | Chạy nhánh này khi điều kiện hoặc các nhánh ở trên không chọn khối khác. |
| [323](../ai-service/rag_app/ingestion.py#L323) | `current.append(block)` | Thêm một phần tử vào cuối danh sách bằng `current.append(block)`. |
| [324](../ai-service/rag_app/ingestion.py#L324) | `if current:` | Chạy nhánh thụt vào bên dưới khi `current` có giá trị được Python coi là đúng. |
| [325](../ai-service/rag_app/ingestion.py#L325) | `units.append((section, current))` | Thêm một phần tử vào cuối danh sách bằng `units.append((section, current))`. |
| [326](../ai-service/rag_app/ingestion.py#L326) | `encoding, result = tiktoken.get_encoding("cl100k_base"), []` | Lưu vào `(encoding, result)` bộ giá trị `(tiktoken.get_encoding('cl100k_base'), [])`. |
| [327](../ai-service/rag_app/ingestion.py#L327) | `approved_chars, indexed_chars, structural_only = 0, 0, []` | Lưu vào `(approved_chars, indexed_chars, structural_only)` bộ giá trị `(0, 0, [])`. |
| [328](../ai-service/rag_app/ingestion.py#L328) | `for section, members in units:` | Lần lượt lấy `(section, members)` từ `units` và chạy cùng khối lệnh cho mỗi lượt. |
| [329](../ai-service/rag_app/ingestion.py#L329) | `text = "\n".join(b["text"] for b in members)` | Lưu vào `text` kết quả nối các chuỗi bằng dấu phân cách đã chọn qua `'\n'.join((b['text'] for b in members))`. |
| [330](../ai-service/rag_app/ingestion.py#L330) | `if text.strip() == section.strip() or len(encoding.encode(text)) < 30:` | Chạy nhánh thụt vào bên dưới khi `text.strip()` bằng `section.strip()` hoặc `len(encoding.encode(text))` nhỏ hơn `30`. |
| [331](../ai-service/rag_app/ingestion.py#L331) | `structural_only.extend(loc for b in members for loc in b['locators'])` | Nối nhiều phần tử vào danh sách bằng `structural_only.extend((loc for b in members for loc in b['locators']))`. |
| [332](../ai-service/rag_app/ingestion.py#L332) | `continue` | Bỏ phần còn lại của lượt lặp hiện tại và sang phần tử tiếp theo. |
| [333](../ai-service/rag_app/ingestion.py#L333) | `meaningful = {i for i, char in enumerate(text) if not char.isspace()}` | Lưu vào `meaningful` tập hợp tạo từ giá trị `i` khi duyệt `(i, char)` trong `enumerate(text)` và chỉ lấy phần thỏa `char.isspace()` rỗng hoặc sai theo cách Python đánh giá. |
| [334](../ai-service/rag_app/ingestion.py#L334) | `approved_chars += len(meaningful)` | Cập nhật ngay `approved_chars` bằng cách cộng hoặc nối với kết quả đếm số phần tử hoặc số ký tự qua `len(meaningful)`. |
| [335](../ai-service/rag_app/ingestion.py#L335) | `covered = set()` | Lưu vào `covered` tập hợp rỗng. |
| [336](../ai-service/rag_app/ingestion.py#L336) | `offsets, offset = [], 0` | Lưu vào `(offsets, offset)` bộ giá trị `([], 0)`. |
| [337](../ai-service/rag_app/ingestion.py#L337) | `for block in members:` | Lần lượt lấy `block` từ `members` và chạy cùng khối lệnh cho mỗi lượt. |
| [338](../ai-service/rag_app/ingestion.py#L338) | `offsets.append((offset, offset + len(block["text"]), block["locators"]))` | Thêm một phần tử vào cuối danh sách bằng `offsets.append((offset, offset + len(block['text']), block['locators']))`. |
| [339](../ai-service/rag_app/ingestion.py#L339) | `offset += len(block["text"]) + 1` | Cập nhật ngay `offset` bằng cách cộng hoặc nối với `len(block['text'])` cộng với `1`. |
| [340](../ai-service/rag_app/ingestion.py#L340) | `cursor = 0` | Lưu vào `cursor` `0`. |
| [341](../ai-service/rag_app/ingestion.py#L341) | `for number, piece in enumerate(chunk_unit(text, settings.chunk_tokens, settings.ch…` | Lần lượt lấy `(number, piece)` từ `enumerate(chunk_unit(text, settings.chunk_tokens, settings.chunk_overlap))` và chạy cùng khối lệnh cho mỗi lượt. |
| [342](../ai-service/rag_app/ingestion.py#L342) | `start = text.find(piece, cursor)` | Lưu vào `start` kết quả của lời gọi `text.find(piece, cursor)`. |
| [343](../ai-service/rag_app/ingestion.py#L343) | `if start < 0:` | Chạy nhánh thụt vào bên dưới khi `start` nhỏ hơn `0`. |
| [344](../ai-service/rag_app/ingestion.py#L344) | `raise ValueError("Không ánh xạ được chunk DOCX")` | Dừng đường chạy bình thường và phát lỗi `ValueError('Không ánh xạ được chunk DOCX')`. |
| [345](../ai-service/rag_app/ingestion.py#L345) | `cursor = start + 1` | Lưu vào `cursor` `start` cộng với `1`. |
| [346](../ai-service/rag_app/ingestion.py#L346) | `covered.update(range(start, start + len(piece)))` | Gộp các giá trị mới và ghi đè khóa đã có bằng `covered.update(range(start, start + len(piece)))`. |
| [347–348](../ai-service/rag_app/ingestion.py#L347) | `locators = list(dict.fromkeys(loc for a, b, locs in offsets` | Lưu vào `locators` kết quả của lời gọi `list(dict.fromkeys((loc for a, b, locs in offsets if a < start + len(piece) and b > start for loc i…`. |
| [349–356](../ai-service/rag_app/ingestion.py#L349) | `result.append(Chunk( id=hashlib.sha256((source["id"] + digest + section + str(numb…` | Thêm một phần tử vào cuối danh sách bằng `result.append(Chunk(id=hashlib.sha256((source['id'] + digest + section + str(number) + piece).encod…`. |
| [357](../ai-service/rag_app/ingestion.py#L357) | `indexed_chars += len(meaningful & covered)` | Cập nhật ngay `indexed_chars` bằng cách cộng hoặc nối với kết quả đếm số phần tử hoặc số ký tự qua `len(meaningful & covered)`. |
| [358](../ai-service/rag_app/ingestion.py#L358) | `if not result:` | Chạy nhánh thụt vào bên dưới khi `result` rỗng hoặc sai theo cách Python đánh giá. |
| [359](../ai-service/rag_app/ingestion.py#L359) | `raise ValueError("DOCX không có nội dung đã duyệt")` | Dừng đường chạy bình thường và phát lỗi `ValueError('DOCX không có nội dung đã duyệt')`. |
| [360–363](../ai-service/rag_app/ingestion.py#L360) | `return result, {**details, 'structural_only_locators': structural_only,` | Kết thúc hàm và trả bộ giá trị `(result, {**details, 'structural_only_locators': structural_only, 'approved_content_characters': approve…`. |

[Về tài liệu chính](../HUONG_DAN_BAO_VE_CHATBOT.md)

<a id="module-documents"></a>

## `documents.py`

File `.docx` là gói zip có XML. Code lấy nội dung Word vào cấu trúc Python, rồi `ingestion.py` chọn cách chia văn bản để tạo kho nguồn.

[Mở file gốc](../ai-service/rag_app/documents.py) · 64 dòng trong bản được đọc.

[`paragraph_text`](#documents-l10) · [`read_docx`](#documents-l14) · [`prepare_docx`](#documents-l45)

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [1](../ai-service/rag_app/documents.py#L1) | `"""Stable DOCX body locators and column-aware tables; no edits to source files."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [2](../ai-service/rag_app/documents.py#L2) | `import re` | Nạp `re` để dùng trong file này. |
| [3](../ai-service/rag_app/documents.py#L3) | `from pathlib import Path` | Lấy `Path` từ `pathlib` để các đoạn bên dưới gọi trực tiếp. |
| [4](../ai-service/rag_app/documents.py#L4) | `from xml.etree import ElementTree as ET` | Lấy `ElementTree` dưới tên `ET` từ `xml.etree` để các đoạn bên dưới gọi trực tiếp. |
| [5](../ai-service/rag_app/documents.py#L5) | `from zipfile import ZipFile` | Lấy `ZipFile` từ `zipfile` để các đoạn bên dưới gọi trực tiếp. |
| [7](../ai-service/rag_app/documents.py#L7) | `NS = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}` | Lưu vào `NS` từ điển có `'w'` lấy từ `'http://schemas.openxmlformats.org/wordproc…`. |

<a id="documents-l10"></a>

### `paragraph_text` ở dòng 10

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [10](../ai-service/rag_app/documents.py#L10) | `def paragraph_text(node):` | Gom chữ từ các nút XML con của đoạn, giữ nội dung đọc được để lên một chuỗi văn bản. Khai báo hàm `paragraph_text()`. Đầu vào gồm `node`. |
| [11](../ai-service/rag_app/documents.py#L11) | `return "".join(t.text or "" for t in node.findall(".//w:t", NS)).strip()` | Kết thúc hàm và trả kết quả bỏ khoảng trắng hai đầu theo mặc định qua `''.join((t.text or '' for t in node.findall('.//w:t', NS))).strip()`. |

<a id="documents-l14"></a>

### `read_docx` ở dòng 14

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [14](../ai-service/rag_app/documents.py#L14) | `def read_docx(path: Path):` | Mở gói Word, đọc XML và lấy loại khối như đoạn văn hoặc bảng kèm thông tin vị trí. Khai báo hàm `read_docx()`. Đầu vào gồm `path`. |
| [15](../ai-service/rag_app/documents.py#L15) | `with ZipFile(path) as archive:` | Mở phạm vi quản lý bằng `ZipFile(path)` và đặt tên `archive`. Python gọi bước kết thúc của đối tượng khi rời khối, kể cả khi có lỗi. |
| [16](../ai-service/rag_app/documents.py#L16) | `root = ET.fromstring(archive.read("word/document.xml"))` | Lưu vào `root` kết quả của lời gọi `ET.fromstring(archive.read('word/document.xml'))`. |
| [17](../ai-service/rag_app/documents.py#L17) | `images = sum(name.startswith("word/media/") for name in archive.namelist())` | Lưu vào `images` kết quả cộng các giá trị qua `sum((name.startswith('word/media/') for name in archive.namelist()))`. |
| [18](../ai-service/rag_app/documents.py#L18) | `blocks = []` | Lưu vào `blocks` danh sách rỗng. |
| [19](../ai-service/rag_app/documents.py#L19) | `for index, node in enumerate(root.find("w:body", NS), 1):` | Lần lượt lấy `(index, node)` từ `enumerate(root.find('w:body', NS), 1)` và chạy cùng khối lệnh cho mỗi lượt. |
| [20](../ai-service/rag_app/documents.py#L20) | `if node.tag == f"{{{NS['w']}}}p":` | Chạy nhánh thụt vào bên dưới khi `node.tag` bằng `f"{{{NS['w']}}}p"`. |
| [21](../ai-service/rag_app/documents.py#L21) | `text = paragraph_text(node)` | Lưu vào `text` kết quả của lời gọi `paragraph_text(node)`. |
| [22](../ai-service/rag_app/documents.py#L22) | `if text:` | Chạy nhánh thụt vào bên dưới khi `text` có giá trị được Python coi là đúng. |
| [23](../ai-service/rag_app/documents.py#L23) | `blocks.append({"text": text, "locators": [f"p{index}"], "body_index": index})` | Thêm một phần tử vào cuối danh sách bằng `blocks.append({'text': text, 'locators': [f'p{index}'], 'body_index': index})`. |
| [24](../ai-service/rag_app/documents.py#L24) | `elif node.tag == f"{{{NS['w']}}}tbl":` | Chạy nhánh thụt vào bên dưới khi `node.tag` bằng `f"{{{NS['w']}}}tbl"`. |
| [25](../ai-service/rag_app/documents.py#L25) | `rows = []` | Lưu vào `rows` danh sách rỗng. |
| [26](../ai-service/rag_app/documents.py#L26) | `for row in node.findall("w:tr", NS):` | Lần lượt lấy `row` từ `node.findall('w:tr', NS)` và chạy cùng khối lệnh cho mỗi lượt. |
| [27–28](../ai-service/rag_app/documents.py#L27) | `rows.append(["\n".join(paragraph_text(p) for p in cell.findall("w:p", NS)).strip()` | Thêm một phần tử vào cuối danh sách bằng `rows.append(['\n'.join((paragraph_text(p) for p in cell.findall('w:p', NS))).strip() for cell in ro…`. |
| [29–30](../ai-service/rag_app/documents.py#L29) | `if rows and len(rows[0]) > 1:` | Chạy nhánh thụt vào bên dưới khi `rows` có giá trị được Python coi là đúng và `len(rows[0])` lớn hơn `1`. |
| [31](../ai-service/rag_app/documents.py#L31) | `for column in range(1, len(rows[0])):` | Lần lượt lấy `column` từ `range(1, len(rows[0]))` và chạy cùng khối lệnh cho mỗi lượt. |
| [32](../ai-service/rag_app/documents.py#L32) | `text, locators = [], []` | Lưu vào `(text, locators)` bộ giá trị `([], [])`. |
| [33](../ai-service/rag_app/documents.py#L33) | `for r, cells in enumerate(rows[1:], 2):` | Lần lượt lấy `(r, cells)` từ `enumerate(rows[1:], 2)` và chạy cùng khối lệnh cho mỗi lượt. |
| [34](../ai-service/rag_app/documents.py#L34) | `if column < len(cells) and cells[column]:` | Chạy nhánh thụt vào bên dưới khi `column` nhỏ hơn `len(cells)` và `cells[column]` có giá trị được Python coi là đúng. |
| [35](../ai-service/rag_app/documents.py#L35) | `text.append(f"{rows[0][column]} — {cells[0]}:\n{cells[column]}")` | Thêm một phần tử vào cuối danh sách bằng `text.append(f'{rows[0][column]} — {cells[0]}:\n{cells[column]}')`. |
| [36](../ai-service/rag_app/documents.py#L36) | `locators.append(f"t{index}-r{r}-c{column + 1}")` | Thêm một phần tử vào cuối danh sách bằng `locators.append(f't{index}-r{r}-c{column + 1}')`. |
| [37](../ai-service/rag_app/documents.py#L37) | `if text:` | Chạy nhánh thụt vào bên dưới khi `text` có giá trị được Python coi là đúng. |
| [38–39](../ai-service/rag_app/documents.py#L38) | `blocks.append({"text": "\n".join(text), "locators": locators,` | Thêm một phần tử vào cuối danh sách bằng `blocks.append({'text': '\n'.join(text), 'locators': locators, 'body_index': index, 'table_title': r…`. |
| [40](../ai-service/rag_app/documents.py#L40) | `else:` | Chạy nhánh này khi điều kiện hoặc các nhánh ở trên không chọn khối khác. |
| [41](../ai-service/rag_app/documents.py#L41) | `raise ValueError(f"Bảng DOCX t{index} không có cấu trúc đã hỗ trợ; cần rà soát")` | Dừng đường chạy bình thường và phát lỗi `ValueError(f'Bảng DOCX t{index} không có cấu trúc đã hỗ trợ; cần rà soát')`. |
| [42](../ai-service/rag_app/documents.py#L42) | `return blocks, images` | Kết thúc hàm và trả bộ giá trị `(blocks, images)`. |

<a id="documents-l45"></a>

### `prepare_docx` ở dòng 45

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [45](../ai-service/rag_app/documents.py#L45) | `def prepare_docx(path: Path, source: dict):` | Áp các khoảng nội dung và phần hiệu chỉnh được khai báo trong nguồn, để chỉ mục khớp phiên bản đã duyệt. Khai báo hàm `prepare_docx()`. Đầu vào gồm `path`, `source`. |
| [46](../ai-service/rag_app/documents.py#L46) | `blocks, images = read_docx(path)` | Lưu vào `(blocks, images)` kết quả của lời gọi `read_docx(path)`. |
| [47](../ai-service/rag_app/documents.py#L47) | `approved, excluded, corrections = [], [], []` | Lưu vào `(approved, excluded, corrections)` bộ giá trị `([], [], [])`. |
| [48](../ai-service/rag_app/documents.py#L48) | `for block in blocks:` | Lần lượt lấy `block` từ `blocks` và chạy cùng khối lệnh cho mỗi lượt. |
| [49](../ai-service/rag_app/documents.py#L49) | `i = block["body_index"]` | Lưu vào `i` phần tử có khóa hoặc chỉ số `'body_index'` trong `block`. |
| [50](../ai-service/rag_app/documents.py#L50) | `ranges = source.get("body_ranges", [[1, 100000]])` | Lưu vào `ranges` giá trị của khóa `'body_ranges'` trong `source`, dùng `[[1, 100000]]` nếu thiếu khóa. |
| [51](../ai-service/rag_app/documents.py#L51) | `if not any(start <= i <= end for start, end in ranges):` | Chạy nhánh thụt vào bên dưới khi `any((start <= i <= end for start, end in ranges))` rỗng hoặc sai theo cách Python đánh giá. |
| [52](../ai-service/rag_app/documents.py#L52) | `excluded.append(block["locators"])` | Thêm một phần tử vào cuối danh sách bằng `excluded.append(block['locators'])`. |
| [53](../ai-service/rag_app/documents.py#L53) | `continue` | Bỏ phần còn lại của lượt lặp hiện tại và sang phần tử tiếp theo. |
| [54](../ai-service/rag_app/documents.py#L54) | `text = block["text"]` | Lưu vào `text` phần tử có khóa hoặc chỉ số `'text'` trong `block`. |
| [55](../ai-service/rag_app/documents.py#L55) | `for old, new in source.get("text_corrections", {}).items():` | Lần lượt lấy `(old, new)` từ `source.get('text_corrections', {}).items()` và chạy cùng khối lệnh cho mỗi lượt. |
| [56](../ai-service/rag_app/documents.py#L56) | `if old in text:` | Chạy nhánh thụt vào bên dưới khi `old` nằm trong `text`. |
| [57](../ai-service/rag_app/documents.py#L57) | `corrections.append({"locators": block["locators"], "from": old, "to": new})` | Thêm một phần tử vào cuối danh sách bằng `corrections.append({'locators': block['locators'], 'from': old, 'to': new})`. |
| [58](../ai-service/rag_app/documents.py#L58) | `text = text.replace(old, new)` | Lưu vào `text` kết quả tạo bản thay giá trị hoặc thành phần chỉ định, giữ bản gốc qua `text.replace(old, new)`. |
| [59](../ai-service/rag_app/documents.py#L59) | `text = re.sub(r"\s*\(?\s*[Ll]iên kết ngoài(?: NIH)?\s*\)?", "", text)` | Lưu vào `text` văn bản sau khi tìm và thay theo mẫu qua `re.sub('\\s*\\(?\\s*[Ll]iên kết ngoài(?: NIH)?\\s*\\)?', '', text)`. |
| [60](../ai-service/rag_app/documents.py#L60) | `text = re.sub(r"[ \t\xa0]+", " ", text).strip()` | Lưu vào `text` kết quả bỏ khoảng trắng hai đầu theo mặc định qua `re.sub('[ \\t\\xa0]+', ' ', text).strip()`. |
| [61](../ai-service/rag_app/documents.py#L61) | `if text:` | Chạy nhánh thụt vào bên dưới khi `text` có giá trị được Python coi là đúng. |
| [62](../ai-service/rag_app/documents.py#L62) | `approved.append({**block, "text": text})` | Thêm một phần tử vào cuối danh sách bằng `approved.append({**block, 'text': text})`. |
| [63–64](../ai-service/rag_app/documents.py#L63) | `return approved, {"images_not_indexed": images, "excluded_locators": excluded,` | Kết thúc hàm và trả bộ giá trị `(approved, {'images_not_indexed': images, 'excluded_locators': excluded, 'text_corrections': corrections…`. |

[Về tài liệu chính](../HUONG_DAN_BAO_VE_CHATBOT.md)

<a id="module-cli"></a>

## `cli.py`

Chạy CLI từ `ai-service`. Lệnh `ingest` tạo kho dùng cho lúc chat. `inspect` đọc trạng thái. `init-postgres`, `purge-history` và `migrate-sqlite` thao tác theo đúng lệnh con được chọn.

[Mở file gốc](../ai-service/rag_app/cli.py) · 84 dòng trong bản được đọc.

[`main`](#cli-l12)

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [1](../ai-service/rag_app/cli.py#L1) | `import argparse` | Nạp `argparse` để dùng trong file này. |
| [2](../ai-service/rag_app/cli.py#L2) | `import json` | Nạp `json` để dùng trong file này. |
| [3](../ai-service/rag_app/cli.py#L3) | `import sys` | Nạp `sys` để dùng trong file này. |
| [4](../ai-service/rag_app/cli.py#L4) | `from pathlib import Path` | Lấy `Path` từ `pathlib` để các đoạn bên dưới gọi trực tiếp. |
| [6](../ai-service/rag_app/cli.py#L6) | `from rag_app.config import Settings` | Lấy `Settings` từ [`config.py`](../ai-service/rag_app/config.py) để các đoạn bên dưới gọi trực tiếp. |
| [7](../ai-service/rag_app/cli.py#L7) | `from rag_app.ingestion import build_chunks` | Lấy `build_chunks` từ [`ingestion.py`](../ai-service/rag_app/ingestion.py) để các đoạn bên dưới gọi trực tiếp. |
| [8](../ai-service/rag_app/cli.py#L8) | `from rag_app.provider import create_provider, embed_chunks` | Lấy `create_provider`, `embed_chunks` từ [`provider.py`](../ai-service/rag_app/provider.py) để các đoạn bên dưới gọi trực tiếp. |
| [9](../ai-service/rag_app/cli.py#L9) | `from rag_app.store import Store` | Lấy `Store` từ [`store.py`](../ai-service/rag_app/store.py) để các đoạn bên dưới gọi trực tiếp. |

<a id="cli-l12"></a>

### `main` ở dòng 12

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [12](../ai-service/rag_app/cli.py#L12) | `def main():` | `argparse` đọc lệnh người chạy gõ trong terminal. Lệnh con đưa chương trình vào một nhánh riêng bằng `args.command`. Khai báo hàm `main()`. |
| [13–15](../ai-service/rag_app/cli.py#L13) | `parser = argparse.ArgumentParser( description="Quản lý corpus đã duyệt; không inde…` | Lưu vào `parser` đối tượng `argparse.ArgumentParser(description='Quản lý corpus đã duyệt; không index PDF tùy tiện')`. |
| [16](../ai-service/rag_app/cli.py#L16) | `sub = parser.add_subparsers(dest="command", required=True)` | Lưu vào `sub` kết quả của lời gọi `parser.add_subparsers(dest='command', required=True)`. |
| [17](../ai-service/rag_app/cli.py#L17) | `ingest = sub.add_parser("ingest")` | Lưu vào `ingest` kết quả của lời gọi `sub.add_parser('ingest')`. |
| [18](../ai-service/rag_app/cli.py#L18) | `ingest.add_argument("--mode", choices=["lexical", "hybrid"], default="hybrid")` | Gọi `ingest.add_argument('--mode', choices=['lexical', 'hybrid'], default='hybrid')`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [19](../ai-service/rag_app/cli.py#L19) | `migration = sub.add_parser("migrate-sqlite", aliases=["import-chroma"], help="Nhập…` | Lưu vào `migration` kết quả của lời gọi `sub.add_parser('migrate-sqlite', aliases=['import-chroma'], help='Nhập kho SQLite cũ một lần')`. |
| [20](../ai-service/rag_app/cli.py#L20) | `migration.add_argument("--source", type=Path)` | Gọi `migration.add_argument('--source', type=Path)`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [21](../ai-service/rag_app/cli.py#L21) | `sub.add_parser("init-postgres", help="Khởi tạo schema và các bảng lịch sử chatbot")` | Gọi `sub.add_parser('init-postgres', help='Khởi tạo schema và các bảng lịch sử chatbot')`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [22](../ai-service/rag_app/cli.py#L22) | `sub.add_parser("inspect")` | Gọi `sub.add_parser('inspect')`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [23](../ai-service/rag_app/cli.py#L23) | `sub.add_parser("purge-history")` | Gọi `sub.add_parser('purge-history')`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [24](../ai-service/rag_app/cli.py#L24) | `args = parser.parse_args()` | Lưu vào `args` kết quả của lời gọi `parser.parse_args()`. |
| [25](../ai-service/rag_app/cli.py#L25) | `settings = Settings()` | Lưu vào `settings` đối tượng `Settings()`. |
| [26](../ai-service/rag_app/cli.py#L26) | `store = Store.from_settings(settings)` | Lưu vào `store` kết quả của lời gọi `Store.from_settings(settings)`. |
| [27](../ai-service/rag_app/cli.py#L27) | `if args.command == "ingest":` | Chạy nhánh thụt vào bên dưới khi `args.command` bằng `'ingest'`. |
| [28](../ai-service/rag_app/cli.py#L28) | `chunks, report = build_chunks(settings)` | Tạo các chunk và báo cáo. Chỉ chế độ hybrid mới gọi provider để tính vector tài liệu. |
| [29](../ai-service/rag_app/cli.py#L29) | `vectors = None` | Lưu vào `vectors` `None`, tức chưa có giá trị. |
| [30](../ai-service/rag_app/cli.py#L30) | `if args.mode == "hybrid":` | Chạy nhánh thụt vào bên dưới khi `args.mode` bằng `'hybrid'`. |
| [31](../ai-service/rag_app/cli.py#L31) | `provider = create_provider(settings)` | Lưu vào `provider` kết quả của lời gọi `create_provider(settings)`. |
| [32](../ai-service/rag_app/cli.py#L32) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [33](../ai-service/rag_app/cli.py#L33) | `vectors = embed_chunks(provider, store, chunks, settings.embedding_identity)` | Lưu vào `vectors` kết quả của lời gọi `embed_chunks(provider, store, chunks, settings.embedding_identity)`. |
| [34](../ai-service/rag_app/cli.py#L34) | `finally:` | Luôn chạy khối dọn dẹp khi rời `try`, cả khi hàm sắp trả kết quả hay có lỗi. |
| [35](../ai-service/rag_app/cli.py#L35) | `provider.close()` | Đóng tài nguyên đang dùng bằng `provider.close()`. |
| [36–42](../ai-service/rag_app/cli.py#L36) | `metadata = { **report,` | Lưu vào `metadata` từ điển có gộp từ `report`, `'mode'` lấy từ `args.mode`, `'embedding_model'` lấy từ `settings.active_embedding_model if vectors…`, `'embedding_identity'` lấy từ `settings.embedding_identity if vectors is n…`, `'embedding_provider'` lấy từ `settings.embedding_mode if vectors is not N…`. |
| [37](../ai-service/rag_app/cli.py#L37) | `**report,` | ↳ Gộp các trường có trong `report` vào đối tượng này. |
| [38](../ai-service/rag_app/cli.py#L38) | `"mode": args.mode,` | ↳ Trường `'mode'` nhận `args.mode`. |
| [39](../ai-service/rag_app/cli.py#L39) | `"embedding_model": settings.active_embedding_model if vectors is not None else Non…` | Ghi thông tin về kiểu index và embedding vào metadata, để tầng chat biết cấu hình nào mới đọc được kho này. |
| [40](../ai-service/rag_app/cli.py#L40) | `"embedding_identity": settings.embedding_identity if vectors is not None else None,` | ↳ Trường `'embedding_identity'` nhận `settings.embedding_identity` khi `vectors` khác giá trị `None`, ngược lại lấy `None`. |
| [41](../ai-service/rag_app/cli.py#L41) | `"embedding_provider": settings.embedding_mode if vectors is not None else None,` | ↳ Trường `'embedding_provider'` nhận `settings.embedding_mode` khi `vectors` khác giá trị `None`, ngược lại lấy `None`. |
| [43](../ai-service/rag_app/cli.py#L43) | `store.replace_index(chunks, metadata, vectors)` | Ghi bản index mới qua `Store`. Hai lệnh `write_text()` phía dưới xuất các file để kiểm nội dung đã nạp. |
| [44](../ai-service/rag_app/cli.py#L44) | `# Public document text only. No credentials or chat messages in this export.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [45–47](../ai-service/rag_app/cli.py#L45) | `(settings.storage_dir / "chunks.jsonl").write_text(` | Gọi `(settings.storage_dir / 'chunks.jsonl').write_text('\n'.join((c.model_dump_json() for c in chunks)) + '…`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [48–50](../ai-service/rag_app/cli.py#L48) | `(settings.storage_dir / "ingestion_report.json").write_text(` | Gọi `(settings.storage_dir / 'ingestion_report.json').write_text(json.dumps(metadata, ensure_ascii=False, in…`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [51](../ai-service/rag_app/cli.py#L51) | `print(json.dumps(metadata, ensure_ascii=False, indent=2))` | Gọi `print(json.dumps(metadata, ensure_ascii=False, indent=2))`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [52](../ai-service/rag_app/cli.py#L52) | `elif args.command in {"migrate-sqlite", "import-chroma"}:` | Chạy nhánh thụt vào bên dưới khi `args.command` nằm trong `{'migrate-sqlite', 'import-chroma'}`. |
| [53](../ai-service/rag_app/cli.py#L53) | `from rag_app.legacy_migration import migrate_sqlite` | Lấy `migrate_sqlite` từ [`legacy_migration.py`](../ai-service/rag_app/legacy_migration.py) để các đoạn bên dưới gọi trực tiếp. |
| [55](../ai-service/rag_app/cli.py#L55) | `print(json.dumps(migrate_sqlite(args.source or settings.storage_dir / 'rag.sqlite3…` | Gọi `print(json.dumps(migrate_sqlite(args.source or settings.storage_dir / 'rag.sqlite3', store)))`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [56](../ai-service/rag_app/cli.py#L56) | `elif args.command == 'init-postgres':` | Chạy nhánh thụt vào bên dưới khi `args.command` bằng `'init-postgres'`. |
| [57](../ai-service/rag_app/cli.py#L57) | `store.history_db.initialize()` | Gọi `store.history_db.initialize()`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [58](../ai-service/rag_app/cli.py#L58) | `print('Đã khởi tạo các bảng lịch sử PostgreSQL.')` | Gọi `print('Đã khởi tạo các bảng lịch sử PostgreSQL.')`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [59](../ai-service/rag_app/cli.py#L59) | `elif args.command == "inspect":` | Chạy nhánh thụt vào bên dưới khi `args.command` bằng `'inspect'`. |
| [60](../ai-service/rag_app/cli.py#L60) | `chunks, _, metadata = store.load_index(include_vectors=False)` | Lưu vào `(chunks, _, metadata)` kết quả đọc đoạn nguồn và thông tin chỉ mục hiện hành qua `store.load_index(include_vectors=False)`. |
| [61–72](../ai-service/rag_app/cli.py#L61) | `print( json.dumps(` | Gọi `print(json.dumps({'chunk_count': len(chunks), 'vector_backend': settings.vector_backend, 'metadata': me…`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [73](../ai-service/rag_app/cli.py#L73) | `else:` | Chạy nhánh này khi điều kiện hoặc các nhánh ở trên không chọn khối khác. |
| [74](../ai-service/rag_app/cli.py#L74) | `store.purge_history(settings.history_retention_days)` | Gọi `store.purge_history(settings.history_retention_days)`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [75](../ai-service/rag_app/cli.py#L75) | `print("Đã xóa lịch sử quá hạn theo cấu hình")` | Gọi `print('Đã xóa lịch sử quá hạn theo cấu hình')`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [78](../ai-service/rag_app/cli.py#L78) | `if __name__ == "__main__":` | Chạy nhánh thụt vào bên dưới khi `__name__` bằng `'__main__'`. |
| [79](../ai-service/rag_app/cli.py#L79) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [80](../ai-service/rag_app/cli.py#L80) | `main()` | Gọi `main()`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [81–82](../ai-service/rag_app/cli.py#L81) | `except Exception as error:` | Đón lỗi `Exception` và gán lỗi vào `error`, rồi chạy phần xử lý bên dưới. |
| [83](../ai-service/rag_app/cli.py#L83) | `print(f"Không hoàn thành: {error}", file=sys.stderr)` | Gọi `print(f'Không hoàn thành: {error}', file=sys.stderr)`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [84](../ai-service/rag_app/cli.py#L84) | `sys.exit(1)` | Gọi `sys.exit(1)`. Đoạn này không gán lại giá trị trả về của lời gọi. |

[Về tài liệu chính](../HUONG_DAN_BAO_VE_CHATBOT.md)
