# Tra thực phẩm, nhãn và nguồn tham khảo

[Về tài liệu chính](../HUONG_DAN_BAO_VE_CHATBOT.md)

[`food_data.py`](#module-food_data) · [`supplements.py`](#module-supplements) · [`nutrition_reference.py`](#module-nutrition_reference) · [`data_quality.py`](#module-data_quality) · [`energy_reference.py`](#module-energy_reference) · [`cooking_reference.py`](#module-cooking_reference)

Cột **Dòng gốc** bám theo file Python. Một hàng có khoảng dòng là một câu lệnh trải trên nhiều dòng. Hàng có dấu ↳ giải thích chi tiết bên trong câu lệnh đó. Cột giữa là đoạn đầu để tìm nhanh. Dòng trống được bỏ qua.

<a id="module-food_data"></a>

## `food_data.py`

Đọc `simple_lookup()` và `execute()` để thấy đường phép tính đơn giản, ví dụ một câu đã có tên thực phẩm và lượng. Giá trị đầu vào đến từ bản ghi đã kiểm của `FoodCatalog`; kết quả giữ số, đơn vị, cơ sở tính và mục nào còn thiếu.

[Mở file gốc](../ai-service/rag_app/food_data.py) · 654 dòng trong bản được đọc.

[`FoodItem`](#food_data-l47) · [`FoodPlan`](#food_data-l54) · [`canonical`](#food_data-l63) · [`number`](#food_data-l93) · [`normalized`](#food_data-l103) · [`spelling`](#food_data-l114) · [`compatible_spelling`](#food_data-l122) · [`raw_grain_prefix`](#food_data-l130) · [`read_csv`](#food_data-l141) · [`verify_fct`](#food_data-l146) · [`FoodCatalog`](#food_data-l158) · [`FoodCatalog.__init__`](#food_data-l159) · [`FoodCatalog.status`](#food_data-l250) · [`FoodCatalog.get`](#food_data-l257) · [`FoodCatalog.search`](#food_data-l260) · [`FoodCatalog.looks_like_lookup`](#food_data-l297) · [`FoodCatalog.bind_explicit_ids`](#food_data-l306) · [`FoodCatalog.resolve_selection`](#food_data-l323) · [`FoodCatalog.simple_lookup`](#food_data-l351) · [`FoodCatalog.simple_energy_comparison`](#food_data-l398) · [`FoodCatalog.execute`](#food_data-l447) · [`get_catalog`](#food_data-l563) · [`format_energy_comparison`](#food_data-l567) · [`food_hits`](#food_data-l604) · [`render_food`](#food_data-l649)

**Các nhánh dài**

- [Nhận biết tên món mơ hồ · dòng 467](#food_data-l467)
- [Tính theo lượng và cơ sở của bản ghi · dòng 509](#food_data-l509)
- [Cộng số liệu nhiều thực phẩm · dòng 540](#food_data-l540)

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [1](../ai-service/rag_app/food_data.py#L1) | `"""Local, source-preserving nutrition lookup. No LLM arithmetic or inferred portio…` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [2](../ai-service/rag_app/food_data.py#L2) | `import csv` | Nạp `csv` để dùng trong file này. |
| [3](../ai-service/rag_app/food_data.py#L3) | `import hashlib` | Nạp `hashlib` để dùng trong file này. |
| [4](../ai-service/rag_app/food_data.py#L4) | `import json` | Nạp `json` để dùng trong file này. |
| [5](../ai-service/rag_app/food_data.py#L5) | `import math` | Nạp `math` để dùng trong file này. |
| [6](../ai-service/rag_app/food_data.py#L6) | `import re` | Nạp `re` để dùng trong file này. |
| [7](../ai-service/rag_app/food_data.py#L7) | `import unicodedata` | Nạp `unicodedata` để dùng trong file này. |
| [8](../ai-service/rag_app/food_data.py#L8) | `from collections import Counter` | Lấy `Counter` từ `collections` để các đoạn bên dưới gọi trực tiếp. |
| [9](../ai-service/rag_app/food_data.py#L9) | `from decimal import Decimal` | Lấy `Decimal` từ `decimal` để các đoạn bên dưới gọi trực tiếp. |
| [10](../ai-service/rag_app/food_data.py#L10) | `from functools import lru_cache` | Lấy `lru_cache` từ `functools` để các đoạn bên dưới gọi trực tiếp. |
| [11](../ai-service/rag_app/food_data.py#L11) | `from html import escape` | Lấy `escape` từ `html` để các đoạn bên dưới gọi trực tiếp. |
| [12](../ai-service/rag_app/food_data.py#L12) | `from pathlib import Path` | Lấy `Path` từ `pathlib` để các đoạn bên dưới gọi trực tiếp. |
| [13](../ai-service/rag_app/food_data.py#L13) | `from typing import Literal` | Lấy `Literal` từ `typing` để các đoạn bên dưới gọi trực tiếp. |
| [15](../ai-service/rag_app/food_data.py#L15) | `from pydantic import BaseModel, ConfigDict, Field` | Lấy `BaseModel`, `ConfigDict`, `Field` từ `pydantic` để các đoạn bên dưới gọi trực tiếp. |
| [17](../ai-service/rag_app/food_data.py#L17) | `from rag_app.config import ROOT` | Lấy `ROOT` từ [`config.py`](../ai-service/rag_app/config.py) để các đoạn bên dưới gọi trực tiếp. |
| [18](../ai-service/rag_app/food_data.py#L18) | `from rag_app.data_quality import review_record` | Lấy `review_record` từ [`data_quality.py`](../ai-service/rag_app/data_quality.py) để các đoạn bên dưới gọi trực tiếp. |
| [19](../ai-service/rag_app/food_data.py#L19) | `from rag_app.food_reference import load_food_references` | Lấy `load_food_references` từ [`food_reference.py`](../ai-service/rag_app/food_reference.py) để các đoạn bên dưới gọi trực tiếp. |
| [20](../ai-service/rag_app/food_data.py#L20) | `from rag_app.retrieval import fold` | Lấy `fold` từ [`retrieval.py`](../ai-service/rag_app/retrieval.py) để các đoạn bên dưới gọi trực tiếp. |
| [21](../ai-service/rag_app/food_data.py#L21) | `from rag_app.safety import food_quantity_text, is_glycemic_comparison, is_intake_a…` | Lấy `food_quantity_text`, `is_glycemic_comparison`, `is_intake_advice` từ [`safety.py`](../ai-service/rag_app/safety.py) để các đoạn bên dưới gọi trực tiếp. |
| [23](../ai-service/rag_app/food_data.py#L23) | `DATA = ROOT/'data/structured'` | Lưu vào `DATA` `ROOT` chia cho `'data/structured'`. |
| [24–33](../ai-service/rag_app/food_data.py#L24) | `SOURCES = { 'nin_foods': {'title':'Viện Dinh dưỡng — dữ liệu thực phẩm', 'year':20…` | Lưu vào `SOURCES` từ điển có `'nin_foods'` lấy từ `{'title': 'Viện Dinh dưỡng — dữ liệu thực p…`, `'nin_dishes'` lấy từ `{'title': 'Viện Dinh dưỡng — dữ liệu món ăn…`, `'fct2007'` lấy từ `{'title': 'Bảng thành phần thực phẩm Việt N…`, `'usda'` lấy từ `{'title': 'USDA FoodData Central — thực phẩ…`. |
| [25–26](../ai-service/rag_app/food_data.py#L25) | `'nin_foods': {'title':'Viện Dinh dưỡng — dữ liệu thực phẩm', 'year':2026,` | ↳ Trường `'nin_foods'` nhận từ điển có `'title'` lấy từ `'Viện Dinh dưỡng — dữ liệu thực phẩm'`, `'year'` lấy từ `2026`, `'url'` lấy từ `'https://viendinhduong.vn/vi/cong-cu-va-tie…`. |
| [27–28](../ai-service/rag_app/food_data.py#L27) | `'nin_dishes': {'title':'Viện Dinh dưỡng — dữ liệu món ăn', 'year':2026,` | ↳ Trường `'nin_dishes'` nhận từ điển có `'title'` lấy từ `'Viện Dinh dưỡng — dữ liệu món ăn'`, `'year'` lấy từ `2026`, `'url'` lấy từ `'https://viendinhduong.vn/vi/cong-cu-va-tie…`. |
| [29–30](../ai-service/rag_app/food_data.py#L29) | `'fct2007': {'title':'Bảng thành phần thực phẩm Việt Nam 2007', 'year':2007,` | ↳ Trường `'fct2007'` nhận từ điển có `'title'` lấy từ `'Bảng thành phần thực phẩm Việt Nam 2007'`, `'year'` lấy từ `2007`, `'url'` lấy từ `'/api/documents/vtn-fct-2007/pdf'`. |
| [31–32](../ai-service/rag_app/food_data.py#L31) | `'usda': {'title': 'USDA FoodData Central — thực phẩm tham khảo', 'year': 2026,` | ↳ Trường `'usda'` nhận từ điển có `'title'` lấy từ `'USDA FoodData Central — thực phẩm tham khả…`, `'year'` lấy từ `2026`, `'url'` lấy từ `'https://fdc.nal.usda.gov/'`. |
| [34–40](../ai-service/rag_app/food_data.py#L34) | `FOOD_ALIASES = { 'nin_foods:7089': ('ức gà sống', 'lườn gà sống', 'ức gà công nghi…` | Lưu vào `FOOD_ALIASES` từ điển có `'nin_foods:7089'` lấy từ `('ức gà sống', 'lườn gà sống', 'ức gà công…`, `'nin_foods:4010'` lấy từ `('bắp cải', 'cải bắp', 'bắp cải tươi', 'cải…`, `'nin_foods:4007'` lấy từ `('cà rốt', 'cà rốt tươi', 'cà rốt sống')`, `'nin_foods:4010002'` lấy từ `('bắp cải luộc',)`, `'nin_foods:4007002'` lấy từ `('cà rốt luộc',)`. |
| [35](../ai-service/rag_app/food_data.py#L35) | `'nin_foods:7089': ('ức gà sống', 'lườn gà sống', 'ức gà công nghiệp sống'),` | ↳ Trường `'nin_foods:7089'` nhận bộ giá trị `('ức gà sống', 'lườn gà sống', 'ức gà công nghiệp sống')`. |
| [36](../ai-service/rag_app/food_data.py#L36) | `'nin_foods:4010': ('bắp cải', 'cải bắp', 'bắp cải tươi', 'cải bắp tươi', 'bắp cải…` | ↳ Trường `'nin_foods:4010'` nhận bộ giá trị `('bắp cải', 'cải bắp', 'bắp cải tươi', 'cải bắp tươi', 'bắp cải sống', 'cải bắp sống')`. |
| [37](../ai-service/rag_app/food_data.py#L37) | `'nin_foods:4007': ('cà rốt', 'cà rốt tươi', 'cà rốt sống'),` | ↳ Trường `'nin_foods:4007'` nhận bộ giá trị `('cà rốt', 'cà rốt tươi', 'cà rốt sống')`. |
| [38](../ai-service/rag_app/food_data.py#L38) | `'nin_foods:4010002': ('bắp cải luộc',),` | ↳ Trường `'nin_foods:4010002'` nhận bộ giá trị `('bắp cải luộc',)`. |
| [39](../ai-service/rag_app/food_data.py#L39) | `'nin_foods:4007002': ('cà rốt luộc',),` | ↳ Trường `'nin_foods:4007002'` nhận bộ giá trị `('cà rốt luộc',)`. |
| [41](../ai-service/rag_app/food_data.py#L41) | `ENERGY_TERM = r'(?:calo\|kcal\|năng lượng\|nang luong)'` | Lưu vào `ENERGY_TERM` `'(?:calo\|kcal\|năng lượng\|nang luong)'`. |
| [42](../ai-service/rag_app/food_data.py#L42) | `COMPARED_WITH = r'\s+(?:so với\|so voi\|với\|voi\|hay\|và\|va\|vs\.?)\s+'` | Lưu vào `COMPARED_WITH` `'\\s+(?:so với\|so voi\|với\|voi\|hay\|và\|va\|vs\\.?)\\s+'`. |
| [43](../ai-service/rag_app/food_data.py#L43) | `FOOD_PREPARATION = r'\b(?:song\|tuoi\|chin\|luoc\|hap\|xao\|chien\|ran\|nuong\|kho\|say)\b'` | Lưu vào `FOOD_PREPARATION` `'\\b(?:song\|tuoi\|chin\|luoc\|hap\|xao\|chien\|ran\|nuong\|kho\|say)\\b'`. |
| [44](../ai-service/rag_app/food_data.py#L44) | `LEAN_MEAT_EXAMPLES = {'thit bo': 'nin_foods:7005', 'thit lon': 'nin_foods:7017'}` | Lưu vào `LEAN_MEAT_EXAMPLES` từ điển có `'thit bo'` lấy từ `'nin_foods:7005'`, `'thit lon'` lấy từ `'nin_foods:7017'`. |

<a id="food_data-l47"></a>

### `FoodItem` ở dòng 47

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [47](../ai-service/rag_app/food_data.py#L47) | `class FoodItem(BaseModel):` | `FoodItem` mô tả một thực phẩm cần tra và lượng do người dùng nêu, có thể kèm từ khóa hoặc ID đã xác định. Khai báo lớp `FoodItem` kế thừa `BaseModel`. |
| [48](../ai-service/rag_app/food_data.py#L48) | `model_config = ConfigDict(extra='forbid')` | Lưu vào `model_config` đối tượng `ConfigDict(extra='forbid')`. |
| [49](../ai-service/rag_app/food_data.py#L49) | `name: str = Field(min_length=1,max_length=150)` | Khai báo `name` kiểu `str`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(min_length=1, max_length=150)`. |
| [50](../ai-service/rag_app/food_data.py#L50) | `amount: float \| None = Field(default=None,gt=0,le=100000)` | Khai báo `amount` kiểu `float \| None`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(default=None, gt=0, le=100000)`. |
| [51](../ai-service/rag_app/food_data.py#L51) | `unit: str = Field(default='g',max_length=25)` | Khai báo `unit` kiểu `str`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(default='g', max_length=25)`. |

<a id="food_data-l54"></a>

### `FoodPlan` ở dòng 54

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [54](../ai-service/rag_app/food_data.py#L54) | `class FoodPlan(BaseModel):` | `FoodPlan` mô tả nhiều mục và chất cần tra, với thao tác như tra riêng, so sánh hoặc cộng. Khai báo lớp `FoodPlan` kế thừa `BaseModel`. |
| [55](../ai-service/rag_app/food_data.py#L55) | `model_config = ConfigDict(extra='forbid')` | Lưu vào `model_config` đối tượng `ConfigDict(extra='forbid')`. |
| [56](../ai-service/rag_app/food_data.py#L56) | `operation: Literal['lookup','compare','sum','search']` | Khai báo trường `operation` kiểu `Literal['lookup', 'compare', 'sum', 'search']`. Dòng này chưa đặt giá trị mặc định. |
| [57](../ai-service/rag_app/food_data.py#L57) | `items: list[FoodItem] = Field(max_length=5)` | Khai báo `items` kiểu `list[FoodItem]`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(max_length=5)`. |
| [58](../ai-service/rag_app/food_data.py#L58) | `nutrients: list[str] = Field(default_factory=list,max_length=15)` | Khai báo `nutrients` kiểu `list[str]`, đặt giá trị hoặc quy tắc mặc định từ đối tượng `Field(default_factory=list, max_length=15)`. |
| [59](../ai-service/rag_app/food_data.py#L59) | `dataset: Literal['auto','nin_foods','nin_dishes','fct2007','usda'] = 'auto'` | Khai báo `dataset` kiểu `Literal['auto', 'nin_foods', 'nin_dishes', 'fct2007', 'usda']`, đặt giá trị hoặc quy tắc mặc định từ `'auto'`. |
| [60](../ai-service/rag_app/food_data.py#L60) | `clarification: str = ''` | Khai báo `clarification` kiểu `str`, đặt giá trị hoặc quy tắc mặc định từ `''`. |

<a id="food_data-l63"></a>

### `canonical` ở dòng 63

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [63](../ai-service/rag_app/food_data.py#L63) | `def canonical(name,unit):` | Chuẩn hóa tên chất và đơn vị từ bảng khác nhau về khóa để code đối chiếu được trong phạm vi có thể. Khai báo hàm `canonical()`. Đầu vào gồm `name`, `unit`. |
| [64](../ai-service/rag_app/food_data.py#L64) | `s=fold(name)` | Lưu vào `s` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(name)`. |
| [65–86](../ai-service/rag_app/food_data.py#L65) | `tests=[('energy',r'nang luong\|energy\|calo\|kcal'),('protein',r'protein\|chat dam\|^da…` | Lưu vào `tests` danh sách `[('energy', 'nang luong\|energy\|calo\|kcal'), ('protein', 'protein\|chat dam\|^dam$'), ('saturated_fatty_aci…`. |
| [87](../ai-service/rag_app/food_data.py#L87) | `for key,pattern in tests:` | Lần lượt lấy `(key, pattern)` từ `tests` và chạy cùng khối lệnh cho mỗi lượt. |
| [88](../ai-service/rag_app/food_data.py#L88) | `if re.search(pattern,s):` | Chạy nhánh thụt vào bên dưới khi `s` có đoạn khớp mẫu `pattern`. |
| [89](../ai-service/rag_app/food_data.py#L89) | `return key+('_kj' if key=='energy' and unit.lower()=='kj' else '')` | Kết thúc hàm và trả `key` cộng hoặc nối với `'_kj' if key == 'energy' and unit.lower() == 'kj' else ''`. |
| [90](../ai-service/rag_app/food_data.py#L90) | `return re.sub(r'[^a-z0-9]+','_',s).strip('_')` | Kết thúc hàm và trả kết quả bỏ khoảng trắng hai đầu theo mặc định qua `re.sub('[^a-z0-9]+', '_', s).strip('_')`. |

<a id="food_data-l93"></a>

### `number` ở dòng 93

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [93](../ai-service/rag_app/food_data.py#L93) | `def number(raw):` | Khai báo hàm `number()`. Đầu vào gồm `raw`. |
| [94](../ai-service/rag_app/food_data.py#L94) | `if raw is None or str(raw).strip() in {'','-','–'}:` | Chạy nhánh thụt vào bên dưới khi `raw` chính là `None` hoặc `str(raw).strip()` nằm trong `{'', '-', '–'}`. |
| [95](../ai-service/rag_app/food_data.py#L95) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [96](../ai-service/rag_app/food_data.py#L96) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [97](../ai-service/rag_app/food_data.py#L97) | `value=float(str(raw).replace(',','.'))` | Lưu vào `value` kết quả của lời gọi `float(str(raw).replace(',', '.'))`. |
| [98](../ai-service/rag_app/food_data.py#L98) | `return value if math.isfinite(value) and value>=0 else None` | Kết thúc hàm và trả `value` khi `math.isfinite(value)` cho kết quả đúng hoặc tìm được dữ liệu và `value` lớn hơn hoặc bằng `0`, ngược lại lấy `None`. |
| [99](../ai-service/rag_app/food_data.py#L99) | `except (ValueError,TypeError):` | Đón lỗi `(ValueError, TypeError)`, rồi chạy phần xử lý bên dưới. |
| [100](../ai-service/rag_app/food_data.py#L100) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |

<a id="food_data-l103"></a>

### `normalized` ở dòng 103

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [103](../ai-service/rag_app/food_data.py#L103) | `def normalized(value):` | Chuẩn hóa tên cho tìm kiếm, gồm kiểu chữ, dấu và mẫu cụm từ. Khai báo hàm `normalized()`. Đầu vào gồm `value`. |
| [104](../ai-service/rag_app/food_data.py#L104) | `value=fold(value)` | Lưu vào `value` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(value)`. |
| [105](../ai-service/rag_app/food_data.py#L105) | `# Equivalent explicit cooked states; never erase raw/preparation qualifiers.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [106](../ai-service/rag_app/food_data.py#L106) | `value=re.sub(r'\b(?:da nau(?: chin)?\|nau chin)\b', 'chin', value)` | Lưu vào `value` văn bản sau khi tìm và thay theo mẫu qua `re.sub('\\b(?:da nau(?: chin)?\|nau chin)\\b', 'chin', value)`. |
| [107](../ai-service/rag_app/food_data.py#L107) | `for original,replacement in [('bap','ngo'),('dau hu','dau phu'),('heo','lon')]:` | Lần lượt lấy `(original, replacement)` từ `[('bap', 'ngo'), ('dau hu', 'dau phu'), ('heo', 'lon')]` và chạy cùng khối lệnh cho mỗi lượt. |
| [108](../ai-service/rag_app/food_data.py#L108) | `value=re.sub(r'\b'+original+r'\b',replacement,value)` | Lưu vào `value` văn bản sau khi tìm và thay theo mẫu qua `re.sub('\\b' + original + '\\b', replacement, value)`. |
| [109](../ai-service/rag_app/food_data.py#L109) | `if value.strip() == 'sua tuoi':` | Chạy nhánh thụt vào bên dưới khi `value.strip()` bằng `'sua tuoi'`. |
| [110](../ai-service/rag_app/food_data.py#L110) | `value = 'sua bo tuoi'` | Lưu vào `value` `'sua bo tuoi'`. |
| [111](../ai-service/rag_app/food_data.py#L111) | `return ' '.join(re.findall(r'[a-z0-9]+',value))` | Kết thúc hàm và trả kết quả nối các chuỗi bằng dấu phân cách đã chọn qua `' '.join(re.findall('[a-z0-9]+', value))`. |

<a id="food_data-l114"></a>

### `spelling` ở dòng 114

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [114](../ai-service/rag_app/food_data.py#L114) | `def spelling(value):` | Tạo dạng tên có giữ dấu. Phần này hỗ trợ phân biệt từ có dạng bỏ dấu giống nhau. Khai báo hàm `spelling()`. Đầu vào gồm `value`. |
| [115](../ai-service/rag_app/food_data.py#L115) | `"""Preserve Vietnamese distinctions (cơm/cốm, bò/bơ) in user names."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [116](../ai-service/rag_app/food_data.py#L116) | `value = unicodedata.normalize('NFC', value).lower()` | Lưu vào `value` kết quả của lời gọi `unicodedata.normalize('NFC', value).lower()`. |
| [117](../ai-service/rag_app/food_data.py#L117) | `for original, replacement in [('bắp', 'ngô'), ('đậu hũ', 'đậu phụ'), ('heo', 'lợn'…` | Lần lượt lấy `(original, replacement)` từ `[('bắp', 'ngô'), ('đậu hũ', 'đậu phụ'), ('heo', 'lợn')]` và chạy cùng khối lệnh cho mỗi lượt. |
| [118](../ai-service/rag_app/food_data.py#L118) | `value = re.sub(r'\b' + original + r'\b', replacement, value)` | Lưu vào `value` văn bản sau khi tìm và thay theo mẫu qua `re.sub('\\b' + original + '\\b', replacement, value)`. |
| [119](../ai-service/rag_app/food_data.py#L119) | `return ' '.join(re.findall(r'[^\W_]+', value))` | Kết thúc hàm và trả kết quả nối các chuỗi bằng dấu phân cách đã chọn qua `' '.join(re.findall('[^\\W_]+', value))`. |

<a id="food_data-l122"></a>

### `compatible_spelling` ở dòng 122

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [122](../ai-service/rag_app/food_data.py#L122) | `def compatible_spelling(query, name):` | Khai báo hàm `compatible_spelling()`. Đầu vào gồm `query` là câu đang dùng để xử lý, `name`. |
| [123](../ai-service/rag_app/food_data.py#L123) | `name_words = spelling(name).split()` | Lưu vào `name_words` kết quả tách chuỗi theo dấu phân cách hoặc khoảng trắng qua `spelling(name).split()`. |
| [124–125](../ai-service/rag_app/food_data.py#L124) | `# Unaccented tokens remain searchable. An explicitly accented token may` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [126–127](../ai-service/rag_app/food_data.py#L126) | `return all(not (word != fold(word) and any(fold(n) == fold(word) for n in name_wor…` | Kết thúc hàm và trả kết quả kiểm mọi phần tử đều thỏa điều kiện qua `all((not (word != fold(word) and any((fold(n) == fold(word) for n in name_words)) and (word not in…`. |

<a id="food_data-l130"></a>

### `raw_grain_prefix` ở dòng 130

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [130](../ai-service/rag_app/food_data.py#L130) | `def raw_grain_prefix(query):` | Khai báo hàm `raw_grain_prefix()`. Đầu vào gồm `query` là câu đang dùng để xử lý. |
| [131–134](../ai-service/rag_app/food_data.py#L131) | `"""Only raw grain qualifiers may be omitted when offering grain choices.` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [135](../ai-service/rag_app/food_data.py#L135) | `q = normalized(query)` | Lưu vào `q` kết quả của lời gọi `normalized(query)`. |
| [136](../ai-service/rag_app/food_data.py#L136) | `if q.startswith('gao ') and re.search(r'\s(?:chua nau\|song)$', q):` | Chạy nhánh thụt vào bên dưới khi `q.startswith('gao ')` cho kết quả đúng hoặc tìm được dữ liệu và `q` có đoạn khớp mẫu `'\\s(?:chua nau\|song)$'`. |
| [137](../ai-service/rag_app/food_data.py#L137) | `return re.sub(r'\s(?:chua nau\|song)$', '', q)` | Kết thúc hàm và trả văn bản sau khi tìm và thay theo mẫu qua `re.sub('\\s(?:chua nau\|song)$', '', q)`. |
| [138](../ai-service/rag_app/food_data.py#L138) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |

<a id="food_data-l141"></a>

### `read_csv` ở dòng 141

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [141](../ai-service/rag_app/food_data.py#L141) | `def read_csv(path):` | Khai báo hàm `read_csv()`. Đầu vào gồm `path`. |
| [142](../ai-service/rag_app/food_data.py#L142) | `with path.open(encoding='utf-8-sig',newline='') as stream:` | Mở phạm vi quản lý bằng `path.open(encoding='utf-8-sig', newline='')` và đặt tên `stream`. Python gọi bước kết thúc của đối tượng khi rời khối, kể cả khi có lỗi. |
| [143](../ai-service/rag_app/food_data.py#L143) | `return list(csv.DictReader(stream))` | Kết thúc hàm và trả kết quả của lời gọi `list(csv.DictReader(stream))`. |

<a id="food_data-l146"></a>

### `verify_fct` ở dòng 146

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [146](../ai-service/rag_app/food_data.py#L146) | `def verify_fct(folder):` | Kiểm dữ liệu trích từ bảng thành phần 2007 trước khi dùng trong kho thực phẩm. Khai báo hàm `verify_fct()`. Đầu vào gồm `folder`. |
| [147](../ai-service/rag_app/food_data.py#L147) | `report=json.loads((folder/'quality_report.json').read_text(encoding='utf-8'))` | Lưu vào `report` kết quả của lời gọi `json.loads((folder / 'quality_report.json').read_text(encoding='utf-8'))`. |
| [148](../ai-service/rag_app/food_data.py#L148) | `if report['food_records']!=526 or report['pages']!=567 or report['issues']:` | Chạy nhánh thụt vào bên dưới khi `report['food_records']` khác `526` hoặc `report['pages']` khác `567` hoặc `report['issues']` có giá trị được Python coi là đúng. |
| [149](../ai-service/rag_app/food_data.py#L149) | `raise ValueError('FCT chưa vượt kiểm tra trích xuất.')` | Dừng đường chạy bình thường và phát lỗi `ValueError('FCT chưa vượt kiểm tra trích xuất.')`. |
| [150](../ai-service/rag_app/food_data.py#L150) | `for name in ['foods.json','pages.json']:` | Lần lượt lấy `name` từ `['foods.json', 'pages.json']` và chạy cùng khối lệnh cho mỗi lượt. |
| [151](../ai-service/rag_app/food_data.py#L151) | `if hashlib.sha256((folder/name).read_bytes()).hexdigest()!=report.get('exports',{}…` | Chạy nhánh thụt vào bên dưới khi `hashlib.sha256((folder / name).read_bytes()).hexdigest()` khác `report.get('exports', {}).get(name)`. |
| [152](../ai-service/rag_app/food_data.py#L152) | `raise ValueError(f'FCT export đã đổi checksum: {name}')` | Dừng đường chạy bình thường và phát lỗi `ValueError(f'FCT export đã đổi checksum: {name}')`. |
| [153](../ai-service/rag_app/food_data.py#L153) | `if hashlib.sha256((ROOT/'data/VTN_FCT_2007.pdf').read_bytes()).hexdigest()!=report…` | Chạy nhánh thụt vào bên dưới khi `hashlib.sha256((ROOT / 'data/VTN_FCT_2007.pdf').read_bytes()).hexdige…` khác `report['source_sha256']`. |
| [154](../ai-service/rag_app/food_data.py#L154) | `raise ValueError('PDF FCT đã thay đổi; cần trích xuất và index lại.')` | Dừng đường chạy bình thường và phát lỗi `ValueError('PDF FCT đã thay đổi; cần trích xuất và index lại.')`. |
| [155](../ai-service/rag_app/food_data.py#L155) | `return report` | Kết thúc hàm và trả `report`. |

<a id="food_data-l158"></a>

### `FoodCatalog` ở dòng 158

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [158](../ai-service/rag_app/food_data.py#L158) | `class FoodCatalog:` | Kho tra bản ghi có khâu nạp, kiểm và tìm kiếm. Kết quả giữ dấu vết nguồn để tạo trích dẫn. Khai báo lớp `FoodCatalog` để nhóm trường dữ liệu hoặc các hàm liên quan. |

<a id="food_data-l159"></a>

### `FoodCatalog.__init__` ở dòng 159

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [159](../ai-service/rag_app/food_data.py#L159) | `def __init__(self, root=DATA):` | Khai báo hàm `__init__()`. Đầu vào gồm `root`. |
| [160](../ai-service/rag_app/food_data.py#L160) | `self.root=Path(root)` | Lưu vào `self.root` đối tượng `Path(root)`. |
| [161](../ai-service/rag_app/food_data.py#L161) | `self.records={}` | Lưu vào `self.records` từ điển rỗng `{}`. |
| [162](../ai-service/rag_app/food_data.py#L162) | `self.audit=[]` | Lưu vào `self.audit` danh sách rỗng. |
| [163](../ai-service/rag_app/food_data.py#L163) | `overrides_path = self.root / 'review_verified_overrides.json'` | Lưu vào `overrides_path` `self.root` chia cho `'review_verified_overrides.json'`. |
| [164](../ai-service/rag_app/food_data.py#L164) | `overrides = json.loads(overrides_path.read_text(encoding='utf-8')) if overrides_pa…` | Lưu vào `overrides` `json.loads(overrides_path.read_text(encoding='utf-8'))` khi `overrides_path.exists()` cho kết quả đúng hoặc tìm được dữ liệu, ngược lại lấy `[]`. |
| [165](../ai-service/rag_app/food_data.py#L165) | `for override in overrides:` | Lần lượt lấy `override` từ `overrides` và chạy cùng khối lệnh cho mỗi lượt. |
| [166](../ai-service/rag_app/food_data.py#L166) | `evidence = (ROOT / override['evidence_file']).resolve()` | Lưu vào `evidence` kết quả của lời gọi `(ROOT / override['evidence_file']).resolve()`. |
| [167](../ai-service/rag_app/food_data.py#L167) | `if not evidence.is_relative_to((ROOT / 'data/collected').resolve()) or hashlib.sha…` | Chạy nhánh thụt vào bên dưới khi `evidence.is_relative_to((ROOT / 'data/collected').resolve())` rỗng hoặc sai theo cách Python đánh giá hoặc `hashlib.sha256(evidence.read_bytes()).hexdigest()` khác `override['evidence_sha256']`. |
| [168](../ai-service/rag_app/food_data.py#L168) | `raise ValueError('Verified override evidence changed')` | Dừng đường chạy bình thường và phát lỗi `ValueError('Verified override evidence changed')`. |
| [169](../ai-service/rag_app/food_data.py#L169) | `source_rows = json.loads(evidence.read_text(encoding='utf-8'))` | Lưu vào `source_rows` kết quả của lời gọi `json.loads(evidence.read_text(encoding='utf-8'))`. |
| [170](../ai-service/rag_app/food_data.py#L170) | `source_row = next(r for r in source_rows if r['code'] == override['source_code'])` | Lưu vào `source_row` kết quả của lời gọi `next((r for r in source_rows if r['code'] == override['source_code']))`. |
| [171](../ai-service/rag_app/food_data.py#L171) | `if number(source_row[override['source_field']]) != override['new_value']:` | Chạy nhánh thụt vào bên dưới khi `number(source_row[override['source_field']])` khác `override['new_value']`. |
| [172](../ai-service/rag_app/food_data.py#L172) | `raise ValueError('Override does not match source value')` | Dừng đường chạy bình thường và phát lỗi `ValueError('Override does not match source value')`. |
| [173–175](../ai-service/rag_app/food_data.py#L173) | `for dataset,folder,filename,key in [ ('nin_foods','nin_foods_2026-10-06','foods_co…` | Lần lượt lấy `(dataset, folder, filename, key)` từ `[('nin_foods', 'nin_foods_2026-10-06', 'foods_core.csv', 'food_code'), ('nin_dishes', 'nin_dis…` và chạy cùng khối lệnh cho mỗi lượt. |
| [176](../ai-service/rag_app/food_data.py#L176) | `directory=self.root/folder` | Lưu vào `directory` `self.root` chia cho `folder`. |
| [177](../ai-service/rag_app/food_data.py#L177) | `if not directory.exists():` | Chạy nhánh thụt vào bên dưới khi `directory.exists()` rỗng hoặc sai theo cách Python đánh giá. |
| [178](../ai-service/rag_app/food_data.py#L178) | `continue` | Bỏ phần còn lại của lượt lặp hiện tại và sang phần tử tiếp theo. |
| [179](../ai-service/rag_app/food_data.py#L179) | `manifest=json.loads((directory/'manifest.json').read_text(encoding='utf-8'))` | Lưu vào `manifest` kết quả của lời gọi `json.loads((directory / 'manifest.json').read_text(encoding='utf-8'))`. |
| [180](../ai-service/rag_app/food_data.py#L180) | `for file in [filename,'nutrients_long.csv']:` | Lần lượt lấy `file` từ `[filename, 'nutrients_long.csv']` và chạy cùng khối lệnh cho mỗi lượt. |
| [181](../ai-service/rag_app/food_data.py#L181) | `expected=manifest['exports'][file]` | Lưu vào `expected` phần tử có khóa hoặc chỉ số `file` trong `manifest['exports']`. |
| [182](../ai-service/rag_app/food_data.py#L182) | `if hashlib.sha256((directory/file).read_bytes()).hexdigest()!=expected:` | Chạy nhánh thụt vào bên dưới khi `hashlib.sha256((directory / file).read_bytes()).hexdigest()` khác `expected`. |
| [183](../ai-service/rag_app/food_data.py#L183) | `raise ValueError(f'Dữ liệu nguồn đã đổi checksum: {dataset}/{file}')` | Dừng đường chạy bình thường và phát lỗi `ValueError(f'Dữ liệu nguồn đã đổi checksum: {dataset}/{file}')`. |
| [184](../ai-service/rag_app/food_data.py#L184) | `for row in read_csv(directory/filename):` | Lần lượt lấy `row` từ `read_csv(directory / filename)` và chạy cùng khối lệnh cho mỗi lượt. |
| [185](../ai-service/rag_app/food_data.py#L185) | `rid=dataset+':'+row[key]` | Lưu vào `rid` `dataset + ':'` cộng hoặc nối với `row[key]`. |
| [186](../ai-service/rag_app/food_data.py#L186) | `reference_amount_g=number(row['reference_amount_g'])` | Lưu vào `reference_amount_g` kết quả của lời gọi `number(row['reference_amount_g'])`. |
| [187](../ai-service/rag_app/food_data.py#L187) | `if reference_amount_g != 100:` | Chạy nhánh thụt vào bên dưới khi `reference_amount_g` khác `100`. |
| [188](../ai-service/rag_app/food_data.py#L188) | `raise ValueError(f'Cơ sở dữ liệu NIN phải là 100 g: {rid}')` | Dừng đường chạy bình thường và phát lỗi `ValueError(f'Cơ sở dữ liệu NIN phải là 100 g: {rid}')`. |
| [189–194](../ai-service/rag_app/food_data.py#L189) | `self.records[rid]={'id':rid,'code':row[key],'name':row['name_vi'],'name_en':row['n…` | Lưu vào `self.records[rid]` từ điển gồm 11 mục. Các mục dài có chú giải ngay dưới. |
| [190](../ai-service/rag_app/food_data.py#L190) | `'dataset':dataset,'page':None,'category':row.get('category_vi',''),` | ↳ Trường `'dataset'` nhận `dataset`. |
| [190](../ai-service/rag_app/food_data.py#L190) | `'dataset':dataset,'page':None,'category':row.get('category_vi',''),` | ↳ Trường `'page'` nhận `None`, tức chưa có giá trị. |
| [190](../ai-service/rag_app/food_data.py#L190) | `'dataset':dataset,'page':None,'category':row.get('category_vi',''),` | ↳ Trường `'category'` nhận giá trị của khóa `'category_vi'` trong `row`, dùng `''` nếu thiếu khóa. |
| [191](../ai-service/rag_app/food_data.py#L191) | `'source_metadata':dict(row),` | ↳ Trường `'source_metadata'` nhận kết quả của lời gọi `dict(row)`. |
| [192](../ai-service/rag_app/food_data.py#L192) | `'reference_amount_g':reference_amount_g,` | ↳ Trường `'reference_amount_g'` nhận `reference_amount_g`. |
| [193](../ai-service/rag_app/food_data.py#L193) | `'basis':'100 g phần ăn được' if dataset=='nin_foods' else '100 g món ăn',` | ↳ Trường `'basis'` nhận `'100 g phần ăn được'` khi `dataset` bằng `'nin_foods'`, ngược lại lấy `'100 g món ăn'`. |
| [194](../ai-service/rag_app/food_data.py#L194) | `'nutrients':[]}` | ↳ Trường `'nutrients'` nhận danh sách rỗng. |
| [195](../ai-service/rag_app/food_data.py#L195) | `if dataset=='nin_foods':` | Chạy nhánh thụt vào bên dưới khi `dataset` bằng `'nin_foods'`. |
| [196–197](../ai-service/rag_app/food_data.py#L196) | `self.records[rid]['nutrients'].append({'key':'energy','name':'Năng lượng','unit':'…` | Thêm một phần tử vào cuối danh sách bằng `self.records[rid]['nutrients'].append({'key': 'energy', 'name': 'Năng lượng', 'unit': 'kcal', 'valu…`. |
| [198](../ai-service/rag_app/food_data.py#L198) | `for row in read_csv(directory/'nutrients_long.csv'):` | Lần lượt lấy `row` từ `read_csv(directory / 'nutrients_long.csv')` và chạy cùng khối lệnh cho mỗi lượt. |
| [199](../ai-service/rag_app/food_data.py#L199) | `record=self.records[dataset+':'+row[key]]` | Lưu vào `record` phần tử có khóa hoặc chỉ số `dataset + ':' + row[key]` trong `self.records`. |
| [200](../ai-service/rag_app/food_data.py#L200) | `if number(row['reference_amount_g']) != record['reference_amount_g']:` | Chạy nhánh thụt vào bên dưới khi `number(row['reference_amount_g'])` khác `record['reference_amount_g']`. |
| [201](../ai-service/rag_app/food_data.py#L201) | `raise ValueError(f'Cơ sở dòng chất dinh dưỡng không khớp: {record["id"]}')` | Dừng đường chạy bình thường và phát lỗi `ValueError(f"Cơ sở dòng chất dinh dưỡng không khớp: {record['id']}")`. |
| [202](../ai-service/rag_app/food_data.py#L202) | `value=number(row['value'])` | Lưu vào `value` kết quả của lời gọi `number(row['value'])`. |
| [203–207](../ai-service/rag_app/food_data.py#L203) | `nutrient={'key':canonical(row['nutrient_name_vi'],row['unit']),` | Lưu vào `nutrient` từ điển gồm 9 mục. Các mục dài có chú giải ngay dưới. |
| [204](../ai-service/rag_app/food_data.py#L204) | `'name':row['nutrient_name_vi'],'name_en':row['nutrient_name_en'],` | ↳ Trường `'name'` nhận phần tử có khóa hoặc chỉ số `'nutrient_name_vi'` trong `row`. |
| [204](../ai-service/rag_app/food_data.py#L204) | `'name':row['nutrient_name_vi'],'name_en':row['nutrient_name_en'],` | ↳ Trường `'name_en'` nhận phần tử có khóa hoặc chỉ số `'nutrient_name_en'` trong `row`. |
| [205](../ai-service/rag_app/food_data.py#L205) | `'unit':row['unit'],'value':value,'raw_value':row.get('raw_value',row['value']),` | ↳ Trường `'unit'` nhận phần tử có khóa hoặc chỉ số `'unit'` trong `row`. |
| [205](../ai-service/rag_app/food_data.py#L205) | `'unit':row['unit'],'value':value,'raw_value':row.get('raw_value',row['value']),` | ↳ Trường `'value'` nhận `value`. |
| [205](../ai-service/rag_app/food_data.py#L205) | `'unit':row['unit'],'value':value,'raw_value':row.get('raw_value',row['value']),` | ↳ Trường `'raw_value'` nhận giá trị của khóa `'raw_value'` trong `row`, dùng `row['value']` nếu thiếu khóa. |
| [206](../ai-service/rag_app/food_data.py#L206) | `'source_key':row['nutrient_key'],'parent_key':row.get('parent_nutrient_key',''),` | ↳ Trường `'source_key'` nhận phần tử có khóa hoặc chỉ số `'nutrient_key'` trong `row`. |
| [206](../ai-service/rag_app/food_data.py#L206) | `'source_key':row['nutrient_key'],'parent_key':row.get('parent_nutrient_key',''),` | ↳ Trường `'parent_key'` nhận giá trị của khóa `'parent_nutrient_key'` trong `row`, dùng `''` nếu thiếu khóa. |
| [207](../ai-service/rag_app/food_data.py#L207) | `'source_row':dict(row)}` | ↳ Trường `'source_row'` nhận kết quả của lời gọi `dict(row)`. |
| [208](../ai-service/rag_app/food_data.py#L208) | `if row['value'] and value is None:` | Chạy nhánh thụt vào bên dưới khi `row['value']` có giá trị được Python coi là đúng và `value` chính là `None`. |
| [209](../ai-service/rag_app/food_data.py#L209) | `nutrient['quality_note']='Giá trị nguồn không hợp lệ, không dùng để tính.'` | Lưu vào `nutrient['quality_note']` `'Giá trị nguồn không hợp lệ, không dùng để tính.'`. |
| [210](../ai-service/rag_app/food_data.py#L210) | `self.audit.append({'record':record['id'],'issue':'invalid_value','raw':row['value'…` | Thêm một phần tử vào cuối danh sách bằng `self.audit.append({'record': record['id'], 'issue': 'invalid_value', 'raw': row['value']})`. |
| [211](../ai-service/rag_app/food_data.py#L211) | `record['nutrients'].append(nutrient)` | Thêm một phần tử vào cuối danh sách bằng `record['nutrients'].append(nutrient)`. |
| [212](../ai-service/rag_app/food_data.py#L212) | `pdf=self.root/'fct2007/foods.json'` | Lưu vào `pdf` `self.root` chia cho `'fct2007/foods.json'`. |
| [213](../ai-service/rag_app/food_data.py#L213) | `if pdf.exists():` | Chạy nhánh thụt vào bên dưới khi `pdf.exists()` cho kết quả đúng hoặc tìm được dữ liệu. |
| [214](../ai-service/rag_app/food_data.py#L214) | `verify_fct(pdf.parent)` | Gọi `verify_fct(pdf.parent)`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [215](../ai-service/rag_app/food_data.py#L215) | `for record in json.loads(pdf.read_text(encoding='utf-8')):` | Lần lượt lấy `record` từ `json.loads(pdf.read_text(encoding='utf-8'))` và chạy cùng khối lệnh cho mỗi lượt. |
| [216](../ai-service/rag_app/food_data.py#L216) | `for nutrient in record['nutrients']:` | Lần lượt lấy `nutrient` từ `record['nutrients']` và chạy cùng khối lệnh cho mỗi lượt. |
| [217](../ai-service/rag_app/food_data.py#L217) | `nutrient['key']=canonical(nutrient['name'],nutrient['unit'])` | Lưu vào `nutrient['key']` kết quả của lời gọi `canonical(nutrient['name'], nutrient['unit'])`. |
| [218](../ai-service/rag_app/food_data.py#L218) | `self.records[record['id']]=record` | Gán `self.records[record['id']]` bằng `record`. |
| [219](../ai-service/rag_app/food_data.py#L219) | `for record in load_food_references(self.root):` | Lần lượt lấy `record` từ `load_food_references(self.root)` và chạy cùng khối lệnh cho mỗi lượt. |
| [220](../ai-service/rag_app/food_data.py#L220) | `if record['id'] in self.records:` | Chạy nhánh thụt vào bên dưới khi `record['id']` nằm trong `self.records`. |
| [221](../ai-service/rag_app/food_data.py#L221) | `raise ValueError('Duplicate verified food reference')` | Dừng đường chạy bình thường và phát lỗi `ValueError('Duplicate verified food reference')`. |
| [222](../ai-service/rag_app/food_data.py#L222) | `self.records[record['id']] = record` | Gán `self.records[record['id']]` bằng `record`. |
| [223](../ai-service/rag_app/food_data.py#L223) | `for record in self.records.values():` | Lần lượt lấy `record` từ `self.records.values()` và chạy cùng khối lệnh cho mỗi lượt. |
| [224](../ai-service/rag_app/food_data.py#L224) | `record['source']=record.get('source', SOURCES[record['dataset']])` | Lưu vào `record['source']` giá trị của khóa `'source'` trong `record`, dùng `SOURCES[record['dataset']]` nếu thiếu khóa. |
| [225](../ai-service/rag_app/food_data.py#L225) | `aliases = FOOD_ALIASES.get(record['id'])` | Lưu vào `aliases` giá trị của khóa `record['id']` trong `FOOD_ALIASES`, thiếu khóa thì nhận `None`. |
| [226](../ai-service/rag_app/food_data.py#L226) | `if aliases and (record['id'] != 'nin_foods:7089' or 'raw' in record['name'].lower(…` | Chạy nhánh thụt vào bên dưới khi `aliases` có giá trị được Python coi là đúng và (`record['id']` khác `'nin_foods:7089'` hoặc `'raw'` nằm trong `record['name'].lower()`). |
| [227](../ai-service/rag_app/food_data.py#L227) | `record['aliases'] = list(aliases)` | Lưu vào `record['aliases']` kết quả của lời gọi `list(aliases)`. |
| [228](../ai-service/rag_app/food_data.py#L228) | `seen=Counter((n.get('source_key',n['key']),n['unit'],n.get('parent_key','')) for n…` | Lưu vào `seen` đối tượng `Counter(((n.get('source_key', n['key']), n['unit'], n.get('parent_key', '')) for n in record['nutri…`. |
| [229](../ai-service/rag_app/food_data.py#L229) | `for nutrient in record['nutrients']:` | Lần lượt lấy `nutrient` từ `record['nutrients']` và chạy cùng khối lệnh cho mỗi lượt. |
| [230](../ai-service/rag_app/food_data.py#L230) | `key=(nutrient.get('source_key',nutrient['key']),nutrient['unit'],nutrient.get('par…` | Lưu vào `key` bộ giá trị `(nutrient.get('source_key', nutrient['key']), nutrient['unit'], nutrient.get('parent_key', ''))`. |
| [231](../ai-service/rag_app/food_data.py#L231) | `if seen[key]>1:` | Chạy nhánh thụt vào bên dưới khi `seen[key]` lớn hơn `1`. |
| [232](../ai-service/rag_app/food_data.py#L232) | `nutrient.update(value=None,quality_note='Nguồn có dòng trùng; xem dữ liệu gốc, khô…` | Gộp các giá trị mới và ghi đè khóa đã có bằng `nutrient.update(value=None, quality_note='Nguồn có dòng trùng; xem dữ liệu gốc, không tự chọn giá t…`. |
| [233](../ai-service/rag_app/food_data.py#L233) | `for key,count in seen.items():` | Lần lượt lấy `(key, count)` từ `seen.items()` và chạy cùng khối lệnh cho mỗi lượt. |
| [234](../ai-service/rag_app/food_data.py#L234) | `if count>1:` | Chạy nhánh thụt vào bên dưới khi `count` lớn hơn `1`. |
| [235](../ai-service/rag_app/food_data.py#L235) | `self.audit.append({'record':record['id'],'issue':'duplicate_nutrient','key':key,'r…` | Thêm một phần tử vào cuối danh sách bằng `self.audit.append({'record': record['id'], 'issue': 'duplicate_nutrient', 'key': key, 'rows': count…`. |
| [236](../ai-service/rag_app/food_data.py#L236) | `record['_name']=normalized(record['name'])` | Lưu vào `record['_name']` kết quả của lời gọi `normalized(record['name'])`. |
| [237](../ai-service/rag_app/food_data.py#L237) | `record['_english']=normalized(record.get('name_en',''))` | Lưu vào `record['_english']` kết quả của lời gọi `normalized(record.get('name_en', ''))`. |
| [238](../ai-service/rag_app/food_data.py#L238) | `for override in overrides:` | Lần lượt lấy `override` từ `overrides` và chạy cùng khối lệnh cho mỗi lượt. |
| [239](../ai-service/rag_app/food_data.py#L239) | `if record['id'] == override['id']:` | Chạy nhánh thụt vào bên dưới khi `record['id']` bằng `override['id']`. |
| [240](../ai-service/rag_app/food_data.py#L240) | `nutrient = next(n for n in record['nutrients'] if n['key'] == override['nutrient_k…` | Lưu vào `nutrient` kết quả của lời gọi `next((n for n in record['nutrients'] if n['key'] == override['nutrient_key']))`. |
| [241](../ai-service/rag_app/food_data.py#L241) | `if nutrient['value'] != override['old_value']:` | Chạy nhánh thụt vào bên dưới khi `nutrient['value']` khác `override['old_value']`. |
| [242](../ai-service/rag_app/food_data.py#L242) | `raise ValueError('Override baseline changed; review required')` | Dừng đường chạy bình thường và phát lỗi `ValueError('Override baseline changed; review required')`. |
| [243](../ai-service/rag_app/food_data.py#L243) | `nutrient['previous_value'] = nutrient['value']` | Lưu vào `nutrient['previous_value']` phần tử có khóa hoặc chỉ số `'value'` trong `nutrient`. |
| [244](../ai-service/rag_app/food_data.py#L244) | `nutrient['value'] = override['new_value']` | Lưu vào `nutrient['value']` phần tử có khóa hoặc chỉ số `'new_value'` trong `override`. |
| [245](../ai-service/rag_app/food_data.py#L245) | `nutrient['quality_note'] = 'Giá trị cập nhật theo nguồn NIN thu 30/10/2026; giữ gi…` | Lưu vào `nutrient['quality_note']` `'Giá trị cập nhật theo nguồn NIN thu 30/10/2026; giữ giá trị trước và…`. |
| [246](../ai-service/rag_app/food_data.py#L246) | `nutrient['review_evidence'] = override` | Gán `nutrient['review_evidence']` bằng `override`. |
| [247](../ai-service/rag_app/food_data.py#L247) | `for issue in review_record(record):` | Lần lượt lấy `issue` từ `review_record(record)` và chạy cùng khối lệnh cho mỗi lượt. |
| [248](../ai-service/rag_app/food_data.py#L248) | `self.audit.append({'record': record['id'], 'issue': issue})` | Thêm một phần tử vào cuối danh sách bằng `self.audit.append({'record': record['id'], 'issue': issue})`. |

<a id="food_data-l250"></a>

### `FoodCatalog.status` ở dòng 250

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [250](../ai-service/rag_app/food_data.py#L250) | `def status(self):` | Khai báo hàm `status()`. |
| [251–255](../ai-service/rag_app/food_data.py#L251) | `return {'ready':bool(self.records),'records':len(self.records),` | Kết thúc hàm và trả từ điển gồm 6 mục. Các mục dài có chú giải ngay dưới. |
| [252](../ai-service/rag_app/food_data.py#L252) | `'datasets':dict(Counter(r['dataset'] for r in self.records.values())),` | ↳ Trường `'datasets'` nhận kết quả của lời gọi `dict(Counter((r['dataset'] for r in self.records.values())))`. |
| [253](../ai-service/rag_app/food_data.py#L253) | `'unknown_portion_records':sum(r['reference_amount_g'] is None for r in self.record…` | ↳ Trường `'unknown_portion_records'` nhận kết quả cộng các giá trị qua `sum((r['reference_amount_g'] is None for r in self.records.values()))`. |
| [254](../ai-service/rag_app/food_data.py#L254) | `'quality_issues':len(self.audit),` | ↳ Trường `'quality_issues'` nhận kết quả đếm số phần tử hoặc số ký tự qua `len(self.audit)`. |
| [255](../ai-service/rag_app/food_data.py#L255) | `'review_statuses':dict(Counter(r['review_status'] for r in self.records.values()))}` | ↳ Trường `'review_statuses'` nhận kết quả của lời gọi `dict(Counter((r['review_status'] for r in self.records.values())))`. |

<a id="food_data-l257"></a>

### `FoodCatalog.get` ở dòng 257

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [257](../ai-service/rag_app/food_data.py#L257) | `def get(self,rid):` | Khai báo hàm `get()`. Đầu vào gồm `rid`. |
| [258](../ai-service/rag_app/food_data.py#L258) | `return {k:v for k,v in self.records[rid].items() if not k.startswith('_')}` | Kết thúc hàm và trả từ điển tạo từ khóa `k` và giá trị `v` khi duyệt `(k, v)` trong `self.records[rid].items()` và chỉ lấy phần thỏa `k.startswith('_')` rỗng hoặc sai theo cách Python đánh giá. |

<a id="food_data-l260"></a>

### `FoodCatalog.search` ở dòng 260

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [260](../ai-service/rag_app/food_data.py#L260) | `def search(self,query,dataset='auto',limit=8):` | Xếp kết quả theo tên và quy tắc phù hợp, giới hạn số lựa chọn và có thể lọc theo bộ dữ liệu. Khai báo hàm `search()`. Đầu vào gồm `query` là câu đang dùng để xử lý, `dataset`, `limit`. |
| [261](../ai-service/rag_app/food_data.py#L261) | `raw_prefix = raw_grain_prefix(query)` | Lưu vào `raw_prefix` kết quả của lời gọi `raw_grain_prefix(query)`. |
| [262](../ai-service/rag_app/food_data.py#L262) | `q=raw_prefix or normalized(query)` | Lưu vào `q` giá trị đầu dùng được khi xét lần lượt `raw_prefix`, `normalized(query)`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [263](../ai-service/rag_app/food_data.py#L263) | `query_tokens=set(q.split())` | Lưu vào `query_tokens` kết quả bật tín hiệu hoặc đặt giá trị tùy đối tượng nhận qua `set(q.split())`. |
| [264](../ai-service/rag_app/food_data.py#L264) | `explicit_state=bool(query_tokens & {'song','tuoi','chin','luoc','hap','chien','kho…` | Lưu vào `explicit_state` kết quả đổi giá trị thành đúng hoặc sai qua `bool(query_tokens & {'song', 'tuoi', 'chin', 'luoc', 'hap', 'chien', 'kho', 'hop', 'nuong', 'om', '…`. |
| [265](../ai-service/rag_app/food_data.py#L265) | `ranked=[]` | Lưu vào `ranked` danh sách rỗng. |
| [266](../ai-service/rag_app/food_data.py#L266) | `for r in self.records.values():` | Lần lượt lấy `r` từ `self.records.values()` và chạy cùng khối lệnh cho mỗi lượt. |
| [267](../ai-service/rag_app/food_data.py#L267) | `if dataset!='auto' and r['dataset']!=dataset:` | Chạy nhánh thụt vào bên dưới khi `dataset` khác `'auto'` và `r['dataset']` khác `dataset`. |
| [268](../ai-service/rag_app/food_data.py#L268) | `continue` | Bỏ phần còn lại của lượt lặp hiện tại và sang phần tử tiếp theo. |
| [269](../ai-service/rag_app/food_data.py#L269) | `name=r['_name']` | Lưu vào `name` phần tử có khóa hoặc chỉ số `'_name'` trong `r`. |
| [270–271](../ai-service/rag_app/food_data.py#L270) | `if raw_prefix and (r['dataset'] == 'nin_dishes' or not name.startswith(raw_prefix)` | Chạy nhánh thụt vào bên dưới khi `raw_prefix` có giá trị được Python coi là đúng và (`r['dataset']` bằng `'nin_dishes'` hoặc `name.startswith(raw_prefix)` rỗng hoặc sai theo cách Python đánh giá hoặc `set(name.split()) & {'chin', 'nau', 'rang', 'chien', 'hap', 'luoc'}` có giá trị được Python coi là đúng). |
| [272](../ai-service/rag_app/food_data.py#L272) | `continue` | Bỏ phần còn lại của lượt lặp hiện tại và sang phần tử tiếp theo. |
| [273](../ai-service/rag_app/food_data.py#L273) | `if query.lower() in {r['id'].lower(),r['code'].lower()}:` | Chạy nhánh thụt vào bên dưới khi `query.lower()` nằm trong `{r['id'].lower(), r['code'].lower()}`. |
| [274](../ai-service/rag_app/food_data.py#L274) | `score=200` | Lưu vào `score` `200`. |
| [275](../ai-service/rag_app/food_data.py#L275) | `elif not compatible_spelling(query, r['name']):` | Chạy nhánh thụt vào bên dưới khi `compatible_spelling(query, r['name'])` rỗng hoặc sai theo cách Python đánh giá. |
| [276](../ai-service/rag_app/food_data.py#L276) | `continue` | Bỏ phần còn lại của lượt lặp hiện tại và sang phần tử tiếp theo. |
| [277–278](../ai-service/rag_app/food_data.py#L277) | `elif q in {name,r['_english']} or any(q == normalized(a) and compatible_spelling(q…` | Chạy nhánh thụt vào bên dưới khi `q` nằm trong `{name, r['_english']}` hoặc `any((q == normalized(a) and compatible_spelling(query, a) for a in r.…` cho kết quả đúng hoặc tìm được dữ liệu. |
| [279](../ai-service/rag_app/food_data.py#L279) | `score=100` | Lưu vào `score` `100`. |
| [280](../ai-service/rag_app/food_data.py#L280) | `elif q and re.search(r'\b'+re.escape(q)+r'\b',name):` | Chạy nhánh thụt vào bên dưới khi `q` có giá trị được Python coi là đúng và `name` có đoạn khớp mẫu `'\\b' + re.escape(q) + '\\b'`. |
| [281](../ai-service/rag_app/food_data.py#L281) | `score=75-len(name.split())*.3` | Lưu vào `score` `75` trừ hoặc loại các phần tử trong `len(name.split()) * 0.3`. |
| [282](../ai-service/rag_app/food_data.py#L282) | `else:` | Chạy nhánh này khi điều kiện hoặc các nhánh ở trên không chọn khối khác. |
| [283](../ai-service/rag_app/food_data.py#L283) | `tokens=set(q.split())` | Lưu vào `tokens` kết quả bật tín hiệu hoặc đặt giá trị tùy đối tượng nhận qua `set(q.split())`. |
| [284](../ai-service/rag_app/food_data.py#L284) | `common=tokens&set(name.split())` | Lưu vào `common` `tokens` lấy phần chung với `set(name.split())`. |
| [285](../ai-service/rag_app/food_data.py#L285) | `score=55*len(common)/max(len(tokens),1)-abs(len(name.split())-len(tokens)) if comm…` | Lưu vào `score` `55 * len(common) / max(len(tokens), 1) - abs(len(name.split()) - len(…` khi `common` có giá trị được Python coi là đúng, ngược lại lấy `0`. |
| [286](../ai-service/rag_app/food_data.py#L286) | `if 65<=score<100 and name.startswith(q + ' ') and not explicit_state and set(name.…` | Chạy nhánh thụt vào bên dưới khi `65` nhỏ hơn hoặc bằng `score` nhỏ hơn `100` và `name.startswith(q + ' ')` cho kết quả đúng hoặc tìm được dữ liệu và `explicit_state` rỗng hoặc sai theo cách Python đánh giá và `set(name.split()) & {'tuoi', 'song'}` có giá trị được Python coi là đúng. |
| [287](../ai-service/rag_app/food_data.py#L287) | `score+=4` | Cập nhật ngay `score` bằng cách cộng hoặc nối với `4`. |
| [288–290](../ai-service/rag_app/food_data.py#L288) | `if raw_prefix:` | Chạy nhánh thụt vào bên dưới khi `raw_prefix` có giá trị được Python coi là đúng. |
| [291](../ai-service/rag_app/food_data.py#L291) | `score = min(score, 64)` | Lưu vào `score` kết quả của lời gọi `min(score, 64)`. |
| [292](../ai-service/rag_app/food_data.py#L292) | `if score>=25:` | Chạy nhánh thụt vào bên dưới khi `score` lớn hơn hoặc bằng `25`. |
| [293](../ai-service/rag_app/food_data.py#L293) | `ranked.append((score,1 if r['dataset']=='nin_foods' else 0,r))` | Thêm một phần tử vào cuối danh sách bằng `ranked.append((score, 1 if r['dataset'] == 'nin_foods' else 0, r))`. |
| [294](../ai-service/rag_app/food_data.py#L294) | `ranked.sort(key=lambda row:(-row[0],-row[1],row[2]['id']))` | Gọi `ranked.sort(key=lambda row: (-row[0], -row[1], row[2]['id']))`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [295](../ai-service/rag_app/food_data.py#L295) | `return [{**self.get(r['id']),'match_score':round(score,2)} for score,_,r in ranked…` | Kết thúc hàm và trả danh sách tạo từ giá trị `{**self.get(r['id']), 'match_score': round(score, 2)}` khi duyệt `(score, _, r)` trong `ranked[:limit]`. |

<a id="food_data-l297"></a>

### `FoodCatalog.looks_like_lookup` ở dòng 297

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [297](../ai-service/rag_app/food_data.py#L297) | `def looks_like_lookup(self,query):` | Khai báo hàm `looks_like_lookup()`. Đầu vào gồm `query` là câu đang dùng để xử lý. |
| [298](../ai-service/rag_app/food_data.py#L298) | `if is_intake_advice(query) or is_glycemic_comparison(query):` | Chạy nhánh thụt vào bên dưới khi `is_intake_advice(query)` cho kết quả đúng hoặc tìm được dữ liệu hoặc `is_glycemic_comparison(query)` cho kết quả đúng hoặc tìm được dữ liệu. |
| [299](../ai-service/rag_app/food_data.py#L299) | `return False` | Kết thúc hàm và trả `False`. |
| [300](../ai-service/rag_app/food_data.py#L300) | `q=food_quantity_text(query)` | Lưu vào `q` kết quả của lời gọi `food_quantity_text(query)`. |
| [301–304](../ai-service/rag_app/food_data.py#L301) | `return bool(re.search(r'\b(?:nin_foods\|nin_dishes\|fct2007\|usda):[a-z0-9-]+\b',q)` | Kết thúc hàm và trả kết quả đổi giá trị thành đúng hoặc sai qua `bool(re.search('\\b(?:nin_foods\|nin_dishes\|fct2007\|usda):[a-z0-9-]+\\b', q) or re.search('\\d+(?:[.…`. |

<a id="food_data-l306"></a>

### `FoodCatalog.bind_explicit_ids` ở dòng 306

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [306](../ai-service/rag_app/food_data.py#L306) | `def bind_explicit_ids(self,plan,question):` | Xác định ID người dùng chỉ định trong câu để giảm nhầm với thực phẩm tên gần giống. Khai báo hàm `bind_explicit_ids()`. Đầu vào gồm `plan` là thực đơn hoặc cấu hình cho thao tác hiện tại, `question`. |
| [307](../ai-service/rag_app/food_data.py#L307) | `"""A user's selected source ID takes precedence over model name parsing."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [308](../ai-service/rag_app/food_data.py#L308) | `ids=list(dict.fromkeys(re.findall(r'\b(?:nin_foods\|nin_dishes\|fct2007\|usda):[A-Za-…` | Lưu vào `ids` kết quả của lời gọi `list(dict.fromkeys(re.findall('\\b(?:nin_foods\|nin_dishes\|fct2007\|usda):[A-Za-z0-9-]+\\b', question…`. |
| [309](../ai-service/rag_app/food_data.py#L309) | `known=[rid for rid in ids if rid in self.records]` | Lưu vào `known` danh sách tạo từ giá trị `rid` khi duyệt `rid` trong `ids` và chỉ lấy phần thỏa `rid` nằm trong `self.records`. |
| [310](../ai-service/rag_app/food_data.py#L310) | `if len(known)==1 and len(plan.items)==1:` | Chạy nhánh thụt vào bên dưới khi `len(known)` bằng `1` và `len(plan.items)` bằng `1`. |
| [311](../ai-service/rag_app/food_data.py#L311) | `plan.items[0].name=known[0]` | Lưu vào `plan.items[0].name` phần tử có khóa hoặc chỉ số `0` trong `known`. |
| [312](../ai-service/rag_app/food_data.py#L312) | `plan.dataset='auto'` | Lưu vào `plan.dataset` `'auto'`. |
| [313](../ai-service/rag_app/food_data.py#L313) | `elif len(known)>1 and len(known)==len(plan.items):` | Chạy nhánh thụt vào bên dưới khi `len(known)` lớn hơn `1` và `len(known)` bằng `len(plan.items)`. |
| [314](../ai-service/rag_app/food_data.py#L314) | `remaining=list(known)` | Lưu vào `remaining` kết quả của lời gọi `list(known)`. |
| [315](../ai-service/rag_app/food_data.py#L315) | `for item in plan.items:` | Lần lượt lấy `item` từ `plan.items` và chạy cùng khối lệnh cho mỗi lượt. |
| [316](../ai-service/rag_app/food_data.py#L316) | `matches=[rid for rid in remaining if item.name==rid or normalized(item.name)==self…` | Lưu vào `matches` danh sách tạo từ giá trị `rid` khi duyệt `rid` trong `remaining` và chỉ lấy phần thỏa `item.name` bằng `rid` hoặc `normalized(item.name)` bằng `self.records[rid]['_name']`. |
| [317](../ai-service/rag_app/food_data.py#L317) | `if len(matches)==1:` | Chạy nhánh thụt vào bên dưới khi `len(matches)` bằng `1`. |
| [318](../ai-service/rag_app/food_data.py#L318) | `item.name=matches[0]` | Lưu vào `item.name` phần tử có khóa hoặc chỉ số `0` trong `matches`. |
| [319](../ai-service/rag_app/food_data.py#L319) | `remaining.remove(matches[0])` | Gọi `remaining.remove(matches[0])`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [320](../ai-service/rag_app/food_data.py#L320) | `plan.dataset='auto'` | Lưu vào `plan.dataset` `'auto'`. |
| [321](../ai-service/rag_app/food_data.py#L321) | `return plan` | Kết thúc hàm và trả `plan` (thực đơn hoặc cấu hình cho thao tác hiện tại). |

<a id="food_data-l323"></a>

### `FoodCatalog.resolve_selection` ở dòng 323

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [323](../ai-service/rag_app/food_data.py#L323) | `def resolve_selection(self, question, history):` | Đọc lựa chọn của lượt sau dựa trên tên, số thứ tự hoặc thông tin đã trả ở lượt trước. Khai báo hàm `resolve_selection()`. Đầu vào gồm `question`, `history` là các lượt chat trước. |
| [324–325](../ai-service/rag_app/food_data.py#L324) | `"""Merge a bare selected name/ID into the pending request, without an` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [326](../ai-service/rag_app/food_data.py#L326) | `if not history:` | Chạy nhánh thụt vào bên dưới khi `history` rỗng hoặc sai theo cách Python đánh giá. |
| [327](../ai-service/rag_app/food_data.py#L327) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [328](../ai-service/rag_app/food_data.py#L328) | `result = history[-1].get('response', {}).get('food_result') or {}` | Lưu vào `result` giá trị đầu dùng được khi xét lần lượt `history[-1].get('response', {}).get('food_result')`, `{}`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [329](../ai-service/rag_app/food_data.py#L329) | `pending = result.get('unresolved', [])` | Lưu vào `pending` giá trị của khóa `'unresolved'` trong `result`, dùng `[]` nếu thiếu khóa. |
| [330](../ai-service/rag_app/food_data.py#L330) | `q = normalized(question.strip(' .!?'))` | Lưu vào `q` kết quả của lời gọi `normalized(question.strip(' .!?'))`. |
| [331–334](../ai-service/rag_app/food_data.py#L331) | `matches = [(p, c) for p in pending for c in p.get('candidates', [])` | Lưu vào `matches` danh sách tạo từ giá trị `(p, c)` khi duyệt `p` trong `pending`, rồi duyệt `c` trong `p.get('candidates', [])` và chỉ lấy phần thỏa (`q == normalized(c['name'])` và `compatible_spelling(question, c['name'])` và `spelling(question.strip(' .!?')) != spelling(p['query'])`) hoặc `question.strip()` bằng `c['id']`. |
| [335](../ai-service/rag_app/food_data.py#L335) | `if not matches or len({p['query'] for p, _ in matches}) != 1:` | Chạy nhánh thụt vào bên dưới khi `matches` rỗng hoặc sai theo cách Python đánh giá hoặc `len({p['query'] for p, _ in matches})` khác `1`. |
| [336](../ai-service/rag_app/food_data.py#L336) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [337](../ai-service/rag_app/food_data.py#L337) | `# Same name across sources: keep the original candidate priority.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [338](../ai-service/rag_app/food_data.py#L338) | `pending_item, selected = matches[0]` | Lưu vào `(pending_item, selected)` phần tử có khóa hoặc chỉ số `0` trong `matches`. |
| [339](../ai-service/rag_app/food_data.py#L339) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [340](../ai-service/rag_app/food_data.py#L340) | `plan = FoodPlan.model_validate(result['request'])` | Lưu vào `plan` kết quả kiểm dữ liệu theo lớp Pydantic và chuyển thành đối tượng qua `FoodPlan.model_validate(result['request'])`. |
| [341](../ai-service/rag_app/food_data.py#L341) | `except (KeyError, ValueError):` | Đón lỗi `(KeyError, ValueError)`, rồi chạy phần xử lý bên dưới. |
| [342](../ai-service/rag_app/food_data.py#L342) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [343](../ai-service/rag_app/food_data.py#L343) | `items = [i for i in plan.items if i.name == pending_item['query']]` | Lưu vào `items` danh sách tạo từ giá trị `i` khi duyệt `i` trong `plan.items` và chỉ lấy phần thỏa `i.name` bằng `pending_item['query']`. |
| [344](../ai-service/rag_app/food_data.py#L344) | `if len(items) != 1:` | Chạy nhánh thụt vào bên dưới khi `len(items)` khác `1`. |
| [345](../ai-service/rag_app/food_data.py#L345) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [346](../ai-service/rag_app/food_data.py#L346) | `items[0].name = selected['id']` | Lưu vào `items[0].name` phần tử có khóa hoặc chỉ số `'id'` trong `selected`. |
| [347](../ai-service/rag_app/food_data.py#L347) | `plan.dataset = 'auto'` | Lưu vào `plan.dataset` `'auto'`. |
| [348](../ai-service/rag_app/food_data.py#L348) | `plan.clarification = ''` | Lưu vào `plan.clarification` `''`. |
| [349](../ai-service/rag_app/food_data.py#L349) | `return plan` | Kết thúc hàm và trả `plan` (thực đơn hoặc cấu hình cho thao tác hiện tại). |

<a id="food_data-l351"></a>

### `FoodCatalog.simple_lookup` ở dòng 351

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [351](../ai-service/rag_app/food_data.py#L351) | `def simple_lookup(self, question):` | Nhận dạng phép tra đơn giản từ câu, lập `FoodPlan` cục bộ để có thể xử lý tiếp mà không cần model lập kế hoạch. Khai báo hàm `simple_lookup()`. Đầu vào gồm `question`. |
| [352–353](../ai-service/rag_app/food_data.py#L352) | `"""Parse only explicit single-food quantity + nutrient questions.` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [354](../ai-service/rag_app/food_data.py#L354) | `summed = re.fullmatch(r'\s*(?:tổng\|tính tổng)\s+(.+?)\s+(?:có\s+)?bao nhiêu\s+(.+?…` | Lưu vào `summed` kết quả tìm mẫu `'\\s*(?:tổng\|tính tổng)\\s+(.+?)\\s+(?:có\\s+)?bao nhiêu\\s+(.+?)[?!.]*\\s*'` trên toàn bộ `question`. |
| [355](../ai-service/rag_app/food_data.py#L355) | `if summed:` | Chạy nhánh thụt vào bên dưới khi `summed` có giá trị được Python coi là đúng. |
| [356](../ai-service/rag_app/food_data.py#L356) | `parts = re.split(r'\s+và\s+\|\s*\+\s*', summed[1], flags=re.I)` | Lưu vào `parts` các phần văn bản được tách theo mẫu qua `re.split('\\s+và\\s+\|\\s*\\+\\s*', summed[1], flags=re.I)`. |
| [357](../ai-service/rag_app/food_data.py#L357) | `fields = [s.strip(' ?!.') for s in re.split(r'\s+và\s+\|,', summed[2], flags=re.I)]` | Lưu vào `fields` danh sách tạo từ giá trị `s.strip(' ?!.')` khi duyệt `s` trong `re.split('\\s+và\\s+\|,', summed[2], flags=re.I)`. |
| [358](../ai-service/rag_app/food_data.py#L358) | `items = []` | Lưu vào `items` danh sách rỗng. |
| [359](../ai-service/rag_app/food_data.py#L359) | `for part in parts:` | Lần lượt lấy `part` từ `parts` và chạy cùng khối lệnh cho mỗi lượt. |
| [360](../ai-service/rag_app/food_data.py#L360) | `match = re.fullmatch(r'(\d+(?:[.,]\d+)?)\s*(g\|gram\|gam\|kg)\s+(.+)', part, re.I)` | Lưu vào `match` kết quả tìm mẫu `'(\\d+(?:[.,]\\d+)?)\\s*(g\|gram\|gam\|kg)\\s+(.+)'` trên toàn bộ `part`. |
| [361](../ai-service/rag_app/food_data.py#L361) | `if not match:` | Chạy nhánh thụt vào bên dưới khi `match` rỗng hoặc sai theo cách Python đánh giá. |
| [362](../ai-service/rag_app/food_data.py#L362) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [363](../ai-service/rag_app/food_data.py#L363) | `amount, unit, name = match.groups()` | Lưu vào `(amount, unit, name)` kết quả của lời gọi `match.groups()`. |
| [364](../ai-service/rag_app/food_data.py#L364) | `matches = self.search(name)` | Lưu vào `matches` kết quả của lời gọi `self.search(name)`. |
| [365](../ai-service/rag_app/food_data.py#L365) | `if not matches or matches[0]['match_score'] != 100:` | Chạy nhánh thụt vào bên dưới khi `matches` rỗng hoặc sai theo cách Python đánh giá hoặc `matches[0]['match_score']` khác `100`. |
| [366](../ai-service/rag_app/food_data.py#L366) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [367](../ai-service/rag_app/food_data.py#L367) | `items.append(FoodItem(name=name, amount=float(amount.replace(',', '.')), unit=unit…` | Thêm một phần tử vào cuối danh sách bằng `items.append(FoodItem(name=name, amount=float(amount.replace(',', '.')), unit=unit.lower()))`. |
| [368–369](../ai-service/rag_app/food_data.py#L368) | `if (2 <= len(items) <= 5 and fields and all(canonical(f, '') in {'energy', 'protei…` | Chạy nhánh thụt vào bên dưới khi `2` nhỏ hơn hoặc bằng `len(items)` nhỏ hơn hoặc bằng `5` và `fields` có giá trị được Python coi là đúng và `all((canonical(f, '') in {'energy', 'protein', 'fat', 'carbohydrate',…` cho kết quả đúng hoặc tìm được dữ liệu. |
| [370](../ai-service/rag_app/food_data.py#L370) | `return FoodPlan(operation='sum', items=items, nutrients=fields)` | Kết thúc hàm và trả đối tượng `FoodPlan(operation='sum', items=items, nutrients=fields)`. |
| [371](../ai-service/rag_app/food_data.py#L371) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [372](../ai-service/rag_app/food_data.py#L372) | `quantity = r'(?P<amount>\d+(?:[.,]\d+)?)\s*(?P<unit>g\|gram\|gam\|kg\|ml)'` | Lưu vào `quantity` `'(?P<amount>\\d+(?:[.,]\\d+)?)\\s*(?P<unit>g\|gram\|gam\|kg\|ml)'`. |
| [373](../ai-service/rag_app/food_data.py#L373) | `suffix = r'\s+(?:có\s+)?bao nhiêu\s+(?P<nutrients>.+?)[?!.]*\s*'` | Lưu vào `suffix` `'\\s+(?:có\\s+)?bao nhiêu\\s+(?P<nutrients>.+?)[?!.]*\\s*'`. |
| [374](../ai-service/rag_app/food_data.py#L374) | `match = re.fullmatch(rf'\s*{quantity}\s+(?P<name>.+?){suffix}', question, re.I)` | Lưu vào `match` kết quả tìm mẫu `f'\\s*{quantity}\\s+(?P<name>.+?){suffix}'` trên toàn bộ `question`. |
| [375](../ai-service/rag_app/food_data.py#L375) | `if not match:` | Chạy nhánh thụt vào bên dưới khi `match` rỗng hoặc sai theo cách Python đánh giá. |
| [376](../ai-service/rag_app/food_data.py#L376) | `match = re.fullmatch(rf'\s*(?P<name>.+?)\s+{quantity}{suffix}', question, re.I)` | Lưu vào `match` kết quả tìm mẫu `f'\\s*(?P<name>.+?)\\s+{quantity}{suffix}'` trên toàn bộ `question`. |
| [377](../ai-service/rag_app/food_data.py#L377) | `if not match:` | Chạy nhánh thụt vào bên dưới khi `match` rỗng hoặc sai theo cách Python đánh giá. |
| [378](../ai-service/rag_app/food_data.py#L378) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [379](../ai-service/rag_app/food_data.py#L379) | `amount, unit, name, nutrients = (match[key] for key in ("amount", "unit", "name",…` | Lưu vào `(amount, unit, name, nutrients)` dãy giá trị tạo dần tạo từ giá trị `match[key]` khi duyệt `key` trong `('amount', 'unit', 'name', 'nutrients')`. |
| [380](../ai-service/rag_app/food_data.py#L380) | `if re.search(r'\b(?:va\|voi\|tong\|so sanh\|theo\|2007\|bang\|sach)\b', fold(name)):` | Chạy nhánh thụt vào bên dưới khi `fold(name)` có đoạn khớp mẫu `'\\b(?:va\|voi\|tong\|so sanh\|theo\|2007\|bang\|sach)\\b'`. |
| [381](../ai-service/rag_app/food_data.py#L381) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [382](../ai-service/rag_app/food_data.py#L382) | `fields = [s.strip(' ?!.') for s in re.split(r'\s+và\s+\|,', nutrients, flags=re.I)]` | Lưu vào `fields` danh sách tạo từ giá trị `s.strip(' ?!.')` khi duyệt `s` trong `re.split('\\s+và\\s+\|,', nutrients, flags=re.I)`. |
| [383–388](../ai-service/rag_app/food_data.py#L383) | `explicit_fields = { 'calo', 'kcal', 'nang luong', 'dam', 'chat dam', 'protein', 'c…` | Lưu vào `explicit_fields` tập hợp bỏ trùng `{'calo', 'kcal', 'nang luong', 'dam', 'chat dam', 'protein', 'carb', 'carbs', 'carbohydrate', 'glucid',…`. |
| [389–390](../ai-service/rag_app/food_data.py#L389) | `# A missing or ambiguous name is still an explicit question. Only` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [391](../ai-service/rag_app/food_data.py#L391) | `if is_intake_advice(question) or not fields or any(fold(f) not in explicit_fields…` | Chạy nhánh thụt vào bên dưới khi `is_intake_advice(question)` cho kết quả đúng hoặc tìm được dữ liệu hoặc `fields` rỗng hoặc sai theo cách Python đánh giá hoặc `any((fold(f) not in explicit_fields for f in fields))` cho kết quả đúng hoặc tìm được dữ liệu. |
| [392](../ai-service/rag_app/food_data.py#L392) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [393](../ai-service/rag_app/food_data.py#L393) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [394](../ai-service/rag_app/food_data.py#L394) | `return FoodPlan(operation='lookup', items=[FoodItem(name=name, amount=float(amount…` | Kết thúc hàm và trả đối tượng `FoodPlan(operation='lookup', items=[FoodItem(name=name, amount=float(amount.replace(',', '.')), uni…`. |
| [395](../ai-service/rag_app/food_data.py#L395) | `except ValueError:` | Đón lỗi `ValueError`, rồi chạy phần xử lý bên dưới. |
| [396](../ai-service/rag_app/food_data.py#L396) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |

<a id="food_data-l398"></a>

### `FoodCatalog.simple_energy_comparison` ở dòng 398

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [398](../ai-service/rag_app/food_data.py#L398) | `def simple_energy_comparison(self, question):` | Nhận câu so sánh năng lượng đơn giản, tìm bản ghi và trả đường tính phù hợp khi kết quả khớp loại câu hỏi. Khai báo hàm `simple_energy_comparison()`. Đầu vào gồm `question`. |
| [399](../ai-service/rag_app/food_data.py#L399) | `"""Answer a comparison directly only when both foods and amounts are grounded."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [400](../ai-service/rag_app/food_data.py#L400) | `question = unicodedata.normalize('NFC', question).strip(' \t\r\n?!.')` | Lưu vào `question` kết quả bỏ khoảng trắng hai đầu theo mặc định qua `unicodedata.normalize('NFC', question).strip(' \t\r\n?!.')`. |
| [401](../ai-service/rag_app/food_data.py#L401) | `pair = rf'(.+?){COMPARED_WITH}(.+?)'` | Lưu vào `pair` chuỗi định dạng `f'(.+?){COMPARED_WITH}(.+?)'` có chèn `COMPARED_WITH`. |
| [402–408](../ai-service/rag_app/food_data.py#L402) | `match = re.fullmatch( rf'(?:(?:vậy\|vay\|thế\|the\|còn\|con)[,\s]+)?{pair},?\s+'` | Lưu vào `match` giá trị đầu dùng được khi xét lần lượt `re.fullmatch(f'(?:(?:vậy\|vay\|thế\|the\|còn\|con)[,\\s]+)?{pair},?\\s+(?:(?:(?…`, `re.fullmatch(f'(?:so sánh\|so sanh)\\s+{ENERGY_TERM}\\s+(?:(?:của\|cua)\\s+)…`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [409](../ai-service/rag_app/food_data.py#L409) | `if not match or is_intake_advice(question):` | Chạy nhánh thụt vào bên dưới khi `match` rỗng hoặc sai theo cách Python đánh giá hoặc `is_intake_advice(question)` cho kết quả đúng hoặc tìm được dữ liệu. |
| [410](../ai-service/rag_app/food_data.py#L410) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [412](../ai-service/rag_app/food_data.py#L412) | `items = []` | Lưu vào `items` danh sách rỗng. |
| [413](../ai-service/rag_app/food_data.py#L413) | `for operand in (match[1], match[2]):` | Lần lượt lấy `operand` từ `(match[1], match[2])` và chạy cùng khối lệnh cho mỗi lượt. |
| [414](../ai-service/rag_app/food_data.py#L414) | `portion = re.fullmatch(r'(\d+(?:[.,]\d+)?)\s*(g\|gram\|gam\|kg)\s+(.+)', operand, re.…` | Lưu vào `portion` kết quả tìm mẫu `'(\\d+(?:[.,]\\d+)?)\\s*(g\|gram\|gam\|kg)\\s+(.+)'` trên toàn bộ `operand`. |
| [415](../ai-service/rag_app/food_data.py#L415) | `name = portion[3] if portion else operand` | Lưu vào `name` `portion[3]` khi `portion` có giá trị được Python coi là đúng, ngược lại lấy `operand`. |
| [416](../ai-service/rag_app/food_data.py#L416) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [417–418](../ai-service/rag_app/food_data.py#L417) | `items.append(FoodItem(name=name, amount=float(portion[1].replace(',', '.')) if por…` | Thêm một phần tử vào cuối danh sách bằng `items.append(FoodItem(name=name, amount=float(portion[1].replace(',', '.')) if portion else None, u…`. |
| [419](../ai-service/rag_app/food_data.py#L419) | `except ValueError:` | Đón lỗi `ValueError`, rồi chạy phần xử lý bên dưới. |
| [420](../ai-service/rag_app/food_data.py#L420) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [421](../ai-service/rag_app/food_data.py#L421) | `first, second = items` | Gán `(first, second)` bằng `items` để giữ các món hoặc các bản ghi đang xét. |
| [422](../ai-service/rag_app/food_data.py#L422) | `meats = [re.sub(r' (?:song\|tuoi)$', '', normalized(item.name)) for item in items]` | Lưu vào `meats` danh sách tạo từ giá trị `re.sub(' (?:song\|tuoi)$', '', normalized(item.name))` khi duyệt `item` trong `items`. |
| [423–424](../ai-service/rag_app/food_data.py#L423) | `# Keep broad species names ambiguous in ordinary lookups. A pair of` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [425](../ai-service/rag_app/food_data.py#L425) | `example = all(item.amount is None for item in items) and set(meats) == LEAN_MEAT_E…` | Lưu vào `example` kết quả của `all((item.amount is None for item in items))`, `set(meats) == LEAN_MEAT_EXAMPLES.keys()` theo thứ tự, dừng khi gặp vế rỗng hoặc sai. |
| [426](../ai-service/rag_app/food_data.py#L426) | `if example:` | Chạy nhánh thụt vào bên dưới khi `example` có giá trị được Python coi là đúng. |
| [427](../ai-service/rag_app/food_data.py#L427) | `items = [FoodItem(name=LEAN_MEAT_EXAMPLES[meat]) for meat in meats]` | Lưu vào `items` danh sách tạo từ giá trị `FoodItem(name=LEAN_MEAT_EXAMPLES[meat])` khi duyệt `meat` trong `meats`. |
| [428–429](../ai-service/rag_app/food_data.py#L428) | `if any(item.name not in self.records or not compatible_spelling(operand.name, self…` | Chạy nhánh thụt vào bên dưới khi `any((item.name not in self.records or not compatible_spelling(operand…` cho kết quả đúng hoặc tìm được dữ liệu. |
| [430](../ai-service/rag_app/food_data.py#L430) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [431](../ai-service/rag_app/food_data.py#L431) | `else:` | Chạy nhánh này khi điều kiện hoặc các nhánh ở trên không chọn khối khác. |
| [432](../ai-service/rag_app/food_data.py#L432) | `for item in items:` | Lần lượt lấy `item` từ `items` và chạy cùng khối lệnh cho mỗi lượt. |
| [433](../ai-service/rag_app/food_data.py#L433) | `candidates = self.search(item.name, limit=1)` | Lưu vào `candidates` kết quả của lời gọi `self.search(item.name, limit=1)`. |
| [434](../ai-service/rag_app/food_data.py#L434) | `if not candidates or candidates[0]['match_score'] < 100:` | Chạy nhánh thụt vào bên dưới khi `candidates` rỗng hoặc sai theo cách Python đánh giá hoặc `candidates[0]['match_score']` nhỏ hơn `100`. |
| [435](../ai-service/rag_app/food_data.py#L435) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [436](../ai-service/rag_app/food_data.py#L436) | `if (first.amount is None) != (second.amount is None):` | Chạy nhánh thụt vào bên dưới khi `first.amount is None` khác `second.amount is None`. |
| [437](../ai-service/rag_app/food_data.py#L437) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [438](../ai-service/rag_app/food_data.py#L438) | `if not example and bool(re.search(FOOD_PREPARATION, fold(first.name))) != bool(re.…` | Chạy nhánh thụt vào bên dưới khi `example` rỗng hoặc sai theo cách Python đánh giá và `bool(re.search(FOOD_PREPARATION, fold(first.name)))` khác `bool(re.search(FOOD_PREPARATION, fold(second.name)))`. |
| [439](../ai-service/rag_app/food_data.py#L439) | `return None # A single preparation word may qualify both foods.` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [441](../ai-service/rag_app/food_data.py#L441) | `plan = FoodPlan(operation='compare', items=items, nutrients=['calo'])` | Lưu vào `plan` đối tượng `FoodPlan(operation='compare', items=items, nutrients=['calo'])`. |
| [442](../ai-service/rag_app/food_data.py#L442) | `result = self.execute(plan)` | Lưu vào `result` kết quả của lời gọi `self.execute(plan)`. |
| [443](../ai-service/rag_app/food_data.py#L443) | `result['request'] = plan.model_dump()` | Lưu vào `result['request']` kết quả đổi đối tượng Pydantic thành dữ liệu có thể tuần tự hóa qua `plan.model_dump()`. |
| [444](../ai-service/rag_app/food_data.py#L444) | `answer = format_energy_comparison(result, question, example=example)` | Lưu vào `answer` kết quả của lời gọi `format_energy_comparison(result, question, example=example)`. |
| [445](../ai-service/rag_app/food_data.py#L445) | `return (answer, result) if answer else None` | Kết thúc hàm và trả `(answer, result)` khi `answer` có giá trị được Python coi là đúng, ngược lại lấy `None`. |

<a id="food_data-l447"></a>

### `FoodCatalog.execute` ở dòng 447

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [447](../ai-service/rag_app/food_data.py#L447) | `def execute(self,plan):` | Tra các mục trong `plan`, thử khớp bản ghi, chuyển lượng theo cơ sở nguồn và giữ từng phần không xác định được trong `unresolved`. Khai báo hàm `execute()`. Đầu vào gồm `plan` là thực đơn hoặc cấu hình cho thao tác hiện tại. |
| [448–449](../ai-service/rag_app/food_data.py#L448) | `output={'operation':plan.operation,'items':[],'unresolved':[],'totals':[],'notes':…` | Lưu vào `output` từ điển gồm 7 mục. Các mục dài có chú giải ngay dưới. |
| [450](../ai-service/rag_app/food_data.py#L450) | `# Model-written clarification is dialogue data, never verified evidence.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [451](../ai-service/rag_app/food_data.py#L451) | `output['clarification'] = plan.clarification` | Gán `output['clarification']` bằng `plan.clarification`. |
| [452](../ai-service/rag_app/food_data.py#L452) | `for requested in plan.items:` | Lần lượt lấy `requested` từ `plan.items` và chạy cùng khối lệnh cho mỗi lượt. |
| [453](../ai-service/rag_app/food_data.py#L453) | `candidates=self.search(requested.name,plan.dataset)` | Lưu vào `candidates` kết quả của lời gọi `self.search(requested.name, plan.dataset)`. |
| [454](../ai-service/rag_app/food_data.py#L454) | `if not candidates:` | Chạy nhánh thụt vào bên dưới khi `candidates` rỗng hoặc sai theo cách Python đánh giá. |
| [455](../ai-service/rag_app/food_data.py#L455) | `output['unresolved'].append({'query':requested.name,'reason':'Chưa có dữ liệu phù…` | Thêm một phần tử vào cuối danh sách bằng `output['unresolved'].append({'query': requested.name, 'reason': 'Chưa có dữ liệu phù hợp với thực p…`. |
| [456](../ai-service/rag_app/food_data.py#L456) | `continue` | Bỏ phần còn lại của lượt lặp hiện tại và sang phần tử tiếp theo. |
| [457](../ai-service/rag_app/food_data.py#L457) | `best=candidates[0]` | Lưu vào `best` phần tử có khóa hoặc chỉ số `0` trong `candidates`. |
| [458](../ai-service/rag_app/food_data.py#L458) | `exact=[c for c in candidates if c['match_score']>=100]` | Lưu vào `exact` danh sách tạo từ giá trị `c` khi duyệt `c` trong `candidates` và chỉ lấy phần thỏa `c['match_score']` lớn hơn hoặc bằng `100`. |
| [459](../ai-service/rag_app/food_data.py#L459) | `same_source_exact=[c for c in exact if c['dataset']==best['dataset']]` | Lưu vào `same_source_exact` danh sách tạo từ giá trị `c` khi duyệt `c` trong `exact` và chỉ lấy phần thỏa `c['dataset']` bằng `best['dataset']`. |
| [460](../ai-service/rag_app/food_data.py#L460) | `prefix = normalized(requested.name)` | Lưu vào `prefix` kết quả của lời gọi `normalized(requested.name)`. |
| [461–462](../ai-service/rag_app/food_data.py#L461) | `# An ASCII exact match is not unambiguous if a different accented` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [463–464](../ai-service/rag_app/food_data.py#L463) | `spellings = {tuple(spelling(c['name']).split()[:len(prefix.split())]) for c in can…` | Lưu vào `spellings` tập hợp tạo từ giá trị `tuple(spelling(c['name']).split()[:len(prefix.split())])` khi duyệt `c` trong `candidates` và chỉ lấy phần thỏa `normalized(c['name'])` bằng `prefix` hoặc `normalized(c['name']).startswith(prefix + ' ')` cho kết quả đúng hoặc tìm được dữ liệu. |
| [465](../ai-service/rag_app/food_data.py#L465) | `accent_ambiguous = spelling(requested.name) == fold(spelling(requested.name)) and…` | Lưu vào `accent_ambiguous` kết quả của `spelling(requested.name) == fold(spelling(requested.name))`, `len(spellings) > 1` theo thứ tự, dừng khi gặp vế rỗng hoặc sai. |
| [466](../ai-service/rag_app/food_data.py#L466) | `# Identical names in older sources are alternatives, never silently mixed.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |

<a id="food_data-l467"></a>

#### Nhận biết tên món mơ hồ · dòng 467

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [467](../ai-service/rag_app/food_data.py#L467) | `if accent_ambiguous or len(same_source_exact)>1 or (not exact and (best['match_sco…` | Khi nhiều tên còn mơ hồ, tên khác dấu cùng khớp hoặc ứng viên chưa đủ rõ, chuẩn bị danh sách yêu cầu người dùng chọn thay vì chọn đại một món. |
| [468](../ai-service/rag_app/food_data.py#L468) | `choices = candidates` | Gán `choices` bằng `candidates`. |
| [469–471](../ai-service/rag_app/food_data.py#L469) | `if not exact:` | Chạy nhánh thụt vào bên dưới khi `exact` rỗng hoặc sai theo cách Python đánh giá. |
| [472](../ai-service/rag_app/food_data.py#L472) | `prefix = raw_grain_prefix(requested.name) or normalized(requested.name)` | Lưu vào `prefix` giá trị đầu dùng được khi xét lần lượt `raw_grain_prefix(requested.name)`, `normalized(requested.name)`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [473–474](../ai-service/rag_app/food_data.py#L473) | `# Regions may follow a more specific variant ("bún bò giò heo (Huế)").` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [475](../ai-service/rag_app/food_data.py#L475) | `words = prefix.split()` | Lưu vào `words` kết quả tách chuỗi theo dấu phân cách hoặc khoảng trắng qua `prefix.split()`. |
| [476](../ai-service/rag_app/food_data.py#L476) | `choices = []` | Lưu vào `choices` danh sách rỗng. |
| [477](../ai-service/rag_app/food_data.py#L477) | `for candidate in candidates:` | Lần lượt lấy `candidate` từ `candidates` và chạy cùng khối lệnh cho mỗi lượt. |
| [478](../ai-service/rag_app/food_data.py#L478) | `name = normalized(candidate['name'])` | Lưu vào `name` kết quả của lời gọi `normalized(candidate['name'])`. |
| [479–481](../ai-service/rag_app/food_data.py#L479) | `if (name == prefix or name.startswith(prefix + ' ') or` | Chạy nhánh thụt vào bên dưới khi `name` bằng `prefix` hoặc `name.startswith(prefix + ' ')` cho kết quả đúng hoặc tìm được dữ liệu hoặc (`len(words)` lớn hơn hoặc bằng `3` và `name.startswith(' '.join(words[:2]) + ' ')` cho kết quả đúng hoặc tìm được dữ liệu và `set(words[2:]).issubset(name.split())` cho kết quả đúng hoặc tìm được dữ liệu). |
| [482](../ai-service/rag_app/food_data.py#L482) | `choices.append(candidate)` | Thêm một phần tử vào cuối danh sách bằng `choices.append(candidate)`. |
| [483](../ai-service/rag_app/food_data.py#L483) | `seen = set()` | Lưu vào `seen` tập hợp rỗng. |
| [484](../ai-service/rag_app/food_data.py#L484) | `unique = []` | Lưu vào `unique` danh sách rỗng. |
| [485](../ai-service/rag_app/food_data.py#L485) | `for c in choices:` | Lần lượt lấy `c` từ `choices` và chạy cùng khối lệnh cho mỗi lượt. |
| [486](../ai-service/rag_app/food_data.py#L486) | `name = normalized(c['name'])` | Lưu vào `name` kết quả của lời gọi `normalized(c['name'])`. |
| [487–488](../ai-service/rag_app/food_data.py#L487) | `# Keep same-source duplicate records distinguishable, but` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [489](../ai-service/rag_app/food_data.py#L489) | `if name in seen and c['dataset'] != best['dataset']:` | Chạy nhánh thụt vào bên dưới khi `name` nằm trong `seen` và `c['dataset']` khác `best['dataset']`. |
| [490](../ai-service/rag_app/food_data.py#L490) | `continue` | Bỏ phần còn lại của lượt lặp hiện tại và sang phần tử tiếp theo. |
| [491](../ai-service/rag_app/food_data.py#L491) | `seen.add(name)` | Thêm phần tử hoặc dữ liệu vào đối tượng nhận bằng `seen.add(name)`. |
| [492](../ai-service/rag_app/food_data.py#L492) | `unique.append(c)` | Thêm một phần tử vào cuối danh sách bằng `unique.append(c)`. |
| [493–496](../ai-service/rag_app/food_data.py#L493) | `output['unresolved'].append({'query':requested.name,` | Thêm một phần tử vào cuối danh sách bằng `output['unresolved'].append({'query': requested.name, 'reason': 'Cần chọn đúng loại/trạng thái thực…`. |
| [497](../ai-service/rag_app/food_data.py#L497) | `continue` | Bỏ phần còn lại của lượt lặp hiện tại và sang phần tử tiếp theo. |
| [498](../ai-service/rag_app/food_data.py#L498) | `item={k:v for k,v in best.items() if k not in {'match_score','nutrients'}}` | Lưu vào `item` từ điển tạo từ khóa `k` và giá trị `v` khi duyệt `(k, v)` trong `best.items()` và chỉ lấy phần thỏa `k` không nằm trong `{'match_score', 'nutrients'}`. |
| [499](../ai-service/rag_app/food_data.py#L499) | `item['alternatives']=[{'id':c['id'],'name':c['name'],'dataset':c['dataset']} for c…` | Lưu vào `item['alternatives']` danh sách tạo từ giá trị `{'id': c['id'], 'name': c['name'], 'dataset': c['dataset']}` khi duyệt `c` trong `exact` và chỉ lấy phần thỏa `c['id']` khác `best['id']`. |
| [500](../ai-service/rag_app/food_data.py#L500) | `item['requested_amount']=requested.amount` | Gán `item['requested_amount']` bằng `requested.amount`. |
| [501](../ai-service/rag_app/food_data.py#L501) | `item['requested_unit']=requested.unit` | Gán `item['requested_unit']` bằng `requested.unit`. |
| [502](../ai-service/rag_app/food_data.py#L502) | `item['requested_name']=requested.name` | Gán `item['requested_name']` bằng `requested.name`. |
| [503–504](../ai-service/rag_app/food_data.py#L503) | `assumption = next((text for alias, text in item.get('alias_assumptions', {}).items…` | Lưu vào `assumption` kết quả của lời gọi `next((text for alias, text in item.get('alias_assumptions', {}).items() if normalized(alias) == nor…`. |
| [505](../ai-service/rag_app/food_data.py#L505) | `item['assumptions'] = [assumption] if assumption else []` | Lưu vào `item['assumptions']` `[assumption]` khi `assumption` có giá trị được Python coi là đúng, ngược lại lấy `[]`. |
| [506](../ai-service/rag_app/food_data.py#L506) | `if assumption and assumption not in output['assumptions']:` | Chạy nhánh thụt vào bên dưới khi `assumption` có giá trị được Python coi là đúng và `assumption` không nằm trong `output['assumptions']`. |
| [507](../ai-service/rag_app/food_data.py#L507) | `output['assumptions'].append(assumption)` | Thêm một phần tử vào cuối danh sách bằng `output['assumptions'].append(assumption)`. |
| [508](../ai-service/rag_app/food_data.py#L508) | `unit=fold(requested.unit.strip())` | Lưu vào `unit` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(requested.unit.strip())`. |

<a id="food_data-l509"></a>

#### Tính theo lượng và cơ sở của bản ghi · dòng 509

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [509](../ai-service/rag_app/food_data.py#L509) | `grams=requested.amount*(1000 if unit in {'kg','kilogram'} else 1) if requested.amo…` | Đổi kg sang gram cho các đơn vị nhận biết được. Nếu lượng ở dạng “một tô” mà thiếu cơ sở quy đổi, `grams` vẫn là `None`. |
| [510](../ai-service/rag_app/food_data.py#L510) | `item['amount_g']=grams` | Gán `item['amount_g']` bằng `grams`. |
| [511](../ai-service/rag_app/food_data.py#L511) | `item['calculation_available']=best['reference_amount_g'] is not None and (requeste…` | Chỉ đánh dấu tính được nếu bản ghi có cơ sở gram và lượng được nhập có thể quy về gram. Khi người dùng không chỉ định lượng, có thể trả theo cơ sở nguồn. |
| [512](../ai-service/rag_app/food_data.py#L512) | `item['basis_note']=best['basis']` | Lưu vào `item['basis_note']` phần tử có khóa hoặc chỉ số `'basis'` trong `best`. |
| [513](../ai-service/rag_app/food_data.py#L513) | `if requested.amount is not None and grams is None:` | Chạy nhánh thụt vào bên dưới khi `requested.amount` khác giá trị `None` và `grams` chính là `None`. |
| [514](../ai-service/rag_app/food_data.py#L514) | `item['basis_note']+='; chưa có khối lượng tương ứng với đơn vị '+requested.unit+',…` | Cập nhật ngay `item['basis_note']` bằng cách cộng hoặc nối với `'; chưa có khối lượng tương ứng với đơn vị ' + requested.unit` nối với `', không quy đổi sang gram.'`. |
| [515](../ai-service/rag_app/food_data.py#L515) | `factor=Decimal(str(grams or best['reference_amount_g']))/Decimal(str(best['referen…` | Tính hệ số lượng cần hỏi chia cơ sở bản ghi. Ví dụ 150 g trên cơ sở 100 g cho hệ số 1,5. Hệ số chỉ được lập nếu qua điều kiện `calculation_available`. |
| [516](../ai-service/rag_app/food_data.py#L516) | `selected=[]` | Lưu vào `selected` danh sách rỗng. |
| [517](../ai-service/rag_app/food_data.py#L517) | `for nutrient in best['nutrients']:` | Lần lượt lấy `nutrient` từ `best['nutrients']` và chạy cùng khối lệnh cho mỗi lượt. |
| [518](../ai-service/rag_app/food_data.py#L518) | `n=dict(nutrient)` | Lưu vào `n` kết quả của lời gọi `dict(nutrient)`. |
| [519](../ai-service/rag_app/food_data.py#L519) | `n['amount_value']=float((Decimal(str(n['value']))*factor).quantize(Decimal('.00000…` | Nhân từng số gốc với hệ số, dùng `Decimal` và làm tròn theo bước đã định. Nếu thiếu số nguồn hoặc thiếu hệ số, giữ kết quả là `None`. |
| [520](../ai-service/rag_app/food_data.py#L520) | `selected.append(n)` | Thêm một phần tử vào cuối danh sách bằng `selected.append(n)`. |
| [521](../ai-service/rag_app/food_data.py#L521) | `item['nutrients']=selected` | Gán `item['nutrients']` bằng `selected`. |
| [522](../ai-service/rag_app/food_data.py#L522) | `if plan.nutrients:` | Chạy nhánh thụt vào bên dưới khi `plan.nutrients` có giá trị được Python coi là đúng. |
| [523](../ai-service/rag_app/food_data.py#L523) | `wanted=[canonical(n,'') for n in plan.nutrients]` | Lưu vào `wanted` danh sách tạo từ giá trị `canonical(n, '')` khi duyệt `n` trong `plan.nutrients`. |
| [524–525](../ai-service/rag_app/food_data.py#L524) | `# Known synonyms select one canonical nutrient, not every name` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [526](../ai-service/rag_app/food_data.py#L526) | `available_keys = {n['key'] for n in selected}` | Lưu vào `available_keys` tập hợp tạo từ giá trị `n['key']` khi duyệt `n` trong `selected`. |
| [527–529](../ai-service/rag_app/food_data.py#L527) | `shown=[n for n in selected if n['key'] in wanted or any(` | Lưu vào `shown` danh sách tạo từ giá trị `n` khi duyệt `n` trong `selected` và chỉ lấy phần thỏa `n['key']` nằm trong `wanted` hoặc `any((key not in available_keys and normalized(q) in normalized(n['nam…` cho kết quả đúng hoặc tìm được dữ liệu. |
| [530](../ai-service/rag_app/food_data.py#L530) | `for query,key in zip(plan.nutrients,wanted,strict=True):` | Lần lượt lấy `(query, key)` từ `zip(plan.nutrients, wanted, strict=True)` và chạy cùng khối lệnh cho mỗi lượt. |
| [531](../ai-service/rag_app/food_data.py#L531) | `if not any(n['key']==key or normalized(query) in normalized(n['name']) for n in sh…` | Chạy nhánh thụt vào bên dưới khi `any((n['key'] == key or normalized(query) in normalized(n['name']) fo…` rỗng hoặc sai theo cách Python đánh giá. |
| [532–533](../ai-service/rag_app/food_data.py#L532) | `shown.append({'key':key,'name':query,'unit':'','value':None,'amount_value':None,` | Thêm một phần tử vào cuối danh sách bằng `shown.append({'key': key, 'name': query, 'unit': '', 'value': None, 'amount_value': None, 'quality_…`. |
| [534](../ai-service/rag_app/food_data.py#L534) | `item['display_nutrients']=shown` | Gán `item['display_nutrients']` bằng `shown`. |
| [535](../ai-service/rag_app/food_data.py#L535) | `else:` | Chạy nhánh này khi điều kiện hoặc các nhánh ở trên không chọn khối khác. |
| [536](../ai-service/rag_app/food_data.py#L536) | `core={'energy','protein','fat','carbohydrate','fiber','sodium','calcium','iron','c…` | Lưu vào `core` tập hợp bỏ trùng `{'energy', 'protein', 'fat', 'carbohydrate', 'fiber', 'sodium', 'calcium', 'iron', 'cellulose', 'vitamin…`. |
| [537](../ai-service/rag_app/food_data.py#L537) | `item['display_nutrients']=[n for n in selected if n['key'] in core]` | Lưu vào `item['display_nutrients']` danh sách tạo từ giá trị `n` khi duyệt `n` trong `selected` và chỉ lấy phần thỏa `n['key']` nằm trong `core`. |
| [538](../ai-service/rag_app/food_data.py#L538) | `item['record_url']='/api/foods/'+item['id']+'/preview'` | Lưu vào `item['record_url']` `'/api/foods/' + item['id']` nối với `'/preview'`. |
| [539](../ai-service/rag_app/food_data.py#L539) | `output['items'].append(item)` | Thêm một phần tử vào cuối danh sách bằng `output['items'].append(item)`. |

<a id="food_data-l540"></a>

#### Cộng số liệu nhiều thực phẩm · dòng 540

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [540](../ai-service/rag_app/food_data.py#L540) | `if plan.operation=='sum' and output['items'] and not output['unresolved']:` | Với yêu cầu tổng, chỉ đi tiếp khi có các mục đã tra và không còn mục chưa xác định. Khối bên dưới kiểm từng chất có đủ số để cộng. |
| [541](../ai-service/rag_app/food_data.py#L541) | `if all(i['calculation_available'] and i['requested_amount'] is not None for i in o…` | Chạy nhánh thụt vào bên dưới khi `all((i['calculation_available'] and i['requested_amount'] is not None…` cho kết quả đúng hoặc tìm được dữ liệu. |
| [542](../ai-service/rag_app/food_data.py#L542) | `keys=set.union(*[{(n['key'],n['unit'].lower()) for n in i['nutrients']} for i in o…` | Lưu vào `keys` kết quả của lời gọi `set.union(*[{(n['key'], n['unit'].lower()) for n in i['nutrients']} for i in output['items']])`. |
| [543](../ai-service/rag_app/food_data.py#L543) | `keys \|= {('energy','kcal'),('protein','g'),('fat','g'),('carbohydrate','g'),('fibe…` | Cập nhật ngay `keys` bằng cách kết hợp với tập hợp bỏ trùng `{('energy', 'kcal'), ('protein', 'g'), ('fat', 'g'), ('carbohydrate', 'g'), ('fiber', 'g'), ('sodium', '…`. |
| [544](../ai-service/rag_app/food_data.py#L544) | `for key,unit in sorted(keys):` | Lần lượt lấy `(key, unit)` từ `sorted(keys)` và chạy cùng khối lệnh cho mỗi lượt. |
| [545](../ai-service/rag_app/food_data.py#L545) | `groups=[[n for n in i['nutrients'] if (n['key'],n['unit'].lower())==(key,unit)] fo…` | Lưu vào `groups` danh sách tạo từ giá trị `[n for n in i['nutrients'] if (n['key'], n['unit'].lower()) == (key,…` khi duyệt `i` trong `output['items']`. |
| [546](../ai-service/rag_app/food_data.py#L546) | `valid=all(len(group)==1 and group[0]['amount_value'] is not None for group in grou…` | Lưu vào `valid` kết quả kiểm mọi phần tử đều thỏa điều kiện qua `all((len(group) == 1 and group[0]['amount_value'] is not None for group in groups))`. |
| [547](../ai-service/rag_app/food_data.py#L547) | `name=next((group[0]['name'] for group in groups if group),{'fiber':'Chất xơ'}.get(…` | Lưu vào `name` kết quả của lời gọi `next((group[0]['name'] for group in groups if group), {'fiber': 'Chất xơ'}.get(key, key))`. |
| [548–549](../ai-service/rag_app/food_data.py#L548) | `output['totals'].append({'key':key,'name':name,'unit':unit,` | Thêm một phần tử vào cuối danh sách bằng `output['totals'].append({'key': key, 'name': name, 'unit': unit, 'value': float(sum((Decimal(str(gr…`. |
| [550](../ai-service/rag_app/food_data.py#L550) | `output['notes'].append('Tổng chỉ áp dụng các thực phẩm/khối lượng đã tra, không ba…` | Thêm một phần tử vào cuối danh sách bằng `output['notes'].append('Tổng chỉ áp dụng các thực phẩm/khối lượng đã tra, không bao gồm gia vị hoặc…`. |
| [551](../ai-service/rag_app/food_data.py#L551) | `else:` | Chạy nhánh này khi điều kiện hoặc các nhánh ở trên không chọn khối khác. |
| [552](../ai-service/rag_app/food_data.py#L552) | `output['notes'].append('Chưa tính tổng: cần khối lượng bằng gram và cơ sở khẩu phầ…` | Thêm một phần tử vào cuối danh sách bằng `output['notes'].append('Chưa tính tổng: cần khối lượng bằng gram và cơ sở khẩu phần đã xác minh cho…`. |
| [553](../ai-service/rag_app/food_data.py#L553) | `if not plan.items:` | Chạy nhánh thụt vào bên dưới khi `plan.items` rỗng hoặc sai theo cách Python đánh giá. |
| [554](../ai-service/rag_app/food_data.py#L554) | `output['notes'].append('Cần tên thực phẩm/món ăn để tra cứu.')` | Thêm một phần tử vào cuối danh sách bằng `output['notes'].append('Cần tên thực phẩm/món ăn để tra cứu.')`. |
| [555](../ai-service/rag_app/food_data.py#L555) | `if plan.operation == 'sum' and output['unresolved']:` | Chạy nhánh thụt vào bên dưới khi `plan.operation` bằng `'sum'` và `output['unresolved']` có giá trị được Python coi là đúng. |
| [556](../ai-service/rag_app/food_data.py#L556) | `output['notes'].append('Chưa có tổng cho toàn bộ bữa vì còn thành phần chưa xác đị…` | Thêm một phần tử vào cuối danh sách bằng `output['notes'].append('Chưa có tổng cho toàn bộ bữa vì còn thành phần chưa xác định; các giá trị r…`. |
| [557](../ai-service/rag_app/food_data.py#L557) | `wanted={canonical(n,'') for n in plan.nutrients} if plan.nutrients else {'energy',…` | Lưu vào `wanted` `{canonical(n, '') for n in plan.nutrients}` khi `plan.nutrients` có giá trị được Python coi là đúng, ngược lại lấy `{'energy', 'protein', 'fat', 'carbohydrate', 'fiber', 'sodium', 'calc…`. |
| [558](../ai-service/rag_app/food_data.py#L558) | `output['display_totals']=[n for n in output['totals'] if n['key'] in wanted]` | Lưu vào `output['display_totals']` danh sách tạo từ giá trị `n` khi duyệt `n` trong `output['totals']` và chỉ lấy phần thỏa `n['key']` nằm trong `wanted`. |
| [559](../ai-service/rag_app/food_data.py#L559) | `return output` | Kết thúc hàm và trả `output`. |
| [562](../ai-service/rag_app/food_data.py#L562) | `@lru_cache(maxsize=1)` | Ghi nhớ kết quả gọi hàm theo tham số để tái sử dụng ở lượt sau. |

<a id="food_data-l563"></a>

### `get_catalog` ở dòng 563

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [563](../ai-service/rag_app/food_data.py#L563) | `def get_catalog():` | Khai báo hàm `get_catalog()`. |
| [564](../ai-service/rag_app/food_data.py#L564) | `return FoodCatalog()` | Kết thúc hàm và trả đối tượng `FoodCatalog()`. |

<a id="food_data-l567"></a>

### `format_energy_comparison` ở dòng 567

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [567](../ai-service/rag_app/food_data.py#L567) | `def format_energy_comparison(result, question, *, example=False):` | Định dạng một phép so sánh vừa tính, giữ số liệu và giả định liên quan tới lượng và dạng thực phẩm. Khai báo hàm `format_energy_comparison()`. Đầu vào gồm `result`, `question`, `example`. |
| [568](../ai-service/rag_app/food_data.py#L568) | `items = result['items']` | Lưu vào `items` phần tử có khóa hoặc chỉ số `'items'` trong `result`. |
| [569–570](../ai-service/rag_app/food_data.py#L569) | `if (result['operation'] != 'compare' or result['unresolved'] or len(items) != 2` | Chạy nhánh thụt vào bên dưới khi `result['operation']` khác `'compare'` hoặc `result['unresolved']` có giá trị được Python coi là đúng hoặc `len(items)` khác `2` hoặc `{canonical(n, '') for n in result['request']['nutrients']}` khác `{'energy'}`. |
| [571](../ai-service/rag_app/food_data.py#L571) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [572](../ai-service/rag_app/food_data.py#L572) | `if (items[0]['requested_amount'] is None) != (items[1]['requested_amount'] is None…` | Chạy nhánh thụt vào bên dưới khi `items[0]['requested_amount'] is None` khác `items[1]['requested_amount'] is None`. |
| [573](../ai-service/rag_app/food_data.py#L573) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [574](../ai-service/rag_app/food_data.py#L574) | `details = []` | Lưu vào `details` danh sách rỗng. |
| [575](../ai-service/rag_app/food_data.py#L575) | `for item in items:` | Lần lượt lấy `item` từ `items` và chạy cùng khối lệnh cho mỗi lượt. |
| [576–577](../ai-service/rag_app/food_data.py#L576) | `energy = [n['amount_value'] for n in item['display_nutrients']` | Lưu vào `energy` danh sách tạo từ giá trị `n['amount_value']` khi duyệt `n` trong `item['display_nutrients']` và chỉ lấy phần thỏa `n['key']` bằng `'energy'` và `n['unit'].lower()` bằng `'kcal'`. |
| [578](../ai-service/rag_app/food_data.py#L578) | `if item['review_status'] != 'verified' or item['reference_amount_g'] != 100 or len…` | Chạy nhánh thụt vào bên dưới khi `item['review_status']` khác `'verified'` hoặc `item['reference_amount_g']` khác `100` hoặc `len(energy)` khác `1` hoặc `energy[0]` chính là `None`. |
| [579](../ai-service/rag_app/food_data.py#L579) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [580](../ai-service/rag_app/food_data.py#L580) | `name = item['name'].replace(', ', ' ') if example else re.sub(r', (?=(?:tươi\|luộc)…` | Lưu vào `name` `item['name'].replace(', ', ' ')` khi `example` có giá trị được Python coi là đúng, ngược lại lấy `re.sub(', (?=(?:tươi\|luộc)$)', ' ', item['name'])`. |
| [581](../ai-service/rag_app/food_data.py#L581) | `name = name.capitalize() if name.isupper() else name` | Lưu vào `name` `name.capitalize()` khi `name.isupper()` cho kết quả đúng hoặc tìm được dữ liệu, ngược lại lấy `name`. |
| [582](../ai-service/rag_app/food_data.py#L582) | `name = name[0].lower() + name[1:]` | Lưu vào `name` `name[0].lower()` cộng hoặc nối với `name[1:]`. |
| [583](../ai-service/rag_app/food_data.py#L583) | `if item['amount_g'] is not None:` | Chạy nhánh thụt vào bên dưới khi `item['amount_g']` khác giá trị `None`. |
| [584](../ai-service/rag_app/food_data.py#L584) | `grams = f"{item['amount_g']:g}".replace('.', ',')` | Lưu vào `grams` kết quả tạo bản thay giá trị hoặc thành phần chỉ định, giữ bản gốc qua `f"{item['amount_g']:g}".replace('.', ',')`. |
| [585](../ai-service/rag_app/food_data.py#L585) | `name = f'{grams} g {name}'` | Lưu vào `name` chuỗi định dạng `f'{grams} g {name}'` có chèn `grams`, `name`. |
| [586](../ai-service/rag_app/food_data.py#L586) | `details.append((name, energy[0]))` | Thêm một phần tử vào cuối danh sách bằng `details.append((name, energy[0]))`. |
| [587](../ai-service/rag_app/food_data.py#L587) | `(portion_a, energy_a), (portion_b, energy_b) = details` | Gán `((portion_a, energy_a), (portion_b, energy_b))` bằng `details`. |
| [588](../ai-service/rag_app/food_data.py#L588) | `basis = 'Tính trên 100 g phần ăn được, ' if items[0]['requested_amount'] is None e…` | Lưu vào `basis` `'Tính trên 100 g phần ăn được, '` khi `items[0]['requested_amount']` chính là `None`, ngược lại lấy `'Theo lượng bạn nêu, '`. |
| [589](../ai-service/rag_app/food_data.py#L589) | `if example:` | Chạy nhánh thụt vào bên dưới khi `example` có giá trị được Python coi là đúng. |
| [590](../ai-service/rag_app/food_data.py#L590) | `conclusion = 'Còn tùy phần thịt và lượng mỡ.'` | Lưu vào `conclusion` `'Còn tùy phần thịt và lượng mỡ.'`. |
| [591](../ai-service/rag_app/food_data.py#L591) | `basis = 'Ví dụ, trên cùng 100 g phần ăn được khi còn sống, '` | Lưu vào `basis` `'Ví dụ, trên cùng 100 g phần ăn được khi còn sống, '`. |
| [592](../ai-service/rag_app/food_data.py#L592) | `elif energy_a == energy_b:` | Chạy nhánh thụt vào bên dưới khi `energy_a` bằng `energy_b`. |
| [593](../ai-service/rag_app/food_data.py#L593) | `conclusion = 'Hai phần có cùng lượng calo.'` | Lưu vào `conclusion` `'Hai phần có cùng lượng calo.'`. |
| [594](../ai-service/rag_app/food_data.py#L594) | `else:` | Chạy nhánh này khi điều kiện hoặc các nhánh ở trên không chọn khối khác. |
| [595](../ai-service/rag_app/food_data.py#L595) | `less = bool(re.search(r'\b(?:it\|thap)\s+(?:calo\|kcal\|nang luong)\s+hon\b', fold(qu…` | Lưu vào `less` kết quả đổi giá trị thành đúng hoặc sai qua `bool(re.search('\\b(?:it\|thap)\\s+(?:calo\|kcal\|nang luong)\\s+hon\\b', fold(question)))`. |
| [596](../ai-service/rag_app/food_data.py#L596) | `chosen = portion_a if (energy_a < energy_b) == less else portion_b` | Lưu vào `chosen` `portion_a` khi `energy_a < energy_b` bằng `less`, ngược lại lấy `portion_b`. |
| [597](../ai-service/rag_app/food_data.py#L597) | `direction = 'ít' if less else 'nhiều'` | Lưu vào `direction` `'ít'` khi `less` có giá trị được Python coi là đúng, ngược lại lấy `'nhiều'`. |
| [598](../ai-service/rag_app/food_data.py#L598) | `conclusion = f'{chosen[0].upper() + chosen[1:]} {direction} calo hơn.'` | Lưu vào `conclusion` chuỗi định dạng `f'{chosen[0].upper() + chosen[1:]} {direction} calo hơn.'` có chèn `chosen[0].upper() + chosen[1:]`, `direction`. |
| [599](../ai-service/rag_app/food_data.py#L599) | `numbers = [f'{value:.6f}'.rstrip('0').rstrip('.').replace('.', ',') for _, value i…` | Lưu vào `numbers` danh sách tạo từ giá trị `f'{value:.6f}'.rstrip('0').rstrip('.').replace('.', ',')` khi duyệt `(_, value)` trong `details`. |
| [600–601](../ai-service/rag_app/food_data.py#L600) | `return (f'{conclusion} {basis}{portion_a} có {numbers[0]} kcal [C1], '` | Kết thúc hàm và trả chuỗi định dạng `f'{conclusion} {basis}{portion_a} có {numbers[0]} kcal [C1], còn {portion_b} có {numbers[1]} kc…` có chèn `conclusion`, `basis`, `portion_a`, `numbers[0]`, `portion_b`, `numbers[1]`. |

<a id="food_data-l604"></a>

### `food_hits` ở dòng 604

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [604](../ai-service/rag_app/food_data.py#L604) | `def food_hits(result):` | Dựng các nguồn dùng để giải thích phép tra từ bản ghi thay vì lấy tùy ý đoạn văn trong kho RAG. Khai báo hàm `food_hits()`. Đầu vào gồm `result`. |
| [605](../ai-service/rag_app/food_data.py#L605) | `from rag_app.domain import Chunk, Hit` | Lấy `Chunk`, `Hit` từ [`domain.py`](../ai-service/rag_app/domain.py) để các đoạn bên dưới gọi trực tiếp. |
| [606](../ai-service/rag_app/food_data.py#L606) | `hits=[]` | Lưu vào `hits` danh sách rỗng. |
| [607](../ai-service/rag_app/food_data.py#L607) | `for item in result['items']:` | Lần lượt lấy `item` từ `result['items']` và chạy cùng khối lệnh cho mỗi lượt. |
| [608](../ai-service/rag_app/food_data.py#L608) | `amount=f"{item['requested_amount']} {item['requested_unit']}" if item['requested_a…` | Lưu vào `amount` `f"{item['requested_amount']} {item['requested_unit']}"` khi `item['requested_amount']` khác giá trị `None`, ngược lại lấy `'không nêu, xem cơ sở nguồn'`. |
| [609–611](../ai-service/rag_app/food_data.py#L609) | `lines=[f"Thực phẩm: {item['name']} ({item.get('name_en','')}).",` | Lưu vào `lines` danh sách `[f"Thực phẩm: {item['name']} ({item.get('name_en', '')}).", f"Nguồn: {item['source']['title']}; mã {item…`. |
| [612](../ai-service/rag_app/food_data.py#L612) | `for n in item['display_nutrients']:` | Lần lượt lấy `n` từ `item['display_nutrients']` và chạy cùng khối lệnh cho mỗi lượt. |
| [613–615](../ai-service/rag_app/food_data.py#L613) | `lines.append(f"- {n['name']}: giá trị gốc {n['value'] if n['value'] is not None el…` | Thêm một phần tử vào cuối danh sách bằng `lines.append(f"- {n['name']}: giá trị gốc {(n['value'] if n['value'] is not None else 'chưa có dữ l…`. |
| [616](../ai-service/rag_app/food_data.py#L616) | `if portion := item.get('source_portion'):` | Chạy nhánh thụt vào bên dưới khi gán `portion` bằng `item.get('source_portion')` ngay trong điều kiện rồi kiểm giá trị đó. |
| [617–618](../ai-service/rag_app/food_data.py#L617) | `lines.append(f"Cỡ {portion['label']} theo nguồn: {portion['amount_g']} g phần ăn đ…` | Thêm một phần tử vào cuối danh sách bằng `lines.append(f"Cỡ {portion['label']} theo nguồn: {portion['amount_g']} g phần ăn được, {portion['en…`. |
| [619](../ai-service/rag_app/food_data.py#L619) | `lines.extend(item.get('assumptions', []))` | Nối nhiều phần tử vào danh sách bằng `lines.extend(item.get('assumptions', []))`. |
| [620](../ai-service/rag_app/food_data.py#L620) | `if item.get('limitations'):` | Chạy nhánh thụt vào bên dưới khi `item.get('limitations')` cho kết quả đúng hoặc tìm được dữ liệu. |
| [621](../ai-service/rag_app/food_data.py#L621) | `lines.append(item['limitations'])` | Thêm một phần tử vào cuối danh sách bằng `lines.append(item['limitations'])`. |
| [622](../ai-service/rag_app/food_data.py#L622) | `if item['alternatives']:` | Chạy nhánh thụt vào bên dưới khi `item['alternatives']` có giá trị được Python coi là đúng. |
| [623](../ai-service/rag_app/food_data.py#L623) | `lines.append('Có bản ghi cùng tên ở nguồn khác: '+', '.join(i['id'] for i in item[…` | Thêm một phần tử vào cuối danh sách bằng `lines.append('Có bản ghi cùng tên ở nguồn khác: ' + ', '.join((i['id'] for i in item['alternatives'…`. |
| [624](../ai-service/rag_app/food_data.py#L624) | `body='\n'.join(lines)` | Lưu vào `body` kết quả nối các chuỗi bằng dấu phân cách đã chọn qua `'\n'.join(lines)`. |
| [625–632](../ai-service/rag_app/food_data.py#L625) | `hits.append(Hit(score=1,chunk=Chunk(id=item['id'],source_id='vtn-fct-2007' if item…` | Thêm một phần tử vào cuối danh sách bằng `hits.append(Hit(score=1, chunk=Chunk(id=item['id'], source_id='vtn-fct-2007' if item['dataset'] ==…`. |
| [633](../ai-service/rag_app/food_data.py#L633) | `extra=[]` | Lưu vào `extra` danh sách rỗng. |
| [634](../ai-service/rag_app/food_data.py#L634) | `for unresolved in result['unresolved']:` | Lần lượt lấy `unresolved` từ `result['unresolved']` và chạy cùng khối lệnh cho mỗi lượt. |
| [635](../ai-service/rag_app/food_data.py#L635) | `extra.append(f"Yêu cầu {unresolved['query']}: {unresolved['reason']} Lựa chọn: "+j…` | Thêm một phần tử vào cuối danh sách bằng `extra.append(f"Yêu cầu {unresolved['query']}: {unresolved['reason']} Lựa chọn: " + json.dumps(unres…`. |
| [636](../ai-service/rag_app/food_data.py#L636) | `extra.extend(result['notes'])` | Nối nhiều phần tử vào danh sách bằng `extra.extend(result['notes'])`. |
| [637](../ai-service/rag_app/food_data.py#L637) | `extra.extend(result.get('assumptions', []))` | Nối nhiều phần tử vào danh sách bằng `extra.extend(result.get('assumptions', []))`. |
| [638](../ai-service/rag_app/food_data.py#L638) | `if result['totals']:` | Chạy nhánh thụt vào bên dưới khi `result['totals']` có giá trị được Python coi là đúng. |
| [639](../ai-service/rag_app/food_data.py#L639) | `extra.append('Tổng tính bằng code theo các lượng đã khai báo: '+json.dumps(result[…` | Thêm một phần tử vào cuối danh sách bằng `extra.append('Tổng tính bằng code theo các lượng đã khai báo: ' + json.dumps(result['display_totals…`. |
| [640](../ai-service/rag_app/food_data.py#L640) | `if extra:` | Chạy nhánh thụt vào bên dưới khi `extra` có giá trị được Python coi là đúng. |
| [641](../ai-service/rag_app/food_data.py#L641) | `body='\n'.join(extra)` | Lưu vào `body` kết quả nối các chuỗi bằng dấu phân cách đã chọn qua `'\n'.join(extra)`. |
| [642–645](../ai-service/rag_app/food_data.py#L642) | `hits.append(Hit(score=1,chunk=Chunk(id='lookup-context',source_id='nutrition-tool'…` | Thêm một phần tử vào cuối danh sách bằng `hits.append(Hit(score=1, chunk=Chunk(id='lookup-context', source_id='nutrition-tool', title='Kết qu…`. |
| [646](../ai-service/rag_app/food_data.py#L646) | `return hits` | Kết thúc hàm và trả `hits` (các đoạn hoặc bản ghi có điểm tìm kiếm). |

<a id="food_data-l649"></a>

### `render_food` ở dòng 649

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [649](../ai-service/rag_app/food_data.py#L649) | `def render_food(food):` | Tạo bản xem trước HTML cho dòng thực phẩm đã chọn, để mở từ trích dẫn. Khai báo hàm `render_food()`. Đầu vào gồm `food`. |
| [650–652](../ai-service/rag_app/food_data.py#L650) | `rows=''.join('<tr>'+''.join('<td>'+escape(str(v))+'</td>' for v in (` | Lưu vào `rows` kết quả nối các chuỗi bằng dấu phân cách đã chọn qua `''.join(('<tr>' + ''.join(('<td>' + escape(str(v)) + '</td>' for v in (n['name'], n['value'] if n['…`. |
| [653](../ai-service/rag_app/food_data.py#L653) | `link=food['source']['url']+(f"#page={food['page']}" if food.get('page') else '')` | Lưu vào `link` `food['source']['url']` cộng hoặc nối với `f"#page={food['page']}" if food.get('page') else ''`. |
| [654](../ai-service/rag_app/food_data.py#L654) | `return '<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport"…` | Kết thúc hàm và trả `'<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="vie…` nối với `'</tbody></table></div><p>Giữ nguyên khác biệt giữa các nguồn. Giá tr…`. |

[Về tài liệu chính](../HUONG_DAN_BAO_VE_CHATBOT.md)

<a id="module-supplements"></a>

## `supplements.py`

Kho này tra thông tin có cấu trúc ngoài bảng thành phần chính, như nhãn, GI, khẩu phần, hệ số và công thức. Hãy phân biệt bản ghi có thể xem với bản ghi được phép dùng để thực hiện phép tính.

[Mở file gốc](../ai-service/rag_app/supplements.py) · 531 dòng trong bản được đọc.

[`search_text`](#supplements-l33) · [`SupplementCatalog`](#supplements-l39) · [`SupplementCatalog.__init__`](#supplements-l40) · [`SupplementCatalog.status`](#supplements-l72) · [`SupplementCatalog.yogurt_comparison_example`](#supplements-l87) · [`SupplementCatalog.milk_volume_choices`](#supplements-l104) · [`SupplementCatalog.detect`](#supplements-l145) · [`SupplementCatalog.search`](#supplements-l206) · [`SupplementCatalog.execute`](#supplements-l249) · [`SupplementCatalog.resolve_selection`](#supplements-l374) · [`SupplementCatalog.hits`](#supplements-l399) · [`render_reference`](#supplements-l515)

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [1](../ai-service/rag_app/supplements.py#L1) | `"""Reviewed reference tables, kept separate from generic NIN food composition."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [3](../ai-service/rag_app/supplements.py#L3) | `import hashlib` | Nạp `hashlib` để dùng trong file này. |
| [4](../ai-service/rag_app/supplements.py#L4) | `import json` | Nạp `json` để dùng trong file này. |
| [5](../ai-service/rag_app/supplements.py#L5) | `import re` | Nạp `re` để dùng trong file này. |
| [6](../ai-service/rag_app/supplements.py#L6) | `import unicodedata` | Nạp `unicodedata` để dùng trong file này. |
| [7](../ai-service/rag_app/supplements.py#L7) | `from collections import Counter` | Lấy `Counter` từ `collections` để các đoạn bên dưới gọi trực tiếp. |
| [8](../ai-service/rag_app/supplements.py#L8) | `from decimal import Decimal` | Lấy `Decimal` từ `decimal` để các đoạn bên dưới gọi trực tiếp. |
| [9](../ai-service/rag_app/supplements.py#L9) | `from html import escape` | Lấy `escape` từ `html` để các đoạn bên dưới gọi trực tiếp. |
| [10](../ai-service/rag_app/supplements.py#L10) | `from pathlib import Path` | Lấy `Path` từ `pathlib` để các đoạn bên dưới gọi trực tiếp. |
| [12](../ai-service/rag_app/supplements.py#L12) | `from rag_app.config import ROOT` | Lấy `ROOT` từ [`config.py`](../ai-service/rag_app/config.py) để các đoạn bên dưới gọi trực tiếp. |
| [13](../ai-service/rag_app/supplements.py#L13) | `from rag_app.domain import Chunk, Hit` | Lấy `Chunk`, `Hit` từ [`domain.py`](../ai-service/rag_app/domain.py) để các đoạn bên dưới gọi trực tiếp. |
| [14](../ai-service/rag_app/supplements.py#L14) | `from rag_app.food_data import FoodItem, FoodPlan, canonical, normalized` | Lấy `FoodItem`, `FoodPlan`, `canonical`, `normalized` từ [`food_data.py`](../ai-service/rag_app/food_data.py) để các đoạn bên dưới gọi trực tiếp. |
| [15](../ai-service/rag_app/supplements.py#L15) | `from rag_app.retrieval import fold` | Lấy `fold` từ [`retrieval.py`](../ai-service/rag_app/retrieval.py) để các đoạn bên dưới gọi trực tiếp. |
| [16](../ai-service/rag_app/supplements.py#L16) | `from rag_app.routing import label_reading_request` | Lấy `label_reading_request` từ [`routing.py`](../ai-service/rag_app/routing.py) để các đoạn bên dưới gọi trực tiếp. |
| [17](../ai-service/rag_app/supplements.py#L17) | `from rag_app.safety import is_intake_advice` | Lấy `is_intake_advice` từ [`safety.py`](../ai-service/rag_app/safety.py) để các đoạn bên dưới gọi trực tiếp. |
| [19](../ai-service/rag_app/supplements.py#L19) | `DATA = ROOT / "data/structured/supplements"` | Lưu vào `DATA` `ROOT` chia cho `'data/structured/supplements'`. |
| [20–30](../ai-service/rag_app/supplements.py#L20) | `NUTRIENTS = { "energy_kcal": ("Năng lượng", "kcal", "energy"),` | Lưu vào `NUTRIENTS` từ điển gồm 9 mục. Các mục dài có chú giải ngay dưới. |
| [21](../ai-service/rag_app/supplements.py#L21) | `"energy_kcal": ("Năng lượng", "kcal", "energy"),` | ↳ Trường `'energy_kcal'` nhận bộ giá trị `('Năng lượng', 'kcal', 'energy')`. |
| [22](../ai-service/rag_app/supplements.py#L22) | `"protein_g": ("Chất đạm", "g", "protein"),` | ↳ Trường `'protein_g'` nhận bộ giá trị `('Chất đạm', 'g', 'protein')`. |
| [23](../ai-service/rag_app/supplements.py#L23) | `"fat_g": ("Chất béo", "g", "fat"),` | ↳ Trường `'fat_g'` nhận bộ giá trị `('Chất béo', 'g', 'fat')`. |
| [24](../ai-service/rag_app/supplements.py#L24) | `"carbohydrate_g": ("Carbohydrate", "g", "carbohydrate"),` | ↳ Trường `'carbohydrate_g'` nhận bộ giá trị `('Carbohydrate', 'g', 'carbohydrate')`. |
| [25](../ai-service/rag_app/supplements.py#L25) | `"total_sugars_g": ("Đường tổng số", "g", "sugar"),` | ↳ Trường `'total_sugars_g'` nhận bộ giá trị `('Đường tổng số', 'g', 'sugar')`. |
| [26](../ai-service/rag_app/supplements.py#L26) | `"added_sugars_g": ("Đường thêm", "g", "added_sugars"),` | ↳ Trường `'added_sugars_g'` nhận bộ giá trị `('Đường thêm', 'g', 'added_sugars')`. |
| [27](../ai-service/rag_app/supplements.py#L27) | `"fiber_g": ("Chất xơ", "g", "fiber"),` | ↳ Trường `'fiber_g'` nhận bộ giá trị `('Chất xơ', 'g', 'fiber')`. |
| [28](../ai-service/rag_app/supplements.py#L28) | `"sodium_mg": ("Natri", "mg", "sodium"),` | ↳ Trường `'sodium_mg'` nhận bộ giá trị `('Natri', 'mg', 'sodium')`. |
| [29](../ai-service/rag_app/supplements.py#L29) | `"calcium_mg": ("Canxi", "mg", "calcium"),` | ↳ Trường `'calcium_mg'` nhận bộ giá trị `('Canxi', 'mg', 'calcium')`. |

<a id="supplements-l33"></a>

### `search_text` ở dòng 33

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [33](../ai-service/rag_app/supplements.py#L33) | `def search_text(value):` | Khai báo hàm `search_text()`. Đầu vào gồm `value`. |
| [34](../ai-service/rag_app/supplements.py#L34) | `value = normalized(value)` | Lưu vào `value` kết quả của lời gọi `normalized(value)`. |
| [35](../ai-service/rag_app/supplements.py#L35) | `value = value.replace("macca", "mac ca").replace("mcc", "moc chau")` | Lưu vào `value` kết quả tạo bản thay giá trị hoặc thành phần chỉ định, giữ bản gốc qua `value.replace('macca', 'mac ca').replace('mcc', 'moc chau')`. |
| [36](../ai-service/rag_app/supplements.py#L36) | `return re.sub(r"\b(?:tiet trung\|tu nhien\|th true\|trong nghien cuu)\b", " ", value)` | Kết thúc hàm và trả văn bản sau khi tìm và thay theo mẫu qua `re.sub('\\b(?:tiet trung\|tu nhien\|th true\|trong nghien cuu)\\b', ' ', value)`. |

<a id="supplements-l39"></a>

### `SupplementCatalog` ở dòng 39

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [39](../ai-service/rag_app/supplements.py#L39) | `class SupplementCatalog:` | Khai báo lớp `SupplementCatalog` để nhóm trường dữ liệu hoặc các hàm liên quan. |

<a id="supplements-l40"></a>

### `SupplementCatalog.__init__` ở dòng 40

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [40](../ai-service/rag_app/supplements.py#L40) | `def __init__(self, root=DATA):` | Đọc bản ghi đã chuẩn bị và tạo các cấu trúc tra theo bộ dữ liệu và nhóm nguồn. Khai báo hàm `__init__()`. Đầu vào gồm `root`. |
| [41](../ai-service/rag_app/supplements.py#L41) | `self.root = Path(root)` | Lưu vào `self.root` đối tượng `Path(root)`. |
| [42](../ai-service/rag_app/supplements.py#L42) | `self.records = {}` | Lưu vào `self.records` từ điển rỗng `{}`. |
| [43](../ai-service/rag_app/supplements.py#L43) | `self.manifest = {}` | Lưu vào `self.manifest` từ điển rỗng `{}`. |
| [44](../ai-service/rag_app/supplements.py#L44) | `if not (self.root / "manifest.json").exists():` | Chạy nhánh thụt vào bên dưới khi `(self.root / 'manifest.json').exists()` rỗng hoặc sai theo cách Python đánh giá. |
| [45](../ai-service/rag_app/supplements.py#L45) | `return` | Kết thúc hàm và trả không có giá trị. |
| [46](../ai-service/rag_app/supplements.py#L46) | `self.manifest = json.loads((self.root / "manifest.json").read_text(encoding="utf-8…` | Lưu vào `self.manifest` kết quả của lời gọi `json.loads((self.root / 'manifest.json').read_text(encoding='utf-8'))`. |
| [47](../ai-service/rag_app/supplements.py#L47) | `base = ROOT / "data/collected/rag_supplements_2026-10-08"` | Lưu vào `base` `ROOT` chia cho `'data/collected/rag_supplements_2026-10-08'`. |
| [48](../ai-service/rag_app/supplements.py#L48) | `for source in self.manifest.get("sources", {}).values():` | Lần lượt lấy `source` từ `self.manifest.get('sources', {}).values()` và chạy cùng khối lệnh cho mỗi lượt. |
| [49](../ai-service/rag_app/supplements.py#L49) | `path = (base / source["raw_file"]).resolve()` | Lưu vào `path` kết quả của lời gọi `(base / source['raw_file']).resolve()`. |
| [50–53](../ai-service/rag_app/supplements.py#L50) | `if ( not path.is_relative_to(base.resolve())` | Chạy nhánh thụt vào bên dưới khi `path.is_relative_to(base.resolve())` rỗng hoặc sai theo cách Python đánh giá hoặc `hashlib.sha256(path.read_bytes()).hexdigest()` khác `source['sha256']`. |
| [54](../ai-service/rag_app/supplements.py#L54) | `raise ValueError("Nguồn gốc dữ liệu bổ sung đã thay đổi")` | Dừng đường chạy bình thường và phát lỗi `ValueError('Nguồn gốc dữ liệu bổ sung đã thay đổi')`. |
| [55](../ai-service/rag_app/supplements.py#L55) | `for name, expected in self.manifest["files"].items():` | Lần lượt lấy `(name, expected)` từ `self.manifest['files'].items()` và chạy cùng khối lệnh cho mỗi lượt. |
| [56](../ai-service/rag_app/supplements.py#L56) | `path = (self.root / name).resolve()` | Lưu vào `path` kết quả của lời gọi `(self.root / name).resolve()`. |
| [57–60](../ai-service/rag_app/supplements.py#L57) | `if ( not path.is_relative_to(self.root.resolve())` | Chạy nhánh thụt vào bên dưới khi `path.is_relative_to(self.root.resolve())` rỗng hoặc sai theo cách Python đánh giá hoặc `hashlib.sha256(path.read_bytes()).hexdigest()` khác `expected`. |
| [61](../ai-service/rag_app/supplements.py#L61) | `raise ValueError("Dữ liệu bổ sung đổi checksum: " + name)` | Dừng đường chạy bình thường và phát lỗi `ValueError('Dữ liệu bổ sung đổi checksum: ' + name)`. |
| [62](../ai-service/rag_app/supplements.py#L62) | `for row in json.loads((self.root / "records.json").read_text(encoding="utf-8"))["r…` | Lần lượt lấy `row` từ `json.loads((self.root / 'records.json').read_text(encoding='utf-8'))['records']` và chạy cùng khối lệnh cho mỗi lượt. |
| [63](../ai-service/rag_app/supplements.py#L63) | `if row["id"] in self.records or row["calculation_enabled"] and row["domain"] != "l…` | Chạy nhánh thụt vào bên dưới khi `row['id']` nằm trong `self.records` hoặc (`row['calculation_enabled']` có giá trị được Python coi là đúng và `row['domain']` khác `'label'`). |
| [64](../ai-service/rag_app/supplements.py#L64) | `raise ValueError("Bản ghi bổ sung trùng hoặc cho phép tính chưa được duyệt")` | Dừng đường chạy bình thường và phát lỗi `ValueError('Bản ghi bổ sung trùng hoặc cho phép tính chưa được duyệt')`. |
| [65](../ai-service/rag_app/supplements.py#L65) | `self.records[row["id"]] = row` | Gán `self.records[row['id']]` bằng `row` để giữ hàng đọc từ kho dữ liệu. |
| [66–70](../ai-service/rag_app/supplements.py#L66) | `self._terms = { rid: [search_text(row["name"]), *[search_text(a) for a in row["ali…` | Lưu vào `self._terms` từ điển tạo từ khóa `rid` và giá trị `[search_text(row['name']), *[search_text(a) for a in row['aliases']],…` khi duyệt `(rid, row)` trong `self.records.items()`. |

<a id="supplements-l72"></a>

### `SupplementCatalog.status` ở dòng 72

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [72](../ai-service/rag_app/supplements.py#L72) | `def status(self):` | Khai báo hàm `status()`. |
| [73–85](../ai-service/rag_app/supplements.py#L73) | `return { "ready": bool(self.records),` | Kết thúc hàm và trả từ điển gồm 6 mục. Các mục dài có chú giải ngay dưới. |
| [74](../ai-service/rag_app/supplements.py#L74) | `"ready": bool(self.records),` | ↳ Trường `'ready'` nhận kết quả đổi giá trị thành đúng hoặc sai qua `bool(self.records)`. |
| [75](../ai-service/rag_app/supplements.py#L75) | `"release": self.manifest.get("release"),` | ↳ Trường `'release'` nhận giá trị của khóa `'release'` trong `self.manifest`, thiếu khóa thì nhận `None`. |
| [76](../ai-service/rag_app/supplements.py#L76) | `"records": len(self.records),` | ↳ Trường `'records'` nhận kết quả đếm số phần tử hoặc số ký tự qua `len(self.records)`. |
| [77](../ai-service/rag_app/supplements.py#L77) | `"domains": dict(Counter(r["domain"] for r in self.records.values())),` | ↳ Trường `'domains'` nhận kết quả của lời gọi `dict(Counter((r['domain'] for r in self.records.values())))`. |
| [78–80](../ai-service/rag_app/supplements.py#L78) | `"usable_labels": sum( r["domain"] == "label" and r["calculation_enabled"] for r in…` | ↳ Trường `'usable_labels'` nhận kết quả cộng các giá trị qua `sum((r['domain'] == 'label' and r['calculation_enabled'] for r in self.records.values()))`. |
| [81–84](../ai-service/rag_app/supplements.py#L81) | `"blocked_labels": sum( r["domain"] == "label" and not r["calculation_enabled"]` | ↳ Trường `'blocked_labels'` nhận kết quả cộng các giá trị qua `sum((r['domain'] == 'label' and (not r['calculation_enabled']) for r in self.records.values()))`. |

<a id="supplements-l87"></a>

### `SupplementCatalog.yogurt_comparison_example` ở dòng 87

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [87](../ai-service/rag_app/supplements.py#L87) | `def yogurt_comparison_example(self):` | Tạo ví dụ so sánh nhãn sữa chua với hai bản ghi đã định sẵn trong dữ liệu bổ sung. Khai báo hàm `yogurt_comparison_example()`. |
| [88](../ai-service/rag_app/supplements.py#L88) | `"""Use two reviewed labels as a named example, never as the user's brand."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [89](../ai-service/rag_app/supplements.py#L89) | `ids = ['supp-mcm-product-40-label-p4', 'supp-mcm-product-37-label-p5']` | Lưu vào `ids` danh sách `['supp-mcm-product-40-label-p4', 'supp-mcm-product-37-label-p5']`. |
| [90](../ai-service/rag_app/supplements.py#L90) | `for rid in ids:` | Lần lượt lấy `rid` từ `ids` và chạy cùng khối lệnh cho mỗi lượt. |
| [91](../ai-service/rag_app/supplements.py#L91) | `row = self.records.get(rid)` | Lưu vào `row` giá trị của khóa `rid` trong `self.records`, thiếu khóa thì nhận `None`. |
| [92](../ai-service/rag_app/supplements.py#L92) | `if not row or not row['calculation_enabled']:` | Chạy nhánh thụt vào bên dưới khi `row` rỗng hoặc sai theo cách Python đánh giá hoặc `row['calculation_enabled']` rỗng hoặc sai theo cách Python đánh giá. |
| [93](../ai-service/rag_app/supplements.py#L93) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [94](../ai-service/rag_app/supplements.py#L94) | `payload = row['payload']` | Lưu vào `payload` phần tử có khóa hoặc chỉ số `'payload'` trong `row`. |
| [95](../ai-service/rag_app/supplements.py#L95) | `if not payload.get('usable') or (payload.get('basis_amount'), payload.get('basis_u…` | Chạy nhánh thụt vào bên dưới khi `payload.get('usable')` rỗng hoặc sai theo cách Python đánh giá hoặc `(payload.get('basis_amount'), payload.get('basis_unit'))` khác `(100, 'g')`. |
| [96](../ai-service/rag_app/supplements.py#L96) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [97](../ai-service/rag_app/supplements.py#L97) | `if any(payload['nutrients'].get(n) is None for n in ('energy_kcal', 'carbohydrate_…` | Chạy nhánh thụt vào bên dưới khi `any((payload['nutrients'].get(n) is None for n in ('energy_kcal', 'ca…` cho kết quả đúng hoặc tìm được dữ liệu. |
| [98](../ai-service/rag_app/supplements.py#L98) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [99–100](../ai-service/rag_app/supplements.py#L99) | `plan = FoodPlan(operation='compare', items=[FoodItem(name=rid) for rid in ids],` | Lưu vào `plan` đối tượng `FoodPlan(operation='compare', items=[FoodItem(name=rid) for rid in ids], nutrients=['năng lượng', '…`. |
| [101](../ai-service/rag_app/supplements.py#L101) | `result = self.execute('label', plan, 'So sánh hai nhãn sữa chua làm ví dụ')` | Lưu vào `result` kết quả của lời gọi `self.execute('label', plan, 'So sánh hai nhãn sữa chua làm ví dụ')`. |
| [102](../ai-service/rag_app/supplements.py#L102) | `return result if len(result['items']) == 2 else None` | Kết thúc hàm và trả `result` khi `len(result['items'])` bằng `2`, ngược lại lấy `None`. |

<a id="supplements-l104"></a>

### `SupplementCatalog.milk_volume_choices` ở dòng 104

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [104](../ai-service/rag_app/supplements.py#L104) | `def milk_volume_choices(self, plan):` | Nếu tên sữa chưa xác định đúng dung tích, dựng các lựa chọn để hỏi lại trước khi tính. Khai báo hàm `milk_volume_choices()`. Đầu vào gồm `plan` là thực đơn hoặc cấu hình cho thao tác hiện tại. |
| [105](../ai-service/rag_app/supplements.py#L105) | `"""Ask for an actual milk label instead of guessing ml-to-g density."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [106](../ai-service/rag_app/supplements.py#L106) | `if plan.dataset != 'auto' or plan.operation != 'lookup' or len(plan.items) != 1:` | Chạy nhánh thụt vào bên dưới khi `plan.dataset` khác `'auto'` hoặc `plan.operation` khác `'lookup'` hoặc `len(plan.items)` khác `1`. |
| [107](../ai-service/rag_app/supplements.py#L107) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [108](../ai-service/rag_app/supplements.py#L108) | `requested = plan.items[0]` | Lưu vào `requested` phần tử có khóa hoặc chỉ số `0` trong `plan.items`. |
| [109](../ai-service/rag_app/supplements.py#L109) | `q = normalized(requested.name)` | Lưu vào `q` kết quả của lời gọi `normalized(requested.name)`. |
| [110–111](../ai-service/rag_app/supplements.py#L110) | `if (requested.unit.lower() != 'ml' or requested.amount is None` | Chạy nhánh thụt vào bên dưới khi `requested.unit.lower()` khác `'ml'` hoặc `requested.amount` chính là `None` hoặc `re.search('^sua (?:bo(?: tuoi)?\|tuoi)(?:\\b\|$)', q)` rỗng hoặc sai theo cách Python đánh giá. |
| [112](../ai-service/rag_app/supplements.py#L112) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [113](../ai-service/rag_app/supplements.py#L113) | `qualifiers = [term for term in ('khong duong', 'it duong', 'co duong', 'tach beo',…` | Lưu vào `qualifiers` danh sách tạo từ giá trị `term` khi duyệt `term` trong `('khong duong', 'it duong', 'co duong', 'tach beo', 'it beo', 'nguyen…` và chỉ lấy phần thỏa `term` nằm trong `q`. |
| [114](../ai-service/rag_app/supplements.py#L114) | `candidates = []` | Lưu vào `candidates` danh sách rỗng. |
| [115](../ai-service/rag_app/supplements.py#L115) | `seen = set()` | Lưu vào `seen` tập hợp rỗng. |
| [116](../ai-service/rag_app/supplements.py#L116) | `for row in self.records.values():` | Lần lượt lấy `row` từ `self.records.values()` và chạy cùng khối lệnh cho mỗi lượt. |
| [117](../ai-service/rag_app/supplements.py#L117) | `payload = row['payload']` | Lưu vào `payload` phần tử có khóa hoặc chỉ số `'payload'` trong `row`. |
| [118](../ai-service/rag_app/supplements.py#L118) | `name = normalized(row['name'])` | Lưu vào `name` kết quả của lời gọi `normalized(row['name'])`. |
| [119–122](../ai-service/rag_app/supplements.py#L119) | `if (row['domain'] != 'label' or not row['calculation_enabled']` | Chạy nhánh thụt vào bên dưới khi `row['domain']` khác `'label'` hoặc `row['calculation_enabled']` rỗng hoặc sai theo cách Python đánh giá hoặc `payload.get('basis_unit')` khác `'ml'` hoặc `payload.get('basis_amount')` khác `100` hoặc `name.startswith('sua tuoi ')` rỗng hoặc sai theo cách Python đánh giá hoặc `name` có đoạn khớp mẫu `'\\b(?:so co la\|ngu coc\|huong\|dau\|hat)\\b'`. |
| [123](../ai-service/rag_app/supplements.py#L123) | `continue` | Bỏ phần còn lại của lượt lặp hiện tại và sang phần tử tiếp theo. |
| [124](../ai-service/rag_app/supplements.py#L124) | `if '5 sao' in name and '5 sao' not in q:` | Chạy nhánh thụt vào bên dưới khi `'5 sao'` nằm trong `name` và `'5 sao'` không nằm trong `q`. |
| [125](../ai-service/rag_app/supplements.py#L125) | `continue` | Bỏ phần còn lại của lượt lặp hiện tại và sang phần tử tiếp theo. |
| [126](../ai-service/rag_app/supplements.py#L126) | `terms = ' '.join([name, *[normalized(a) for a in row['aliases']]])` | Lưu vào `terms` kết quả nối các chuỗi bằng dấu phân cách đã chọn qua `' '.join([name, *[normalized(a) for a in row['aliases']]])`. |
| [127](../ai-service/rag_app/supplements.py#L127) | `if qualifiers and not all(term in terms for term in qualifiers):` | Chạy nhánh thụt vào bên dưới khi `qualifiers` có giá trị được Python coi là đúng và `all((term in terms for term in qualifiers))` rỗng hoặc sai theo cách Python đánh giá. |
| [128](../ai-service/rag_app/supplements.py#L128) | `continue` | Bỏ phần còn lại của lượt lặp hiện tại và sang phần tử tiếp theo. |
| [129](../ai-service/rag_app/supplements.py#L129) | `brand = 'TH true MILK' if row['id'].startswith('supp-th-') else 'Mộc Châu'` | Lưu vào `brand` `'TH true MILK'` khi `row['id'].startswith('supp-th-')` cho kết quả đúng hoặc tìm được dữ liệu, ngược lại lấy `'Mộc Châu'`. |
| [130](../ai-service/rag_app/supplements.py#L130) | `key = (brand, json.dumps(payload.get('nutrients'), sort_keys=True))` | Lưu vào `key` bộ giá trị `(brand, json.dumps(payload.get('nutrients'), sort_keys=True))`. |
| [131](../ai-service/rag_app/supplements.py#L131) | `if key in seen:` | Chạy nhánh thụt vào bên dưới khi `key` nằm trong `seen`. |
| [132](../ai-service/rag_app/supplements.py#L132) | `continue` | Bỏ phần còn lại của lượt lặp hiện tại và sang phần tử tiếp theo. |
| [133](../ai-service/rag_app/supplements.py#L133) | `seen.add(key)` | Thêm phần tử hoặc dữ liệu vào đối tượng nhận bằng `seen.add(key)`. |
| [134–135](../ai-service/rag_app/supplements.py#L134) | `candidates.append({'id': row['id'], 'name': row['name'] + (' · ' + brand if brand…` | Thêm một phần tử vào cuối danh sách bằng `candidates.append({'id': row['id'], 'name': row['name'] + (' · ' + brand if brand == 'TH true MILK'…`. |
| [136](../ai-service/rag_app/supplements.py#L136) | `if not candidates:` | Chạy nhánh thụt vào bên dưới khi `candidates` rỗng hoặc sai theo cách Python đánh giá. |
| [137](../ai-service/rag_app/supplements.py#L137) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [138](../ai-service/rag_app/supplements.py#L138) | `# Include a small range of real products; never assign a brand to the user.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [139–140](../ai-service/rag_app/supplements.py#L139) | `candidates.sort(key=lambda r: (2 if 'co duong' in normalized(r['name']) else` | Gọi `candidates.sort(key=lambda r: (2 if 'co duong' in normalized(r['name']) else 1 if 'it duong' in normali…`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [141–143](../ai-service/rag_app/supplements.py#L141) | `return {'domain': 'label', 'items': [], 'unresolved': [{` | Kết thúc hàm và trả từ điển có `'domain'` lấy từ `'label'`, `'items'` lấy từ `[]`, `'unresolved'` lấy từ `[{'query': requested.name, 'reason': 'Chọn…`, `'notes'` lấy từ `[]`, `'request'` lấy từ `plan.model_dump()`. |

<a id="supplements-l145"></a>

### `SupplementCatalog.detect` ở dòng 145

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [145](../ai-service/rag_app/supplements.py#L145) | `def detect(self, question):` | Nhận diện nhóm tra từ từ khóa và ngữ cảnh câu hỏi, chẳng hạn nhãn, hệ số chế biến hoặc thông tin khẩu phần. Khai báo hàm `detect()`. Đầu vào gồm `question`. |
| [146](../ai-service/rag_app/supplements.py#L146) | `q = fold(question)` | Lưu vào `q` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(question)`. |
| [147](../ai-service/rag_app/supplements.py#L147) | `orig = unicodedata.normalize("NFC", question).lower()` | Lưu vào `orig` kết quả của lời gọi `unicodedata.normalize('NFC', question).lower()`. |
| [148](../ai-service/rag_app/supplements.py#L148) | `has_accents = orig != q` | Lưu vào `has_accents` kết quả kiểm `orig` khác `q`. |
| [149](../ai-service/rag_app/supplements.py#L149) | `if is_intake_advice(question) or label_reading_request(question):` | Chạy nhánh thụt vào bên dưới khi `is_intake_advice(question)` cho kết quả đúng hoặc tìm được dữ liệu hoặc `label_reading_request(question)` cho kết quả đúng hoặc tìm được dữ liệu. |
| [150](../ai-service/rag_app/supplements.py#L150) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [151](../ai-service/rag_app/supplements.py#L151) | `explicit = re.search(r"\bsupp-[a-z0-9-]+\b", q)` | Lưu vào `explicit` kết quả tìm mẫu `'\\bsupp-[a-z0-9-]+\\b'` ở bất kỳ vị trí nào trong `q`. |
| [152](../ai-service/rag_app/supplements.py#L152) | `if explicit and explicit[0] in self.records:` | Chạy nhánh thụt vào bên dưới khi `explicit` có giá trị được Python coi là đúng và `explicit[0]` nằm trong `self.records`. |
| [153](../ai-service/rag_app/supplements.py#L153) | `return self.records[explicit[0]]["domain"]` | Kết thúc hàm và trả phần tử có khóa hoặc chỉ số `'domain'` trong `self.records[explicit[0]]`. |
| [154–160](../ai-service/rag_app/supplements.py#L154) | `if ( re.search(` | Chạy nhánh thụt vào bên dưới khi `q` có đoạn khớp mẫu `'\\b(?:moc chau\|mcc\|th true\|th truefood\|th true food\|th true nut\|topkid)\\b'` hoặc (`q` có đoạn khớp mẫu `'\\bth\\b'` và `q` có đoạn khớp mẫu `'\\b(?:sua\|tra\|nuoc\|banh\|gio)\\b'`). |
| [161](../ai-service/rag_app/supplements.py#L161) | `return "label"` | Kết thúc hàm và trả `'label'`. |
| [162](../ai-service/rag_app/supplements.py#L162) | `definition = bool(re.search(r"\b(?:la gi\|dinh nghia\|nghia la\|phuong phap\|do the na…` | Lưu vào `definition` kết quả đổi giá trị thành đúng hoặc sai qua `bool(re.search('\\b(?:la gi\|dinh nghia\|nghia la\|phuong phap\|do the nao)\\b', q))`. |
| [163–166](../ai-service/rag_app/supplements.py#L163) | `non_recipe_context = definition or bool(re.search(` | Lưu vào `non_recipe_context` giá trị đầu dùng được khi xét lần lượt `definition`, `bool(re.search('\\b(?:can nang ly tuong\|chi so\|bmi\|theo (?:bo y te\|qd ?548…`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [167–168](../ai-service/rag_app/supplements.py#L167) | `if (re.search(r"\b(?:quy cach chao\|bt04\|dd04\|tm04)\b", q)` | Chạy nhánh thụt vào bên dưới khi `q` có đoạn khớp mẫu `'\\b(?:quy cach chao\|bt04\|dd04\|tm04)\\b'` hoặc (`non_recipe_context` rỗng hoặc sai theo cách Python đánh giá và `q` có đoạn khớp mẫu `'\\b(?:cong thuc\|nguyen lieu\|thanh pham)\\b'`). |
| [169](../ai-service/rag_app/supplements.py#L169) | `return "recipe"` | Kết thúc hàm và trả `'recipe'`. |
| [170](../ai-service/rag_app/supplements.py#L170) | `if re.search(r"\b(?:giu chat\|retention)\b", q) and not definition:` | Chạy nhánh thụt vào bên dưới khi `q` có đoạn khớp mẫu `'\\b(?:giu chat\|retention)\\b'` và `definition` rỗng hoặc sai theo cách Python đánh giá. |
| [171](../ai-service/rag_app/supplements.py#L171) | `return "retention"` | Kết thúc hàm và trả `'retention'`. |
| [172](../ai-service/rag_app/supplements.py#L172) | `if re.search(r"\b(?:he so song.?chin\|hssc\|cooking yield\|yield)\b", q) and not defi…` | Chạy nhánh thụt vào bên dưới khi `q` có đoạn khớp mẫu `'\\b(?:he so song.?chin\|hssc\|cooking yield\|yield)\\b'` và `definition` rỗng hoặc sai theo cách Python đánh giá. |
| [173](../ai-service/rag_app/supplements.py#L173) | `return "yield"` | Kết thúc hàm và trả `'yield'`. |
| [174](../ai-service/rag_app/supplements.py#L174) | `# Vietnamese 'gì' is a question word, not the GI abbreviation.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [175](../ai-service/rag_app/supplements.py#L175) | `gi_explicit = bool(re.search(r"\b(?:GI\|GL)\b", question)) or "chi so duong huyet"…` | Lưu vào `gi_explicit` giá trị đầu dùng được khi xét lần lượt `bool(re.search('\\b(?:GI\|GL)\\b', question))`, `'chi so duong huyet' in q`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [176–182](../ai-service/rag_app/supplements.py#L176) | `gi_unaccented_ctx = ( not re.search(r"\bgì\b", orig)` | Lưu vào `gi_unaccented_ctx` kết quả của `not re.search('\\bgì\\b', orig)`, `bool(re.search('\\b(?:chi so\|thap\|cao\|trung binh\|tra\|bang\|bao nhieu)\\b.*\…` theo thứ tự, dừng khi gặp vế rỗng hoặc sai. |
| [183](../ai-service/rag_app/supplements.py#L183) | `if (gi_explicit or gi_unaccented_ctx) and not definition:` | Chạy nhánh thụt vào bên dưới khi (`gi_explicit` có giá trị được Python coi là đúng hoặc `gi_unaccented_ctx` có giá trị được Python coi là đúng) và `definition` rỗng hoặc sai theo cách Python đánh giá. |
| [184](../ai-service/rag_app/supplements.py#L184) | `return "gi"` | Kết thúc hàm và trả `'gi'`. |
| [185](../ai-service/rag_app/supplements.py#L185) | `# Distinguish 'bát/tô/gắp/nặng' from 'bắt buộc/tổ chức/gặp/năng lượng'.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [186](../ai-service/rag_app/supplements.py#L186) | `q_weight = re.sub(r"\bnang luong\b", " ", q)` | Lưu vào `q_weight` văn bản sau khi tìm và thay theo mẫu qua `re.sub('\\bnang luong\\b', ' ', q)`. |
| [187–194](../ai-service/rag_app/supplements.py#L187) | `vessel_match = ( re.search(r"\b(?:bát\|tô\|gắp\|quy đổi)\b", orig)` | Lưu vào `vessel_match` `re.search('\\b(?:bát\|tô\|gắp\|quy đổi)\\b', orig)` khi `has_accents` có giá trị được Python coi là đúng, ngược lại lấy `re.search('\\b(?:bat\|to)\\s+(?:com\|canh\|pho\|bun\|chao\|nho\|vua\|lon\|250\|…`. |
| [195–199](../ai-service/rag_app/supplements.py#L195) | `weight_match = ( re.search(r"\b(?:gram\|gam\|nặng\|khối lượng\|250\|280\|bao nhiêu g)\b"…` | Lưu vào `weight_match` `re.search('\\b(?:gram\|gam\|nặng\|khối lượng\|250\|280\|bao nhiêu g)\\b', o…` khi `has_accents` có giá trị được Python coi là đúng, ngược lại lấy `re.search('\\b(?:gram\|gam\|nang\|khoi luong\|250\|280\|bao nhieu g)\\b', q…`. |
| [200](../ai-service/rag_app/supplements.py#L200) | `if vessel_match and weight_match:` | Chạy nhánh thụt vào bên dưới khi `vessel_match` có giá trị được Python coi là đúng và `weight_match` có giá trị được Python coi là đúng. |
| [201](../ai-service/rag_app/supplements.py#L201) | `return "portion"` | Kết thúc hàm và trả `'portion'`. |
| [202](../ai-service/rag_app/supplements.py#L202) | `if "cdc" in q and re.search(r"\b(?:bang\|tra\|khau phan\|cup\|oz)\b", q):` | Chạy nhánh thụt vào bên dưới khi `'cdc'` nằm trong `q` và `q` có đoạn khớp mẫu `'\\b(?:bang\|tra\|khau phan\|cup\|oz)\\b'`. |
| [203](../ai-service/rag_app/supplements.py#L203) | `return "carb_choice"` | Kết thúc hàm và trả `'carb_choice'`. |
| [204](../ai-service/rag_app/supplements.py#L204) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |

<a id="supplements-l206"></a>

### `SupplementCatalog.search` ở dòng 206

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [206](../ai-service/rag_app/supplements.py#L206) | `def search(self, query, domain=None, limit=8):` | Tìm ứng viên trong đúng domain nếu có, dựa vào biểu diễn tên và các thông tin bổ sung của bản ghi. Khai báo hàm `search()`. Đầu vào gồm `query` là câu đang dùng để xử lý, `domain`, `limit`. |
| [207](../ai-service/rag_app/supplements.py#L207) | `exact = self.records.get(query)` | Lưu vào `exact` giá trị của khóa `query` trong `self.records`, thiếu khóa thì nhận `None`. |
| [208](../ai-service/rag_app/supplements.py#L208) | `if exact and (not domain or domain == exact["domain"]):` | Chạy nhánh thụt vào bên dưới khi `exact` có giá trị được Python coi là đúng và (`domain` rỗng hoặc sai theo cách Python đánh giá hoặc `domain` bằng `exact['domain']`). |
| [209](../ai-service/rag_app/supplements.py#L209) | `return [{**exact, "match_score": 200}]` | Kết thúc hàm và trả danh sách `[{**exact, 'match_score': 200}]`. |
| [210](../ai-service/rag_app/supplements.py#L210) | `q = search_text(query)` | Lưu vào `q` kết quả của lời gọi `search_text(query)`. |
| [211–227](../ai-service/rag_app/supplements.py#L211) | `words = set(q.split()) - { "gi",` | Lưu vào `words` `set(q.split())` trừ hoặc loại các phần tử trong `{'gi', 'gl', 'he', 'so', 'khau', 'phan', 'cong', 'thuc', 'tra', 'cuu'…`. |
| [228](../ai-service/rag_app/supplements.py#L228) | `if not words:` | Chạy nhánh thụt vào bên dưới khi `words` rỗng hoặc sai theo cách Python đánh giá. |
| [229](../ai-service/rag_app/supplements.py#L229) | `return []` | Kết thúc hàm và trả danh sách rỗng. |
| [230](../ai-service/rag_app/supplements.py#L230) | `ranked = []` | Lưu vào `ranked` danh sách rỗng. |
| [231](../ai-service/rag_app/supplements.py#L231) | `for rid, row in self.records.items():` | Lần lượt lấy `(rid, row)` từ `self.records.items()` và chạy cùng khối lệnh cho mỗi lượt. |
| [232](../ai-service/rag_app/supplements.py#L232) | `if domain and row["domain"] != domain:` | Chạy nhánh thụt vào bên dưới khi `domain` có giá trị được Python coi là đúng và `row['domain']` khác `domain`. |
| [233](../ai-service/rag_app/supplements.py#L233) | `continue` | Bỏ phần còn lại của lượt lặp hiện tại và sang phần tử tiếp theo. |
| [234–241](../ai-service/rag_app/supplements.py#L234) | `score = max( 100` | Lưu vào `score` kết quả của lời gọi `max((100 if q.strip() == name.strip() else 75 + len(words) * 0.2 if words.issubset(set(name.split()…`. |
| [242](../ai-service/rag_app/supplements.py#L242) | `if score >= 55:` | Chạy nhánh thụt vào bên dưới khi `score` lớn hơn hoặc bằng `55`. |
| [243](../ai-service/rag_app/supplements.py#L243) | `ranked.append((score, rid, row))` | Thêm một phần tử vào cuối danh sách bằng `ranked.append((score, rid, row))`. |
| [244–246](../ai-service/rag_app/supplements.py#L244) | `ranked.sort( key=lambda x: (-x[0], 0 if x[2]["source_id"] == "gi-vietnam-paper-200…` | Gọi `ranked.sort(key=lambda x: (-x[0], 0 if x[2]['source_id'] == 'gi-vietnam-paper-2001' else 1, x[1]))`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [247](../ai-service/rag_app/supplements.py#L247) | `return [{**row, "match_score": round(score, 2)} for score, _, row in ranked[:limit…` | Kết thúc hàm và trả danh sách tạo từ giá trị `{**row, 'match_score': round(score, 2)}` khi duyệt `(score, _, row)` trong `ranked[:limit]`. |

<a id="supplements-l249"></a>

### `SupplementCatalog.execute` ở dòng 249

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [249](../ai-service/rag_app/supplements.py#L249) | `def execute(self, domain, plan, question):` | Tra bản ghi và chỉ quy đổi khi cơ sở khối lượng hay thể tích, đơn vị và cờ cho phép tính đáp ứng điều kiện. Khai báo hàm `execute()`. Đầu vào gồm `domain`, `plan` là thực đơn hoặc cấu hình cho thao tác hiện tại, `question`. |
| [250–256](../ai-service/rag_app/supplements.py#L250) | `result = { "domain": domain,` | Lưu vào `result` từ điển có `'domain'` lấy từ `domain`, `'items'` lấy từ `[]`, `'unresolved'` lấy từ `[]`, `'notes'` lấy từ `[]`, `'request'` lấy từ `plan.model_dump()`. |
| [251](../ai-service/rag_app/supplements.py#L251) | `"domain": domain,` | ↳ Trường `'domain'` nhận `domain`. |
| [252](../ai-service/rag_app/supplements.py#L252) | `"items": [],` | ↳ Trường `'items'` nhận danh sách rỗng. |
| [253](../ai-service/rag_app/supplements.py#L253) | `"unresolved": [],` | ↳ Trường `'unresolved'` nhận danh sách rỗng. |
| [254](../ai-service/rag_app/supplements.py#L254) | `"notes": [],` | ↳ Trường `'notes'` nhận danh sách rỗng. |
| [255](../ai-service/rag_app/supplements.py#L255) | `"request": plan.model_dump(),` | ↳ Trường `'request'` nhận kết quả đổi đối tượng Pydantic thành dữ liệu có thể tuần tự hóa qua `plan.model_dump()`. |
| [257](../ai-service/rag_app/supplements.py#L257) | `result['clarification'] = plan.clarification` | Gán `result['clarification']` bằng `plan.clarification`. |
| [258](../ai-service/rag_app/supplements.py#L258) | `q = fold(question)` | Lưu vào `q` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(question)`. |
| [259](../ai-service/rag_app/supplements.py#L259) | `for requested in plan.items:` | Lần lượt lấy `requested` từ `plan.items` và chạy cùng khối lệnh cho mỗi lượt. |
| [260](../ai-service/rag_app/supplements.py#L260) | `matches = self.search(requested.name, domain, 100)` | Lưu vào `matches` kết quả của lời gọi `self.search(requested.name, domain, 100)`. |
| [261](../ai-service/rag_app/supplements.py#L261) | `if domain == "portion":` | Chạy nhánh thụt vào bên dưới khi `domain` bằng `'portion'`. |
| [262](../ai-service/rag_app/supplements.py#L262) | `capacity = re.search(r"\b(250\|280)\s*ml\b", q)` | Lưu vào `capacity` kết quả tìm mẫu `'\\b(250\|280)\\s*ml\\b'` ở bất kỳ vị trí nào trong `q`. |
| [263](../ai-service/rag_app/supplements.py#L263) | `if capacity:` | Chạy nhánh thụt vào bên dưới khi `capacity` có giá trị được Python coi là đúng. |
| [264–266](../ai-service/rag_app/supplements.py#L264) | `matches = [ r for r in matches if r["payload"]["vessel_capacity_ml"] == int(capaci…` | Lưu vào `matches` danh sách tạo từ giá trị `r` khi duyệt `r` trong `matches` và chỉ lấy phần thỏa `r['payload']['vessel_capacity_ml']` bằng `int(capacity[1])`. |
| [267](../ai-service/rag_app/supplements.py#L267) | `for text in ["1/2", "2/3", "miệng", "xào", "luộc"]:` | Lần lượt lấy `text` từ `['1/2', '2/3', 'miệng', 'xào', 'luộc']` và chạy cùng khối lệnh cho mỗi lượt. |
| [268](../ai-service/rag_app/supplements.py#L268) | `if fold(text) in q:` | Chạy nhánh thụt vào bên dưới khi `fold(text)` nằm trong `q`. |
| [269](../ai-service/rag_app/supplements.py#L269) | `matches = [r for r in matches if fold(text) in fold(r["name"])]` | Lưu vào `matches` danh sách tạo từ giá trị `r` khi duyệt `r` trong `matches` và chỉ lấy phần thỏa `fold(text)` nằm trong `fold(r['name'])`. |
| [270](../ai-service/rag_app/supplements.py#L270) | `if re.search(r"\b(?:day\|day mieng)\b", q) and "2/3" not in q and "1/2" not in q:` | Chạy nhánh thụt vào bên dưới khi `q` có đoạn khớp mẫu `'\\b(?:day\|day mieng)\\b'` và `'2/3'` không nằm trong `q` và `'1/2'` không nằm trong `q`. |
| [271](../ai-service/rag_app/supplements.py#L271) | `matches = [r for r in matches if "mieng" in fold(r["name"])]` | Lưu vào `matches` danh sách tạo từ giá trị `r` khi duyệt `r` trong `matches` và chỉ lấy phần thỏa `'mieng'` nằm trong `fold(r['name'])`. |
| [272–275](../ai-service/rag_app/supplements.py#L272) | `if domain in ["label", "gi", "recipe", "yield"]:` | Chạy nhánh thụt vào bên dưới khi `domain` nằm trong `['label', 'gi', 'recipe', 'yield']`. |
| [276](../ai-service/rag_app/supplements.py#L276) | `qualifier_query = fold(requested.name) if len(plan.items) > 1 else q` | Lưu vào `qualifier_query` `fold(requested.name)` khi `len(plan.items)` lớn hơn `1`, ngược lại lấy `q`. |
| [277–288](../ai-service/rag_app/supplements.py#L277) | `for qualifier in [ "không đường",` | Lần lượt lấy `qualifier` từ `['không đường', 'ít đường', 'có đường', '5 sao', 'nếp', 'tẻ', 'khô', 'tươi', 'luộc', 'xào']` và chạy cùng khối lệnh cho mỗi lượt. |
| [289](../ai-service/rag_app/supplements.py#L289) | `if re.search(r"\b" + re.escape(fold(qualifier)) + r"\b", qualifier_query):` | Chạy nhánh thụt vào bên dưới khi `qualifier_query` có đoạn khớp mẫu `'\\b' + re.escape(fold(qualifier)) + '\\b'`. |
| [290–295](../ai-service/rag_app/supplements.py#L290) | `matches = [ r` | Lưu vào `matches` danh sách tạo từ giá trị `r` khi duyệt `r` trong `matches` và chỉ lấy phần thỏa `fold(qualifier)` nằm trong `fold(r['name'])` hoặc `any((fold(qualifier) in fold(a) for a in r['aliases']))` cho kết quả đúng hoặc tìm được dữ liệu. |
| [296](../ai-service/rag_app/supplements.py#L296) | `if not matches:` | Chạy nhánh thụt vào bên dưới khi `matches` rỗng hoặc sai theo cách Python đánh giá. |
| [297–303](../ai-service/rag_app/supplements.py#L297) | `result["unresolved"].append( {` | Thêm một phần tử vào cuối danh sách bằng `result['unresolved'].append({'query': requested.name, 'reason': 'Không có bản ghi khớp đủ thực phẩm…`. |
| [299](../ai-service/rag_app/supplements.py#L299) | `"query": requested.name,` | ↳ Trường `'query'` nhận `requested.name`. |
| [300](../ai-service/rag_app/supplements.py#L300) | `"reason": "Không có bản ghi khớp đủ thực phẩm/trạng thái/nguồn được hỏi. Không suy…` | ↳ Trường `'reason'` nhận `'Không có bản ghi khớp đủ thực phẩm/trạng thái/nguồn được hỏi. Không…`. |
| [301](../ai-service/rag_app/supplements.py#L301) | `"candidates": [],` | ↳ Trường `'candidates'` nhận danh sách rỗng. |
| [304](../ai-service/rag_app/supplements.py#L304) | `continue` | Bỏ phần còn lại của lượt lặp hiện tại và sang phần tử tiếp theo. |
| [305](../ai-service/rag_app/supplements.py#L305) | `# Shared names are alternatives, not one interchangeable measurement.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [306](../ai-service/rag_app/supplements.py#L306) | `best = matches[0]` | Lưu vào `best` phần tử có khóa hoặc chỉ số `0` trong `matches`. |
| [307](../ai-service/rag_app/supplements.py#L307) | `peers = [r for r in matches if r["match_score"] >= best["match_score"] - 1]` | Lưu vào `peers` danh sách tạo từ giá trị `r` khi duyệt `r` trong `matches` và chỉ lấy phần thỏa `r['match_score']` lớn hơn hoặc bằng `best['match_score'] - 1`. |
| [308](../ai-service/rag_app/supplements.py#L308) | `if len(peers) > 1:` | Chạy nhánh thụt vào bên dưới khi `len(peers)` lớn hơn `1`. |
| [309–318](../ai-service/rag_app/supplements.py#L309) | `result["unresolved"].append( {` | Thêm một phần tử vào cuối danh sách bằng `result['unresolved'].append({'query': requested.name, 'reason': 'Có nhiều loại, quy cách hoặc nghiê…`. |
| [311](../ai-service/rag_app/supplements.py#L311) | `"query": requested.name,` | ↳ Trường `'query'` nhận `requested.name`. |
| [312](../ai-service/rag_app/supplements.py#L312) | `"reason": "Có nhiều loại, quy cách hoặc nghiên cứu. Cần chọn đúng bản ghi trước kh…` | ↳ Trường `'reason'` nhận `'Có nhiều loại, quy cách hoặc nghiên cứu. Cần chọn đúng bản ghi trước…`. |
| [313–316](../ai-service/rag_app/supplements.py#L313) | `"candidates": [ {"id": r["id"], "name": r["name"], "source_id": r["source_id"]}` | ↳ Trường `'candidates'` nhận danh sách tạo từ giá trị `{'id': r['id'], 'name': r['name'], 'source_id': r['source_id']}` khi duyệt `r` trong `peers[:8]`. |
| [314](../ai-service/rag_app/supplements.py#L314) | `{"id": r["id"], "name": r["name"], "source_id": r["source_id"]}` | ↳ Trường `'id'` nhận phần tử có khóa hoặc chỉ số `'id'` trong `r`. |
| [314](../ai-service/rag_app/supplements.py#L314) | `{"id": r["id"], "name": r["name"], "source_id": r["source_id"]}` | ↳ Trường `'name'` nhận phần tử có khóa hoặc chỉ số `'name'` trong `r`. |
| [314](../ai-service/rag_app/supplements.py#L314) | `{"id": r["id"], "name": r["name"], "source_id": r["source_id"]}` | ↳ Trường `'source_id'` nhận phần tử có khóa hoặc chỉ số `'source_id'` trong `r`. |
| [319](../ai-service/rag_app/supplements.py#L319) | `continue` | Bỏ phần còn lại của lượt lặp hiện tại và sang phần tử tiếp theo. |
| [320](../ai-service/rag_app/supplements.py#L320) | `item = {k: v for k, v in best.items() if k != "match_score"}` | Lưu vào `item` từ điển tạo từ khóa `k` và giá trị `v` khi duyệt `(k, v)` trong `best.items()` và chỉ lấy phần thỏa `k` khác `'match_score'`. |
| [321–327](../ai-service/rag_app/supplements.py#L321) | `item.update( requested_name=requested.name,` | Gộp các giá trị mới và ghi đè khóa đã có bằng `item.update(requested_name=requested.name, requested_amount=requested.amount, requested_unit=reques…`. |
| [322](../ai-service/rag_app/supplements.py#L322) | `requested_name=requested.name,` | ↳ Đưa tham số `requested_name` vào cùng lời gọi. Giá trị là `requested.name`. |
| [323](../ai-service/rag_app/supplements.py#L323) | `requested_amount=requested.amount,` | ↳ Đưa tham số `requested_amount` vào cùng lời gọi. Giá trị là `requested.amount`. |
| [324](../ai-service/rag_app/supplements.py#L324) | `requested_unit=requested.unit,` | ↳ Đưa tham số `requested_unit` vào cùng lời gọi. Giá trị là `requested.unit`. |
| [325](../ai-service/rag_app/supplements.py#L325) | `calculation_available=False,` | ↳ Đưa tham số `calculation_available` vào cùng lời gọi. Giá trị là `False`. |
| [326](../ai-service/rag_app/supplements.py#L326) | `calculated_nutrients=None,` | ↳ Đưa tham số `calculated_nutrients` vào cùng lời gọi. Giá trị là `None`, tức chưa có giá trị. |
| [328](../ai-service/rag_app/supplements.py#L328) | `if domain == "label":` | Chạy nhánh thụt vào bên dưới khi `domain` bằng `'label'`. |
| [329](../ai-service/rag_app/supplements.py#L329) | `payload = item["payload"]` | Lưu vào `payload` phần tử có khóa hoặc chỉ số `'payload'` trong `item`. |
| [330](../ai-service/rag_app/supplements.py#L330) | `wanted = {canonical(n, '') for n in plan.nutrients}` | Lưu vào `wanted` tập hợp tạo từ giá trị `canonical(n, '')` khi duyệt `n` trong `plan.nutrients`. |
| [331–332](../ai-service/rag_app/supplements.py#L331) | `item['display_nutrients'] = {k: v for k, v in payload.get('nutrients', {}).items()` | Lưu vào `item['display_nutrients']` từ điển tạo từ khóa `k` và giá trị `v` khi duyệt `(k, v)` trong `payload.get('nutrients', {}).items()` và chỉ lấy phần thỏa `wanted` rỗng hoặc sai theo cách Python đánh giá hoặc (`k in NUTRIENTS` và `NUTRIENTS[k][2] in wanted`). |
| [333](../ai-service/rag_app/supplements.py#L333) | `if payload["usable"]:` | Chạy nhánh thụt vào bên dưới khi `payload['usable']` có giá trị được Python coi là đúng. |
| [334](../ai-service/rag_app/supplements.py#L334) | `amount = requested.amount` | Gán `amount` bằng `requested.amount`. |
| [335](../ai-service/rag_app/supplements.py#L335) | `unit = fold(requested.unit)` | Lưu vào `unit` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(requested.unit)`. |
| [336](../ai-service/rag_app/supplements.py#L336) | `if unit in ["gram", "gam"]:` | Chạy nhánh thụt vào bên dưới khi `unit` nằm trong `['gram', 'gam']`. |
| [337](../ai-service/rag_app/supplements.py#L337) | `unit = "g"` | Lưu vào `unit` `'g'`. |
| [338](../ai-service/rag_app/supplements.py#L338) | `if unit in ["lit", "l"] and amount is not None:` | Chạy nhánh thụt vào bên dưới khi `unit` nằm trong `['lit', 'l']` và `amount` khác giá trị `None`. |
| [339](../ai-service/rag_app/supplements.py#L339) | `amount = amount * 1000` | Lưu vào `amount` `amount` nhân với `1000`. |
| [340](../ai-service/rag_app/supplements.py#L340) | `unit = "ml"` | Lưu vào `unit` `'ml'`. |
| [341](../ai-service/rag_app/supplements.py#L341) | `if unit == "kg" and amount is not None:` | Chạy nhánh thụt vào bên dưới khi `unit` bằng `'kg'` và `amount` khác giá trị `None`. |
| [342](../ai-service/rag_app/supplements.py#L342) | `amount = amount * 1000` | Lưu vào `amount` `amount` nhân với `1000`. |
| [343](../ai-service/rag_app/supplements.py#L343) | `unit = "g"` | Lưu vào `unit` `'g'`. |
| [344–348](../ai-service/rag_app/supplements.py#L344) | `if ( amount is not None` | Chạy nhánh thụt vào bên dưới khi `amount` khác giá trị `None` và `unit` bằng `payload['basis_unit']` và `item['calculation_enabled']` có giá trị được Python coi là đúng. |
| [349](../ai-service/rag_app/supplements.py#L349) | `factor = Decimal(str(amount)) / Decimal(str(payload["basis_amount"]))` | Lưu vào `factor` `Decimal(str(amount))` chia cho `Decimal(str(payload['basis_amount']))`. |
| [350–355](../ai-service/rag_app/supplements.py#L350) | `item["calculated_nutrients"] = { k: None` | Lưu vào `item['calculated_nutrients']` từ điển tạo từ khóa `k` và giá trị `None if v is None else float((Decimal(str(v)) * factor).quantize(Deci…` khi duyệt `(k, v)` trong `payload['nutrients'].items()`. |
| [356](../ai-service/rag_app/supplements.py#L356) | `item["calculation_available"] = True` | Lưu vào `item['calculation_available']` `True`. |
| [357](../ai-service/rag_app/supplements.py#L357) | `elif amount is not None:` | Chạy nhánh thụt vào bên dưới khi `amount` khác giá trị `None`. |
| [358–364](../ai-service/rag_app/supplements.py#L358) | `item["limitations"] += ( " Chưa có quy đổi từ "` | Cập nhật ngay `item['limitations']` bằng cách cộng hoặc nối với `' Chưa có quy đổi từ ' + requested.unit + ' sang ' + payload['basis_u…` nối với `'; không đồng nhất ml với gram.'`. |
| [365](../ai-service/rag_app/supplements.py#L365) | `result["items"].append(item)` | Thêm một phần tử vào cuối danh sách bằng `result['items'].append(item)`. |
| [366](../ai-service/rag_app/supplements.py#L366) | `if not plan.items:` | Chạy nhánh thụt vào bên dưới khi `plan.items` rỗng hoặc sai theo cách Python đánh giá. |
| [367](../ai-service/rag_app/supplements.py#L367) | `result["notes"].append("Cần tên thực phẩm, món hoặc mã bản ghi để tra đúng bảng.")` | Thêm một phần tử vào cuối danh sách bằng `result['notes'].append('Cần tên thực phẩm, món hoặc mã bản ghi để tra đúng bảng.')`. |
| [368](../ai-service/rag_app/supplements.py#L368) | `if plan.operation == "sum":` | Chạy nhánh thụt vào bên dưới khi `plan.operation` bằng `'sum'`. |
| [369–371](../ai-service/rag_app/supplements.py#L369) | `result["notes"].append( "Công cụ bổ sung chưa hỗ trợ tổng bữa; không tự cộng nhãn/…` | Thêm một phần tử vào cuối danh sách bằng `result['notes'].append('Công cụ bổ sung chưa hỗ trợ tổng bữa; không tự cộng nhãn/công thức khác đơn…`. |
| [372](../ai-service/rag_app/supplements.py#L372) | `return result` | Kết thúc hàm và trả `result`. |

<a id="supplements-l374"></a>

### `SupplementCatalog.resolve_selection` ở dòng 374

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [374](../ai-service/rag_app/supplements.py#L374) | `def resolve_selection(self, question, history):` | Dùng kết quả còn chưa xác định từ lượt trước để hiểu người dùng đã chọn mục nào. Khai báo hàm `resolve_selection()`. Đầu vào gồm `question`, `history` là các lượt chat trước. |
| [375](../ai-service/rag_app/supplements.py#L375) | `previous = history[-1].get("response", {}).get("reference_result") if history else…` | Lưu vào `previous` `history[-1].get('response', {}).get('reference_result')` khi `history` có giá trị được Python coi là đúng, ngược lại lấy `None`. |
| [376](../ai-service/rag_app/supplements.py#L376) | `if not previous:` | Chạy nhánh thụt vào bên dưới khi `previous` rỗng hoặc sai theo cách Python đánh giá. |
| [377](../ai-service/rag_app/supplements.py#L377) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [378–384](../ai-service/rag_app/supplements.py#L378) | `matching = [ (pending, candidate)` | Lưu vào `matching` danh sách tạo từ giá trị `(pending, candidate)` khi duyệt `pending` trong `previous.get('unresolved', [])`, rồi duyệt `candidate` trong `pending.get('candidates', [])` và chỉ lấy phần thỏa `question.strip()` bằng `candidate['id']` hoặc `question.strip().lower()` bằng `candidate['name'].lower()`. |
| [385](../ai-service/rag_app/supplements.py#L385) | `if not matching and re.search(r'\b(?:th\|moc chau)\b', normalized(question)):` | Chạy nhánh thụt vào bên dưới khi `matching` rỗng hoặc sai theo cách Python đánh giá và `normalized(question)` có đoạn khớp mẫu `'\\b(?:th\|moc chau)\\b'`. |
| [386](../ai-service/rag_app/supplements.py#L386) | `words = set(normalized(question).split()) - {'loai', 'cua', 'minh', 'toi', 'dung',…` | Lưu vào `words` `set(normalized(question).split())` trừ hoặc loại các phần tử trong `{'loai', 'cua', 'minh', 'toi', 'dung', 'la'}`. |
| [387–389](../ai-service/rag_app/supplements.py#L387) | `matching = [(pending, candidate) for pending in previous.get('unresolved', [])` | Lưu vào `matching` danh sách tạo từ giá trị `(pending, candidate)` khi duyệt `pending` trong `previous.get('unresolved', [])`, rồi duyệt `candidate` trong `pending.get('candidates', [])` và chỉ lấy phần thỏa `words.issubset(set(normalized(candidate['name']).split()))` cho kết quả đúng hoặc tìm được dữ liệu. |
| [390](../ai-service/rag_app/supplements.py#L390) | `if len(matching) != 1:` | Chạy nhánh thụt vào bên dưới khi `len(matching)` khác `1`. |
| [391](../ai-service/rag_app/supplements.py#L391) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [392](../ai-service/rag_app/supplements.py#L392) | `pending, candidate = matching[0]` | Lưu vào `(pending, candidate)` phần tử có khóa hoặc chỉ số `0` trong `matching`. |
| [393](../ai-service/rag_app/supplements.py#L393) | `plan = FoodPlan.model_validate(previous["request"])` | Lưu vào `plan` kết quả kiểm dữ liệu theo lớp Pydantic và chuyển thành đối tượng qua `FoodPlan.model_validate(previous['request'])`. |
| [394](../ai-service/rag_app/supplements.py#L394) | `for item in plan.items:` | Lần lượt lấy `item` từ `plan.items` và chạy cùng khối lệnh cho mỗi lượt. |
| [395](../ai-service/rag_app/supplements.py#L395) | `if item.name == pending["query"]:` | Chạy nhánh thụt vào bên dưới khi `item.name` bằng `pending['query']`. |
| [396](../ai-service/rag_app/supplements.py#L396) | `item.name = candidate["id"]` | Lưu vào `item.name` phần tử có khóa hoặc chỉ số `'id'` trong `candidate`. |
| [397](../ai-service/rag_app/supplements.py#L397) | `return previous["domain"], plan` | Kết thúc hàm và trả bộ giá trị `(previous['domain'], plan)`. |

<a id="supplements-l399"></a>

### `SupplementCatalog.hits` ở dòng 399

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [399](../ai-service/rag_app/supplements.py#L399) | `def hits(self, result):` | Chuyển thông tin nguồn bổ sung sang các đối tượng `Hit` để `service.py` tạo trích dẫn theo cùng cấu trúc. Khai báo hàm `hits()`. Đầu vào gồm `result`. |
| [400](../ai-service/rag_app/supplements.py#L400) | `hits = []` | Lưu vào `hits` danh sách rỗng. |
| [401](../ai-service/rag_app/supplements.py#L401) | `for item in result["items"]:` | Lần lượt lấy `item` từ `result['items']` và chạy cùng khối lệnh cho mỗi lượt. |
| [402](../ai-service/rag_app/supplements.py#L402) | `payload = item["payload"]` | Lưu vào `payload` phần tử có khóa hoặc chỉ số `'payload'` trong `item`. |
| [403–408](../ai-service/rag_app/supplements.py#L403) | `lines = [ f"Bản ghi: {item['name']}.",` | Lưu vào `lines` danh sách `[f"Bản ghi: {item['name']}.", f"Nguồn: {item['source_title']}; vị trí: {item['locator']}.", f"Lượng ngườ…`. |
| [409](../ai-service/rag_app/supplements.py#L409) | `if item["domain"] == "label" and payload["usable"]:` | Chạy nhánh thụt vào bên dưới khi `item['domain']` bằng `'label'` và `payload['usable']` có giá trị được Python coi là đúng. |
| [410](../ai-service/rag_app/supplements.py#L410) | `lines.append(f"Cơ sở nhãn: {payload['basis_amount']} {payload['basis_unit']}.")` | Thêm một phần tử vào cuối danh sách bằng `lines.append(f"Cơ sở nhãn: {payload['basis_amount']} {payload['basis_unit']}.")`. |
| [411–413](../ai-service/rag_app/supplements.py#L411) | `lines.append( "Tính theo lượng hỏi được: " + str(item["calculation_available"]) +…` | Thêm một phần tử vào cuối danh sách bằng `lines.append('Tính theo lượng hỏi được: ' + str(item['calculation_available']) + '.')`. |
| [414](../ai-service/rag_app/supplements.py#L414) | `wanted = {canonical(n, "") for n in result["request"]["nutrients"]}` | Lưu vào `wanted` tập hợp tạo từ giá trị `canonical(n, '')` khi duyệt `n` trong `result['request']['nutrients']`. |
| [415–417](../ai-service/rag_app/supplements.py#L415) | `wanted.update( "carbohydrate" for n in result["request"]["nutrients"] if fold(n) =…` | Gộp các giá trị mới và ghi đè khóa đã có bằng `wanted.update(('carbohydrate' for n in result['request']['nutrients'] if fold(n) == 'carb'))`. |
| [418](../ai-service/rag_app/supplements.py#L418) | `for key in NUTRIENTS:` | Lần lượt lấy `key` từ `NUTRIENTS` và chạy cùng khối lệnh cho mỗi lượt. |
| [419](../ai-service/rag_app/supplements.py#L419) | `value = payload['nutrients'].get(key)` | Lưu vào `value` giá trị của khóa `key` trong `payload['nutrients']`, thiếu khóa thì nhận `None`. |
| [420](../ai-service/rag_app/supplements.py#L420) | `name, unit, canonical_key = NUTRIENTS[key]` | Lưu vào `(name, unit, canonical_key)` phần tử có khóa hoặc chỉ số `key` trong `NUTRIENTS`. |
| [421](../ai-service/rag_app/supplements.py#L421) | `if wanted and canonical_key not in wanted:` | Chạy nhánh thụt vào bên dưới khi `wanted` có giá trị được Python coi là đúng và `canonical_key` không nằm trong `wanted`. |
| [422](../ai-service/rag_app/supplements.py#L422) | `continue` | Bỏ phần còn lại của lượt lặp hiện tại và sang phần tử tiếp theo. |
| [423](../ai-service/rag_app/supplements.py#L423) | `original = "không công bố" if value is None else str(value)` | Lưu vào `original` `'không công bố'` khi `value` chính là `None`, ngược lại lấy `str(value)`. |
| [424](../ai-service/rag_app/supplements.py#L424) | `computed = item["calculated_nutrients"]` | Lưu vào `computed` phần tử có khóa hoặc chỉ số `'calculated_nutrients'` trong `item`. |
| [425–429](../ai-service/rag_app/supplements.py#L425) | `amount = ( "chưa tính được"` | Lưu vào `amount` `'chưa tính được'` khi `computed` chính là `None` hoặc `computed.get(key)` chính là `None`, ngược lại lấy `str(computed[key])`. |
| [430–432](../ai-service/rag_app/supplements.py#L430) | `lines.append( f"- {name}: trên cơ sở nhãn {original} {unit}; theo lượng hỏi {amoun…` | Thêm một phần tử vào cuối danh sách bằng `lines.append(f'- {name}: trên cơ sở nhãn {original} {unit}; theo lượng hỏi {amount} {unit}.')`. |
| [433](../ai-service/rag_app/supplements.py#L433) | `elif item["domain"] == "portion":` | Chạy nhánh thụt vào bên dưới khi `item['domain']` bằng `'portion'`. |
| [434–440](../ai-service/rag_app/supplements.py#L434) | `lines.extend( [` | Nối nhiều phần tử vào danh sách bằng `lines.extend([f"Phần thực phẩm chín: {payload['cooked_food_component_g']} g; sống sạch tương đương:…`. |
| [441](../ai-service/rag_app/supplements.py#L441) | `elif item["domain"] == "gi":` | Chạy nhánh thụt vào bên dưới khi `item['domain']` bằng `'gi'`. |
| [442](../ai-service/rag_app/supplements.py#L442) | `gi = payload.get("gi_all_subjects", payload.get("GI"))` | Lưu vào `gi` giá trị của khóa `'gi_all_subjects'` trong `payload`, dùng `payload.get('GI')` nếu thiếu khóa. |
| [443–445](../ai-service/rag_app/supplements.py#L443) | `lines.append( f"GI được phép trả trong bản ghi: {gi if gi not in [None, ''] else '…` | Thêm một phần tử vào cuối danh sách bằng `lines.append(f"GI được phép trả trong bản ghi: {(gi if gi not in [None, ''] else 'chưa xác minh, kh…`. |
| [446–448](../ai-service/rag_app/supplements.py#L446) | `lines.append( "Không suy GI của món cùng tên tại Việt Nam. Không suy so sánh đáp ứ…` | Thêm một phần tử vào cuối danh sách bằng `lines.append('Không suy GI của món cùng tên tại Việt Nam. Không suy so sánh đáp ứng cá nhân.')`. |
| [449–452](../ai-service/rag_app/supplements.py#L449) | `lines.append( "Phương pháp/đối tượng/mốc so sánh và dữ liệu gốc: "` | Thêm một phần tử vào cuối danh sách bằng `lines.append('Phương pháp/đối tượng/mốc so sánh và dữ liệu gốc: ' + json.dumps(payload, ensure_asci…`. |
| [453](../ai-service/rag_app/supplements.py#L453) | `else:` | Chạy nhánh này khi điều kiện hoặc các nhánh ở trên không chọn khối khác. |
| [454–457](../ai-service/rag_app/supplements.py#L454) | `lines.append( "Dữ liệu nguyên bản (null hoặc ô trống là thiếu, không phải 0): "` | Thêm một phần tử vào cuối danh sách bằng `lines.append('Dữ liệu nguyên bản (null hoặc ô trống là thiếu, không phải 0): ' + json.dumps(payload…`. |
| [458](../ai-service/rag_app/supplements.py#L458) | `body = "\n".join(lines)` | Lưu vào `body` kết quả nối các chuỗi bằng dấu phân cách đã chọn qua `'\n'.join(lines)`. |
| [459–480](../ai-service/rag_app/supplements.py#L459) | `hits.append( Hit(` | Thêm một phần tử vào cuối danh sách bằng `hits.append(Hit(score=1, chunk=Chunk(id=item['id'], source_id=item['source_id'], title=item['source…`. |
| [481](../ai-service/rag_app/supplements.py#L481) | `extra = []` | Lưu vào `extra` danh sách rỗng. |
| [482](../ai-service/rag_app/supplements.py#L482) | `for unresolved in result["unresolved"]:` | Lần lượt lấy `unresolved` từ `result['unresolved']` và chạy cùng khối lệnh cho mỗi lượt. |
| [483–486](../ai-service/rag_app/supplements.py#L483) | `extra.append( f"Yêu cầu {unresolved['query']}: {unresolved['reason']} Lựa chọn: "` | Thêm một phần tử vào cuối danh sách bằng `extra.append(f"Yêu cầu {unresolved['query']}: {unresolved['reason']} Lựa chọn: " + json.dumps(unres…`. |
| [487](../ai-service/rag_app/supplements.py#L487) | `extra.extend(result["notes"])` | Nối nhiều phần tử vào danh sách bằng `extra.extend(result['notes'])`. |
| [488](../ai-service/rag_app/supplements.py#L488) | `if extra:` | Chạy nhánh thụt vào bên dưới khi `extra` có giá trị được Python coi là đúng. |
| [489](../ai-service/rag_app/supplements.py#L489) | `body = "\n".join(extra)` | Lưu vào `body` kết quả nối các chuỗi bằng dấu phân cách đã chọn qua `'\n'.join(extra)`. |
| [490–511](../ai-service/rag_app/supplements.py#L490) | `hits.append( Hit(` | Thêm một phần tử vào cuối danh sách bằng `hits.append(Hit(score=1, chunk=Chunk(id='supp-lookup-context', source_id='supplement-tool', title='…`. |
| [512](../ai-service/rag_app/supplements.py#L512) | `return hits` | Kết thúc hàm và trả `hits` (các đoạn hoặc bản ghi có điểm tìm kiếm). |

<a id="supplements-l515"></a>

### `render_reference` ở dòng 515

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [515](../ai-service/rag_app/supplements.py#L515) | `def render_reference(record):` | Dựng bản xem trước của một bản ghi theo ID đã tra, phục vụ đường mở nguồn trên web. Khai báo hàm `render_reference()`. Đầu vào gồm `record`. |
| [516](../ai-service/rag_app/supplements.py#L516) | `body = json.dumps(record["payload"], ensure_ascii=False, indent=2)` | Lưu vào `body` kết quả của lời gọi `json.dumps(record['payload'], ensure_ascii=False, indent=2)`. |
| [517–531](../ai-service/rag_app/supplements.py#L517) | `return ( '<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewpor…` | Kết thúc hàm và trả `'<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="vie…` nối với `'</pre></main></body></html>'`. |

[Về tài liệu chính](../HUONG_DAN_BAO_VE_CHATBOT.md)

<a id="module-nutrition_reference"></a>

## `nutrition_reference.py`

File này xử lý một số câu có dữ liệu và quy tắc chuẩn bị sẵn. Nhánh tính từ nhãn do người dùng nhập khác nhánh tìm một nhãn đã có trong `SupplementCatalog`.

[Mở file gốc](../ai-service/rag_app/nutrition_reference.py) · 451 dòng trong bản được đọc.

[`portion_energy_source`](#nutrition_reference-l42) · [`published_portion_energy`](#nutrition_reference-l53) · [`stated_label_portion`](#nutrition_reference-l111) · [`label_calculation`](#nutrition_reference-l179) · [`nutrition_reference_topic`](#nutrition_reference-l260) · [`nutrition_reference_reply`](#nutrition_reference-l326) · [`nutrition_reference_hits`](#nutrition_reference-l441)

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [1](../ai-service/rag_app/nutrition_reference.py#L1) | `"""Reviewed lookups for common nutrition questions with local evidence."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [3](../ai-service/rag_app/nutrition_reference.py#L3) | `import hashlib` | Nạp `hashlib` để dùng trong file này. |
| [4](../ai-service/rag_app/nutrition_reference.py#L4) | `import json` | Nạp `json` để dùng trong file này. |
| [5](../ai-service/rag_app/nutrition_reference.py#L5) | `import re` | Nạp `re` để dùng trong file này. |
| [6](../ai-service/rag_app/nutrition_reference.py#L6) | `from functools import lru_cache` | Lấy `lru_cache` từ `functools` để các đoạn bên dưới gọi trực tiếp. |
| [7](../ai-service/rag_app/nutrition_reference.py#L7) | `from decimal import Decimal` | Lấy `Decimal` từ `decimal` để các đoạn bên dưới gọi trực tiếp. |
| [9](../ai-service/rag_app/nutrition_reference.py#L9) | `from rag_app.config import ROOT` | Lấy `ROOT` từ [`config.py`](../ai-service/rag_app/config.py) để các đoạn bên dưới gọi trực tiếp. |
| [10](../ai-service/rag_app/nutrition_reference.py#L10) | `from rag_app.domain import Citation, Hit` | Lấy `Citation`, `Hit` từ [`domain.py`](../ai-service/rag_app/domain.py) để các đoạn bên dưới gọi trực tiếp. |
| [11](../ai-service/rag_app/nutrition_reference.py#L11) | `from rag_app.food_data import FoodItem, FoodPlan, food_hits` | Lấy `FoodItem`, `FoodPlan`, `food_hits` từ [`food_data.py`](../ai-service/rag_app/food_data.py) để các đoạn bên dưới gọi trực tiếp. |
| [12](../ai-service/rag_app/nutrition_reference.py#L12) | `from rag_app.ingestion import load_manifest` | Lấy `load_manifest` từ [`ingestion.py`](../ai-service/rag_app/ingestion.py) để các đoạn bên dưới gọi trực tiếp. |
| [13](../ai-service/rag_app/nutrition_reference.py#L13) | `from rag_app.retrieval import fold` | Lấy `fold` từ [`retrieval.py`](../ai-service/rag_app/retrieval.py) để các đoạn bên dưới gọi trực tiếp. |
| [14](../ai-service/rag_app/nutrition_reference.py#L14) | `from rag_app.routing import label_reading_request` | Lấy `label_reading_request` từ [`routing.py`](../ai-service/rag_app/routing.py) để các đoạn bên dưới gọi trực tiếp. |
| [16–29](../ai-service/rag_app/nutrition_reference.py#L16) | `CDC_REFERENCES = { "carbohydrate": (` | Lưu vào `CDC_REFERENCES` từ điển có `'carbohydrate'` lấy từ `('cdc-carb-counting', 'What are the differe…`, `'plate'` lấy từ `('cdc-meal-planning', 'The plate method', '…`. |
| [17–22](../ai-service/rag_app/nutrition_reference.py#L17) | `"carbohydrate": ( "cdc-carb-counting",` | ↳ Trường `'carbohydrate'` nhận bộ giá trị `('cdc-carb-counting', 'What are the different kinds of carbs?', 'Carbohydrate (carb) là nhóm chất gồm đư…`. |
| [23–28](../ai-service/rag_app/nutrition_reference.py#L23) | `"plate": ( "cdc-meal-planning",` | ↳ Trường `'plate'` nhận bộ giá trị `('cdc-meal-planning', 'The plate method', 'Bạn có thể nhớ quy tắc chia đĩa: ½ rau ít tinh bột, ¼ đạm nạc…`. |
| [30](../ai-service/rag_app/nutrition_reference.py#L30) | `FIBER_SECTION = ("byt5481-nutrition", "5.2.3. Nguồn cung cấp năng lượng: / g) Chất…` | Lưu vào `FIBER_SECTION` bộ giá trị `('byt5481-nutrition', '5.2.3. Nguồn cung cấp năng lượng: / g) Chất xơ :')`. |
| [31](../ai-service/rag_app/nutrition_reference.py#L31) | `RICE_RECORDS = ("usda:168877", "usda:168878")` | Lưu vào `RICE_RECORDS` bộ giá trị `('usda:168877', 'usda:168878')`. |
| [32](../ai-service/rag_app/nutrition_reference.py#L32) | `SUGAR_LABEL_SECTION = ("nin-labels", "Đọc nhãn: 100 g, 100 ml, khẩu phần và lượng…` | Lưu vào `SUGAR_LABEL_SECTION` bộ giá trị `('nin-labels', 'Đọc nhãn: 100 g, 100 ml, khẩu phần và lượng thực tế')`. |
| [33](../ai-service/rag_app/nutrition_reference.py#L33) | `PORTION_RECORDS = {"banana": "usda:173944", "sweetcorn": "usda:169999"}` | Lưu vào `PORTION_RECORDS` từ điển có `'banana'` lấy từ `'usda:173944'`, `'sweetcorn'` lấy từ `'usda:169999'`. |
| [34](../ai-service/rag_app/nutrition_reference.py#L34) | `PORTION_SIZES = {"nho": ("small", "nhỏ"), "vua": ("medium", "vừa"), "lon": ("large…` | Lưu vào `PORTION_SIZES` từ điển có `'nho'` lấy từ `('small', 'nhỏ')`, `'vua'` lấy từ `('medium', 'vừa')`, `'lon'` lấy từ `('large', 'lớn')`. |
| [35](../ai-service/rag_app/nutrition_reference.py#L35) | `SEASONING_SECTION = ("ada-cooking", "Nêm món ăn: thảo mộc, gia vị, nước xốt, đường…` | Lưu vào `SEASONING_SECTION` bộ giá trị `('ada-cooking', 'Nêm món ăn: thảo mộc, gia vị, nước xốt, đường và natri')`. |
| [36](../ai-service/rag_app/nutrition_reference.py#L36) | `WHOLE_FRUIT_SECTION = ("ada-plate", "Chia đĩa và lựa chọn nhóm thực phẩm")` | Lưu vào `WHOLE_FRUIT_SECTION` bộ giá trị `('ada-plate', 'Chia đĩa và lựa chọn nhóm thực phẩm')`. |
| [37](../ai-service/rag_app/nutrition_reference.py#L37) | `# Match the reviewed excerpt, including the portion basis and provenance.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [38](../ai-service/rag_app/nutrition_reference.py#L38) | `PORTION_ENERGY_SHA256 = "b4e707e66bafd9d020d59f1638c9460cbf13b11bcf5e68b0ab149f9b9…` | Lưu vào `PORTION_ENERGY_SHA256` `'b4e707e66bafd9d020d59f1638c9460cbf13b11bcf5e68b0ab149f9b961dd6ef'`. |
| [41](../ai-service/rag_app/nutrition_reference.py#L41) | `@lru_cache(maxsize=1)` | Ghi nhớ kết quả gọi hàm theo tham số để tái sử dụng ở lượt sau. |

<a id="nutrition_reference-l42"></a>

### `portion_energy_source` ở dòng 42

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [42](../ai-service/rag_app/nutrition_reference.py#L42) | `def portion_energy_source():` | Đọc nguồn cấu hình cho phép tra khẩu phần/năng lượng tham khảo của các món đã khai báo. Khai báo hàm `portion_energy_source()`. |
| [43](../ai-service/rag_app/nutrition_reference.py#L43) | `path = ROOT / "config/portion_energy_v1.json"` | Lưu vào `path` `ROOT` chia cho `'config/portion_energy_v1.json'`. |
| [44](../ai-service/rag_app/nutrition_reference.py#L44) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [45](../ai-service/rag_app/nutrition_reference.py#L45) | `raw = path.read_bytes().replace(b"\r\n", b"\n")` | Lưu vào `raw` kết quả tạo bản thay giá trị hoặc thành phần chỉ định, giữ bản gốc qua `path.read_bytes().replace(b'\r\n', b'\n')`. |
| [46](../ai-service/rag_app/nutrition_reference.py#L46) | `except FileNotFoundError:` | Đón lỗi `FileNotFoundError`, rồi chạy phần xử lý bên dưới. |
| [47](../ai-service/rag_app/nutrition_reference.py#L47) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [48](../ai-service/rag_app/nutrition_reference.py#L48) | `if hashlib.sha256(raw).hexdigest() != PORTION_ENERGY_SHA256:` | Chạy nhánh thụt vào bên dưới khi `hashlib.sha256(raw).hexdigest()` khác `PORTION_ENERGY_SHA256`. |
| [49](../ai-service/rag_app/nutrition_reference.py#L49) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [50](../ai-service/rag_app/nutrition_reference.py#L50) | `return json.loads(raw)` | Kết thúc hàm và trả kết quả của lời gọi `json.loads(raw)`. |

<a id="nutrition_reference-l53"></a>

### `published_portion_energy` ở dòng 53

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [53](../ai-service/rag_app/nutrition_reference.py#L53) | `def published_portion_energy(message):` | So câu hỏi với món và lượng ghi trong nguồn khẩu phần, rồi trả đáp án có xuất xứ khi đủ khớp. Khai báo hàm `published_portion_energy()`. Đầu vào gồm `message`. |
| [54–57](../ai-service/rag_app/nutrition_reference.py#L54) | `question = re.fullmatch( r"(?:(?:cho hoi\|cho minh hoi) )?(?:mot\|1) (.+?) (?:co \|kh…` | Lưu vào `question` kết quả tìm mẫu `'(?:(?:cho hoi\|cho minh hoi) )?(?:mot\|1) (.+?) (?:co \|khoang )*(?:bao nhieu\|may) (?:calo\|kcal)…` trên toàn bộ `fold(message).strip(' .?!')`. |
| [58](../ai-service/rag_app/nutrition_reference.py#L58) | `if not question:` | Chạy nhánh thụt vào bên dưới khi `question` rỗng hoặc sai theo cách Python đánh giá. |
| [59](../ai-service/rag_app/nutrition_reference.py#L59) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [60](../ai-service/rag_app/nutrition_reference.py#L60) | `source = portion_energy_source()` | Lưu vào `source` kết quả của lời gọi `portion_energy_source()`. |
| [61](../ai-service/rag_app/nutrition_reference.py#L61) | `if source is None:` | Chạy nhánh thụt vào bên dưới khi `source` chính là `None`. |
| [62](../ai-service/rag_app/nutrition_reference.py#L62) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [63](../ai-service/rag_app/nutrition_reference.py#L63) | `portion = next((p for p in source["portions"] if fold(p["name"]) == question[1]),…` | Lưu vào `portion` kết quả của lời gọi `next((p for p in source['portions'] if fold(p['name']) == question[1]), None)`. |
| [64](../ai-service/rag_app/nutrition_reference.py#L64) | `if not portion:` | Chạy nhánh thụt vào bên dưới khi `portion` rỗng hoặc sai theo cách Python đánh giá. |
| [65](../ai-service/rag_app/nutrition_reference.py#L65) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [66](../ai-service/rag_app/nutrition_reference.py#L66) | `name, kcal = portion["description"], portion["energy_kcal"]` | Lưu vào `(name, kcal)` bộ giá trị `(portion['description'], portion['energy_kcal'])`. |
| [67–73](../ai-service/rag_app/nutrition_reference.py#L67) | `citation = Citation( id="C1", source_id=source["source_id"], chunk_id="mitc-table2…` | Lưu vào `citation` đối tượng `Citation(id='C1', source_id=source['source_id'], chunk_id='mitc-table2-' + question[1].replace(' ',…`. |
| [68](../ai-service/rag_app/nutrition_reference.py#L68) | `id="C1", source_id=source["source_id"], chunk_id="mitc-table2-" + question[1].repl…` | ↳ Đưa tham số `id` vào cùng lời gọi. Giá trị là `'C1'`. |
| [68](../ai-service/rag_app/nutrition_reference.py#L68) | `id="C1", source_id=source["source_id"], chunk_id="mitc-table2-" + question[1].repl…` | ↳ Đưa tham số `source_id` vào cùng lời gọi. Giá trị là phần tử có khóa hoặc chỉ số `'source_id'` trong `source`. |
| [68](../ai-service/rag_app/nutrition_reference.py#L68) | `id="C1", source_id=source["source_id"], chunk_id="mitc-table2-" + question[1].repl…` | ↳ Đưa tham số `chunk_id` vào cùng lời gọi. Giá trị là `'mitc-table2-'` nối với `question[1].replace(' ', '-')`. |
| [69](../ai-service/rag_app/nutrition_reference.py#L69) | `title=source["title"], section="Bảng 2, năng lượng theo phần mẫu",` | ↳ Đưa tham số `title` vào cùng lời gọi. Giá trị là phần tử có khóa hoặc chỉ số `'title'` trong `source`. |
| [69](../ai-service/rag_app/nutrition_reference.py#L69) | `title=source["title"], section="Bảng 2, năng lượng theo phần mẫu",` | ↳ Đưa tham số `section` vào cùng lời gọi. Giá trị là `'Bảng 2, năng lượng theo phần mẫu'`. |
| [70](../ai-service/rag_app/nutrition_reference.py#L70) | `quote=f"1 {name}: {kcal} kcal.", pdf_pages=[], printed_pages=[source["printed_page…` | ↳ Đưa tham số `quote` vào cùng lời gọi. Giá trị là chuỗi định dạng `f'1 {name}: {kcal} kcal.'` có chèn `name`, `kcal`. |
| [70](../ai-service/rag_app/nutrition_reference.py#L70) | `quote=f"1 {name}: {kcal} kcal.", pdf_pages=[], printed_pages=[source["printed_page…` | ↳ Đưa tham số `pdf_pages` vào cùng lời gọi. Giá trị là danh sách rỗng. |
| [70](../ai-service/rag_app/nutrition_reference.py#L70) | `quote=f"1 {name}: {kcal} kcal.", pdf_pages=[], printed_pages=[source["printed_page…` | ↳ Đưa tham số `printed_pages` vào cùng lời gọi. Giá trị là danh sách `[source['printed_page']]`. |
| [70](../ai-service/rag_app/nutrition_reference.py#L70) | `quote=f"1 {name}: {kcal} kcal.", pdf_pages=[], printed_pages=[source["printed_page…` | ↳ Đưa tham số `locators` vào cùng lời gọi. Giá trị là danh sách `['Bảng 2', name]`. |
| [71](../ai-service/rag_app/nutrition_reference.py#L71) | `source_url=source["source_url"], document_url=source["source_url"], year=source["y…` | ↳ Đưa tham số `source_url` vào cùng lời gọi. Giá trị là phần tử có khóa hoặc chỉ số `'source_url'` trong `source`. |
| [71](../ai-service/rag_app/nutrition_reference.py#L71) | `source_url=source["source_url"], document_url=source["source_url"], year=source["y…` | ↳ Đưa tham số `document_url` vào cùng lời gọi. Giá trị là phần tử có khóa hoặc chỉ số `'source_url'` trong `source`. |
| [71](../ai-service/rag_app/nutrition_reference.py#L71) | `source_url=source["source_url"], document_url=source["source_url"], year=source["y…` | ↳ Đưa tham số `year` vào cùng lời gọi. Giá trị là phần tử có khóa hoặc chỉ số `'year'` trong `source`. |
| [71](../ai-service/rag_app/nutrition_reference.py#L71) | `source_url=source["source_url"], document_url=source["source_url"], year=source["y…` | ↳ Đưa tham số `version` vào cùng lời gọi. Giá trị là phần tử có khóa hoặc chỉ số `'version'` trong `source`. |
| [72](../ai-service/rag_app/nutrition_reference.py#L72) | `document_format="curated",` | ↳ Đưa tham số `document_format` vào cùng lời gọi. Giá trị là `'curated'`. |
| [74–75](../ai-service/rag_app/nutrition_reference.py#L74) | `return (f"Bảng tham khảo ghi {kcal} kcal cho một {name}. [C1] "` | Kết thúc hàm và trả bộ giá trị `(f'Bảng tham khảo ghi {kcal} kcal cho một {name}. [C1] Phần bạn mua có thể khác về kích cỡ và nguyên liệ…`. |
| [78–82](../ai-service/rag_app/nutrition_reference.py#L78) | `LABEL_FIELDS = { "duong": "đường", "duong tong": "đường", "protein": "protein", "c…` | Lưu vào `LABEL_FIELDS` từ điển gồm 13 mục. Các mục dài có chú giải ngay dưới. |
| [79](../ai-service/rag_app/nutrition_reference.py#L79) | `"duong": "đường", "duong tong": "đường", "protein": "protein", "chat dam": "đạm",…` | ↳ Trường `'duong'` nhận `'đường'`. |
| [79](../ai-service/rag_app/nutrition_reference.py#L79) | `"duong": "đường", "duong tong": "đường", "protein": "protein", "chat dam": "đạm",…` | ↳ Trường `'duong tong'` nhận `'đường'`. |
| [79](../ai-service/rag_app/nutrition_reference.py#L79) | `"duong": "đường", "duong tong": "đường", "protein": "protein", "chat dam": "đạm",…` | ↳ Trường `'protein'` nhận `'protein'`. |
| [79](../ai-service/rag_app/nutrition_reference.py#L79) | `"duong": "đường", "duong tong": "đường", "protein": "protein", "chat dam": "đạm",…` | ↳ Trường `'chat dam'` nhận `'đạm'`. |
| [79](../ai-service/rag_app/nutrition_reference.py#L79) | `"duong": "đường", "duong tong": "đường", "protein": "protein", "chat dam": "đạm",…` | ↳ Trường `'dam'` nhận `'đạm'`. |
| [80](../ai-service/rag_app/nutrition_reference.py#L80) | `"natri": "natri", "sodium": "natri", "carb": "carb", "carbohydrate": "carb", "chat…` | ↳ Trường `'natri'` nhận `'natri'`. |
| [80](../ai-service/rag_app/nutrition_reference.py#L80) | `"natri": "natri", "sodium": "natri", "carb": "carb", "carbohydrate": "carb", "chat…` | ↳ Trường `'sodium'` nhận `'natri'`. |
| [80](../ai-service/rag_app/nutrition_reference.py#L80) | `"natri": "natri", "sodium": "natri", "carb": "carb", "carbohydrate": "carb", "chat…` | ↳ Trường `'carb'` nhận `'carb'`. |
| [80](../ai-service/rag_app/nutrition_reference.py#L80) | `"natri": "natri", "sodium": "natri", "carb": "carb", "carbohydrate": "carb", "chat…` | ↳ Trường `'carbohydrate'` nhận `'carb'`. |
| [80](../ai-service/rag_app/nutrition_reference.py#L80) | `"natri": "natri", "sodium": "natri", "carb": "carb", "carbohydrate": "carb", "chat…` | ↳ Trường `'chat bot duong'` nhận `'carb'`. |
| [81](../ai-service/rag_app/nutrition_reference.py#L81) | `"chat beo": "chất béo", "lipid": "chất béo", "chat xo": "chất xơ",` | ↳ Trường `'chat beo'` nhận `'chất béo'`. |
| [81](../ai-service/rag_app/nutrition_reference.py#L81) | `"chat beo": "chất béo", "lipid": "chất béo", "chat xo": "chất xơ",` | ↳ Trường `'lipid'` nhận `'chất béo'`. |
| [81](../ai-service/rag_app/nutrition_reference.py#L81) | `"chat beo": "chất béo", "lipid": "chất béo", "chat xo": "chất xơ",` | ↳ Trường `'chat xo'` nhận `'chất xơ'`. |
| [83–91](../ai-service/rag_app/nutrition_reference.py#L83) | `PORTION_FIELDS = { **LABEL_FIELDS,` | Lưu vào `PORTION_FIELDS` từ điển gồm 18 mục. Các mục dài có chú giải ngay dưới. |
| [84](../ai-service/rag_app/nutrition_reference.py#L84) | `**LABEL_FIELDS,` | ↳ Gộp các trường có trong `LABEL_FIELDS` vào đối tượng này. |
| [85](../ai-service/rag_app/nutrition_reference.py#L85) | `"carbs": "carb", "carbohydrates": "carb", "total carbohydrate": "carb",` | ↳ Trường `'carbs'` nhận `'carb'`. |
| [85](../ai-service/rag_app/nutrition_reference.py#L85) | `"carbs": "carb", "carbohydrates": "carb", "total carbohydrate": "carb",` | ↳ Trường `'carbohydrates'` nhận `'carb'`. |
| [85](../ai-service/rag_app/nutrition_reference.py#L85) | `"carbs": "carb", "carbohydrates": "carb", "total carbohydrate": "carb",` | ↳ Trường `'total carbohydrate'` nhận `'carb'`. |
| [86](../ai-service/rag_app/nutrition_reference.py#L86) | `"sugar": "đường", "total sugars": "đường", "sugars": "đường",` | ↳ Trường `'sugar'` nhận `'đường'`. |
| [86](../ai-service/rag_app/nutrition_reference.py#L86) | `"sugar": "đường", "total sugars": "đường", "sugars": "đường",` | ↳ Trường `'total sugars'` nhận `'đường'`. |
| [86](../ai-service/rag_app/nutrition_reference.py#L86) | `"sugar": "đường", "total sugars": "đường", "sugars": "đường",` | ↳ Trường `'sugars'` nhận `'đường'`. |
| [87](../ai-service/rag_app/nutrition_reference.py#L87) | `"fat": "chất béo", "total fat": "chất béo", "fiber": "chất xơ", "fibre": "chất xơ",` | ↳ Trường `'fat'` nhận `'chất béo'`. |
| [87](../ai-service/rag_app/nutrition_reference.py#L87) | `"fat": "chất béo", "total fat": "chất béo", "fiber": "chất xơ", "fibre": "chất xơ",` | ↳ Trường `'total fat'` nhận `'chất béo'`. |
| [87](../ai-service/rag_app/nutrition_reference.py#L87) | `"fat": "chất béo", "total fat": "chất béo", "fiber": "chất xơ", "fibre": "chất xơ",` | ↳ Trường `'fiber'` nhận `'chất xơ'`. |
| [87](../ai-service/rag_app/nutrition_reference.py#L87) | `"fat": "chất béo", "total fat": "chất béo", "fiber": "chất xơ", "fibre": "chất xơ",` | ↳ Trường `'fibre'` nhận `'chất xơ'`. |
| [88](../ai-service/rag_app/nutrition_reference.py#L88) | `"added sugar": "đường thêm", "added sugars": "đường thêm", "duong them": "đường th…` | ↳ Trường `'added sugar'` nhận `'đường thêm'`. |
| [88](../ai-service/rag_app/nutrition_reference.py#L88) | `"added sugar": "đường thêm", "added sugars": "đường thêm", "duong them": "đường th…` | ↳ Trường `'added sugars'` nhận `'đường thêm'`. |
| [88](../ai-service/rag_app/nutrition_reference.py#L88) | `"added sugar": "đường thêm", "added sugars": "đường thêm", "duong them": "đường th…` | ↳ Trường `'duong them'` nhận `'đường thêm'`. |
| [89](../ai-service/rag_app/nutrition_reference.py#L89) | `"duong bo sung": "đường thêm", "nang luong": "năng lượng", "energy": "năng lượng",` | ↳ Trường `'duong bo sung'` nhận `'đường thêm'`. |
| [89](../ai-service/rag_app/nutrition_reference.py#L89) | `"duong bo sung": "đường thêm", "nang luong": "năng lượng", "energy": "năng lượng",` | ↳ Trường `'nang luong'` nhận `'năng lượng'`. |
| [89](../ai-service/rag_app/nutrition_reference.py#L89) | `"duong bo sung": "đường thêm", "nang luong": "năng lượng", "energy": "năng lượng",` | ↳ Trường `'energy'` nhận `'năng lượng'`. |
| [90](../ai-service/rag_app/nutrition_reference.py#L90) | `"calories": "năng lượng",` | ↳ Trường `'calories'` nhận `'năng lượng'`. |
| [92–96](../ai-service/rag_app/nutrition_reference.py#L92) | `ENGLISH_FIELDS = { "carb": "carbohydrate", "đường": "sugar", "đường thêm": "added…` | Lưu vào `ENGLISH_FIELDS` từ điển gồm 8 mục. Các mục dài có chú giải ngay dưới. |
| [93](../ai-service/rag_app/nutrition_reference.py#L93) | `"carb": "carbohydrate", "đường": "sugar", "đường thêm": "added sugar",` | ↳ Trường `'carb'` nhận `'carbohydrate'`. |
| [93](../ai-service/rag_app/nutrition_reference.py#L93) | `"carb": "carbohydrate", "đường": "sugar", "đường thêm": "added sugar",` | ↳ Trường `'đường'` nhận `'sugar'`. |
| [93](../ai-service/rag_app/nutrition_reference.py#L93) | `"carb": "carbohydrate", "đường": "sugar", "đường thêm": "added sugar",` | ↳ Trường `'đường thêm'` nhận `'added sugar'`. |
| [94](../ai-service/rag_app/nutrition_reference.py#L94) | `"protein": "protein", "natri": "sodium", "chất béo": "fat", "chất xơ": "fiber",` | ↳ Trường `'protein'` nhận `'protein'`. |
| [94](../ai-service/rag_app/nutrition_reference.py#L94) | `"protein": "protein", "natri": "sodium", "chất béo": "fat", "chất xơ": "fiber",` | ↳ Trường `'natri'` nhận `'sodium'`. |
| [94](../ai-service/rag_app/nutrition_reference.py#L94) | `"protein": "protein", "natri": "sodium", "chất béo": "fat", "chất xơ": "fiber",` | ↳ Trường `'chất béo'` nhận `'fat'`. |
| [94](../ai-service/rag_app/nutrition_reference.py#L94) | `"protein": "protein", "natri": "sodium", "chất béo": "fat", "chất xơ": "fiber",` | ↳ Trường `'chất xơ'` nhận `'fiber'`. |
| [95](../ai-service/rag_app/nutrition_reference.py#L95) | `"năng lượng": "energy",` | ↳ Trường `'năng lượng'` nhận `'energy'`. |
| [97](../ai-service/rag_app/nutrition_reference.py#L97) | `PORTION_FIELD = "\|".join(sorted(PORTION_FIELDS, key=len, reverse=True))` | Lưu vào `PORTION_FIELD` kết quả nối các chuỗi bằng dấu phân cách đã chọn qua `'\|'.join(sorted(PORTION_FIELDS, key=len, reverse=True))`. |
| [98](../ai-service/rag_app/nutrition_reference.py#L98) | `LABEL_AMOUNT = r"\d+(?:[.,]\d+)?"` | Lưu vào `LABEL_AMOUNT` `'\\d+(?:[.,]\\d+)?'`. |
| [99](../ai-service/rag_app/nutrition_reference.py#L99) | `PORTION_UNIT = r"ml\|millilit(?:er\|re)s?\|g\|gam\|grams?"` | Lưu vào `PORTION_UNIT` `'ml\|millilit(?:er\|re)s?\|g\|gam\|grams?'`. |
| [100](../ai-service/rag_app/nutrition_reference.py#L100) | `NUTRIENT_UNIT = r"mg\|milligrams?\|g\|gam\|grams?\|kcal\|calories?"` | Lưu vào `NUTRIENT_UNIT` `'mg\|milligrams?\|g\|gam\|grams?\|kcal\|calories?'`. |
| [101–105](../ai-service/rag_app/nutrition_reference.py#L101) | `PORTION_RATE = re.compile( rf"\b(?P<rate>{LABEL_AMOUNT})\s*(?P<measure>{NUTRIENT_U…` | Lưu vào `PORTION_RATE` mẫu nhận dạng được chuẩn bị để dùng lại qua `re.compile(f'\\b(?P<rate>{LABEL_AMOUNT})\\s*(?P<measure>{NUTRIENT_UNIT})(?:\\s+(?:of\\s+)?(?P<field…`. |
| [106–108](../ai-service/rag_app/nutrition_reference.py#L106) | `EXPLICIT_LABEL = re.compile(r"\b(?:label\s+(?:says?\|lists?\|shows?\|reads?\|states?\|g…` | Lưu vào `EXPLICIT_LABEL` mẫu nhận dạng được chuẩn bị để dùng lại qua `re.compile('\\b(?:label\\s+(?:says?\|lists?\|shows?\|reads?\|states?\|gives?\|has)\|(?:nhan\|bao bi)(?:\\s+…`. |

<a id="nutrition_reference-l111"></a>

### `stated_label_portion` ở dòng 111

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [111](../ai-service/rag_app/nutrition_reference.py#L111) | `def stated_label_portion(message, language):` | Dùng biểu thức để lấy tỷ lệ, đơn vị và lượng người dùng nói sẽ dùng. Ví dụ số ghi theo 100 ml cần lượng sử dụng ở đơn vị tương thích để quy đổi. Khai báo hàm `stated_label_portion()`. Đầu vào gồm `message`, `language`. |
| [112](../ai-service/rag_app/nutrition_reference.py#L112) | `"""Scale a stated label value by the requested mass or volume."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [113](../ai-service/rag_app/nutrition_reference.py#L113) | `text = fold(message)` | Lưu vào `text` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(message)`. |
| [114](../ai-service/rag_app/nutrition_reference.py#L114) | `label = EXPLICIT_LABEL.search(text)` | Lưu vào `label` kết quả của lời gọi `EXPLICIT_LABEL.search(text)`. |
| [115](../ai-service/rag_app/nutrition_reference.py#L115) | `if not label:` | Chạy nhánh thụt vào bên dưới khi `label` rỗng hoặc sai theo cách Python đánh giá. |
| [116](../ai-service/rag_app/nutrition_reference.py#L116) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [117](../ai-service/rag_app/nutrition_reference.py#L117) | `question = re.search(r"\b(?:how (?:much\|many)\|what (?:is\|are)\|bao nhieu\|may gam)\b…` | Lưu vào `question` kết quả tìm mẫu `'\\b(?:how (?:much\|many)\|what (?:is\|are)\|bao nhieu\|may gam)\\b'` ở bất kỳ vị trí nào trong `text[label.end():]`. |
| [118](../ai-service/rag_app/nutrition_reference.py#L118) | `if not question:` | Chạy nhánh thụt vào bên dưới khi `question` rỗng hoặc sai theo cách Python đánh giá. |
| [119](../ai-service/rag_app/nutrition_reference.py#L119) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [120](../ai-service/rag_app/nutrition_reference.py#L120) | `start = label.end() + question.start()` | Lưu vào `start` `label.end()` cộng hoặc nối với `question.start()`. |
| [121](../ai-service/rag_app/nutrition_reference.py#L121) | `ask = text[start:]` | Lưu vào `ask` phần cắt `start:` của `text`. |
| [122](../ai-service/rag_app/nutrition_reference.py#L122) | `rates = list(PORTION_RATE.finditer(text, label.end(), start))` | Lưu vào `rates` kết quả của lời gọi `list(PORTION_RATE.finditer(text, label.end(), start))`. |
| [123](../ai-service/rag_app/nutrition_reference.py#L123) | `if not rates:` | Chạy nhánh thụt vào bên dưới khi `rates` rỗng hoặc sai theo cách Python đánh giá. |
| [124](../ai-service/rag_app/nutrition_reference.py#L124) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [125](../ai-service/rag_app/nutrition_reference.py#L125) | `portion_text = text[rates[-1].end():]` | Lưu vào `portion_text` phần cắt `rates[-1].end():` của `text`. |
| [126](../ai-service/rag_app/nutrition_reference.py#L126) | `quantities = list(re.finditer(rf"\b({LABEL_AMOUNT})\s*-?\s*({PORTION_UNIT})\b", po…` | Lưu vào `quantities` kết quả của lời gọi `list(re.finditer(f'\\b({LABEL_AMOUNT})\\s*-?\\s*({PORTION_UNIT})\\b', portion_text))`. |
| [127](../ai-service/rag_app/nutrition_reference.py#L127) | `targets = {PORTION_FIELDS[m] for m in re.findall(rf"\b({PORTION_FIELD})\b", ask)}` | Lưu vào `targets` tập hợp tạo từ giá trị `PORTION_FIELDS[m]` khi duyệt `m` trong `re.findall(f'\\b({PORTION_FIELD})\\b', ask)`. |
| [128](../ai-service/rag_app/nutrition_reference.py#L128) | `if len(quantities) != 1 or len(targets) > 1:` | Chạy nhánh thụt vào bên dưới khi `len(quantities)` khác `1` hoặc `len(targets)` lớn hơn `1`. |
| [129](../ai-service/rag_app/nutrition_reference.py#L129) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [130](../ai-service/rag_app/nutrition_reference.py#L130) | `row_data = []` | Lưu vào `row_data` danh sách rỗng. |
| [131](../ai-service/rag_app/nutrition_reference.py#L131) | `for row in rates:` | Lần lượt lấy `row` từ `rates` và chạy cùng khối lệnh cho mỗi lượt. |
| [132](../ai-service/rag_app/nutrition_reference.py#L132) | `energy = row["measure"].startswith(("kcal", "calorie"))` | Lưu vào `energy` kết quả kiểm chuỗi có bắt đầu bằng tiền tố qua `row['measure'].startswith(('kcal', 'calorie'))`. |
| [133](../ai-service/rag_app/nutrition_reference.py#L133) | `field = PORTION_FIELDS[row["field"]] if row["field"] else "năng lượng" if energy e…` | Lưu vào `field` `PORTION_FIELDS[row['field']]` khi `row['field']` có giá trị được Python coi là đúng, ngược lại lấy `'năng lượng' if energy else None`. |
| [134](../ai-service/rag_app/nutrition_reference.py#L134) | `if field and energy == (field == "năng lượng") and (not targets or field in target…` | Chạy nhánh thụt vào bên dưới khi `field` có giá trị được Python coi là đúng và `energy` bằng `field == 'năng lượng'` và (`targets` rỗng hoặc sai theo cách Python đánh giá hoặc `field` nằm trong `targets`). |
| [135](../ai-service/rag_app/nutrition_reference.py#L135) | `row_data.append((row, field, energy))` | Thêm một phần tử vào cuối danh sách bằng `row_data.append((row, field, energy))`. |
| [136](../ai-service/rag_app/nutrition_reference.py#L136) | `if len(row_data) != 1:` | Chạy nhánh thụt vào bên dưới khi `len(row_data)` khác `1`. |
| [137](../ai-service/rag_app/nutrition_reference.py#L137) | `if targets:` | Chạy nhánh thụt vào bên dưới khi `targets` có giá trị được Python coi là đúng. |
| [138–144](../ai-service/rag_app/nutrition_reference.py#L138) | `return ( ("I need the label value for the nutrient you asked about.",` | Kết thúc hàm và trả `('I need the label value for the nutrient you asked about.', 'What am…` khi `language` bằng `'en'`, ngược lại lấy `('Mình cần đúng chỉ số ghi trên nhãn để tính.', 'Nhãn ghi bao nhiêu c…`. |
| [145](../ai-service/rag_app/nutrition_reference.py#L145) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [146](../ai-service/rag_app/nutrition_reference.py#L146) | `row, field, energy = row_data[0]` | Lưu vào `(row, field, energy)` phần tử có khóa hoặc chỉ số `0` trong `row_data`. |
| [147](../ai-service/rag_app/nutrition_reference.py#L147) | `quantity, requested_unit = quantities[0].groups()` | Lưu vào `(quantity, requested_unit)` kết quả của lời gọi `quantities[0].groups()`. |
| [148](../ai-service/rag_app/nutrition_reference.py#L148) | `volume = row["unit"].startswith(("ml", "millilit"))` | Lưu vào `volume` kết quả kiểm chuỗi có bắt đầu bằng tiền tố qua `row['unit'].startswith(('ml', 'millilit'))`. |
| [149](../ai-service/rag_app/nutrition_reference.py#L149) | `basis = Decimal(row["basis"].replace(",", "."))` | Lưu vào `basis` đối tượng `Decimal(row['basis'].replace(',', '.'))`. |
| [150](../ai-service/rag_app/nutrition_reference.py#L150) | `if (volume != requested_unit.startswith(("ml", "millilit"))) or basis <= 0:` | So loại đơn vị của nhãn và lượng dùng. Không lấy một số theo ml để tính trực tiếp cho khối lượng g nếu thiếu dữ kiện đổi cơ sở. |
| [151–157](../ai-service/rag_app/nutrition_reference.py#L151) | `return ( ("The label and serving need a matching mass or volume basis.",` | Kết thúc hàm và trả `('The label and serving need a matching mass or volume basis.', 'What…` khi `language` bằng `'en'`, ngược lại lấy `('Khẩu phần cần cùng đơn vị khối lượng hoặc thể tích với nhãn.', 'Khẩ…`. |
| [158](../ai-service/rag_app/nutrition_reference.py#L158) | `size = Decimal(quantity.replace(",", "."))` | Lưu vào `size` đối tượng `Decimal(quantity.replace(',', '.'))`. |
| [159](../ai-service/rag_app/nutrition_reference.py#L159) | `rate = Decimal(row["rate"].replace(",", "."))` | Lưu vào `rate` đối tượng `Decimal(row['rate'].replace(',', '.'))`. |
| [160](../ai-service/rag_app/nutrition_reference.py#L160) | `result = size * rate / basis` | Phép tính dùng lượng ăn `size` nhân con số trên nhãn `rate`, chia cho cơ sở nhãn `basis`. Ví dụ 150 ml với số 4 g trên 100 ml cho 6 g. |
| [161](../ai-service/rag_app/nutrition_reference.py#L161) | `unit = "ml" if volume else "g"` | Lưu vào `unit` `'ml'` khi `volume` có giá trị được Python coi là đúng, ngược lại lấy `'g'`. |
| [162](../ai-service/rag_app/nutrition_reference.py#L162) | `measure = "kcal" if energy else "mg" if row["measure"].startswith(("mg", "milligra…` | Lưu vào `measure` `'kcal'` khi `energy` có giá trị được Python coi là đúng, ngược lại lấy `'mg' if row['measure'].startswith(('mg', 'milligram')) else 'g'`. |
| [163](../ai-service/rag_app/nutrition_reference.py#L163) | `value = f"{result:.8f}".rstrip("0").rstrip(".")` | Lưu vào `value` kết quả của lời gọi `f'{result:.8f}'.rstrip('0').rstrip('.')`. |
| [164](../ai-service/rag_app/nutrition_reference.py#L164) | `if language == "en":` | Chạy nhánh thụt vào bên dưới khi `language` bằng `'en'`. |
| [165](../ai-service/rag_app/nutrition_reference.py#L165) | `nutrient = "" if energy else " of " + ENGLISH_FIELDS[field]` | Lưu vào `nutrient` `''` khi `energy` có giá trị được Python coi là đúng, ngược lại lấy `' of ' + ENGLISH_FIELDS[field]`. |
| [166–167](../ai-service/rag_app/nutrition_reference.py#L166) | `return (f"Based on the label, a {size:f} {unit} serving contains {value} {measure}…` | Kết thúc hàm và trả bộ giá trị `(f'Based on the label, a {size:f} {unit} serving contains {value} {measure}{nutrient}. Calculation: {rat…`. |
| [168](../ai-service/rag_app/nutrition_reference.py#L168) | `nutrient = "" if energy else " " + field` | Lưu vào `nutrient` `''` khi `energy` có giá trị được Python coi là đúng, ngược lại lấy `' ' + field`. |
| [169](../ai-service/rag_app/nutrition_reference.py#L169) | `return f"Theo số trên nhãn, phần {size:f} {unit} có {value.replace('.', ',')} {mea…` | Kết thúc hàm và trả bộ giá trị `(f"Theo số trên nhãn, phần {size:f} {unit} có {value.replace('.', ',')} {measure}{nutrient}.", None)`. |
| [170](../ai-service/rag_app/nutrition_reference.py#L170) | `LABEL_FIELD_PATTERN = "\|".join(sorted(LABEL_FIELDS, key=len, reverse=True))` | Lưu vào `LABEL_FIELD_PATTERN` kết quả nối các chuỗi bằng dấu phân cách đã chọn qua `'\|'.join(sorted(LABEL_FIELDS, key=len, reverse=True))`. |
| [171–176](../ai-service/rag_app/nutrition_reference.py#L171) | `LABEL_ROW = re.compile( r"\b(?P<package>hop\|hu\|goi\|chai) (?P<name>[a-z]) (?:nang \|…` | Lưu vào `LABEL_ROW` mẫu nhận dạng được chuẩn bị để dùng lại qua `re.compile(f'\\b(?P<package>hop\|hu\|goi\|chai) (?P<name>[a-z]) (?:nang \|co dung tich )?(?P<size>\\d+(…`. |

<a id="nutrition_reference-l179"></a>

### `label_calculation` ở dòng 179

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [179](../ai-service/rag_app/nutrition_reference.py#L179) | `def label_calculation(message, history, *, previous_turn=None, language="vi"):` | Thực hiện phép quy đổi hoặc so sánh từ nhãn người dùng mô tả. Có thể lấy dữ kiện phù hợp từ lượt trước hoặc yêu cầu bổ sung trường còn thiếu. Khai báo hàm `label_calculation()`. Đầu vào gồm `message`, `history` là các lượt chat trước, `previous_turn`, `language`. |
| [180](../ai-service/rag_app/nutrition_reference.py#L180) | `"""Calculate only the requested label field on an explicitly matching basis."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [181](../ai-service/rag_app/nutrition_reference.py#L181) | `if portion := stated_label_portion(message, language):` | Chạy nhánh thụt vào bên dưới khi gán `portion` bằng `stated_label_portion(message, language)` ngay trong điều kiện rồi kiểm giá trị đó. |
| [182](../ai-service/rag_app/nutrition_reference.py#L182) | `return portion` | Kết thúc hàm và trả `portion`. |
| [183](../ai-service/rag_app/nutrition_reference.py#L183) | `text = fold(message)` | Lưu vào `text` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(message)`. |
| [184](../ai-service/rag_app/nutrition_reference.py#L184) | `if previous_turn and previous_turn.get('response', {}).get('clarification_question…` | Chạy nhánh thụt vào bên dưới khi `previous_turn` có giá trị được Python coi là đúng và `previous_turn.get('response', {}).get('clarification_question')` cho kết quả đúng hoặc tìm được dữ liệu. |
| [185](../ai-service/rag_app/nutrition_reference.py#L185) | `previous = fold(previous_turn['question'])` | Lưu vào `previous` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(previous_turn['question'])`. |
| [186](../ai-service/rag_app/nutrition_reference.py#L186) | `rows = list(LABEL_ROW.finditer(previous))` | Lưu vào `rows` kết quả của lời gọi `list(LABEL_ROW.finditer(previous))`. |
| [187–188](../ai-service/rag_app/nutrition_reference.py#L187) | `rate = re.fullmatch(r"(?:(?:tren )?nhan (?:ghi\|co) )?(\d+(?:[.,]\d+)?)\s*(mg\|g\|gam…` | Lưu vào `rate` kết quả tìm mẫu `f'(?:(?:tren )?nhan (?:ghi\|co) )?(\\d+(?:[.,]\\d+)?)\\s*(mg\|g\|gam\|gram) ({LABEL_FIELD_PATTERN}…` trên toàn bộ `text.strip(' .!?')`. |
| [189](../ai-service/rag_app/nutrition_reference.py#L189) | `if rate and len(rows) == 1 and (rate[4] == 'ml') == (rows[0]['unit'] == 'ml'):` | Chạy nhánh thụt vào bên dưới khi `rate` có giá trị được Python coi là đúng và `len(rows)` bằng `1` và `rate[4] == 'ml'` bằng `rows[0]['unit'] == 'ml'`. |
| [190](../ai-service/rag_app/nutrition_reference.py#L190) | `row = rows[0]` | Lưu vào `row` phần tử có khóa hoặc chỉ số `0` trong `rows`. |
| [191–192](../ai-service/rag_app/nutrition_reference.py#L191) | `# Reuse the explicitly named package and size, then check the` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [193–194](../ai-service/rag_app/nutrition_reference.py#L193) | `text = (f"{row['package']} {row['name']} {row['size']} {row['unit']} co "` | Lưu vào `text` `f"{row['package']} {row['name']} {row['size']} {row['unit']} co {rate…` cộng hoặc nối với `LABEL_ROW.sub(' ', previous)`. |
| [195](../ai-service/rag_app/nutrition_reference.py#L195) | `if not re.search(r"\b(?:an het\|uong het\|nua\|nguyen\|ca) (?:hop\|hu\|goi\|chai)\b", tex…` | Chạy nhánh thụt vào bên dưới khi `re.search('\\b(?:an het\|uong het\|nua\|nguyen\|ca) (?:hop\|hu\|goi\|chai)\\…` rỗng hoặc sai theo cách Python đánh giá. |
| [196](../ai-service/rag_app/nutrition_reference.py#L196) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [197](../ai-service/rag_app/nutrition_reference.py#L197) | `if re.search(r"\b(?:di ung\|tieu duong\|dai thao duong\|duong huyet\|moi ngay\|phu hop\|…` | Chạy nhánh thụt vào bên dưới khi `text` có đoạn khớp mẫu `'\\b(?:di ung\|tieu duong\|dai thao duong\|duong huyet\|moi ngay\|phu hop\|an toan)\\b'`. |
| [198](../ai-service/rag_app/nutrition_reference.py#L198) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [199](../ai-service/rag_app/nutrition_reference.py#L199) | `data = {}` | Lưu vào `data` từ điển rỗng `{}`. |
| [200](../ai-service/rag_app/nutrition_reference.py#L200) | `for question in [*(turn['question'] for turn in history), text]:` | Lần lượt lấy `question` từ `[*(turn['question'] for turn in history), text]` và chạy cùng khối lệnh cho mỗi lượt. |
| [201](../ai-service/rag_app/nutrition_reference.py#L201) | `for row in LABEL_ROW.finditer(fold(question)):` | Lần lượt lấy `row` từ `LABEL_ROW.finditer(fold(question))` và chạy cùng khối lệnh cho mỗi lượt. |
| [202](../ai-service/rag_app/nutrition_reference.py#L202) | `size = Decimal(row['size'].replace(',', '.'))` | Lưu vào `size` đối tượng `Decimal(row['size'].replace(',', '.'))`. |
| [203](../ai-service/rag_app/nutrition_reference.py#L203) | `if (row['unit'] == 'ml') != (row['basis'] == 'ml') or size <= 0:` | Chạy nhánh thụt vào bên dưới khi `row['unit'] == 'ml'` khác `row['basis'] == 'ml'` hoặc `size` nhỏ hơn hoặc bằng `0`. |
| [204](../ai-service/rag_app/nutrition_reference.py#L204) | `continue` | Bỏ phần còn lại của lượt lặp hiện tại và sang phần tử tiếp theo. |
| [205](../ai-service/rag_app/nutrition_reference.py#L205) | `field = LABEL_FIELDS[row['field']]` | Lưu vào `field` phần tử có khóa hoặc chỉ số `row['field']` trong `LABEL_FIELDS`. |
| [206](../ai-service/rag_app/nutrition_reference.py#L206) | `if field == 'đạm':` | Chạy nhánh thụt vào bên dưới khi `field` bằng `'đạm'`. |
| [207](../ai-service/rag_app/nutrition_reference.py#L207) | `field = 'protein'` | Lưu vào `field` `'protein'`. |
| [208](../ai-service/rag_app/nutrition_reference.py#L208) | `unit = 'mg' if row['measure'] == 'mg' else 'g'` | Lưu vào `unit` `'mg'` khi `row['measure']` bằng `'mg'`, ngược lại lấy `'g'`. |
| [209](../ai-service/rag_app/nutrition_reference.py#L209) | `rate = Decimal(row['rate'].replace(',', '.'))` | Lưu vào `rate` đối tượng `Decimal(row['rate'].replace(',', '.'))`. |
| [210](../ai-service/rag_app/nutrition_reference.py#L210) | `data.setdefault(row['name'], {})[field] = (row['package'], unit, size * rate / 100)` | Lưu vào `data.setdefault(row['name'], {})[field]` bộ giá trị `(row['package'], unit, size * rate / 100)`. |
| [211](../ai-service/rag_app/nutrition_reference.py#L211) | `if not 1 <= len(data) <= 2:` | Chạy nhánh thụt vào bên dưới khi điều kiện `1 <= len(data) <= 2` sai. |
| [212](../ai-service/rag_app/nutrition_reference.py#L212) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [213–214](../ai-service/rag_app/nutrition_reference.py#L213) | `requested = {name: portion == 'nua' for portion, name in re.findall(` | Lưu vào `requested` từ điển tạo từ khóa `name` và giá trị `portion == 'nua'` khi duyệt `(portion, name)` trong `re.findall('\\b(nua\|nguyen\|ca\|het) (?:hop\|hu\|goi\|chai) ([a-z])\\b', t…`. |
| [215](../ai-service/rag_app/nutrition_reference.py#L215) | `if requested.keys() - data.keys() or 'nua ' in text and not requested:` | Chạy nhánh thụt vào bên dưới khi `requested.keys() - data.keys()` có giá trị được Python coi là đúng hoặc (`'nua '` nằm trong `text` và `requested` rỗng hoặc sai theo cách Python đánh giá). |
| [216](../ai-service/rag_app/nutrition_reference.py#L216) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [217](../ai-service/rag_app/nutrition_reference.py#L217) | `requested = requested or dict.fromkeys(data, False)` | Lưu vào `requested` giá trị đầu dùng được khi xét lần lượt `requested`, `dict.fromkeys(data, False)`, giữ giá trị cuối nếu các vế trước đều rỗng hoặc sai. |
| [218](../ai-service/rag_app/nutrition_reference.py#L218) | `# Strip the label declaration before interpreting the actual question.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [219](../ai-service/rag_app/nutrition_reference.py#L219) | `ask = LABEL_ROW.sub(" ", text)` | Lưu vào `ask` kết quả của lời gọi `LABEL_ROW.sub(' ', text)`. |
| [220](../ai-service/rag_app/nutrition_reference.py#L220) | `targets = {LABEL_FIELDS[key] for key in re.findall(rf"\b({LABEL_FIELD_PATTERN})\b"…` | Lưu vào `targets` tập hợp tạo từ giá trị `LABEL_FIELDS[key]` khi duyệt `key` trong `re.findall(f'\\b({LABEL_FIELD_PATTERN})\\b', ask)`. |
| [221](../ai-service/rag_app/nutrition_reference.py#L221) | `if len(targets) > 1 or re.search(r"\b(?:vitamin\|calo\|kcal\|canxi\|kali\|duong them\|du…` | Chạy nhánh thụt vào bên dưới khi `len(targets)` lớn hơn `1` hoặc `ask` có đoạn khớp mẫu `'\\b(?:vitamin\|calo\|kcal\|canxi\|kali\|duong them\|duong bo sung)\\b'`. |
| [222](../ai-service/rag_app/nutrition_reference.py#L222) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [223–224](../ai-service/rag_app/nutrition_reference.py#L223) | `if not targets:` | Chạy nhánh thụt vào bên dưới khi `targets` rỗng hoặc sai theo cách Python đánh giá. |
| [225](../ai-service/rag_app/nutrition_reference.py#L225) | `neutral = re.sub(r"\b(?:hop\|hu\|goi\|chai) [a-z]\b", "hop", ask)` | Lưu vào `neutral` văn bản sau khi tìm và thay theo mẫu qua `re.sub('\\b(?:hop\|hu\|goi\|chai) [a-z]\\b', 'hop', ask)`. |
| [226](../ai-service/rag_app/nutrition_reference.py#L226) | `allowed = set("neu an uong het ca nua nguyen mot hop hu goi chai thi sao con so vo…` | Lưu vào `allowed` kết quả bật tín hiệu hoặc đặt giá trị tùy đối tượng nhận qua `set('neu an uong het ca nua nguyen mot hop hu goi chai thi sao con so voi the nao vay minh toi'.spl…`. |
| [227](../ai-service/rag_app/nutrition_reference.py#L227) | `if set(re.findall(r"[a-z0-9]+", neutral)) - allowed:` | Chạy nhánh thụt vào bên dưới khi `set(re.findall('[a-z0-9]+', neutral)) - allowed` có giá trị được Python coi là đúng. |
| [228](../ai-service/rag_app/nutrition_reference.py#L228) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [229](../ai-service/rag_app/nutrition_reference.py#L229) | `available = set.intersection(*(set(data[name]) for name in requested))` | Lưu vào `available` kết quả của lời gọi `set.intersection(*(set(data[name]) for name in requested))`. |
| [230](../ai-service/rag_app/nutrition_reference.py#L230) | `if len(available) != 1 or not re.search(r"\b(?:thi sao\|so voi\|the nao\|nhieu hon\|ba…` | Chạy nhánh thụt vào bên dưới khi `len(available)` khác `1` hoặc `re.search('\\b(?:thi sao\|so voi\|the nao\|nhieu hon\|bao nhieu)\\b', ask)` rỗng hoặc sai theo cách Python đánh giá. |
| [231](../ai-service/rag_app/nutrition_reference.py#L231) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [232](../ai-service/rag_app/nutrition_reference.py#L232) | `targets = available` | Gán `targets` bằng `available`. |
| [233](../ai-service/rag_app/nutrition_reference.py#L233) | `target = next(iter(targets))` | Lưu vào `target` kết quả của lời gọi `next(iter(targets))`. |
| [234](../ai-service/rag_app/nutrition_reference.py#L234) | `field = "protein" if target == "đạm" else target` | Lưu vào `field` `'protein'` khi `target` bằng `'đạm'`, ngược lại lấy `target`. |
| [235](../ai-service/rag_app/nutrition_reference.py#L235) | `package_names = {"hop": "hộp", "hu": "hũ", "goi": "gói", "chai": "chai"}` | Lưu vào `package_names` từ điển có `'hop'` lấy từ `'hộp'`, `'hu'` lấy từ `'hũ'`, `'goi'` lấy từ `'gói'`, `'chai'` lấy từ `'chai'`. |
| [236](../ai-service/rag_app/nutrition_reference.py#L236) | `portions = []` | Lưu vào `portions` danh sách rỗng. |
| [237](../ai-service/rag_app/nutrition_reference.py#L237) | `for name, half in requested.items():` | Lần lượt lấy `(name, half)` từ `requested.items()` và chạy cùng khối lệnh cho mỗi lượt. |
| [238](../ai-service/rag_app/nutrition_reference.py#L238) | `if field not in data[name]:` | Chạy nhánh thụt vào bên dưới khi `field` không nằm trong `data[name]`. |
| [239](../ai-service/rag_app/nutrition_reference.py#L239) | `clarification = f"Bạn cho mình số {target} trên 100 g hoặc 100 ml ghi trên nhãn {n…` | Lưu vào `clarification` chuỗi định dạng `f'Bạn cho mình số {target} trên 100 g hoặc 100 ml ghi trên nhãn {name.upper()} nhé?'` có chèn `target`, `name.upper()`. |
| [240](../ai-service/rag_app/nutrition_reference.py#L240) | `return f"Để tính {target} cho phần này, mình cần đúng dòng {target} trên nhãn.", c…` | Kết thúc hàm và trả bộ giá trị `(f'Để tính {target} cho phần này, mình cần đúng dòng {target} trên nhãn.', clarification)`. |
| [241](../ai-service/rag_app/nutrition_reference.py#L241) | `package, unit, value = data[name][field]` | Lưu vào `(package, unit, value)` phần tử có khóa hoặc chỉ số `field` trong `data[name]`. |
| [242](../ai-service/rag_app/nutrition_reference.py#L242) | `description = f"{'nửa' if half else 'cả'} {package_names[package]} {name.upper()}"` | Lưu vào `description` chuỗi định dạng `f"{('nửa' if half else 'cả')} {package_names[package]} {name.upper()}"` có chèn `'nửa' if half else 'cả'`, `package_names[package]`, `name.upper()`. |
| [243](../ai-service/rag_app/nutrition_reference.py#L243) | `portions.append((description, value / 2 if half else value, unit))` | Thêm một phần tử vào cuối danh sách bằng `portions.append((description, value / 2 if half else value, unit))`. |
| [244](../ai-service/rag_app/nutrition_reference.py#L244) | `# Compare on the same unit even if one label reports milligrams.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [245](../ai-service/rag_app/nutrition_reference.py#L245) | `if len({unit for _, _, unit in portions}) > 1:` | Chạy nhánh thụt vào bên dưới khi `len({unit for _, _, unit in portions})` lớn hơn `1`. |
| [246](../ai-service/rag_app/nutrition_reference.py#L246) | `portions = [(name, value * (1000 if unit == 'g' else 1), 'mg') for name, value, un…` | Lưu vào `portions` danh sách tạo từ giá trị `(name, value * (1000 if unit == 'g' else 1), 'mg')` khi duyệt `(name, value, unit)` trong `portions`. |
| [247](../ai-service/rag_app/nutrition_reference.py#L247) | `portions.sort(key=lambda portion: portion[1], reverse=True)` | Gọi `portions.sort(key=lambda portion: portion[1], reverse=True)`. Đoạn này không gán lại giá trị trả về của lời gọi. |
| [248](../ai-service/rag_app/nutrition_reference.py#L248) | `first, a, unit = portions[0]` | Lưu vào `(first, a, unit)` phần tử có khóa hoặc chỉ số `0` trong `portions`. |
| [249](../ai-service/rag_app/nutrition_reference.py#L249) | `a_text = f"{a.normalize():f}".replace(".", ",")` | Lưu vào `a_text` kết quả tạo bản thay giá trị hoặc thành phần chỉ định, giữ bản gốc qua `f'{a.normalize():f}'.replace('.', ',')`. |
| [250](../ai-service/rag_app/nutrition_reference.py#L250) | `if len(portions) == 1:` | Chạy nhánh thụt vào bên dưới khi `len(portions)` bằng `1`. |
| [251](../ai-service/rag_app/nutrition_reference.py#L251) | `return f"Theo số bạn ghi, {first} có {a_text} {unit} {target}.", None` | Kết thúc hàm và trả bộ giá trị `(f'Theo số bạn ghi, {first} có {a_text} {unit} {target}.', None)`. |
| [252](../ai-service/rag_app/nutrition_reference.py#L252) | `second, b, _ = portions[1]` | Lưu vào `(second, b, _)` phần tử có khóa hoặc chỉ số `1` trong `portions`. |
| [253](../ai-service/rag_app/nutrition_reference.py#L253) | `b_text = f"{b.normalize():f}".replace(".", ",")` | Lưu vào `b_text` kết quả tạo bản thay giá trị hoặc thành phần chỉ định, giữ bản gốc qua `f'{b.normalize():f}'.replace('.', ',')`. |
| [254](../ai-service/rag_app/nutrition_reference.py#L254) | `if a == b:` | Chạy nhánh thụt vào bên dưới khi `a` bằng `b`. |
| [255](../ai-service/rag_app/nutrition_reference.py#L255) | `return f"Theo số bạn ghi, {first} và {second} có cùng lượng {target}, mỗi phần {a_…` | Kết thúc hàm và trả bộ giá trị `(f'Theo số bạn ghi, {first} và {second} có cùng lượng {target}, mỗi phần {a_text} {unit}.', None)`. |
| [256–257](../ai-service/rag_app/nutrition_reference.py#L256) | `return (f"Theo số bạn ghi, {first} có nhiều {target} hơn {second}. "` | Kết thúc hàm và trả bộ giá trị `(f'Theo số bạn ghi, {first} có nhiều {target} hơn {second}. {first[0].upper() + first[1:]} có {a_text} {…`. |

<a id="nutrition_reference-l260"></a>

### `nutrition_reference_topic` ở dòng 260

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [260](../ai-service/rag_app/nutrition_reference.py#L260) | `def nutrition_reference_topic(message):` | Nhận loại câu có thể trả bằng nhóm nguồn đã chuẩn bị, thí dụ cách đọc nhãn hoặc nhóm thực phẩm. Khai báo hàm `nutrition_reference_topic()`. Đầu vào gồm `message`. |
| [261](../ai-service/rag_app/nutrition_reference.py#L261) | `text = re.sub(r"[^\w]+", " ", fold(message)).strip()` | Lưu vào `text` kết quả bỏ khoảng trắng hai đầu theo mặc định qua `re.sub('[^\\w]+', ' ', fold(message)).strip()`. |
| [262–272](../ai-service/rag_app/nutrition_reference.py#L262) | `if (re.search(r"\b(?:whole fruits?\|(?:trai cay\|hoa qua) nguyen qua)\b", text)` | Chạy nhánh thụt vào bên dưới khi `text` có đoạn khớp mẫu `'\\b(?:whole fruits?\|(?:trai cay\|hoa qua) nguyen qua)\\b'` và `text` có đoạn khớp mẫu `'\\b(?:type 2 diabet(?:es\|ics?)\|t2d\|(?:tieu duong\|dai thao duong) (?:type\|tip\|tuyp) 2)\\b'` và `text` có đoạn khớp mẫu `'\\b(?:can\|may\|should)\\b.{0,50}\\b(?:eat\|have\|include)\\b\|\\bis (?:eating )?whole fruits?\\b.…` và `re.search('\\b(?:how much\|how many\|bao nhieu\|daily\|moi ngay\|per day\|a…` rỗng hoặc sai theo cách Python đánh giá. |
| [273](../ai-service/rag_app/nutrition_reference.py#L273) | `return "whole_fruit"` | Kết thúc hàm và trả `'whole_fruit'`. |
| [274–277](../ai-service/rag_app/nutrition_reference.py#L274) | `if (re.search(r"\b(?:kho\|rim\|ham)\b", text) and re.search(r"\b(?:nem\|uop)\b", text)` | Chạy nhánh thụt vào bên dưới khi `text` có đoạn khớp mẫu `'\\b(?:kho\|rim\|ham)\\b'` và `text` có đoạn khớp mẫu `'\\b(?:nem\|uop)\\b'` và `text` có đoạn khớp mẫu `'\\b(?:bot man\|it man\|giam do man)\\b'` và `re.search('\\b(?:lo tay\|qua man\|bi man\|da man\|cach cuu\|di ung\|theo)\\…` rỗng hoặc sai theo cách Python đánh giá. |
| [278](../ai-service/rag_app/nutrition_reference.py#L278) | `return "less_salty_stew"` | Kết thúc hàm và trả `'less_salty_stew'`. |
| [279–281](../ai-service/rag_app/nutrition_reference.py#L279) | `if (label_reading_request(message) and not re.search(r'\b(?:theo (?:quy dinh\|luat\|…` | Chạy nhánh thụt vào bên dưới khi `label_reading_request(message)` cho kết quả đúng hoặc tìm được dữ liệu và `re.search('\\b(?:theo (?:quy dinh\|luat\|tieu chuan\|bo y te\|fda)\|\\d+\\…` rỗng hoặc sai theo cách Python đánh giá. |
| [282](../ai-service/rag_app/nutrition_reference.py#L282) | `if "khong duong" in text and "it duong" in text and "phan biet" in text:` | Chạy nhánh thụt vào bên dưới khi `'khong duong'` nằm trong `text` và `'it duong'` nằm trong `text` và `'phan biet'` nằm trong `text`. |
| [283](../ai-service/rag_app/nutrition_reference.py#L283) | `return "sugar_label_claims"` | Kết thúc hàm và trả `'sugar_label_claims'`. |
| [284](../ai-service/rag_app/nutrition_reference.py#L284) | `if re.search(r"\b(?:loai nao nhieu duong hon\|so sanh luong duong\|hop nao nhieu duo…` | Chạy nhánh thụt vào bên dưới khi `text` có đoạn khớp mẫu `'\\b(?:loai nao nhieu duong hon\|so sanh luong duong\|hop nao nhieu duong hon)\\b'`. |
| [285](../ai-service/rag_app/nutrition_reference.py#L285) | `return "sugar_label_comparison"` | Kết thúc hàm và trả `'sugar_label_comparison'`. |
| [286–293](../ai-service/rag_app/nutrition_reference.py#L286) | `portion = re.fullmatch( r"(?:(?:cho minh biet\|cho hoi\|tinh giup minh) )?(?:mot \|1…` | Lưu vào `portion` kết quả tìm mẫu `'(?:(?:cho minh biet\|cho hoi\|tinh giup minh) )?(?:mot \|1 )?(?P<food>(?:(?:qua\|trai) )?chuoi(?:…` trên toàn bộ `text`. |
| [294](../ai-service/rag_app/nutrition_reference.py#L294) | `if portion:` | Chạy nhánh thụt vào bên dưới khi `portion` có giá trị được Python coi là đúng. |
| [295](../ai-service/rag_app/nutrition_reference.py#L295) | `food = "banana" if "chuoi" in portion["food"] else "sweetcorn"` | Lưu vào `food` `'banana'` khi `'chuoi'` nằm trong `portion['food']`, ngược lại lấy `'sweetcorn'`. |
| [296](../ai-service/rag_app/nutrition_reference.py#L296) | `return (food, portion["size"])` | Kết thúc hàm và trả bộ giá trị `(food, portion['size'])`. |
| [297–301](../ai-service/rag_app/nutrition_reference.py#L297) | `if re.fullmatch( r"(?:giai thich )?(?:chat xo\|fiber) (?:la gi\|co vai tro gi\|co tac…` | Chạy nhánh thụt vào bên dưới khi `text` khớp toàn bộ mẫu `'(?:giai thich )?(?:chat xo\|fiber) (?:la gi\|co vai tro gi\|co tac dung gi)(?: va (?:co )?(?:vai…`. |
| [302](../ai-service/rag_app/nutrition_reference.py#L302) | `return "fiber"` | Kết thúc hàm và trả `'fiber'`. |
| [303–307](../ai-service/rag_app/nutrition_reference.py#L303) | `if re.fullmatch( r"(?:giai thich )?(?:carbohydrates?\|carbs?\|chat bot duong\|glucid)…` | Chạy nhánh thụt vào bên dưới khi `text` khớp toàn bộ mẫu `'(?:giai thich )?(?:carbohydrates?\|carbs?\|chat bot duong\|glucid) (?:la gi\|nghia la gi)(?: (?:v…`. |
| [308](../ai-service/rag_app/nutrition_reference.py#L308) | `return "carbohydrate"` | Kết thúc hàm và trả `'carbohydrate'`. |
| [309–314](../ai-service/rag_app/nutrition_reference.py#L309) | `if re.fullmatch( r"(?:(?:cho (?:minh\|em\|toi) )?(?:(?:mot \|1 )?nguyen tac(?: de nho…` | Chạy nhánh thụt vào bên dưới khi `text` khớp toàn bộ mẫu `'(?:(?:cho (?:minh\|em\|toi) )?(?:(?:mot \|1 )?nguyen tac(?: de nho)? khi chon bua an\|(?:huong da…`. |
| [315](../ai-service/rag_app/nutrition_reference.py#L315) | `return "plate"` | Kết thúc hàm và trả `'plate'`. |
| [316–321](../ai-service/rag_app/nutrition_reference.py#L316) | `if re.fullmatch( r"(?:so sanh(?: dinh duong)? )?100 ?(?:g\|gam\|gram) gao(?: trang)?…` | Chạy nhánh thụt vào bên dưới khi `text` khớp toàn bộ mẫu `'(?:so sanh(?: dinh duong)? )?100 ?(?:g\|gam\|gram) gao(?: trang)? song (?:va\|voi\|so voi) 100 ?(…`. |
| [322](../ai-service/rag_app/nutrition_reference.py#L322) | `return "rice"` | Kết thúc hàm và trả `'rice'`. |
| [323](../ai-service/rag_app/nutrition_reference.py#L323) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |

<a id="nutrition_reference-l326"></a>

### `nutrition_reference_reply` ở dòng 326

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [326](../ai-service/rag_app/nutrition_reference.py#L326) | `def nutrition_reference_reply(topic, source_manifest, store, foods, *, language="v…` | Ghép nội dung trả lời và đoạn nguồn tương ứng với chủ đề. Nếu bằng chứng không có thì trả giới hạn cho tầng gọi xử lý. Khai báo hàm `nutrition_reference_reply()`. Đầu vào gồm `topic`, `source_manifest`, `store` là đầu mối làm việc với kho dữ liệu, `foods`, `language`. |
| [327](../ai-service/rag_app/nutrition_reference.py#L327) | `if topic == "whole_fruit":` | Chạy nhánh thụt vào bên dưới khi `topic` bằng `'whole_fruit'`. |
| [328–329](../ai-service/rag_app/nutrition_reference.py#L328) | `hits = nutrition_reference_hits(*WHOLE_FRUIT_SECTION, source_manifest, store,` | Lưu vào `hits` kết quả của lời gọi `nutrition_reference_hits(*WHOLE_FRUIT_SECTION, source_manifest, store, required_excerpt='Fruits (wh…`. |
| [330](../ai-service/rag_app/nutrition_reference.py#L330) | `if not hits:` | Chạy nhánh thụt vào bên dưới khi `hits` rỗng hoặc sai theo cách Python đánh giá. |
| [331–332](../ai-service/rag_app/nutrition_reference.py#L331) | `return ("I don't have a verified reference on whole fruit for this question." if l…` | Kết thúc hàm và trả bộ giá trị `("I don't have a verified reference on whole fruit for this question." if language == 'en' else 'Mình ch…`. |
| [333](../ai-service/rag_app/nutrition_reference.py#L333) | `if language == "en":` | Chạy nhánh thụt vào bên dưới khi `language` bằng `'en'`. |
| [334–339](../ai-service/rag_app/nutrition_reference.py#L334) | `return ( "Yes, whole fruit can fit into an eating plan for type 2 diabetes. It con…` | Kết thúc hàm và trả bộ giá trị `('Yes, whole fruit can fit into an eating plan for type 2 diabetes. It contains carbohydrates, and blood…`. |
| [340–345](../ai-service/rag_app/nutrition_reference.py#L340) | `return ( "Có, trái cây nguyên quả có thể là một phần của chế độ ăn cho người đái t…` | Kết thúc hàm và trả bộ giá trị `('Có, trái cây nguyên quả có thể là một phần của chế độ ăn cho người đái tháo đường típ 2. Trái cây có c…`. |
| [346](../ai-service/rag_app/nutrition_reference.py#L346) | `if topic == "fiber":` | Chạy nhánh thụt vào bên dưới khi `topic` bằng `'fiber'`. |
| [347](../ai-service/rag_app/nutrition_reference.py#L347) | `hits = nutrition_reference_hits(*FIBER_SECTION, source_manifest, store)` | Lưu vào `hits` kết quả của lời gọi `nutrition_reference_hits(*FIBER_SECTION, source_manifest, store)`. |
| [348](../ai-service/rag_app/nutrition_reference.py#L348) | `if not hits:` | Chạy nhánh thụt vào bên dưới khi `hits` rỗng hoặc sai theo cách Python đánh giá. |
| [349](../ai-service/rag_app/nutrition_reference.py#L349) | `return "Mình chưa có đoạn tài liệu đã duyệt về vai trò của chất xơ để đối chiếu.",…` | Kết thúc hàm và trả bộ giá trị `('Mình chưa có đoạn tài liệu đã duyệt về vai trò của chất xơ để đối chiếu.', [])`. |
| [350–355](../ai-service/rag_app/nutrition_reference.py#L350) | `return ( "Chất xơ là thành phần có trong thực phẩm thực vật như rau, trái cây và c…` | Kết thúc hàm và trả bộ giá trị `('Chất xơ là thành phần có trong thực phẩm thực vật như rau, trái cây và các loại hạt. Chất xơ giúp tiêu…`. |
| [356](../ai-service/rag_app/nutrition_reference.py#L356) | `if topic == "less_salty_stew":` | Chạy nhánh thụt vào bên dưới khi `topic` bằng `'less_salty_stew'`. |
| [357](../ai-service/rag_app/nutrition_reference.py#L357) | `hits = nutrition_reference_hits(*SEASONING_SECTION, source_manifest, store)` | Lưu vào `hits` kết quả của lời gọi `nutrition_reference_hits(*SEASONING_SECTION, source_manifest, store)`. |
| [358](../ai-service/rag_app/nutrition_reference.py#L358) | `if not hits:` | Chạy nhánh thụt vào bên dưới khi `hits` rỗng hoặc sai theo cách Python đánh giá. |
| [359](../ai-service/rag_app/nutrition_reference.py#L359) | `return "Mình chưa có đoạn hướng dẫn nêm nấu đã duyệt để đối chiếu câu này.", []` | Kết thúc hàm và trả bộ giá trị `('Mình chưa có đoạn hướng dẫn nêm nấu đã duyệt để đối chiếu câu này.', [])`. |
| [360–364](../ai-service/rag_app/nutrition_reference.py#L360) | `return ( "Khi kho, bạn cho ít nước mắm hoặc muối ngay từ đầu, rồi thêm tiêu, gừng…` | Kết thúc hàm và trả bộ giá trị `('Khi kho, bạn cho ít nước mắm hoặc muối ngay từ đầu, rồi thêm tiêu, gừng hoặc sả để món thơm hơn. Gần c…`. |
| [366](../ai-service/rag_app/nutrition_reference.py#L366) | `if isinstance(topic, tuple):` | Chạy nhánh thụt vào bên dưới khi `isinstance(topic, tuple)` cho kết quả đúng hoặc tìm được dữ liệu. |
| [367](../ai-service/rag_app/nutrition_reference.py#L367) | `food, size = topic` | Gán `(food, size)` bằng `topic`. |
| [368](../ai-service/rag_app/nutrition_reference.py#L368) | `record_id = PORTION_RECORDS[food]` | Lưu vào `record_id` phần tử có khóa hoặc chỉ số `food` trong `PORTION_RECORDS`. |
| [369](../ai-service/rag_app/nutrition_reference.py#L369) | `size_key, size_label = PORTION_SIZES[size]` | Lưu vào `(size_key, size_label)` phần tử có khóa hoặc chỉ số `size` trong `PORTION_SIZES`. |
| [370](../ai-service/rag_app/nutrition_reference.py#L370) | `record = foods.records.get(record_id)` | Lưu vào `record` giá trị của khóa `record_id` trong `foods.records`, thiếu khóa thì nhận `None`. |
| [371](../ai-service/rag_app/nutrition_reference.py#L371) | `portion_data = record.get("common_portions", {}).get(size_key) if record else None` | Lưu vào `portion_data` `record.get('common_portions', {}).get(size_key)` khi `record` có giá trị được Python coi là đúng, ngược lại lấy `None`. |
| [372](../ai-service/rag_app/nutrition_reference.py#L372) | `if not portion_data:` | Chạy nhánh thụt vào bên dưới khi `portion_data` rỗng hoặc sai theo cách Python đánh giá. |
| [373](../ai-service/rag_app/nutrition_reference.py#L373) | `return "Mình chưa có số liệu đã kiểm tra cho cỡ phần ăn này.", []` | Kết thúc hàm và trả bộ giá trị `('Mình chưa có số liệu đã kiểm tra cho cỡ phần ăn này.', [])`. |
| [374](../ai-service/rag_app/nutrition_reference.py#L374) | `grams, energy = portion_data["amount_g"], portion_data["energy_kcal"]` | Lưu vào `(grams, energy)` bộ giá trị `(portion_data['amount_g'], portion_data['energy_kcal'])`. |
| [375–378](../ai-service/rag_app/nutrition_reference.py#L375) | `result = foods.execute(FoodPlan( operation="lookup", items=[FoodItem(name=record_i…` | Lưu vào `result` kết quả của lời gọi `foods.execute(FoodPlan(operation='lookup', items=[FoodItem(name=record_id, amount=grams)], nutrient…`. |
| [379](../ai-service/rag_app/nutrition_reference.py#L379) | `if not result["items"] or result["items"][0]["id"] != record_id or not result["ite…` | Chạy nhánh thụt vào bên dưới khi `result['items']` rỗng hoặc sai theo cách Python đánh giá hoặc `result['items'][0]['id']` khác `record_id` hoặc `result['items'][0]['calculation_available']` rỗng hoặc sai theo cách Python đánh giá. |
| [380](../ai-service/rag_app/nutrition_reference.py#L380) | `return "Mình chưa xác minh được số liệu của cỡ phần ăn này.", []` | Kết thúc hàm và trả bộ giá trị `('Mình chưa xác minh được số liệu của cỡ phần ăn này.', [])`. |
| [381](../ai-service/rag_app/nutrition_reference.py#L381) | `result["items"][0]["source_portion"] = {**portion_data, "label": size_label}` | Lưu vào `result['items'][0]['source_portion']` từ điển có gộp từ `portion_data`, `'label'` lấy từ `size_label`. |
| [382](../ai-service/rag_app/nutrition_reference.py#L382) | `if food == "banana":` | Chạy nhánh thụt vào bên dưới khi `food` bằng `'banana'`. |
| [383](../ai-service/rag_app/nutrition_reference.py#L383) | `subject, basis = "Một quả chuối", "thịt quả đã bóc vỏ"` | Lưu vào `(subject, basis)` bộ giá trị `('Một quả chuối', 'thịt quả đã bóc vỏ')`. |
| [384](../ai-service/rag_app/nutrition_reference.py#L384) | `else:` | Chạy nhánh này khi điều kiện hoặc các nhánh ở trên không chọn khối khác. |
| [385](../ai-service/rag_app/nutrition_reference.py#L385) | `subject, basis = "Một bắp ngô ngọt luộc không muối", "hạt, bỏ lõi"` | Lưu vào `(subject, basis)` bộ giá trị `('Một bắp ngô ngọt luộc không muối', 'hạt, bỏ lõi')`. |
| [386–387](../ai-service/rag_app/nutrition_reference.py#L386) | `answer = (f"{subject} cỡ {size_label} có khoảng {energy} kcal. "` | Lưu vào `answer` chuỗi định dạng `f'{subject} cỡ {size_label} có khoảng {energy} kcal. Mẫu USDA tính theo {grams} g {basis}. [C1]'` có chèn `subject`, `size_label`, `energy`, `grams`, `basis`. |
| [388](../ai-service/rag_app/nutrition_reference.py#L388) | `return answer, food_hits(result)[:1]` | Kết thúc hàm và trả bộ giá trị `(answer, food_hits(result)[:1])`. |
| [390](../ai-service/rag_app/nutrition_reference.py#L390) | `if topic in {"sugar_label_claims", "sugar_label_comparison"}:` | Chạy nhánh thụt vào bên dưới khi `topic` nằm trong `{'sugar_label_claims', 'sugar_label_comparison'}`. |
| [391](../ai-service/rag_app/nutrition_reference.py#L391) | `hits = nutrition_reference_hits(*SUGAR_LABEL_SECTION, source_manifest, store)` | Lưu vào `hits` kết quả của lời gọi `nutrition_reference_hits(*SUGAR_LABEL_SECTION, source_manifest, store)`. |
| [392](../ai-service/rag_app/nutrition_reference.py#L392) | `if not hits:` | Chạy nhánh thụt vào bên dưới khi `hits` rỗng hoặc sai theo cách Python đánh giá. |
| [393](../ai-service/rag_app/nutrition_reference.py#L393) | `return "Mình chưa có đoạn hướng dẫn đọc nhãn đã duyệt để đối chiếu câu này.", []` | Kết thúc hàm và trả bộ giá trị `('Mình chưa có đoạn hướng dẫn đọc nhãn đã duyệt để đối chiếu câu này.', [])`. |
| [394](../ai-service/rag_app/nutrition_reference.py#L394) | `if topic == "sugar_label_claims":` | Chạy nhánh thụt vào bên dưới khi `topic` bằng `'sugar_label_claims'`. |
| [395–399](../ai-service/rag_app/nutrition_reference.py#L395) | `answer = ( "Đọc tên phiên bản trên mặt hộp rồi tìm dòng “đường tổng” trong bảng di…` | Lưu vào `answer` chuỗi bắt đầu bằng `'Đọc tên phiên bản trên mặt hộp rồi tìm dòng “đường tổng” trong bảng…`. |
| [400](../ai-service/rag_app/nutrition_reference.py#L400) | `else:` | Chạy nhánh này khi điều kiện hoặc các nhánh ở trên không chọn khối khác. |
| [401–405](../ai-service/rag_app/nutrition_reference.py#L401) | `answer = ( "Bạn tìm dòng “đường tổng” trên hai nhãn. Muốn biết loại nào có nhiều đ…` | Lưu vào `answer` chuỗi bắt đầu bằng `'Bạn tìm dòng “đường tổng” trên hai nhãn. Muốn biết loại nào có nhiều…`. |
| [406](../ai-service/rag_app/nutrition_reference.py#L406) | `return answer, hits` | Kết thúc hàm và trả bộ giá trị `(answer, hits)`. |
| [408](../ai-service/rag_app/nutrition_reference.py#L408) | `if topic == "rice":` | Chạy nhánh thụt vào bên dưới khi `topic` bằng `'rice'`. |
| [409–414](../ai-service/rag_app/nutrition_reference.py#L409) | `plan = FoodPlan( operation="compare",` | Lưu vào `plan` đối tượng `FoodPlan(operation='compare', items=[FoodItem(name=record_id, amount=100) for record_id in RICE_REC…`. |
| [410](../ai-service/rag_app/nutrition_reference.py#L410) | `operation="compare",` | ↳ Đưa tham số `operation` vào cùng lời gọi. Giá trị là `'compare'`. |
| [411](../ai-service/rag_app/nutrition_reference.py#L411) | `items=[FoodItem(name=record_id, amount=100) for record_id in RICE_RECORDS],` | ↳ Đưa tham số `items` vào cùng lời gọi. Giá trị là danh sách tạo từ giá trị `FoodItem(name=record_id, amount=100)` khi duyệt `record_id` trong `RICE_RECORDS`. |
| [412](../ai-service/rag_app/nutrition_reference.py#L412) | `nutrients=["calo", "carbohydrate"],` | ↳ Đưa tham số `nutrients` vào cùng lời gọi. Giá trị là danh sách `['calo', 'carbohydrate']`. |
| [413](../ai-service/rag_app/nutrition_reference.py#L413) | `dataset="usda",` | ↳ Đưa tham số `dataset` vào cùng lời gọi. Giá trị là `'usda'`. |
| [415](../ai-service/rag_app/nutrition_reference.py#L415) | `result = foods.execute(plan)` | Lưu vào `result` kết quả của lời gọi `foods.execute(plan)`. |
| [416](../ai-service/rag_app/nutrition_reference.py#L416) | `items = result["items"]` | Lưu vào `items` phần tử có khóa hoặc chỉ số `'items'` trong `result`. |
| [417](../ai-service/rag_app/nutrition_reference.py#L417) | `if result["unresolved"] or tuple(item["id"] for item in items) != RICE_RECORDS:` | Chạy nhánh thụt vào bên dưới khi `result['unresolved']` có giá trị được Python coi là đúng hoặc `tuple((item['id'] for item in items))` khác `RICE_RECORDS`. |
| [418](../ai-service/rag_app/nutrition_reference.py#L418) | `return "Mình chưa có đủ hai bản ghi USDA cho gạo sống và cơm chín để so sánh số li…` | Kết thúc hàm và trả bộ giá trị `('Mình chưa có đủ hai bản ghi USDA cho gạo sống và cơm chín để so sánh số liệu.', [])`. |
| [419](../ai-service/rag_app/nutrition_reference.py#L419) | `rows = [{n["key"]: n["amount_value"] for n in item["display_nutrients"]} for item…` | Lưu vào `rows` danh sách tạo từ giá trị `{n['key']: n['amount_value'] for n in item['display_nutrients']}` khi duyệt `item` trong `items`. |
| [420](../ai-service/rag_app/nutrition_reference.py#L420) | `if any(row.get(key) is None for row in rows for key in ("energy", "carbohydrate")):` | Chạy nhánh thụt vào bên dưới khi `any((row.get(key) is None for row in rows for key in ('energy', 'carb…` cho kết quả đúng hoặc tìm được dữ liệu. |
| [421](../ai-service/rag_app/nutrition_reference.py#L421) | `return "Mình chưa có đủ số năng lượng và carbohydrate cho cả hai trạng thái.", []` | Kết thúc hàm và trả bộ giá trị `('Mình chưa có đủ số năng lượng và carbohydrate cho cả hai trạng thái.', [])`. |
| [422](../ai-service/rag_app/nutrition_reference.py#L422) | `raw, cooked = rows` | Gán `(raw, cooked)` bằng `rows`. |
| [423](../ai-service/rag_app/nutrition_reference.py#L423) | `raw_carb = f"{raw['carbohydrate']:g}".replace(".", ",")` | Lưu vào `raw_carb` kết quả tạo bản thay giá trị hoặc thành phần chỉ định, giữ bản gốc qua `f"{raw['carbohydrate']:g}".replace('.', ',')`. |
| [424](../ai-service/rag_app/nutrition_reference.py#L424) | `cooked_carb = f"{cooked['carbohydrate']:g}".replace(".", ",")` | Lưu vào `cooked_carb` kết quả tạo bản thay giá trị hoặc thành phần chỉ định, giữ bản gốc qua `f"{cooked['carbohydrate']:g}".replace('.', ',')`. |
| [425–431](../ai-service/rag_app/nutrition_reference.py#L425) | `answer = ( "Khác nhau. Gạo hút nước khi nấu, nên 100 g cơm chín chứa nhiều nước hơ…` | Lưu vào `answer` chuỗi định dạng `f"Khác nhau. Gạo hút nước khi nấu, nên 100 g cơm chín chứa nhiều nước hơn 100 g gạo sống. Ví dụ…` có chèn `raw['energy']`, `raw_carb`, `cooked['energy']`, `cooked_carb`. |
| [432](../ai-service/rag_app/nutrition_reference.py#L432) | `return answer, food_hits(result)` | Kết thúc hàm và trả bộ giá trị `(answer, food_hits(result))`. |
| [434](../ai-service/rag_app/nutrition_reference.py#L434) | `source_id, section, answer = CDC_REFERENCES[topic]` | Lưu vào `(source_id, section, answer)` phần tử có khóa hoặc chỉ số `topic` trong `CDC_REFERENCES`. |
| [435](../ai-service/rag_app/nutrition_reference.py#L435) | `hits = nutrition_reference_hits(source_id, section, source_manifest, store)` | Lưu vào `hits` kết quả của lời gọi `nutrition_reference_hits(source_id, section, source_manifest, store)`. |
| [436](../ai-service/rag_app/nutrition_reference.py#L436) | `if hits:` | Chạy nhánh thụt vào bên dưới khi `hits` có giá trị được Python coi là đúng. |
| [437](../ai-service/rag_app/nutrition_reference.py#L437) | `return answer, hits` | Kết thúc hàm và trả bộ giá trị `(answer, hits)`. |
| [438](../ai-service/rag_app/nutrition_reference.py#L438) | `return "Mình chưa có đoạn nguồn CDC đã duyệt trong chỉ mục để dẫn chứng cho câu hỏ…` | Kết thúc hàm và trả bộ giá trị `('Mình chưa có đoạn nguồn CDC đã duyệt trong chỉ mục để dẫn chứng cho câu hỏi này.', [])`. |

<a id="nutrition_reference-l441"></a>

### `nutrition_reference_hits` ở dòng 441

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [441](../ai-service/rag_app/nutrition_reference.py#L441) | `def nutrition_reference_hits(source_id, section, source_manifest, store, *, requir…` | Đọc đoạn theo mã nguồn và mục đã khai báo, có thể kiểm cần chứa đoạn văn nhất định để đủ điều kiện làm bằng chứng. Khai báo hàm `nutrition_reference_hits()`. Đầu vào gồm `source_id`, `section`, `source_manifest`, `store` là đầu mối làm việc với kho dữ liệu, `required_excerpt`. |
| [442](../ai-service/rag_app/nutrition_reference.py#L442) | `sources = load_manifest(source_manifest)["sources"]` | Lưu vào `sources` phần tử có khóa hoặc chỉ số `'sources'` trong `load_manifest(source_manifest)`. |
| [443](../ai-service/rag_app/nutrition_reference.py#L443) | `approved = next((source for source in sources if source["id"] == source_id and sou…` | Lưu vào `approved` kết quả của lời gọi `next((source for source in sources if source['id'] == source_id and source['enabled']), None)`. |
| [444](../ai-service/rag_app/nutrition_reference.py#L444) | `if approved:` | Chạy nhánh thụt vào bên dưới khi `approved` có giá trị được Python coi là đúng. |
| [445](../ai-service/rag_app/nutrition_reference.py#L445) | `chunks, _, _ = store.load_index(include_vectors=False)` | Lưu vào `(chunks, _, _)` kết quả đọc đoạn nguồn và thông tin chỉ mục hiện hành qua `store.load_index(include_vectors=False)`. |
| [446–448](../ai-service/rag_app/nutrition_reference.py#L446) | `chunk = next((chunk for chunk in chunks if chunk.source_id == source_id and chunk.…` | Lưu vào `chunk` kết quả của lời gọi `next((chunk for chunk in chunks if chunk.source_id == source_id and chunk.section == section and (r…`. |
| [449](../ai-service/rag_app/nutrition_reference.py#L449) | `if chunk:` | Chạy nhánh thụt vào bên dưới khi `chunk` có giá trị được Python coi là đúng. |
| [450](../ai-service/rag_app/nutrition_reference.py#L450) | `return [Hit(chunk=chunk, score=1)]` | Kết thúc hàm và trả danh sách `[Hit(chunk=chunk, score=1)]`. |
| [451](../ai-service/rag_app/nutrition_reference.py#L451) | `return []` | Kết thúc hàm và trả danh sách rỗng. |

[Về tài liệu chính](../HUONG_DAN_BAO_VE_CHATBOT.md)

<a id="module-data_quality"></a>

## `data_quality.py`

Có bản ghi vẫn có thể chưa đủ điều kiện để tính. Phần này kiểm cơ sở khối lượng và các giá trị bất thường. Khi tính bị chặn, giữ giá trị nguồn riêng để còn biết tài liệu ghi gì.

[Mở file gốc](../ai-service/rag_app/data_quality.py) · 40 dòng trong bản được đọc.

[`review_record`](#data_quality-l5)

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [1](../ai-service/rag_app/data_quality.py#L1) | `"""Conservative runtime gates; raw source artifacts are never rewritten."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [2](../ai-service/rag_app/data_quality.py#L2) | `from collections import defaultdict` | Lấy `defaultdict` từ `collections` để các đoạn bên dưới gọi trực tiếp. |

<a id="data_quality-l5"></a>

### `review_record` ở dòng 5

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [5](../ai-service/rag_app/data_quality.py#L5) | `def review_record(record):` | Kiểm bản ghi theo từng chất, đơn vị và cơ sở. Gắn cờ nếu có dấu hiệu không hợp lý hoặc cần xác minh. Khai báo hàm `review_record()`. Đầu vào gồm `record`. |
| [6](../ai-service/rag_app/data_quality.py#L6) | `issues = []` | Lưu vào `issues` danh sách rỗng. |
| [7](../ai-service/rag_app/data_quality.py#L7) | `macros = defaultdict(list)` | Lưu vào `macros` kết quả của lời gọi `defaultdict(list)`. |
| [8](../ai-service/rag_app/data_quality.py#L8) | `for nutrient in record['nutrients']:` | Lần lượt lấy `nutrient` từ `record['nutrients']` và chạy cùng khối lệnh cho mỗi lượt. |
| [9](../ai-service/rag_app/data_quality.py#L9) | `value = nutrient['value']` | Lưu vào `value` phần tử có khóa hoặc chỉ số `'value'` trong `nutrient`. |
| [10](../ai-service/rag_app/data_quality.py#L10) | `unit = nutrient['unit'].lower()` | Lưu vào `unit` kết quả của lời gọi `nutrient['unit'].lower()`. |
| [11](../ai-service/rag_app/data_quality.py#L11) | `key = nutrient['key']` | Lưu vào `key` phần tử có khóa hoặc chỉ số `'key'` trong `nutrient`. |
| [12](../ai-service/rag_app/data_quality.py#L12) | `if value is not None:` | Chạy nhánh thụt vào bên dưới khi `value` khác giá trị `None`. |
| [13](../ai-service/rag_app/data_quality.py#L13) | `if key in {'protein', 'fat', 'carbohydrate'} and unit == 'g':` | Chạy nhánh thụt vào bên dưới khi `key` nằm trong `{'protein', 'fat', 'carbohydrate'}` và `unit` bằng `'g'`. |
| [14](../ai-service/rag_app/data_quality.py#L14) | `macros[key].append(value)` | Thêm một phần tử vào cuối danh sách bằng `macros[key].append(value)`. |
| [15–17](../ai-service/rag_app/data_quality.py#L15) | `if record['reference_amount_g'] == 100 and ( unit == 'g' and value > 100 or key ==…` | Chạy nhánh thụt vào bên dưới khi `record['reference_amount_g']` bằng `100` và ((`unit` bằng `'g'` và `value` lớn hơn `100`) hoặc (`key` bằng `'energy'` và `unit` bằng `'kcal'` và `value` lớn hơn `1000`)). |
| [18](../ai-service/rag_app/data_quality.py#L18) | `issues.append('value_exceeds_declared_basis')` | Thêm một phần tử vào cuối danh sách bằng `issues.append('value_exceeds_declared_basis')`. |
| [19](../ai-service/rag_app/data_quality.py#L19) | `if key in {'vitamin_c', 'beta_caroten'} and unit == 'g':` | Chạy nhánh thụt vào bên dưới khi `key` nằm trong `{'vitamin_c', 'beta_caroten'}` và `unit` bằng `'g'`. |
| [20](../ai-service/rag_app/data_quality.py#L20) | `issues.append('micronutrient_unit_requires_verification')` | Thêm một phần tử vào cuối danh sách bằng `issues.append('micronutrient_unit_requires_verification')`. |
| [21](../ai-service/rag_app/data_quality.py#L21) | `if key and key[0].isdigit():` | Chạy nhánh thụt vào bên dưới khi `key` có giá trị được Python coi là đúng và `key[0].isdigit()` cho kết quả đúng hoặc tìm được dữ liệu. |
| [22](../ai-service/rag_app/data_quality.py#L22) | `issues.append('invalid_nutrient_key')` | Thêm một phần tử vào cuối danh sách bằng `issues.append('invalid_nutrient_key')`. |
| [23](../ai-service/rag_app/data_quality.py#L23) | `if record['reference_amount_g'] == 100 and all(len(macros[k]) == 1 for k in ('prot…` | Chạy nhánh thụt vào bên dưới khi `record['reference_amount_g']` bằng `100` và `all((len(macros[k]) == 1 for k in ('protein', 'fat', 'carbohydrate')))` cho kết quả đúng hoặc tìm được dữ liệu. |
| [24](../ai-service/rag_app/data_quality.py#L24) | `if sum(macros[k][0] for k in ('protein', 'fat', 'carbohydrate')) > 100.5:` | Chạy nhánh thụt vào bên dưới khi `sum((macros[k][0] for k in ('protein', 'fat', 'carbohydrate')))` lớn hơn `100.5`. |
| [25](../ai-service/rag_app/data_quality.py#L25) | `issues.append('macro_mass_exceeds_declared_basis')` | Thêm một phần tử vào cuối danh sách bằng `issues.append('macro_mass_exceeds_declared_basis')`. |
| [26–27](../ai-service/rag_app/data_quality.py#L26) | `# The dish export hard-coded 100 g without per-record source evidence.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [28](../ai-service/rag_app/data_quality.py#L28) | `uncertain_basis = record['dataset'] == 'nin_dishes'` | Phân biệt bản ghi món NIN chưa rõ cơ sở 100 g hay theo suất. Hàm giữ thông tin điều này trong `basis_type` và trạng thái rà soát. |
| [29](../ai-service/rag_app/data_quality.py#L29) | `record['review_status'] = 'quarantined' if issues else 'unreviewed' if uncertain_b…` | Lưu vào `record['review_status']` `'quarantined'` khi `issues` có giá trị được Python coi là đúng, ngược lại lấy `'unreviewed' if uncertain_basis else 'verified'`. |
| [30](../ai-service/rag_app/data_quality.py#L30) | `record['quality_flags'] = sorted(set(issues))` | Lưu vào `record['quality_flags']` kết quả tạo danh sách sắp xếp mới qua `sorted(set(issues))`. |
| [31](../ai-service/rag_app/data_quality.py#L31) | `record['source_reference_amount_g'] = record['reference_amount_g']` | Lưu vào `record['source_reference_amount_g']` phần tử có khóa hoặc chỉ số `'reference_amount_g'` trong `record`. |
| [32](../ai-service/rag_app/data_quality.py#L32) | `record['basis_type'] = 'unknown' if uncertain_basis else 'per_100g_edible'` | Lưu vào `record['basis_type']` `'unknown'` khi `uncertain_basis` có giá trị được Python coi là đúng, ngược lại lấy `'per_100g_edible'`. |
| [33](../ai-service/rag_app/data_quality.py#L33) | `if uncertain_basis or issues:` | Khi không được phép dùng để tính, xóa cơ sở gram dùng để tính. Các dòng xử lý từng chất bên dưới vẫn giữ giá trị nguồn ở trường riêng. |
| [34](../ai-service/rag_app/data_quality.py#L34) | `record['reference_amount_g'] = None` | Lưu vào `record['reference_amount_g']` `None`, tức chưa có giá trị. |
| [35](../ai-service/rag_app/data_quality.py#L35) | `record['basis'] = 'Cơ sở khối lượng/đơn vị đang chờ xác minh; không dùng để tính.'` | Lưu vào `record['basis']` `'Cơ sở khối lượng/đơn vị đang chờ xác minh; không dùng để tính.'`. |
| [36](../ai-service/rag_app/data_quality.py#L36) | `for nutrient in record['nutrients']:` | Lần lượt lấy `nutrient` từ `record['nutrients']` và chạy cùng khối lệnh cho mỗi lượt. |
| [37](../ai-service/rag_app/data_quality.py#L37) | `nutrient['source_value'] = nutrient['value']` | Lưu vào `nutrient['source_value']` phần tử có khóa hoặc chỉ số `'value'` trong `nutrient`. |
| [38](../ai-service/rag_app/data_quality.py#L38) | `nutrient['value'] = None` | Lưu vào `nutrient['value']` `None`, tức chưa có giá trị. |
| [39](../ai-service/rag_app/data_quality.py#L39) | `nutrient['quality_note'] = 'Số liệu nguồn đang chờ xác minh cơ sở/đơn vị; không dù…` | Lưu vào `nutrient['quality_note']` `'Số liệu nguồn đang chờ xác minh cơ sở/đơn vị; không dùng để tính.'`. |
| [40](../ai-service/rag_app/data_quality.py#L40) | `return issues` | Kết thúc hàm và trả `issues`. |

[Về tài liệu chính](../HUONG_DAN_BAO_VE_CHATBOT.md)

<a id="module-energy_reference"></a>

## `energy_reference.py`

Chương này giải thích việc đọc code tính một khung tham khảo. `reference_reply()` kiểm nguồn, điều kiện hồ sơ và dữ kiện cần thiết rồi mới chọn có trả kết quả hay hỏi lại.

[Mở file gốc](../ai-service/rag_app/energy_reference.py) · 154 dòng trong bản được đọc.

[`is_daily_energy_question`](#energy_reference-l23) · [`verified_rule_hits`](#energy_reference-l39) · [`ReferenceRange`](#energy_reference-l76) · [`calculate_reference_range`](#energy_reference-l83) · [`display_decimal`](#energy_reference-l92) · [`EnergyReferenceReply`](#energy_reference-l97) · [`reference_reply`](#energy_reference-l104)

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [1](../ai-service/rag_app/energy_reference.py#L1) | `"""Audited BYT 2020 reference arithmetic, never a prescribed calorie target."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [2](../ai-service/rag_app/energy_reference.py#L2) | `from dataclasses import dataclass` | Lấy `dataclass` từ `dataclasses` để các đoạn bên dưới gọi trực tiếp. |
| [3](../ai-service/rag_app/energy_reference.py#L3) | `from decimal import Decimal, ROUND_HALF_UP` | Lấy `Decimal`, `ROUND_HALF_UP` từ `decimal` để các đoạn bên dưới gọi trực tiếp. |
| [4](../ai-service/rag_app/energy_reference.py#L4) | `import hashlib` | Nạp `hashlib` để dùng trong file này. |
| [5](../ai-service/rag_app/energy_reference.py#L5) | `import re` | Nạp `re` để dùng trong file này. |
| [7](../ai-service/rag_app/energy_reference.py#L7) | `from rag_app.config import ROOT` | Lấy `ROOT` từ [`config.py`](../ai-service/rag_app/config.py) để các đoạn bên dưới gọi trực tiếp. |
| [8](../ai-service/rag_app/energy_reference.py#L8) | `from rag_app.domain import Hit` | Lấy `Hit` từ [`domain.py`](../ai-service/rag_app/domain.py) để các đoạn bên dưới gọi trực tiếp. |
| [9](../ai-service/rag_app/energy_reference.py#L9) | `from rag_app.ingestion import load_manifest` | Lấy `load_manifest` từ [`ingestion.py`](../ai-service/rag_app/ingestion.py) để các đoạn bên dưới gọi trực tiếp. |
| [10](../ai-service/rag_app/energy_reference.py#L10) | `from rag_app.retrieval import fold` | Lấy `fold` từ [`retrieval.py`](../ai-service/rag_app/retrieval.py) để các đoạn bên dưới gọi trực tiếp. |
| [12](../ai-service/rag_app/energy_reference.py#L12) | `# Technical input limits for this illustration, not diagnostic height thresholds.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [13](../ai-service/rag_app/energy_reference.py#L13) | `MIN_HEIGHT_CM = Decimal('120')` | Lưu vào `MIN_HEIGHT_CM` đối tượng `Decimal('120')`. |
| [14](../ai-service/rag_app/energy_reference.py#L14) | `MAX_HEIGHT_CM = Decimal('220')` | Lưu vào `MAX_HEIGHT_CM` đối tượng `Decimal('220')`. |
| [15](../ai-service/rag_app/energy_reference.py#L15) | `SOURCE_ID = 'byt5481-nutrition'` | Lưu vào `SOURCE_ID` `'byt5481-nutrition'`. |
| [16](../ai-service/rag_app/energy_reference.py#L16) | `PDF_SHA = '305fc9c51d54418f5798e7691d59f94d24545e0dd728945e2225794730694486'` | Lưu vào `PDF_SHA` `'305fc9c51d54418f5798e7691d59f94d24545e0dd728945e2225794730694486'`. |
| [17–20](../ai-service/rag_app/energy_reference.py#L17) | `RULE_CHUNKS = ( ('0c7184e5937a175db113a8e2', 'a5b71a8ca9d5db690dd516a6617f61e0e203…` | Lưu vào `RULE_CHUNKS` bộ giá trị `(('0c7184e5937a175db113a8e2', 'a5b71a8ca9d5db690dd516a6617f61e0e20390f0959f1cce2be27ec7605124b4', [30, 3…`. |

<a id="energy_reference-l23"></a>

### `is_daily_energy_question` ở dòng 23

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [23](../ai-service/rag_app/energy_reference.py#L23) | `def is_daily_energy_question(message):` | Nhận loại câu hỏi về năng lượng trong ngày cần xử lý ở nhánh tham khảo. Khai báo hàm `is_daily_energy_question()`. Đầu vào gồm `message`. |
| [24](../ai-service/rag_app/energy_reference.py#L24) | `text = fold(message)` | Lưu vào `text` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(message)`. |
| [25–29](../ai-service/rag_app/energy_reference.py#L25) | `if re.search( r'\b(?:bmr\|tdee\|chuyen hoa co ban\|tieu hao\|dot\|tap luyen\|chay bo\|thu…` | Chạy nhánh thụt vào bên dưới khi `text` có đoạn khớp mẫu `'\\b(?:bmr\|tdee\|chuyen hoa co ban\|tieu hao\|dot\|tap luyen\|chay bo\|thuc don\|thuc pham\|bua phu\|ti…`. |
| [30](../ai-service/rag_app/energy_reference.py#L30) | `return False` | Kết thúc hàm và trả `False`. |
| [31–36](../ai-service/rag_app/energy_reference.py#L31) | `return bool( re.search(r'\b(?:calo\|kcal\|calorie\|nang luong)\b', text)` | Kết thúc hàm và trả kết quả đổi giá trị thành đúng hoặc sai qua `bool(re.search('\\b(?:calo\|kcal\|calorie\|nang luong)\\b', text) and re.search('\\b(?:ngay\|daily)\\b'…`. |

<a id="energy_reference-l39"></a>

### `verified_rule_hits` ở dòng 39

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [39](../ai-service/rag_app/energy_reference.py#L39) | `def verified_rule_hits(settings, chunks):` | Kiểm dấu nhận dạng PDF và tìm các đoạn quy tắc đã định danh trước khi dùng làm căn cứ. Khai báo hàm `verified_rule_hits()`. Đầu vào gồm `settings` là cấu hình dịch vụ, `chunks` là các đoạn tài liệu. |
| [40](../ai-service/rag_app/energy_reference.py#L40) | `"""A withdrawn source, changed file/chunk/unit or metadata cannot authorize arithm…` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [41](../ai-service/rag_app/energy_reference.py#L41) | `try:` | Thử chạy khối ngay dưới. Nếu lỗi khớp một nhánh `except`, Python chuyển sang nhánh đó. |
| [42](../ai-service/rag_app/energy_reference.py#L42) | `manifest = load_manifest(settings.source_manifest)` | Lưu vào `manifest` kết quả của lời gọi `load_manifest(settings.source_manifest)`. |
| [43](../ai-service/rag_app/energy_reference.py#L43) | `sources = [s for s in manifest['sources'] if s['id'] == SOURCE_ID]` | Lưu vào `sources` danh sách tạo từ giá trị `s` khi duyệt `s` trong `manifest['sources']` và chỉ lấy phần thỏa `s['id']` bằng `SOURCE_ID`. |
| [44](../ai-service/rag_app/energy_reference.py#L44) | `if len(sources) != 1:` | Chạy nhánh thụt vào bên dưới khi `len(sources)` khác `1`. |
| [45](../ai-service/rag_app/energy_reference.py#L45) | `return []` | Kết thúc hàm và trả danh sách rỗng. |
| [46](../ai-service/rag_app/energy_reference.py#L46) | `source = sources[0]` | Lưu vào `source` phần tử có khóa hoặc chỉ số `0` trong `sources`. |
| [47–49](../ai-service/rag_app/energy_reference.py#L47) | `if (source.get('enabled') is not True or source.get('role') != 'knowledge'` | Chạy nhánh thụt vào bên dưới khi `source.get('enabled')` khác giá trị `True` hoặc `source.get('role')` khác `'knowledge'` hoặc `source.get('filename')` khác `'dinh-kem-16.pdf'` hoặc `source.get('sha256')` khác `PDF_SHA` hoặc `source.get('year')` khác `2020`. |
| [50](../ai-service/rag_app/energy_reference.py#L50) | `return []` | Kết thúc hàm và trả danh sách rỗng. |
| [51](../ai-service/rag_app/energy_reference.py#L51) | `path = ROOT / 'data' / 'dinh-kem-16.pdf'` | Lưu vào `path` `ROOT / 'data'` chia cho `'dinh-kem-16.pdf'`. |
| [52](../ai-service/rag_app/energy_reference.py#L52) | `if hashlib.sha256(path.read_bytes()).hexdigest() != PDF_SHA:` | Chạy nhánh thụt vào bên dưới khi `hashlib.sha256(path.read_bytes()).hexdigest()` khác `PDF_SHA`. |
| [53](../ai-service/rag_app/energy_reference.py#L53) | `return []` | Kết thúc hàm và trả danh sách rỗng. |
| [54](../ai-service/rag_app/energy_reference.py#L54) | `hits = []` | Lưu vào `hits` danh sách rỗng. |
| [55](../ai-service/rag_app/energy_reference.py#L55) | `for chunk_id, text_sha, pages, printed_pages in RULE_CHUNKS:` | Lần lượt lấy `(chunk_id, text_sha, pages, printed_pages)` từ `RULE_CHUNKS` và chạy cùng khối lệnh cho mỗi lượt. |
| [56](../ai-service/rag_app/energy_reference.py#L56) | `matches = [c for c in chunks if c.id == chunk_id]` | Lưu vào `matches` danh sách tạo từ giá trị `c` khi duyệt `c` trong `chunks` và chỉ lấy phần thỏa `c.id` bằng `chunk_id`. |
| [57](../ai-service/rag_app/energy_reference.py#L57) | `if len(matches) != 1:` | Chạy nhánh thụt vào bên dưới khi `len(matches)` khác `1`. |
| [58](../ai-service/rag_app/energy_reference.py#L58) | `return []` | Kết thúc hàm và trả danh sách rỗng. |
| [59](../ai-service/rag_app/energy_reference.py#L59) | `chunk = matches[0]` | Lưu vào `chunk` phần tử có khóa hoặc chỉ số `0` trong `matches`. |
| [60–66](../ai-service/rag_app/energy_reference.py#L60) | `if (chunk.source_id != SOURCE_ID or chunk.sha256 != PDF_SHA` | Chạy nhánh thụt vào bên dưới khi `chunk.source_id` khác `SOURCE_ID` hoặc `chunk.sha256` khác `PDF_SHA` hoặc `hashlib.sha256(chunk.text.encode('utf-8')).hexdigest()` khác `text_sha` hoặc `chunk.filename` khác `source['filename']` hoặc `chunk.title` khác `source['title']` hoặc `chunk.source_url` khác `source['url']` hoặc `chunk.year` khác `2020` hoặc `chunk.version` khác `source['version']` hoặc `chunk.document_format` khác `'pdf'` hoặc `chunk.section` khác `'5.2.2. Kiểm soát cân nặng:'` hoặc `chunk.pages` khác `pages` hoặc `chunk.printed_pages` khác `printed_pages`. |
| [67](../ai-service/rag_app/energy_reference.py#L67) | `return []` | Kết thúc hàm và trả danh sách rỗng. |
| [68](../ai-service/rag_app/energy_reference.py#L68) | `hits.append(Hit(chunk=chunk, score=1))` | Thêm một phần tử vào cuối danh sách bằng `hits.append(Hit(chunk=chunk, score=1))`. |
| [69](../ai-service/rag_app/energy_reference.py#L69) | `# Text fingerprints also pin m, kcal/kg ideal weight/day and both constants.` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [70](../ai-service/rag_app/energy_reference.py#L70) | `return hits` | Kết thúc hàm và trả `hits` (các đoạn hoặc bản ghi có điểm tìm kiếm). |
| [71](../ai-service/rag_app/energy_reference.py#L71) | `except (OSError, ValueError, KeyError, TypeError):` | Đón lỗi `(OSError, ValueError, KeyError, TypeError)`, rồi chạy phần xử lý bên dưới. |
| [72](../ai-service/rag_app/energy_reference.py#L72) | `return []` | Kết thúc hàm và trả danh sách rỗng. |
| [75](../ai-service/rag_app/energy_reference.py#L75) | `@dataclass(frozen=True)` | Python tự tạo tiện ích cho lớp dữ liệu, như hàm khởi tạo dựa trên các trường. |

<a id="energy_reference-l76"></a>

### `ReferenceRange` ở dòng 76

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [76](../ai-service/rag_app/energy_reference.py#L76) | `class ReferenceRange:` | Khai báo lớp `ReferenceRange` để nhóm trường dữ liệu hoặc các hàm liên quan. |
| [77](../ai-service/rag_app/energy_reference.py#L77) | `height_m: Decimal` | Khai báo trường `height_m` kiểu `Decimal`. Dòng này chưa đặt giá trị mặc định. |
| [78](../ai-service/rag_app/energy_reference.py#L78) | `ideal_weight_kg: Decimal` | Khai báo trường `ideal_weight_kg` kiểu `Decimal`. Dòng này chưa đặt giá trị mặc định. |
| [79](../ai-service/rag_app/energy_reference.py#L79) | `minimum_kcal: Decimal` | Khai báo trường `minimum_kcal` kiểu `Decimal`. Dòng này chưa đặt giá trị mặc định. |
| [80](../ai-service/rag_app/energy_reference.py#L80) | `maximum_kcal: Decimal` | Khai báo trường `maximum_kcal` kiểu `Decimal`. Dòng này chưa đặt giá trị mặc định. |

<a id="energy_reference-l83"></a>

### `calculate_reference_range` ở dòng 83

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [83](../ai-service/rag_app/energy_reference.py#L83) | `def calculate_reference_range(height_cm):` | Thực hiện công thức theo chiều cao và làm tròn bằng số thập phân. Phạm vi và mục đích sử dụng được kiểm ở hàm gọi. Khai báo hàm `calculate_reference_range()`. Đầu vào gồm `height_cm`. |
| [84](../ai-service/rag_app/energy_reference.py#L84) | `cm = Decimal(str(height_cm))` | Lưu vào `cm` đối tượng `Decimal(str(height_cm))`. |
| [85](../ai-service/rag_app/energy_reference.py#L85) | `if not cm.is_finite() or not MIN_HEIGHT_CM <= cm <= MAX_HEIGHT_CM:` | Chạy nhánh thụt vào bên dưới khi `cm.is_finite()` rỗng hoặc sai theo cách Python đánh giá hoặc điều kiện `MIN_HEIGHT_CM <= cm <= MAX_HEIGHT_CM` sai. |
| [86](../ai-service/rag_app/energy_reference.py#L86) | `raise ValueError('Height outside technical illustration limits (120-220 cm)')` | Dừng đường chạy bình thường và phát lỗi `ValueError('Height outside technical illustration limits (120-220 cm)')`. |
| [87](../ai-service/rag_app/energy_reference.py#L87) | `height = cm / Decimal('100')` | Lưu vào `height` `cm` chia cho `Decimal('100')`. |
| [88](../ai-service/rag_app/energy_reference.py#L88) | `ideal = height * height * Decimal('22')` | Lưu vào `ideal` `height * height` nhân với `Decimal('22')`. |
| [89](../ai-service/rag_app/energy_reference.py#L89) | `return ReferenceRange(height, ideal, ideal * Decimal('20'), ideal * Decimal('30'))` | Kết thúc hàm và trả đối tượng `ReferenceRange(height, ideal, ideal * Decimal('20'), ideal * Decimal('30'))`. |

<a id="energy_reference-l92"></a>

### `display_decimal` ở dòng 92

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [92](../ai-service/rag_app/energy_reference.py#L92) | `def display_decimal(value):` | Khai báo hàm `display_decimal()`. Đầu vào gồm `value`. |
| [93](../ai-service/rag_app/energy_reference.py#L93) | `return format(value.normalize(), 'f').replace('.', ',')` | Kết thúc hàm và trả kết quả tạo bản thay giá trị hoặc thành phần chỉ định, giữ bản gốc qua `format(value.normalize(), 'f').replace('.', ',')`. |
| [96](../ai-service/rag_app/energy_reference.py#L96) | `@dataclass` | Python tự tạo tiện ích cho lớp dữ liệu, như hàm khởi tạo dựa trên các trường. |

<a id="energy_reference-l97"></a>

### `EnergyReferenceReply` ở dòng 97

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [97](../ai-service/rag_app/energy_reference.py#L97) | `class EnergyReferenceReply:` | Khai báo lớp `EnergyReferenceReply` để nhóm trường dữ liệu hoặc các hàm liên quan. |
| [98](../ai-service/rag_app/energy_reference.py#L98) | `answer: str` | Khai báo trường `answer` kiểu `str`. Dòng này chưa đặt giá trị mặc định. |
| [99](../ai-service/rag_app/energy_reference.py#L99) | `status: str` | Khai báo trường `status` kiểu `str`. Dòng này chưa đặt giá trị mặc định. |
| [100](../ai-service/rag_app/energy_reference.py#L100) | `hits: list[Hit]` | Khai báo trường `hits` kiểu `list[Hit]`. Dòng này chưa đặt giá trị mặc định. |
| [101](../ai-service/rag_app/energy_reference.py#L101) | `question: str \| None = None` | Khai báo `question` kiểu `str \| None`, đặt giá trị hoặc quy tắc mặc định từ `None`, tức chưa có giá trị. |

<a id="energy_reference-l104"></a>

### `reference_reply` ở dòng 104

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [104](../ai-service/rag_app/energy_reference.py#L104) | `def reference_reply(settings, chunks, profile, *, mock=False):` | Dùng dữ kiện hồ sơ để quyết định một câu trả lời đủ điều kiện, cần làm rõ hay nằm ngoài phạm vi. Khai báo hàm `reference_reply()`. Đầu vào gồm `settings` là cấu hình dịch vụ, `chunks` là các đoạn tài liệu, `profile` là hồ sơ người dùng, `mock`. |
| [105](../ai-service/rag_app/energy_reference.py#L105) | `if profile is None:` | Chạy nhánh thụt vào bên dưới khi `profile` chính là `None`. |
| [106–109](../ai-service/rag_app/energy_reference.py#L106) | `return EnergyReferenceReply('Mình chưa đọc được hồ sơ của bạn để biết tuổi, chiều…` | Kết thúc hàm và trả đối tượng `EnergyReferenceReply('Mình chưa đọc được hồ sơ của bạn để biết tuổi, chiều cao và phạm vi hỗ trợ. K…`. |
| [110](../ai-service/rag_app/energy_reference.py#L110) | `version = profile.profile_version` | Gán `version` bằng `profile.profile_version` để giữ phiên bản hồ sơ. |
| [111](../ai-service/rag_app/energy_reference.py#L111) | `if profile.scope_status == 'out_of_scope' or profile.age is not None and profile.a…` | Chạy nhánh thụt vào bên dưới khi `profile.scope_status` bằng `'out_of_scope'` hoặc (`profile.age` khác giá trị `None` và `profile.age` nhỏ hơn `18`). |
| [112–113](../ai-service/rag_app/energy_reference.py#L112) | `return EnergyReferenceReply('Hồ sơ hiện tại nằm ngoài phạm vi người trưởng thành m…` | Kết thúc hàm và trả đối tượng `EnergyReferenceReply('Hồ sơ hiện tại nằm ngoài phạm vi người trưởng thành mắc đái tháo đường type 2…`. |
| [114](../ai-service/rag_app/energy_reference.py#L114) | `missing = []` | Lưu vào `missing` danh sách rỗng. |
| [115](../ai-service/rag_app/energy_reference.py#L115) | `if profile.age is None:` | Chạy nhánh thụt vào bên dưới khi `profile.age` chính là `None`. |
| [116](../ai-service/rag_app/energy_reference.py#L116) | `missing.append('tuổi')` | Thêm một phần tử vào cuối danh sách bằng `missing.append('tuổi')`. |
| [117](../ai-service/rag_app/energy_reference.py#L117) | `if profile.height is None:` | Chạy nhánh thụt vào bên dưới khi `profile.height` chính là `None`. |
| [118](../ai-service/rag_app/energy_reference.py#L118) | `missing.append('chiều cao (cm)')` | Thêm một phần tử vào cuối danh sách bằng `missing.append('chiều cao (cm)')`. |
| [119](../ai-service/rag_app/energy_reference.py#L119) | `if profile.scope_status != 'eligible':` | Chạy nhánh thụt vào bên dưới khi `profile.scope_status` khác `'eligible'`. |
| [120](../ai-service/rag_app/energy_reference.py#L120) | `missing.append('xác nhận phạm vi người trưởng thành mắc đái tháo đường type 2')` | Thêm một phần tử vào cuối danh sách bằng `missing.append('xác nhận phạm vi người trưởng thành mắc đái tháo đường type 2')`. |
| [121](../ai-service/rag_app/energy_reference.py#L121) | `if missing:` | Chạy nhánh thụt vào bên dưới khi `missing` có giá trị được Python coi là đúng. |
| [122](../ai-service/rag_app/energy_reference.py#L122) | `known_parts = []` | Lưu vào `known_parts` danh sách rỗng. |
| [123](../ai-service/rag_app/energy_reference.py#L123) | `if profile.height is not None:` | Chạy nhánh thụt vào bên dưới khi `profile.height` khác giá trị `None`. |
| [124](../ai-service/rag_app/energy_reference.py#L124) | `known_parts.append(f"chiều cao {display_decimal(Decimal(str(profile.height)))} cm")` | Thêm một phần tử vào cuối danh sách bằng `known_parts.append(f'chiều cao {display_decimal(Decimal(str(profile.height)))} cm')`. |
| [125](../ai-service/rag_app/energy_reference.py#L125) | `if profile.weight is not None:` | Chạy nhánh thụt vào bên dưới khi `profile.weight` khác giá trị `None`. |
| [126](../ai-service/rag_app/energy_reference.py#L126) | `known_parts.append(f"cân nặng {display_decimal(Decimal(str(profile.weight)))} kg")` | Thêm một phần tử vào cuối danh sách bằng `known_parts.append(f'cân nặng {display_decimal(Decimal(str(profile.weight)))} kg')`. |
| [127](../ai-service/rag_app/energy_reference.py#L127) | `known = "Hồ sơ của bạn" + (f" đã ghi {', '.join(known_parts)}" if known_parts else…` | Lưu vào `known` `'Hồ sơ của bạn'` nối với `f" đã ghi {', '.join(known_parts)}" if known_parts else ''`. |
| [128–130](../ai-service/rag_app/energy_reference.py#L128) | `reason = ('Nguồn dùng cân nặng lý tưởng tính từ chiều cao, nên mình chưa thể tính…` | Lưu vào `reason` `'Nguồn dùng cân nặng lý tưởng tính từ chiều cao, nên mình chưa thể tí…` khi `profile.height` chính là `None`, ngược lại lấy `'Cần đầy đủ tuổi và xác nhận phạm vi người trưởng thành mắc đái tháo…`. |
| [131–132](../ai-service/rag_app/energy_reference.py#L131) | `return EnergyReferenceReply(known + ' nhưng còn thiếu ' + ', '.join(missing) + '.…` | Kết thúc hàm và trả đối tượng `EnergyReferenceReply(known + ' nhưng còn thiếu ' + ', '.join(missing) + '. ' + reason, 'needs_clari…`. |
| [133](../ai-service/rag_app/energy_reference.py#L133) | `if not MIN_HEIGHT_CM <= Decimal(str(profile.height)) <= MAX_HEIGHT_CM:` | Chạy nhánh thụt vào bên dưới khi điều kiện `MIN_HEIGHT_CM <= Decimal(str(profile.height)) <= MAX_HEIGHT_CM` sai. |
| [134–137](../ai-service/rag_app/energy_reference.py#L134) | `return EnergyReferenceReply(f'Hồ sơ của bạn đang ghi chiều cao {profile.height:g}…` | Kết thúc hàm và trả đối tượng `EnergyReferenceReply(f'Hồ sơ của bạn đang ghi chiều cao {profile.height:g} cm. Phép minh họa này ch…`. |
| [138](../ai-service/rag_app/energy_reference.py#L138) | `hits = verified_rule_hits(settings, chunks)` | Lưu vào `hits` kết quả của lời gọi `verified_rule_hits(settings, chunks)`. |
| [139](../ai-service/rag_app/energy_reference.py#L139) | `if not hits:` | Chạy nhánh thụt vào bên dưới khi `hits` rỗng hoặc sai theo cách Python đánh giá. |
| [140–141](../ai-service/rag_app/energy_reference.py#L140) | `return EnergyReferenceReply('Mình đã đọc hồ sơ của bạn, nhưng chưa xác minh được đ…` | Kết thúc hàm và trả đối tượng `EnergyReferenceReply('Mình đã đọc hồ sơ của bạn, nhưng chưa xác minh được đầy đủ nguồn BYT 2020 cho…`. |
| [142](../ai-service/rag_app/energy_reference.py#L142) | `result = calculate_reference_range(profile.height)` | Lưu vào `result` kết quả của lời gọi `calculate_reference_range(profile.height)`. |
| [143](../ai-service/rag_app/energy_reference.py#L143) | `low, high = [value.quantize(Decimal('1E1'), rounding=ROUND_HALF_UP) for value in (…` | Lưu vào `(low, high)` danh sách tạo từ giá trị `value.quantize(Decimal('1E1'), rounding=ROUND_HALF_UP)` khi duyệt `value` trong `(result.minimum_kcal, result.maximum_kcal)`. |
| [144](../ai-service/rag_app/energy_reference.py#L144) | `label = 'hồ sơ giả lập' if mock else 'hồ sơ của bạn'` | Lưu vào `label` `'hồ sơ giả lập'` khi `mock` có giá trị được Python coi là đúng, ngược lại lấy `'hồ sơ của bạn'`. |
| [145](../ai-service/rag_app/energy_reference.py#L145) | `version_label = f' phiên bản {version}' if mock else ''` | Lưu vào `version_label` `f' phiên bản {version}'` khi `mock` có giá trị được Python coi là đúng, ngược lại lấy `''`. |
| [146–153](../ai-service/rag_app/energy_reference.py#L146) | `answer = (f'Khoảng tham khảo khởi đầu theo công thức BYT 2020 là {low:.0f}–{high:.…` | Lưu vào `answer` chuỗi định dạng `f'Khoảng tham khảo khởi đầu theo công thức BYT 2020 là {low:.0f}–{high:.0f} kcal/ngày (làm tròn…` có chèn `low`, `high`, `label`, `version_label`, `display_decimal(result.height_m)`, `display_decimal(result.height_m)`, `display_decimal(result.height_m)`, `display_decimal(result.ideal_weight…`, `display_decimal(result.minimum_kcal)`, `display_decimal(result.maximum_kcal)`. |
| [154](../ai-service/rag_app/energy_reference.py#L154) | `return EnergyReferenceReply(answer, 'answered', hits)` | Kết thúc hàm và trả đối tượng `EnergyReferenceReply(answer, 'answered', hits)`. |

[Về tài liệu chính](../HUONG_DAN_BAO_VE_CHATBOT.md)

<a id="module-cooking_reference"></a>

## `cooking_reference.py`

Phần đầu khai báo nguồn cố định cho một số tình huống chế biến và bảo quản. Khi câu khớp, `cooking_reference_reply()` cung cấp nội dung giới hạn vào tình huống đó. Provider riêng cũng có thể phải sửa bản nháp theo kiểm soát chế biến.

[Mở file gốc](../ai-service/rag_app/cooking_reference.py) · 250 dòng trong bản được đọc.

[`uses_ground_meat`](#cooking_reference-l97) · [`direct_cooking_revision`](#cooking_reference-l104) · [`cooking_reference_reply`](#cooking_reference-l131)

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [1](../ai-service/rag_app/cooking_reference.py#L1) | `"""Quick cooking suggestions with reviewed food-handling instructions."""` | Ghi chú đặt đầu file, lớp hoặc hàm. Python có thể đọc nó như docstring. |
| [3](../ai-service/rag_app/cooking_reference.py#L3) | `import re` | Nạp `re` để dùng trong file này. |
| [5](../ai-service/rag_app/cooking_reference.py#L5) | `from rag_app.domain import Citation` | Lấy `Citation` từ [`domain.py`](../ai-service/rag_app/domain.py) để các đoạn bên dưới gọi trực tiếp. |
| [6](../ai-service/rag_app/cooking_reference.py#L6) | `from rag_app.retrieval import fold` | Lấy `fold` từ [`retrieval.py`](../ai-service/rag_app/retrieval.py) để các đoạn bên dưới gọi trực tiếp. |
| [8–11](../ai-service/rag_app/cooking_reference.py#L8) | `FSA_RICE_URL = ( "https://www.food.gov.uk/sites/default/files/media/document/"` | Lưu vào `FSA_RICE_URL` `'https://www.food.gov.uk/sites/default/files/media/document/sfbb-chin…`. |
| [12](../ai-service/rag_app/cooking_reference.py#L12) | `FDA_EGG_URL = "https://www.fda.gov/media/82227/download"` | Lưu vào `FDA_EGG_URL` `'https://www.fda.gov/media/82227/download'`. |
| [13](../ai-service/rag_app/cooking_reference.py#L13) | `USDA_MEAT_URL = "https://ask.fsis.usda.gov/article/What-is-a-safe-internal-tempera…` | Lưu vào `USDA_MEAT_URL` `'https://ask.fsis.usda.gov/article/What-is-a-safe-internal-temperatur…`. |
| [14–17](../ai-service/rag_app/cooking_reference.py#L14) | `PACKED_LUNCH_URL = ( "https://www.udel.edu/content/dam/udelImages/canr/pdfs/extens…` | Lưu vào `PACKED_LUNCH_URL` chuỗi bắt đầu bằng `'https://www.udel.edu/content/dam/udelImages/canr/pdfs/extension/fact…`. |
| [18](../ai-service/rag_app/cooking_reference.py#L18) | `CDC_PRODUCE_URL = "https://www.cdc.gov/cyclosporiasis/prevention/index.html"` | Lưu vào `CDC_PRODUCE_URL` `'https://www.cdc.gov/cyclosporiasis/prevention/index.html'`. |
| [19](../ai-service/rag_app/cooking_reference.py#L19) | `VCE_VEGETABLES_URL = "https://www.pubs.ext.vt.edu/content/pubs_ext_vt_edu/en/348/3…` | Lưu vào `VCE_VEGETABLES_URL` `'https://www.pubs.ext.vt.edu/content/pubs_ext_vt_edu/en/348/348-960/3…`. |
| [21–29](../ai-service/rag_app/cooking_reference.py#L21) | `FSA_RICE = Citation( id="C1", chunk_id="fsa-safe-rice", source_id="fsa-food-safety…` | Tạo trích dẫn dạng `Citation` cho một nguồn định trước, gồm mã, tiêu đề, đường mở và phạm vi liên quan. |
| [22](../ai-service/rag_app/cooking_reference.py#L22) | `id="C1", chunk_id="fsa-safe-rice", source_id="fsa-food-safety",` | ↳ Đưa tham số `id` vào cùng lời gọi. Giá trị là `'C1'`. |
| [22](../ai-service/rag_app/cooking_reference.py#L22) | `id="C1", chunk_id="fsa-safe-rice", source_id="fsa-food-safety",` | ↳ Đưa tham số `chunk_id` vào cùng lời gọi. Giá trị là `'fsa-safe-rice'`. |
| [22](../ai-service/rag_app/cooking_reference.py#L22) | `id="C1", chunk_id="fsa-safe-rice", source_id="fsa-food-safety",` | ↳ Đưa tham số `source_id` vào cùng lời gọi. Giá trị là `'fsa-food-safety'`. |
| [23](../ai-service/rag_app/cooking_reference.py#L23) | `title="Food Standards Agency — Safe Method: Rice", section="Cooling, storing and r…` | ↳ Đưa tham số `title` vào cùng lời gọi. Giá trị là `'Food Standards Agency — Safe Method: Rice'`. |
| [23](../ai-service/rag_app/cooking_reference.py#L23) | `title="Food Standards Agency — Safe Method: Rice", section="Cooling, storing and r…` | ↳ Đưa tham số `section` vào cùng lời gọi. Giá trị là `'Cooling, storing and reheating rice'`. |
| [24](../ai-service/rag_app/cooking_reference.py#L24) | `pdf_pages=[1, 2], printed_pages=[], source_url=FSA_RICE_URL, document_url=FSA_RICE…` | ↳ Đưa tham số `pdf_pages` vào cùng lời gọi. Giá trị là danh sách `[1, 2]`. |
| [24](../ai-service/rag_app/cooking_reference.py#L24) | `pdf_pages=[1, 2], printed_pages=[], source_url=FSA_RICE_URL, document_url=FSA_RICE…` | ↳ Đưa tham số `printed_pages` vào cùng lời gọi. Giá trị là danh sách rỗng. |
| [24](../ai-service/rag_app/cooking_reference.py#L24) | `pdf_pages=[1, 2], printed_pages=[], source_url=FSA_RICE_URL, document_url=FSA_RICE…` | ↳ Đưa tham số `source_url` vào cùng lời gọi. Giá trị là `FSA_RICE_URL`. |
| [24](../ai-service/rag_app/cooking_reference.py#L24) | `pdf_pages=[1, 2], printed_pages=[], source_url=FSA_RICE_URL, document_url=FSA_RICE…` | ↳ Đưa tham số `document_url` vào cùng lời gọi. Giá trị là `FSA_RICE_URL`. |
| [25](../ai-service/rag_app/cooking_reference.py#L25) | `year=2026, version="Đoạn hướng dẫn đối chiếu ngày 17/11/2026",` | ↳ Đưa tham số `year` vào cùng lời gọi. Giá trị là `2026`. |
| [25](../ai-service/rag_app/cooking_reference.py#L25) | `year=2026, version="Đoạn hướng dẫn đối chiếu ngày 17/11/2026",` | ↳ Đưa tham số `version` vào cùng lời gọi. Giá trị là `'Đoạn hướng dẫn đối chiếu ngày 17/11/2026'`. |
| [26–27](../ai-service/rag_app/cooking_reference.py#L26) | `quote="Làm nguội cơm nhanh, trong vòng một giờ, rồi đậy kín và cất trong tủ lạnh. "` | ↳ Đưa tham số `quote` vào cùng lời gọi. Giá trị là chuỗi bắt đầu bằng `'Làm nguội cơm nhanh, trong vòng một giờ, rồi đậy kín và cất trong tủ…`. |
| [28](../ai-service/rag_app/cooking_reference.py#L28) | `document_format="pdf", locators=["Safe Method: Rice"],` | ↳ Đưa tham số `document_format` vào cùng lời gọi. Giá trị là `'pdf'`. |
| [28](../ai-service/rag_app/cooking_reference.py#L28) | `document_format="pdf", locators=["Safe Method: Rice"],` | ↳ Đưa tham số `locators` vào cùng lời gọi. Giá trị là danh sách `['Safe Method: Rice']`. |
| [30–38](../ai-service/rag_app/cooking_reference.py#L30) | `FDA_EGG = Citation( id="C1", chunk_id="fda-cook-eggs", source_id="fda-egg-safety",` | Lưu vào `FDA_EGG` đối tượng `Citation(id='C1', chunk_id='fda-cook-eggs', source_id='fda-egg-safety', title='FDA — What You Need…`. |
| [31](../ai-service/rag_app/cooking_reference.py#L31) | `id="C1", chunk_id="fda-cook-eggs", source_id="fda-egg-safety",` | ↳ Đưa tham số `id` vào cùng lời gọi. Giá trị là `'C1'`. |
| [31](../ai-service/rag_app/cooking_reference.py#L31) | `id="C1", chunk_id="fda-cook-eggs", source_id="fda-egg-safety",` | ↳ Đưa tham số `chunk_id` vào cùng lời gọi. Giá trị là `'fda-cook-eggs'`. |
| [31](../ai-service/rag_app/cooking_reference.py#L31) | `id="C1", chunk_id="fda-cook-eggs", source_id="fda-egg-safety",` | ↳ Đưa tham số `source_id` vào cùng lời gọi. Giá trị là `'fda-egg-safety'`. |
| [32](../ai-service/rag_app/cooking_reference.py#L32) | `title="FDA — What You Need to Know About Egg Safety", section="Preparing",` | ↳ Đưa tham số `title` vào cùng lời gọi. Giá trị là `'FDA — What You Need to Know About Egg Safety'`. |
| [32](../ai-service/rag_app/cooking_reference.py#L32) | `title="FDA — What You Need to Know About Egg Safety", section="Preparing",` | ↳ Đưa tham số `section` vào cùng lời gọi. Giá trị là `'Preparing'`. |
| [33](../ai-service/rag_app/cooking_reference.py#L33) | `pdf_pages=[2, 4], printed_pages=[], source_url=FDA_EGG_URL, document_url=FDA_EGG_U…` | ↳ Đưa tham số `pdf_pages` vào cùng lời gọi. Giá trị là danh sách `[2, 4]`. |
| [33](../ai-service/rag_app/cooking_reference.py#L33) | `pdf_pages=[2, 4], printed_pages=[], source_url=FDA_EGG_URL, document_url=FDA_EGG_U…` | ↳ Đưa tham số `printed_pages` vào cùng lời gọi. Giá trị là danh sách rỗng. |
| [33](../ai-service/rag_app/cooking_reference.py#L33) | `pdf_pages=[2, 4], printed_pages=[], source_url=FDA_EGG_URL, document_url=FDA_EGG_U…` | ↳ Đưa tham số `source_url` vào cùng lời gọi. Giá trị là `FDA_EGG_URL`. |
| [33](../ai-service/rag_app/cooking_reference.py#L33) | `pdf_pages=[2, 4], printed_pages=[], source_url=FDA_EGG_URL, document_url=FDA_EGG_U…` | ↳ Đưa tham số `document_url` vào cùng lời gọi. Giá trị là `FDA_EGG_URL`. |
| [34](../ai-service/rag_app/cooking_reference.py#L34) | `year=2022, version="May 2022",` | ↳ Đưa tham số `year` vào cùng lời gọi. Giá trị là `2022`. |
| [34](../ai-service/rag_app/cooking_reference.py#L34) | `year=2022, version="May 2022",` | ↳ Đưa tham số `version` vào cùng lời gọi. Giá trị là `'May 2022'`. |
| [35–36](../ai-service/rag_app/cooking_reference.py#L35) | `quote="Nấu trứng đến khi lòng trắng và lòng đỏ đông lại. Nấu chín kỹ món có trứng.…` | ↳ Đưa tham số `quote` vào cùng lời gọi. Giá trị là chuỗi bắt đầu bằng `'Nấu trứng đến khi lòng trắng và lòng đỏ đông lại. Nấu chín kỹ món có…`. |
| [37](../ai-service/rag_app/cooking_reference.py#L37) | `document_format="pdf", locators=["Preparing", "Safe Food Handling / Cook"],` | ↳ Đưa tham số `document_format` vào cùng lời gọi. Giá trị là `'pdf'`. |
| [37](../ai-service/rag_app/cooking_reference.py#L37) | `document_format="pdf", locators=["Preparing", "Safe Food Handling / Cook"],` | ↳ Đưa tham số `locators` vào cùng lời gọi. Giá trị là danh sách `['Preparing', 'Safe Food Handling / Cook']`. |
| [39–47](../ai-service/rag_app/cooking_reference.py#L39) | `USDA_GROUND_MEAT = Citation( id="C1", chunk_id="usda-ground-meat-temperature", sou…` | Lưu vào `USDA_GROUND_MEAT` đối tượng `Citation(id='C1', chunk_id='usda-ground-meat-temperature', source_id='usda-fsis-food-safety', title…`. |
| [40](../ai-service/rag_app/cooking_reference.py#L40) | `id="C1", chunk_id="usda-ground-meat-temperature", source_id="usda-fsis-food-safety…` | ↳ Đưa tham số `id` vào cùng lời gọi. Giá trị là `'C1'`. |
| [40](../ai-service/rag_app/cooking_reference.py#L40) | `id="C1", chunk_id="usda-ground-meat-temperature", source_id="usda-fsis-food-safety…` | ↳ Đưa tham số `chunk_id` vào cùng lời gọi. Giá trị là `'usda-ground-meat-temperature'`. |
| [40](../ai-service/rag_app/cooking_reference.py#L40) | `id="C1", chunk_id="usda-ground-meat-temperature", source_id="usda-fsis-food-safety…` | ↳ Đưa tham số `source_id` vào cùng lời gọi. Giá trị là `'usda-fsis-food-safety'`. |
| [41](../ai-service/rag_app/cooking_reference.py#L41) | `title="USDA FSIS - Safe Internal Temperature for Cooking Meat and Poultry",` | ↳ Đưa tham số `title` vào cùng lời gọi. Giá trị là `'USDA FSIS - Safe Internal Temperature for Cooking Meat and Poultry'`. |
| [42](../ai-service/rag_app/cooking_reference.py#L42) | `section="Safe internal temperatures", pdf_pages=[], printed_pages=[],` | ↳ Đưa tham số `section` vào cùng lời gọi. Giá trị là `'Safe internal temperatures'`. |
| [42](../ai-service/rag_app/cooking_reference.py#L42) | `section="Safe internal temperatures", pdf_pages=[], printed_pages=[],` | ↳ Đưa tham số `pdf_pages` vào cùng lời gọi. Giá trị là danh sách rỗng. |
| [42](../ai-service/rag_app/cooking_reference.py#L42) | `section="Safe internal temperatures", pdf_pages=[], printed_pages=[],` | ↳ Đưa tham số `printed_pages` vào cùng lời gọi. Giá trị là danh sách rỗng. |
| [43](../ai-service/rag_app/cooking_reference.py#L43) | `source_url=USDA_MEAT_URL, document_url=USDA_MEAT_URL, year=2024, version="Septembe…` | ↳ Đưa tham số `source_url` vào cùng lời gọi. Giá trị là `USDA_MEAT_URL`. |
| [43](../ai-service/rag_app/cooking_reference.py#L43) | `source_url=USDA_MEAT_URL, document_url=USDA_MEAT_URL, year=2024, version="Septembe…` | ↳ Đưa tham số `document_url` vào cùng lời gọi. Giá trị là `USDA_MEAT_URL`. |
| [43](../ai-service/rag_app/cooking_reference.py#L43) | `source_url=USDA_MEAT_URL, document_url=USDA_MEAT_URL, year=2024, version="Septembe…` | ↳ Đưa tham số `year` vào cùng lời gọi. Giá trị là `2024`. |
| [43](../ai-service/rag_app/cooking_reference.py#L43) | `source_url=USDA_MEAT_URL, document_url=USDA_MEAT_URL, year=2024, version="Septembe…` | ↳ Đưa tham số `version` vào cùng lời gọi. Giá trị là `'September 4, 2024'`. |
| [44–45](../ai-service/rag_app/cooking_reference.py#L44) | `quote="Nấu thịt bò, heo, cừu và bê xay đến nhiệt độ bên trong 160 °F (71,1 °C). "` | ↳ Đưa tham số `quote` vào cùng lời gọi. Giá trị là chuỗi bắt đầu bằng `'Nấu thịt bò, heo, cừu và bê xay đến nhiệt độ bên trong 160 °F (71,1…`. |
| [46](../ai-service/rag_app/cooking_reference.py#L46) | `document_format="curated", locators=["Knowledge Article"],` | ↳ Đưa tham số `document_format` vào cùng lời gọi. Giá trị là `'curated'`. |
| [46](../ai-service/rag_app/cooking_reference.py#L46) | `document_format="curated", locators=["Knowledge Article"],` | ↳ Đưa tham số `locators` vào cùng lời gọi. Giá trị là danh sách `['Knowledge Article']`. |
| [48–51](../ai-service/rag_app/cooking_reference.py#L48) | `GROUND_MEAT_TEMPERATURE = ( "Nếu dùng thịt xay sống, đo nhiệt độ ở phần thịt bằng…` | Lưu vào `GROUND_MEAT_TEMPERATURE` chuỗi bắt đầu bằng `'Nếu dùng thịt xay sống, đo nhiệt độ ở phần thịt bằng nhiệt kế thực p…`. |
| [52–62](../ai-service/rag_app/cooking_reference.py#L52) | `PACKED_LUNCH = Citation( id="C1", chunk_id="udel-packed-lunch", source_id="udel-fo…` | Lưu vào `PACKED_LUNCH` đối tượng `Citation(id='C1', chunk_id='udel-packed-lunch', source_id='udel-food-safety', title='University of…`. |
| [53](../ai-service/rag_app/cooking_reference.py#L53) | `id="C1", chunk_id="udel-packed-lunch", source_id="udel-food-safety",` | ↳ Đưa tham số `id` vào cùng lời gọi. Giá trị là `'C1'`. |
| [53](../ai-service/rag_app/cooking_reference.py#L53) | `id="C1", chunk_id="udel-packed-lunch", source_id="udel-food-safety",` | ↳ Đưa tham số `chunk_id` vào cùng lời gọi. Giá trị là `'udel-packed-lunch'`. |
| [53](../ai-service/rag_app/cooking_reference.py#L53) | `id="C1", chunk_id="udel-packed-lunch", source_id="udel-food-safety",` | ↳ Đưa tham số `source_id` vào cùng lời gọi. Giá trị là `'udel-food-safety'`. |
| [54](../ai-service/rag_app/cooking_reference.py#L54) | `title="University of Delaware Cooperative Extension — Safe Brown Bag Lunches",` | ↳ Đưa tham số `title` vào cùng lời gọi. Giá trị là `'University of Delaware Cooperative Extension — Safe Brown Bag Lunche…`. |
| [55](../ai-service/rag_app/cooking_reference.py#L55) | `section="Pack Cold / Pack Without Temp Control",` | ↳ Đưa tham số `section` vào cùng lời gọi. Giá trị là `'Pack Cold / Pack Without Temp Control'`. |
| [56](../ai-service/rag_app/cooking_reference.py#L56) | `pdf_pages=[1], printed_pages=[], source_url=PACKED_LUNCH_URL, document_url=PACKED_…` | ↳ Đưa tham số `pdf_pages` vào cùng lời gọi. Giá trị là danh sách `[1]`. |
| [56](../ai-service/rag_app/cooking_reference.py#L56) | `pdf_pages=[1], printed_pages=[], source_url=PACKED_LUNCH_URL, document_url=PACKED_…` | ↳ Đưa tham số `printed_pages` vào cùng lời gọi. Giá trị là danh sách rỗng. |
| [56](../ai-service/rag_app/cooking_reference.py#L56) | `pdf_pages=[1], printed_pages=[], source_url=PACKED_LUNCH_URL, document_url=PACKED_…` | ↳ Đưa tham số `source_url` vào cùng lời gọi. Giá trị là `PACKED_LUNCH_URL`. |
| [56](../ai-service/rag_app/cooking_reference.py#L56) | `pdf_pages=[1], printed_pages=[], source_url=PACKED_LUNCH_URL, document_url=PACKED_…` | ↳ Đưa tham số `document_url` vào cùng lời gọi. Giá trị là `PACKED_LUNCH_URL`. |
| [57](../ai-service/rag_app/cooking_reference.py#L57) | `year=2026, version="Đoạn hướng dẫn đối chiếu ngày 17/11/2026",` | ↳ Đưa tham số `year` vào cùng lời gọi. Giá trị là `2026`. |
| [57](../ai-service/rag_app/cooking_reference.py#L57) | `year=2026, version="Đoạn hướng dẫn đối chiếu ngày 17/11/2026",` | ↳ Đưa tham số `version` vào cùng lời gọi. Giá trị là `'Đoạn hướng dẫn đối chiếu ngày 17/11/2026'`. |
| [58–60](../ai-service/rag_app/cooking_reference.py#L58) | `quote="Giữ lạnh thực phẩm dễ hỏng bằng túi cách nhiệt có đá hoặc túi gel đông lạnh…` | ↳ Đưa tham số `quote` vào cùng lời gọi. Giá trị là chuỗi bắt đầu bằng `'Giữ lạnh thực phẩm dễ hỏng bằng túi cách nhiệt có đá hoặc túi gel đô…`. |
| [61](../ai-service/rag_app/cooking_reference.py#L61) | `document_format="pdf", locators=["Pack Cold", "Pack Without Temp Control"],` | ↳ Đưa tham số `document_format` vào cùng lời gọi. Giá trị là `'pdf'`. |
| [61](../ai-service/rag_app/cooking_reference.py#L61) | `document_format="pdf", locators=["Pack Cold", "Pack Without Temp Control"],` | ↳ Đưa tham số `locators` vào cùng lời gọi. Giá trị là danh sách `['Pack Cold', 'Pack Without Temp Control']`. |
| [63–69](../ai-service/rag_app/cooking_reference.py#L63) | `CDC_PRODUCE = Citation( id="C1", chunk_id="cdc-cut-produce-refrigeration", source_…` | Lưu vào `CDC_PRODUCE` đối tượng `Citation(id='C1', chunk_id='cdc-cut-produce-refrigeration', source_id='cdc-produce-safety', title='…`. |
| [64](../ai-service/rag_app/cooking_reference.py#L64) | `id="C1", chunk_id="cdc-cut-produce-refrigeration", source_id="cdc-produce-safety",` | ↳ Đưa tham số `id` vào cùng lời gọi. Giá trị là `'C1'`. |
| [64](../ai-service/rag_app/cooking_reference.py#L64) | `id="C1", chunk_id="cdc-cut-produce-refrigeration", source_id="cdc-produce-safety",` | ↳ Đưa tham số `chunk_id` vào cùng lời gọi. Giá trị là `'cdc-cut-produce-refrigeration'`. |
| [64](../ai-service/rag_app/cooking_reference.py#L64) | `id="C1", chunk_id="cdc-cut-produce-refrigeration", source_id="cdc-produce-safety",` | ↳ Đưa tham số `source_id` vào cùng lời gọi. Giá trị là `'cdc-produce-safety'`. |
| [65](../ai-service/rag_app/cooking_reference.py#L65) | `title="CDC - Preventing Cyclosporiasis", section="Refrigerate produce as soon as p…` | ↳ Đưa tham số `title` vào cùng lời gọi. Giá trị là `'CDC - Preventing Cyclosporiasis'`. |
| [65](../ai-service/rag_app/cooking_reference.py#L65) | `title="CDC - Preventing Cyclosporiasis", section="Refrigerate produce as soon as p…` | ↳ Đưa tham số `section` vào cùng lời gọi. Giá trị là `'Refrigerate produce as soon as possible'`. |
| [66](../ai-service/rag_app/cooking_reference.py#L66) | `pdf_pages=[], printed_pages=[], source_url=CDC_PRODUCE_URL, document_url=CDC_PRODU…` | ↳ Đưa tham số `pdf_pages` vào cùng lời gọi. Giá trị là danh sách rỗng. |
| [66](../ai-service/rag_app/cooking_reference.py#L66) | `pdf_pages=[], printed_pages=[], source_url=CDC_PRODUCE_URL, document_url=CDC_PRODU…` | ↳ Đưa tham số `printed_pages` vào cùng lời gọi. Giá trị là danh sách rỗng. |
| [66](../ai-service/rag_app/cooking_reference.py#L66) | `pdf_pages=[], printed_pages=[], source_url=CDC_PRODUCE_URL, document_url=CDC_PRODU…` | ↳ Đưa tham số `source_url` vào cùng lời gọi. Giá trị là `CDC_PRODUCE_URL`. |
| [66](../ai-service/rag_app/cooking_reference.py#L66) | `pdf_pages=[], printed_pages=[], source_url=CDC_PRODUCE_URL, document_url=CDC_PRODU…` | ↳ Đưa tham số `document_url` vào cùng lời gọi. Giá trị là `CDC_PRODUCE_URL`. |
| [67](../ai-service/rag_app/cooking_reference.py#L67) | `year=2026, version="September 11, 2026", document_format="curated", locators=["Act…` | ↳ Đưa tham số `year` vào cùng lời gọi. Giá trị là `2026`. |
| [67](../ai-service/rag_app/cooking_reference.py#L67) | `year=2026, version="September 11, 2026", document_format="curated", locators=["Act…` | ↳ Đưa tham số `version` vào cùng lời gọi. Giá trị là `'September 11, 2026'`. |
| [67](../ai-service/rag_app/cooking_reference.py#L67) | `year=2026, version="September 11, 2026", document_format="curated", locators=["Act…` | ↳ Đưa tham số `document_format` vào cùng lời gọi. Giá trị là `'curated'`. |
| [67](../ai-service/rag_app/cooking_reference.py#L67) | `year=2026, version="September 11, 2026", document_format="curated", locators=["Act…` | ↳ Đưa tham số `locators` vào cùng lời gọi. Giá trị là danh sách `['Actions to take']`. |
| [68](../ai-service/rag_app/cooking_reference.py#L68) | `quote="Bảo quản lạnh rau củ quả đã cắt, gọt vỏ hoặc nấu chín càng sớm càng tốt.",` | ↳ Đưa tham số `quote` vào cùng lời gọi. Giá trị là `'Bảo quản lạnh rau củ quả đã cắt, gọt vỏ hoặc nấu chín càng sớm càng…`. |
| [70–78](../ai-service/rag_app/cooking_reference.py#L70) | `VCE_VEGETABLES = Citation( id="C2", chunk_id="vce-vegetable-storage", source_id="v…` | Lưu vào `VCE_VEGETABLES` đối tượng `Citation(id='C2', chunk_id='vce-vegetable-storage', source_id='vce-food-storage', title='Virginia C…`. |
| [71](../ai-service/rag_app/cooking_reference.py#L71) | `id="C2", chunk_id="vce-vegetable-storage", source_id="vce-food-storage",` | ↳ Đưa tham số `id` vào cùng lời gọi. Giá trị là `'C2'`. |
| [71](../ai-service/rag_app/cooking_reference.py#L71) | `id="C2", chunk_id="vce-vegetable-storage", source_id="vce-food-storage",` | ↳ Đưa tham số `chunk_id` vào cùng lời gọi. Giá trị là `'vce-vegetable-storage'`. |
| [71](../ai-service/rag_app/cooking_reference.py#L71) | `id="C2", chunk_id="vce-vegetable-storage", source_id="vce-food-storage",` | ↳ Đưa tham số `source_id` vào cùng lời gọi. Giá trị là `'vce-food-storage'`. |
| [72](../ai-service/rag_app/cooking_reference.py#L72) | `title="Virginia Cooperative Extension - Food Storage Guidelines for Consumers",` | ↳ Đưa tham số `title` vào cùng lời gọi. Giá trị là `'Virginia Cooperative Extension - Food Storage Guidelines for Consume…`. |
| [73](../ai-service/rag_app/cooking_reference.py#L73) | `section="Table 5. Recommendations for storing vegetables", pdf_pages=[], printed_p…` | ↳ Đưa tham số `section` vào cùng lời gọi. Giá trị là `'Table 5. Recommendations for storing vegetables'`. |
| [73](../ai-service/rag_app/cooking_reference.py#L73) | `section="Table 5. Recommendations for storing vegetables", pdf_pages=[], printed_p…` | ↳ Đưa tham số `pdf_pages` vào cùng lời gọi. Giá trị là danh sách rỗng. |
| [73](../ai-service/rag_app/cooking_reference.py#L73) | `section="Table 5. Recommendations for storing vegetables", pdf_pages=[], printed_p…` | ↳ Đưa tham số `printed_pages` vào cùng lời gọi. Giá trị là danh sách rỗng. |
| [74](../ai-service/rag_app/cooking_reference.py#L74) | `source_url=VCE_VEGETABLES_URL, document_url=VCE_VEGETABLES_URL,` | ↳ Đưa tham số `source_url` vào cùng lời gọi. Giá trị là `VCE_VEGETABLES_URL`. |
| [74](../ai-service/rag_app/cooking_reference.py#L74) | `source_url=VCE_VEGETABLES_URL, document_url=VCE_VEGETABLES_URL,` | ↳ Đưa tham số `document_url` vào cùng lời gọi. Giá trị là `VCE_VEGETABLES_URL`. |
| [75](../ai-service/rag_app/cooking_reference.py#L75) | `year=2025, version="October 31, 2025", document_format="curated", locators=["Table…` | ↳ Đưa tham số `year` vào cùng lời gọi. Giá trị là `2025`. |
| [75](../ai-service/rag_app/cooking_reference.py#L75) | `year=2025, version="October 31, 2025", document_format="curated", locators=["Table…` | ↳ Đưa tham số `version` vào cùng lời gọi. Giá trị là `'October 31, 2025'`. |
| [75](../ai-service/rag_app/cooking_reference.py#L75) | `year=2025, version="October 31, 2025", document_format="curated", locators=["Table…` | ↳ Đưa tham số `document_format` vào cùng lời gọi. Giá trị là `'curated'`. |
| [75](../ai-service/rag_app/cooking_reference.py#L75) | `year=2025, version="October 31, 2025", document_format="curated", locators=["Table…` | ↳ Đưa tham số `locators` vào cùng lời gọi. Giá trị là danh sách `['Table 5']`. |
| [76–77](../ai-service/rag_app/cooking_reference.py#L76) | `quote="Bảng khuyến nghị cất lạnh bông cải xanh, bắp cải và cà rốt. Trong ba loại,…` | ↳ Đưa tham số `quote` vào cùng lời gọi. Giá trị là chuỗi bắt đầu bằng `'Bảng khuyến nghị cất lạnh bông cải xanh, bắp cải và cà rốt. Trong ba…`. |
| [79–81](../ai-service/rag_app/cooking_reference.py#L79) | `COOKING_SOURCE_IDS = {source.source_id for source in (` | Gom mã các nguồn chế biến. `service.py` dùng nhóm mã này để đánh dấu ngữ cảnh gợi ý chế biến của lượt trước. |
| [84](../ai-service/rag_app/cooking_reference.py#L84) | `GROUND_MEAT = r"(?:thit(?: (?:bo\|heo\|lon\|ga\|vit\|gia cam\|cuu\|be))?\|bo\|heo\|lon\|ga\|vi…` | Lưu vào `GROUND_MEAT` chuỗi bắt đầu bằng `'(?:thit(?: (?:bo\|heo\|lon\|ga\|vit\|gia cam\|cuu\|be))?\|bo\|heo\|lon\|ga\|vit\|…`. |
| [85–90](../ai-service/rag_app/cooking_reference.py#L85) | `COOK_GROUND_MEAT = re.compile( rf"\b(?:nau\|xao\|luoc\|hap\|rim\|om\|rang) (?:het \|phan…` | Lưu vào `COOK_GROUND_MEAT` mẫu nhận dạng được chuẩn bị để dùng lại qua `re.compile(f'\\b(?:nau\|xao\|luoc\|hap\|rim\|om\|rang) (?:het \|phan )?(?:{GROUND_MEAT}\|thit) (?:(?:cho\|de…`. |
| [91](../ai-service/rag_app/cooking_reference.py#L91) | `ONION = r"hanh(?: (?:tay\|la\|tim\|cu\|kho\|phi))?"` | Lưu vào `ONION` `'hanh(?: (?:tay\|la\|tim\|cu\|kho\|phi))?'`. |
| [92](../ai-service/rag_app/cooking_reference.py#L92) | `ONION_RESTRICTION = re.compile(rf"\b(?:khong (?:the )?(?:an\|dung\|bo)(?: duoc)?\|tra…` | Lưu vào `ONION_RESTRICTION` mẫu nhận dạng được chuẩn bị để dùng lại qua `re.compile(f'\\b(?:khong (?:the )?(?:an\|dung\|bo)(?: duoc)?\|tranh\|kieng\|di ung(?: voi)?) +{ONION}\\b…`. |
| [93–94](../ai-service/rag_app/cooking_reference.py#L93) | `COLD_TRAVEL = re.compile(r"\b(?:mang\|dem\|chuan bi)\b.*\b(?:di lam\|van phong\|bua tr…` | Lưu vào `COLD_TRAVEL` mẫu nhận dạng được chuẩn bị để dùng lại qua `re.compile('\\b(?:mang\|dem\|chuan bi)\\b.*\\b(?:di lam\|van phong\|bua trua\|com hop)\\b.*\\b(?:khong c…`. |

<a id="cooking_reference-l97"></a>

### `uses_ground_meat` ở dòng 97

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [97](../ai-service/rag_app/cooking_reference.py#L97) | `def uses_ground_meat(text):` | Nhận diện một câu có nhắc đến thịt xay để luồng kiểm bản gợi ý áp được điều kiện phù hợp. Khai báo hàm `uses_ground_meat()`. Đầu vào gồm `text`. |
| [98](../ai-service/rag_app/cooking_reference.py#L98) | `q = fold(text)` | Lưu vào `q` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(text)`. |
| [99–101](../ai-service/rag_app/cooking_reference.py#L99) | `return bool(re.search(r"\b(?:nau\|xao\|luoc\|hap\|rim\|om\|rang\|cho\|tron\|them\|dung)\b",…` | Kết thúc hàm và trả kết quả đổi giá trị thành đúng hoặc sai qua `bool(re.search('\\b(?:nau\|xao\|luoc\|hap\|rim\|om\|rang\|cho\|tron\|them\|dung)\\b', q) and re.search(f'\\b{…`. |

<a id="cooking_reference-l104"></a>

### `direct_cooking_revision` ở dòng 104

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [104](../ai-service/rag_app/cooking_reference.py#L104) | `def direct_cooking_revision(text, question, history):` | Rà bản trả lời trực tiếp trong bối cảnh câu hỏi và lượt trước. Hàm có thể đề xuất chỉnh đáp án nếu diễn đạt thiếu bước quan trọng hoặc vướng nguyên liệu cần tránh. Khai báo hàm `direct_cooking_revision()`. Đầu vào gồm `text`, `question`, `history` là các lượt chat trước. |
| [105](../ai-service/rag_app/cooking_reference.py#L105) | `q = fold(text)` | Lưu vào `q` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(text)`. |
| [106](../ai-service/rag_app/cooking_reference.py#L106) | `user_topic = " ".join(fold(turn) for turn in [question, *(t["question"] for t in h…` | Lưu vào `user_topic` kết quả nối các chuỗi bằng dấu phân cách đã chọn qua `' '.join((fold(turn) for turn in [question, *(t['question'] for t in history)]))`. |
| [107](../ai-service/rag_app/cooking_reference.py#L107) | `meat = r"\b(?:thit\|tom\|hai san\|xuong\|nuoc dung (?:ga\|bo\|heo)\|nuoc mam)\b"` | Lưu vào `meat` `'\\b(?:thit\|tom\|hai san\|xuong\|nuoc dung (?:ga\|bo\|heo)\|nuoc mam)\\b'`. |
| [108](../ai-service/rag_app/cooking_reference.py#L108) | `if re.search(r"\bcanh rau\b", user_topic) and not re.search(meat, user_topic) and…` | Chạy nhánh thụt vào bên dưới khi `user_topic` có đoạn khớp mẫu `'\\bcanh rau\\b'` và `re.search(meat, user_topic)` rỗng hoặc sai theo cách Python đánh giá và `q` có đoạn khớp mẫu `meat`. |
| [109](../ai-service/rag_app/cooking_reference.py#L109) | `return "Người dùng hỏi canh rau. Chỉ dùng rau và gia vị, không thêm thịt, hải sản…` | Kết thúc hàm và trả `'Người dùng hỏi canh rau. Chỉ dùng rau và gia vị, không thêm thịt, hả…`. |
| [110](../ai-service/rag_app/cooking_reference.py#L110) | `if uses_ground_meat(text) and not COOK_GROUND_MEAT.search(q):` | Chạy nhánh thụt vào bên dưới khi `uses_ground_meat(text)` cho kết quả đúng hoặc tìm được dữ liệu và `COOK_GROUND_MEAT.search(q)` rỗng hoặc sai theo cách Python đánh giá. |
| [111–112](../ai-service/rag_app/cooking_reference.py#L111) | `return ("Nếu dùng thịt băm/xay sống, ghi rõ bước nấu chín kỹ thịt trước khi ăn. "` | Kết thúc hàm và trả chuỗi bắt đầu bằng `'Nếu dùng thịt băm/xay sống, ghi rõ bước nấu chín kỹ thịt trước khi ă…`. |
| [113–115](../ai-service/rag_app/cooking_reference.py#L113) | `if (re.search(r"\b(?:uc ga\|thit ga\|ga (?:da nau\|luoc\|ap chao))\b", q)` | Chạy nhánh thụt vào bên dưới khi `q` có đoạn khớp mẫu `'\\b(?:uc ga\|thit ga\|ga (?:da nau\|luoc\|ap chao))\\b'` và `any((COLD_TRAVEL.search(fold(turn)) for turn in [question, *(t['quest…` cho kết quả đúng hoặc tìm được dữ liệu và `re.search('\\b(?:da gel\|tui giu nhiet\|tui cach nhiet\|giu lanh)\\b', q)` rỗng hoặc sai theo cách Python đánh giá. |
| [116–117](../ai-service/rag_app/cooking_reference.py#L116) | `return ("Với phần gà mang đi ăn nguội, thêm cách để nguội rồi cất lạnh, "` | Kết thúc hàm và trả chuỗi bắt đầu bằng `'Với phần gà mang đi ăn nguội, thêm cách để nguội rồi cất lạnh, đóng…`. |
| [118](../ai-service/rag_app/cooking_reference.py#L118) | `if re.search(r"\btỏi\b", text, re.IGNORECASE):` | Chạy nhánh thụt vào bên dưới khi `text` có đoạn khớp mẫu `'\\btỏi\\b'`. |
| [119](../ai-service/rag_app/cooking_reference.py#L119) | `for user_turn in [question, *(turn['question'] for turn in reversed(history))]:` | Lần lượt lấy `user_turn` từ `[question, *(turn['question'] for turn in reversed(history))]` và chạy cùng khối lệnh cho mỗi lượt. |
| [120](../ai-service/rag_app/cooking_reference.py#L120) | `turn = fold(user_turn)` | Lưu vào `turn` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(user_turn)`. |
| [121–123](../ai-service/rag_app/cooking_reference.py#L121) | `if re.search(r"\b(?:van \|co the )?(?:an\|dung) duoc toi\b", turn) and not re.search(` | Chạy nhánh thụt vào bên dưới khi `turn` có đoạn khớp mẫu `'\\b(?:van \|co the )?(?:an\|dung) duoc toi\\b'` và `re.search('\\bkhong (?:the )?(?:an\|dung) duoc toi\\b', turn)` rỗng hoặc sai theo cách Python đánh giá. |
| [124](../ai-service/rag_app/cooking_reference.py#L124) | `break` | Thoát vòng lặp đang chứa lệnh này. |
| [125](../ai-service/rag_app/cooking_reference.py#L125) | `if ONION_RESTRICTION.search(turn):` | Chạy nhánh thụt vào bên dưới khi `ONION_RESTRICTION.search(turn)` cho kết quả đúng hoặc tìm được dữ liệu. |
| [126–127](../ai-service/rag_app/cooking_reference.py#L126) | `return ("Người dùng tránh hành và chưa xác nhận dùng được tỏi. "` | Kết thúc hàm và trả chuỗi bắt đầu bằng `'Người dùng tránh hành và chưa xác nhận dùng được tỏi. Gợi ý rau thơm…`. |
| [128](../ai-service/rag_app/cooking_reference.py#L128) | `return ""` | Kết thúc hàm và trả `''`. |

<a id="cooking_reference-l131"></a>

### `cooking_reference_reply` ở dòng 131

| Dòng gốc | Dấu hiệu nhận ra dòng | Giải thích |
| --- | --- | --- |
| [131](../ai-service/rag_app/cooking_reference.py#L131) | `def cooking_reference_reply(message, profile, *, followup=False):` | Thử các quy tắc cục bộ cho câu chế biến, xét cả hồ sơ khi liên quan. Nếu tìm được trường hợp khớp, trả nội dung cùng nguồn của quy tắc đó. Khai báo hàm `cooking_reference_reply()`. Đầu vào gồm `message`, `profile` là hồ sơ người dùng, `followup`. |
| [132](../ai-service/rag_app/cooking_reference.py#L132) | `q = fold(message)` | Lưu vào `q` kết quả đổi thành chữ thường và bỏ dấu tiếng Việt để dễ so mẫu qua `fold(message)`. |
| [133–134](../ai-service/rag_app/cooking_reference.py#L133) | `# Open-ended recipe suggestions go through the regular route when there` | Chú thích của tác giả cho đoạn gần đó. Python bỏ qua các dòng bắt đầu bằng `#`. |
| [135–136](../ai-service/rag_app/cooking_reference.py#L135) | `if profile and (profile.allergies or profile.restricted_ingredients or profile.pre…` | Chạy nhánh thụt vào bên dưới khi `profile` có giá trị được Python coi là đúng và (`profile.allergies` có giá trị được Python coi là đúng hoặc `profile.restricted_ingredients` có giá trị được Python coi là đúng hoặc `profile.preferences` có giá trị được Python coi là đúng hoặc `profile.excluded_ingredient_ids` có giá trị được Python coi là đúng). |
| [137](../ai-service/rag_app/cooking_reference.py#L137) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [138–140](../ai-service/rag_app/cooking_reference.py#L138) | `if (re.search(r"\bdua (?:leo\|chuot)\b", q) and re.search(r"\bde chung\b", q)` | Chạy nhánh thụt vào bên dưới khi `q` có đoạn khớp mẫu `'\\bdua (?:leo\|chuot)\\b'` và `q` có đoạn khớp mẫu `'\\bde chung\\b'` và `q` có đoạn khớp mẫu `'\\bbanh(?: mi)? (?:bi )?(?:mem\|am\|nhun)\\b'` và `re.search('\\b(?:di ung\|tieu duong\|dai thao duong\|calo\|kcal)\\b', q)` rỗng hoặc sai theo cách Python đánh giá. |
| [141–145](../ai-service/rag_app/cooking_reference.py#L141) | `return ( "Có thể, vì dưa leo làm bánh dễ bị ẩm. Bạn thấm khô lát dưa, để riêng với…` | Kết thúc hàm và trả bộ giá trị `('Có thể, vì dưa leo làm bánh dễ bị ẩm. Bạn thấm khô lát dưa, để riêng với bánh mì rồi kẹp vào lúc ăn để…`. |
| [146–148](../ai-service/rag_app/cooking_reference.py#L146) | `if (re.search(r"\btui (?:giu nhiet\|cach nhiet)\b", q) and re.search(r"\bda gel\b",…` | Chạy nhánh thụt vào bên dưới khi `q` có đoạn khớp mẫu `'\\btui (?:giu nhiet\|cach nhiet)\\b'` và `q` có đoạn khớp mẫu `'\\bda gel\\b'` và `q` có đoạn khớp mẫu `'\\b(?:nen xep\|xep do\|dong goi\|dat da)\\b'` và `re.search('\\b(?:bao lau\|bao nhieu\|nhiet do\|may gio\|di ung\|tieu duong…` rỗng hoặc sai theo cách Python đánh giá. |
| [149–154](../ai-service/rag_app/cooking_reference.py#L149) | `return ( "Giữ phần nhân đã nấu chín trong tủ lạnh đến lúc đóng gói. "` | Kết thúc hàm và trả bộ giá trị `('Giữ phần nhân đã nấu chín trong tủ lạnh đến lúc đóng gói. Sáng hôm sau, đặt hộp nhân đã lạnh trong túi…`. |
| [155–157](../ai-service/rag_app/cooking_reference.py#L155) | `if (re.search(r"\bca rot\b", q) and re.search(r"\bbap cai\b", q) and re.search(r"\…` | Chạy nhánh thụt vào bên dưới khi `q` có đoạn khớp mẫu `'\\bca rot\\b'` và `q` có đoạn khớp mẫu `'\\bbap cai\\b'` và `q` có đoạn khớp mẫu `'\\btu lanh\\b'` và `q` có đoạn khớp mẫu `'\\b(?:uu tien\|cat cai nao\|cat.*truoc\|bao quan.*truoc)\\b'` và `re.search('\\b(?:da hong\|moc\|qua han\|bao lau\|bao nhieu\|nhiet do\|di un…` rỗng hoặc sai theo cách Python đánh giá. |
| [158–163](../ai-service/rag_app/cooking_reference.py#L158) | `return ( "Nếu một loại đã cắt, cất phần đó trước. Nếu cả hai đã cắt, nên giữ lạnh…` | Kết thúc hàm và trả bộ giá trị `('Nếu một loại đã cắt, cất phần đó trước. Nếu cả hai đã cắt, nên giữ lạnh cả hai. [C1]\n\nNếu cả hai còn…`. |
| [164](../ai-service/rag_app/cooking_reference.py#L164) | `if followup:` | Chạy nhánh thụt vào bên dưới khi `followup` có giá trị được Python coi là đúng. |
| [165](../ai-service/rag_app/cooking_reference.py#L165) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [166–169](../ai-service/rag_app/cooking_reference.py#L166) | `if (re.search(r"\b(?:ba\|3) loai rau(?: cu)?\b", q) and re.search(r"\b(?:goi y\|di c…` | Chạy nhánh thụt vào bên dưới khi `q` có đoạn khớp mẫu `'\\b(?:ba\|3) loai rau(?: cu)?\\b'` và `q` có đoạn khớp mẫu `'\\b(?:goi y\|di cho\|mua)\\b'` và `q` có đoạn khớp mẫu `'\\b(?:lan luot\|thu tu\|dung truoc\|nau truoc)\\b'` và `re.search('\\b(?:co san\|da co\|nha (?:dang \|con )?co\|khong (?:co\|an\|du…` rỗng hoặc sai theo cách Python đánh giá. |
| [170–175](../ai-service/rag_app/cooking_reference.py#L170) | `return ( "Bạn có thể mua bông cải xanh, bắp cải và cà rốt. Nếu cất lạnh khi còn ng…` | Kết thúc hàm và trả bộ giá trị `('Bạn có thể mua bông cải xanh, bắp cải và cà rốt. Nếu cất lạnh khi còn nguyên, dùng bông cải xanh vào b…`. |
| [176](../ai-service/rag_app/cooking_reference.py#L176) | `budget = re.search(r"\b(?:co\|ngan sach\|toi da\|khong qua\|duoi)\s*(\d[\d.,]*)\s*(k\|n…` | Lưu vào `budget` kết quả tìm mẫu `'\\b(?:co\|ngan sach\|toi da\|khong qua\|duoi)\\s*(\\d[\\d.,]*)\\s*(k\|nghin\|ngan\|dong)\\b'` ở bất kỳ vị trí nào trong `q`. |
| [177–179](../ai-service/rag_app/cooking_reference.py#L177) | `if (budget and re.search(r"\b(?:quan com\|suat com)\b", q)` | Chạy nhánh thụt vào bên dưới khi `budget` có giá trị được Python coi là đúng và `q` có đoạn khớp mẫu `'\\b(?:quan com\|suat com)\\b'` và `q` có đoạn khớp mẫu `'\\b(?:goi\|chon\|mua)\\b'` và `q` có đoạn khớp mẫu `'\\bmon man\\b.*\\brau\\b\|\\brau\\b.*\\bmon man\\b'` và `re.search('\\b(?:di ung\|tieu duong\|dai thao duong\|nguon\|tai lieu\|dinh…` rỗng hoặc sai theo cách Python đánh giá. |
| [180](../ai-service/rag_app/cooking_reference.py#L180) | `unit = 'đồng' if budget[2] == 'dong' else 'nghìn'` | Lưu vào `unit` `'đồng'` khi `budget[2]` bằng `'dong'`, ngược lại lấy `'nghìn'`. |
| [181–185](../ai-service/rag_app/cooking_reference.py#L181) | `return ( f"Bạn có thể hỏi “Quán có suất nào gồm món mặn và rau trong {budget[1]} {…` | Kết thúc hàm và trả bộ giá trị `(f'Bạn có thể hỏi “Quán có suất nào gồm món mặn và rau trong {budget[1]} {unit} không? Nếu rau tính riên…`. |
| [186–188](../ai-service/rag_app/cooking_reference.py#L186) | `if (ONION_RESTRICTION.search(q) and re.search(r"\bcanh bi(?: (?:do\|xanh\|dao))?\b",…` | Chạy nhánh thụt vào bên dưới khi `ONION_RESTRICTION.search(q)` cho kết quả đúng hoặc tìm được dữ liệu và `q` có đoạn khớp mẫu `'\\bcanh bi(?: (?:do\|xanh\|dao))?\\b'` và `q` có đoạn khớp mẫu `'\\b(?:cho thom\|gi vao\|mua gi\|nguyen lieu\|them gi)\\b'` và `re.search('\\b(?:di ung\|tieu duong\|dai thao duong\|calo\|kcal\|bao nhieu…` rỗng hoặc sai theo cách Python đánh giá. |
| [189–193](../ai-service/rag_app/cooking_reference.py#L189) | `return ( "Bạn có thể dùng vài lát gừng khi nấu canh bí và rắc chút tiêu hoặc mùi t…` | Kết thúc hàm và trả bộ giá trị `('Bạn có thể dùng vài lát gừng khi nấu canh bí và rắc chút tiêu hoặc mùi tàu lúc tắt bếp. Nếu đi chợ, ch…`. |
| [194–196](../ai-service/rag_app/cooking_reference.py#L194) | `if re.search(r"\b(?:an chay\|an kieng\|di ung\|khong an\|khong dung\|tieu duong\|dai tha…` | Chạy nhánh thụt vào bên dưới khi `q` có đoạn khớp mẫu `'\\b(?:an chay\|an kieng\|di ung\|khong an\|khong dung\|tieu duong\|dai thao duong\|tranh\|khong (?:co…`. |
| [197](../ai-service/rag_app/cooking_reference.py#L197) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |
| [198–200](../ai-service/rag_app/cooking_reference.py#L198) | `if re.search(r"\bcom (?:nguoi\|thua\|tu hom qua\|qua dem)\b", q) and re.search(` | Chạy nhánh thụt vào bên dưới khi `q` có đoạn khớp mẫu `'\\bcom (?:nguoi\|thua\|tu hom qua\|qua dem)\\b'` và `q` có đoạn khớp mẫu `'\\b(?:nau\|lam\|che bien\|rang)(?: mon\| gi\| voi\| cho\| de\| com\| nhe\| the nao)\\b'`. |
| [201](../ai-service/rag_app/cooking_reference.py#L201) | `if re.search(r"\btrung\b", q):` | Chạy nhánh thụt vào bên dưới khi `q` có đoạn khớp mẫu `'\\btrung\\b'`. |
| [202](../ai-service/rag_app/cooking_reference.py#L202) | `dish = "cơm rang trứng"` | Lưu vào `dish` `'cơm rang trứng'`. |
| [203](../ai-service/rag_app/cooking_reference.py#L203) | `steps = "Đảo trứng cho chín rồi thêm cơm, đảo đến khi cả phần cơm nóng bốc hơi đều…` | Lưu vào `steps` `'Đảo trứng cho chín rồi thêm cơm, đảo đến khi cả phần cơm nóng bốc hơ…`. |
| [204](../ai-service/rag_app/cooking_reference.py#L204) | `if "ca chua" in q:` | Chạy nhánh thụt vào bên dưới khi `'ca chua'` nằm trong `q`. |
| [205](../ai-service/rag_app/cooking_reference.py#L205) | `dish += " cà chua"` | Cập nhật ngay `dish` bằng cách cộng hoặc nối với `' cà chua'`. |
| [206](../ai-service/rag_app/cooking_reference.py#L206) | `steps = "Xào cà chua cho mềm, đảo trứng đến chín rồi cho cơm vào. Đảo đến khi cả p…` | Lưu vào `steps` `'Xào cà chua cho mềm, đảo trứng đến chín rồi cho cơm vào. Đảo đến khi…`. |
| [207](../ai-service/rag_app/cooking_reference.py#L207) | `else:` | Chạy nhánh này khi điều kiện hoặc các nhánh ở trên không chọn khối khác. |
| [208](../ai-service/rag_app/cooking_reference.py#L208) | `dish = "cơm rang với rau củ có sẵn"` | Lưu vào `dish` `'cơm rang với rau củ có sẵn'`. |
| [209](../ai-service/rag_app/cooking_reference.py#L209) | `steps = "Xào rau củ trước rồi cho cơm vào đảo đến khi cả phần cơm nóng bốc hơi đều…` | Lưu vào `steps` `'Xào rau củ trước rồi cho cơm vào đảo đến khi cả phần cơm nóng bốc hơ…`. |
| [210–215](../ai-service/rag_app/cooking_reference.py#L210) | `return ( f"Bạn có thể làm {dish} nếu cơm đã được làm nguội trong vòng một giờ sau…` | Kết thúc hàm và trả bộ giá trị `(f'Bạn có thể làm {dish} nếu cơm đã được làm nguội trong vòng một giờ sau khi nấu và cất tủ lạnh chưa qu…`. |
| [216–219](../ai-service/rag_app/cooking_reference.py#L216) | `if re.search(r"\b(?:up (?:goi \|to \|ly )?mi\|mi (?:goi \|an lien )?up\|"` | Chạy nhánh thụt vào bên dưới khi `q` có đoạn khớp mẫu `'\\b(?:up (?:goi \|to \|ly )?mi\|mi (?:goi \|an lien )?up\|(?:do\|che) nuoc soi (?:vao \|len )?mi)\\b'` và `q` có đoạn khớp mẫu `'\\b(?:them\|bo\|cho\|an kem\|tron)\\b'`. |
| [220–225](../ai-service/rag_app/cooking_reference.py#L220) | `return ( "Úp mì như thường, rồi thêm trứng luộc cắt đôi và ít rau cải đã luộc. "` | Kết thúc hàm và trả bộ giá trị `('Úp mì như thường, rồi thêm trứng luộc cắt đôi và ít rau cải đã luộc. Nếu có thịt đã nấu chín, bạn cũng…`. |
| [226–230](../ai-service/rag_app/cooking_reference.py#L226) | `if ( COLD_TRAVEL.search(q)` | Chạy nhánh thụt vào bên dưới khi `COLD_TRAVEL.search(q)` cho kết quả đúng hoặc tìm được dữ liệu và `q` có đoạn khớp mẫu `'\\b(?:mon gi\|nau gi\|mang gi\|goi y\|chuan bi gi)\\b'` và `re.search('\\b(?:nha (?:con )?co\|(?:minh\|toi) (?:chi \|dang \|con )?co\|…` rỗng hoặc sai theo cách Python đánh giá. |
| [231–237](../ai-service/rag_app/cooking_reference.py#L231) | `return ( "Bạn có thể mang bánh mì kẹp gà đã nấu chín và một quả táo. "` | Kết thúc hàm và trả bộ giá trị `('Bạn có thể mang bánh mì kẹp gà đã nấu chín và một quả táo. Giữ bánh mì trong túi giữ nhiệt có đá khi m…`. |
| [238](../ai-service/rag_app/cooking_reference.py#L238) | `bread_choices = re.search(r"\bbanh mi\s+(.+?)\s+(?:hay\|voi\|va)\s+banh mi\s+([^,.?!…` | Lưu vào `bread_choices` kết quả tìm mẫu `'\\bbanh mi\\s+(.+?)\\s+(?:hay\|voi\|va)\\s+banh mi\\s+([^,.?!]+)'` ở bất kỳ vị trí nào trong `q`. |
| [239](../ai-service/rag_app/cooking_reference.py#L239) | `if bread_choices and re.search(r"\b(?:it\|bot\|do) ngay hon\b", q):` | Chạy nhánh thụt vào bên dưới khi `bread_choices` có giá trị được Python coi là đúng và `q` có đoạn khớp mẫu `'\\b(?:it\|bot\|do) ngay hon\\b'`. |
| [240–249](../ai-service/rag_app/cooking_reference.py#L240) | `return ( "Độ ngấy còn tùy quán dùng bao nhiêu dầu, bơ và sốt. "` | Kết thúc hàm và trả `('Độ ngấy còn tùy quán dùng bao nhiêu dầu, bơ và sốt. Nếu trứng được…` khi `any(('trung' in filling.split() for filling in bread_choices.groups()…` cho kết quả đúng hoặc tìm được dữ liệu, ngược lại lấy `('Bạn hỏi xem ổ nào có nhân được làm ít dầu hơn rồi chọn ổ đó. Dặn bớ…`. |
| [250](../ai-service/rag_app/cooking_reference.py#L250) | `return None` | Kết thúc hàm và trả `None`, tức chưa có giá trị. |

[Về tài liệu chính](../HUONG_DAN_BAO_VE_CHATBOT.md)
