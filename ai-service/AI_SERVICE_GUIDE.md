# Tài liệu giải thích chi tiết toàn bộ `ai-service` (NutriGuide Chatbot)

Tài liệu này phân tích toàn bộ mã nguồn trong `ai-service/` theo 3 lớp từ tổng quan đến chi tiết từng file/hàm/dòng code quan trọng:
1. **Tổng quan chức năng của từng file** trong `ai-service`.
2. **Các luồng hoạt động chính** (request đi qua những file nào, gọi hàm nào theo đúng thứ tự).
3. **Giải thích chi tiết từng file**: cấu trúc, hằng số, class, hàm và tác dụng của từng đoạn code.

---

## 0. Bức tranh tổng thể của `ai-service`

`ai-service` là microservice Python 3.12 (FastAPI + Uvicorn, cổng mặc định `8000`) đảm nhiệm chatbot giáo dục dinh dưỡng cho **người trưởng thành mắc đái tháo đường típ 2** (NutriGuide).

### Vị trí trong kiến trúc NutriMenu2
- **Client → Spring Cloud Gateway (`8080`) → `ai-service` (`8000`)**:
  - Trong `BackendNutriMenu/gateway/src/main/resources/application.yml`, route `chatbot` chuyển `/api/chatbot/**` thành `/api/**` (và xóa header `Origin` vì đây là reverse proxy cùng origin), route `chatbot-static` chuyển `/api/chatbot/static/**` thành `/static/**`.
- **Xác thực danh tính**:
  - Khi cấu hình `GATEWAY_AUTH_URL` (mặc định tích hợp nhóm: `http://127.0.0.1:8083/api/internal/identity`), `ai-service` gọi `User Service` để xác minh Bearer JWT (hoặc cookie HttpOnly `nutriguide_access` cho request `GET` mở PDF/preview tài liệu) và lấy chuỗi `owner` dạng `user:<UUID>`.
  - Khi không có `GATEWAY_AUTH_URL`, ở `production` tự giải mã RS256 JWT bằng `JWT_PUBLIC_KEY_PATH`; ở `development` cấp cookie ẩn danh `datn_owner` (`dev:<UUID>`).
- **Tích hợp thực đơn (`MEAL_SERVICE_MODE`)**:
  - `http`: gọi sang `MEAL_API_BASE_URL` (thường là `http://127.0.0.1:8080/api/internal/`) để đọc `me/meal-context` (và fallback `../me/profile` khi chưa có thực đơn ngày), cũng như preview/apply swap trên `Meal Optimizer` (`8082`). Khi sửa đổi từ chat trong chế độ `http`, chatbot **không tự ghi thực đơn bằng ngôn ngữ tự nhiên** mà bàn giao (`editor` hoặc `generation`) cho UI gọi endpoint đã kiểm tra CP-SAT của backend.
  - `mock` (chỉ được phép ở `development`): dùng fixture `data/fixtures/meal_demo.json` hoặc `meal_named_demo.json` lưu trong RAM theo `owner`.
  - `disabled`: tắt tích hợp thực đơn.
- **Lưu trữ kép (`Store`)**:
  - **ChromaDB** (`storage/chroma`): lưu vector corpus đã duyệt (`nutriguide-active` trỏ tới collection theo `revision`, ví dụ `nutriguide-<uuid_hex>`, metric `cosine`) và cache vector embedding (`nutriguide-embedding-cache`).
  - **PostgreSQL** (`schema chatbot` theo `POSTGRES_DSN`): lưu lịch sử hội thoại theo `owner` trong 3 bảng `sessions`, `messages`, `feedback`.
- **Nguyên tắc thiết kế cốt lõi**:
  - **Không dùng LLM để tính toán dinh dưỡng**: mọi phép tính khối lượng, so sánh calo, tổng bữa, đọc nhãn tự nhập, công thức năng lượng BYT 2020 đều chạy bằng code Python thuần (`Decimal`) trên dữ liệu đã kiểm checksum SHA-256.
  - **Tách rạch ròi tầng an toàn y khoa**: cấp cứu (`emergency`), thuốc/liều (`medication`), đối tượng ngoài phạm vi (`special_population`) được chặn bằng luật deterministic và chạy được kể cả khi không có mạng/API key.
  - **Kiểm chứng 2 lớp (Generate + Review + Server Guard)**: câu trả lời RAG qua 1 lượt sinh (`GeneratedAnswer`), 1 lượt LLM kiểm chứng độc lập theo từng ID dòng (`GroundingReview`), và hàm kiểm tra deterministic phía server (`apply_grounding_review`, `validate_answer`).

---

## 1. Tóm tắt chức năng từng file trong `ai-service`

### 1.1. File cấu hình, khởi chạy và tài liệu ở thư mục gốc `ai-service/`
| File | Vai trò chính |
|---|---|
| [pyproject.toml](pyproject.toml) | Khai báo metadata package `datn-nutrition-rag` (`python >=3.12`) và rule linter `ruff` (`line-length = 100`, rule `E,F,I,B,UP`). |
| [requirements.txt](requirements.txt) | Danh sách thư viện runtime tối thiểu (`fastapi`, `uvicorn`, `openai`, `pydantic`, `pydantic-settings`, `pypdf`, `numpy`, `rank-bm25`, `tiktoken`, `httpx`, `PyJWT`, `cryptography`, `chromadb`, `psycopg[binary]`). |
| [requirements.lock.txt](requirements.lock.txt) | Bản lock toàn bộ version thư viện đã test trên Windows Python 3.12. |
| [requirements-data.txt](requirements-data.txt) | Thư viện chỉ dùng cho trích bảng PDF offline (`pdfplumber==0.11.9`). |
| [requirements-dev.txt](requirements-dev.txt) | Kế thừa `requirements.txt` và thêm `ruff==0.16.10`. |
| [.env.example](.env.example) | Mẫu toàn bộ biến môi trường cấu hình Gemini/OpenAI, PostgreSQL, JWT, Gateway, Meal Service mode. |
| [run.ps1](run.ps1) | Script PowerShell khởi động trên Windows: kiểm tra `.venv`, kiểm tra tính tương thích corpus trong ChromaDB, tự chạy `rag_app.cli ingest --mode hybrid` nếu chưa có/lệch hoặc có cờ `-Reindex`, sau đó chạy `uvicorn rag_app.main:create_app --factory`. |
| [Dockerfile](Dockerfile) | Image `python:3.12-slim`, pre-cache tokenizer `tiktoken` (`cl100k_base`), copy `rag_app`, `web`, `config`, `data`, tạo user `appuser`, expose cổng `8000` và chạy Uvicorn. |
| [compose.yaml](compose.yaml) | Docker Compose định nghĩa service `chatbot`, mount volume bền `rag-storage:/app/storage`, mount read-only `./data` và `./config`, healthcheck qua `http://127.0.0.1:8000/health`. |
| [README.md](README.md) | Hướng dẫn cài đặt, chạy dịch vụ, ingest corpus và vai trò thư mục. |
| [docs/README.md](docs/README.md) | Mục lục tài liệu hiện hành trong `docs/`. |
| [docs/TEAM_INTEGRATION.md](docs/TEAM_INTEGRATION.md) | Mô tả hợp đồng tích hợp giữa `ai-service` với Gateway, User Service và Meal Optimizer của nhóm. |
| [config/sources.json](config/sources.json) | Manifest trung tâm khai báo 37 nguồn tài liệu (33 nguồn `enabled: true` và 4 nguồn `enabled: false`), kèm `sha256`, định dạng (`pdf`, `docx`, `curated`), trang/mục được duyệt và `original_sha256`. |
| [config/portion_energy_v1.json](config/portion_energy_v1.json) | Bảng năng lượng phần mẫu cố định (3 món: ổ bánh mì thịt 461 kcal, đĩa cơm tấm chả 592 kcal, tô phở bò chín 456 kcal) trích từ MITC 2020 bảng 2, được khóa hash SHA-256 trong `nutrition_reference.py`. |
| [contracts/meal-service.schema.json](contracts/meal-service.schema.json) | JSON Schema (draft 2020-12) mô tả hợp đồng dữ liệu trao đổi thực đơn (`MealSnapshot`, `SwapRequest`, `SwapProposal`, `ApplySwap`, `NutritionProfile`, `MealPlan`, `PlanItem`, `Nutrients`). |
| [data/fixtures/meal_demo.json](data/fixtures/meal_demo.json) | Fixture thực đơn mẫu toán học (`fictional-v1`, món A/B/C/D từ `recom.docx` và các món thay A2/A3) dùng khi `MEAL_SERVICE_MODE=mock` và `MEAL_DEMO_DATASET=mathematical`. |
| [data/fixtures/meal_named_demo.json](data/fixtures/meal_named_demo.json) | Fixture thực đơn mẫu có tên món thật (`named-demo-v1`, trỏ tới `nin_foods`, `usda`, `fct2007`) dùng khi `MEAL_DEMO_DATASET=named`. |

---

### 1.2. Các module Python cốt lõi trong `rag_app/` (37 file)

#### Nhóm A — Khởi động, Cấu hình, HTTP API, CLI, Bảo mật & Logging
| File | Dòng | Tác dụng chính |
|---|---:|---|
| [rag_app/__init__.py](rag_app/__init__.py) | 1 | Docstring đánh dấu package `rag_app`. |
| [rag_app/config.py](rag_app/config.py) | 127 | Định nghĩa `Settings` (Pydantic Settings) đọc `.env`, validate chặt đường dẫn, HTTPS cho `production`, cấu hình Gemini/OpenAI, PostgreSQL, JWT, Gateway URL và property `has_key`, `active_model`, `embedding_identity`. |
| [rag_app/observability.py](rag_app/observability.py) | 15 | Cấu hình logger `rag_app` xuất ra stream chuẩn, quy ước chỉ log sự kiện hệ thống, không log prompt, đáp án, credentials hay user ID. |
| [rag_app/security.py](rag_app/security.py) | 88 | Hàm `identity()` xác định chủ sở hữu request (`user:<UUID>` qua Gateway introspection, `jwt:<sub>` qua RS256 JWT hoặc `dev:<UUID>` qua cookie) và lớp `RateLimiter` sliding-window 60 giây. |
| [rag_app/main.py](rag_app/main.py) | 397 | Application factory `create_app()`: thiết lập `lifespan` (init DB + task nền dọn lịch sử mỗi giờ), exception handlers, HTTP middleware (`security_headers`, check `Origin`, CSP, `X-Request-ID`) và toàn bộ HTTP endpoints (`/health`, `/api/status`, `/api/chat`, `/api/meal-context`, `/api/meal-plans/apply-swap`, `/api/documents*`, `/api/foods*`, `/api/supplements*`, `/api/sessions*`, `/api/feedback`, `/api/demo/*`, `/`, `/docs`, `/static`). |
| [rag_app/cli.py](rag_app/cli.py) | 84 | CLI quản trị corpus & DB (`python -m rag_app.cli`): 5 lệnh `ingest`, `migrate-sqlite` (alias `import-chroma`), `init-postgres`, `inspect`, `purge-history`. |

#### Nhóm B — Lưu trữ Vector (ChromaDB) & Lịch sử hội thoại (PostgreSQL)
| File | Dòng | Tác dụng chính |
|---|---:|---|
| [rag_app/store.py](rag_app/store.py) | 52 | Facade `Store` kế thừa `ChromaCorpus` và giữ thêm `self.history_db = PostgresHistory(...)`, gom thống nhất API lưu corpus và lịch sử hội thoại. |
| [rag_app/chroma_index.py](rag_app/chroma_index.py) | 214 | Làm việc trực tiếp với `chromadb.PersistentClient`: `ChromaCorpus` (ghi atomic theo revision, load index, cache embedding vector) và `ChromaVectorIndex` (truy vấn cosine similarity giới hạn theo tập `allowed_ids`). |
| [rag_app/history_store.py](rag_app/history_store.py) | 137 | Quản lý PostgreSQL schema `chatbot` (`PostgresHistory`): tạo bảng/index với advisory lock, lưu message có kiểm tra ownership `FOR UPDATE`, cập nhật xác nhận thực đơn `confirm_meal`, đọc danh sách session/history, xóa session, lưu feedback và dọn lịch sử quá hạn `purge_history`. |
| [rag_app/legacy_migration.py](rag_app/legacy_migration.py) | 69 | Công cụ import read-only một lần từ `rag.sqlite3` cũ (sessions, messages, feedback, embedding_cache, chunks/vectors) sang `Store` mới (PostgreSQL + ChromaDB). |

#### Nhóm C — Mô hình miền, Hội thoại, An toàn, Điều phối & Prompts
| File | Dòng | Tác dụng chính |
|---|---:|---|
| [rag_app/domain.py](rag_app/domain.py) | 142 | Định nghĩa `Intent` và các Pydantic model lõi: `Chunk`, `Hit`, `Citation`, `AnswerBlock`, `GeneratedAnswer`, `ChatRequest`, `ChatResponse`, `FeedbackRequest`. |
| [rag_app/conversation.py](rag_app/conversation.py) | 101 | Giải quyết ngữ cảnh nhiều lượt: chuyển lại bản thân (`switches_to_self`), khai báo bệnh cho người thân (`describes_relative_condition`), yêu cầu diễn đạt lại (`is_rephrase_request`), đổi chủ đề (`starts_new_topic`), câu nối tiếp (`is_contextual_followup`), mô tả cỡ phần (`is_portion_description`), xác định `topic_for_turn` và lọc lịch sử cùng chủ đề (`active_topic_history`). |
| [rag_app/dialogue.py](rag_app/dialogue.py) | 83 | Các ranh giới hội thoại trung thực (`context_response`): đường huyết có triệu chứng thiếu đơn vị, hỏi phiên bản ADA chưa duyệt, quyền riêng tư tài khoản khác, hồ sơ chưa kết nối, lưu thực đơn, kiểm tra dị ứng qua ảnh, đọc nhãn sữa, quy tắc thiếu dữ liệu ≠ 0, nấu ăn tại nhà thiếu khối lượng. |
| [rag_app/safety.py](rag_app/safety.py) | 373 | Bộ phân loại an toàn & ý định (`classify`): tách điều kiện phủ định (`asserted_conditions`), nhận diện cấp cứu (`has_emergency_symptoms`, `current_low_glucose`), hỏi thuốc/liều, đối tượng ngoài phạm vi (`has_special_condition`: trẻ em, thai kỳ, típ 1, suy thận, gan, tim, gout, dạ dày...), chẩn đoán, so sánh đường huyết, tư vấn lượng ăn, câu hỏi ngoài phạm vi dinh dưỡng, prompt injection đòi lộ khóa/hướng dẫn nội bộ (`requests_internal_instructions`), và câu trả lời tĩnh/xã giao (`static_answer`, `social_answer`). |
| [rag_app/routing.py](rag_app/routing.py) | 180 | Mô hình `ResponsePlan` (`strategy`: `direct_llm` / `practical_rag` / `evidence_rag`, `goal`, `focus`, `clarification_question`), hàm `constrain_plan()` ép luật bảo vệ phía server (không để LLM hạ cấp câu hỏi cần nguồn xuống `direct_llm`), hàm `direct_text_is_allowed()` kiểm duyệt đầu ra nhánh trực tiếp, cùng 3 prompt `ROUTING_PROMPT`, `DIRECT_PROMPT`, `DIRECT_REVIEW_PROMPT`. |
| [rag_app/answer_style.py](rag_app/answer_style.py) | 36 | Chuỗi `ANSWER_STYLE_GUIDANCE` quy định văn phong tự nhiên của NutriGuide (tránh thuật ngữ kỹ thuật nội bộ như backend/API/solver, nói thẳng kết luận trước, trung thực khi thiếu dữ liệu). |
| [rag_app/prompts.py](rag_app/prompts.py) | 66 | Tập hợp prompt quy mô lớn: `PRACTICAL_GUIDANCE`, `DIALOGUE_GUIDANCE`, `SYSTEM_PROMPT`, `GROUNDING_PROMPT` quy định chặt từng tình huống dinh dưỡng và quy tắc kiểm chứng từng block/dòng. |

#### Nhóm D — Ingestion, Retrieval & Đánh giá Offline
| File | Dòng | Tác dụng chính |
|---|---:|---|
| [rag_app/documents.py](rag_app/documents.py) | 64 | Đọc file `.docx` qua `ZipFile` + XML (`read_docx`, `prepare_docx`), tạo locator ổn định (`p1`, `t3-r2-c4`), giữ nguyên cấu trúc bảng theo cột, áp `body_ranges` và `text_corrections` từ manifest. |
| [rag_app/ingestion.py](rag_app/ingestion.py) | 363 | Đọc và kiểm tra `sources.json` (`load_manifest`, `corpus_fingerprint`), làm sạch text PDF (`clean_text`), tách section (`split_units`), chia chunk theo token `tiktoken` (`chunk_unit`) an toàn với UTF-8 và biên câu/dòng, xử lý 4 luồng nguồn (`vtn-fct-2007`, `docx`, `curated`, `pdf`) trong `build_chunks` và `build_docx_chunks`. |
| [rag_app/retrieval.py](rag_app/retrieval.py) | 259 | Chuẩn hóa không dấu (`fold`), tách unigram/bigram bỏ stopwords (`tokens`), mở rộng đồng nghĩa (`expand_query`), và lớp `Retriever` thực hiện tìm kiếm kết hợp BM25 + Chroma cosine vector với lọc chunk theo ngữ cảnh câu hỏi, hòa trộn Reciprocal Rank Fusion (RRF), giữ slot cho best lexical / noodle advice và đính kèm tối đa 2 `related_sections` companion chunks. |
| [rag_app/evaluate.py](rag_app/evaluate.py) | 115 | Công cụ CLI đánh giá khả năng truy xuất (`Hit@1`, `Hit@3`, `Hit@5`, `MRR@5`) và độ chính xác router `classify()` trên `evals/questions.json` hoặc `evals/expanded_questions.json`. |

#### Nhóm E — LLM & Embedding Providers
| File | Dòng | Tác dụng chính |
|---|---:|---|
| [rag_app/provider.py](rag_app/provider.py) | 824 | Giao thức `Provider`, schema kiểm chứng (`EvidenceSpan`, `ReviewedBlock`, `GroundingReview`, `DirectDraft`, `DirectReview`), hàm `apply_grounding_review()` với ~20 rule kiểm chứng deterministic phía server, `redact()` che email/SĐT/API key, `OpenAIProvider` (tương thích OpenAI Responses API & embeddings), `embed_chunks()`, `create_provider()`. |
| [rag_app/gemini_provider.py](rag_app/gemini_provider.py) | 171 | `GeminiClient` (gọi REST `generativelanguage.googleapis.com/v1beta` qua `httpx`, giới hạn tốc độ token bucket theo `gemini_request_interval` & `gemini_burst_requests`, ép JSON Schema + `thinkingConfig`, track `api_wait_ms`/`api_http_ms`) và `GeminiProvider` kế thừa `OpenAIProvider` để dùng chung logic prompt/review, đồng thời tự triển khai `batchEmbedContents` chuẩn hóa vector đơn vị. |

#### Nhóm F — Bộ điều phối trung tâm
| File | Dòng | Tác dụng chính |
|---|---:|---|
| [rag_app/service.py](rag_app/service.py) | 1062 | Lớp `ChatService` và các helper `make_citations()`, `validate_answer()`: điều phối toàn bộ luồng `chat()`, quản lý cache lịch sử ngắn hạn `_transient`, cache vector câu hỏi LRU `_query_vectors`, chống race condition thay đổi hồ sơ (`_profile_epochs`, `finish_response`), hủy/áp dụng proposal đổi món, xác nhận đã lưu thực đơn (`confirm_saved_meal`). |

#### Nhóm G — Tích hợp Thực đơn & Chatbot Thực đơn
| File | Dòng | Tác dụng chính |
|---|---:|---|
| [rag_app/meal_models.py](rag_app/meal_models.py) | 200 | Các Pydantic model camelCase (`MealModel`) theo contract Java: `NutritionProfile`, `Nutrients`, `NumericRange`, `NutritionTarget`, `Ingredient`, `PlanItem`, `MealPlan` (tự kiểm tra tổng dinh dưỡng khớp `sum_nutrients` sai số `<= 0.02`), `MealSnapshot`, `SwapRequest`, `SwapProposal`, `MealConfirmation`, `ApplySwap`, `MealContext`, `DemoProfileUpdate`. |
| [rag_app/meal_requests.py](rag_app/meal_requests.py) | 177 | Phân tích yêu cầu đổi món bằng tiếng Việt (`parse_meal_change` → `MealChange`, `swap_reference` → `SwapReference`), nhận diện 6 chất có dữ liệu (`NUTRIENTS`), 6 chất thiếu (`UNAVAILABLE`: đường tổng, muối, cholesterol, kali, canxi, GI/GL), hướng tăng/giảm, khối lượng, % thay đổi và hàm `MealChange.matches()` kiểm tra phương án trả về có khớp yêu cầu không. |
| [rag_app/meal_generation.py](rag_app/meal_generation.py) | 107 | Phân tích câu hỏi yêu cầu tạo thực đơn mới (`plan_date`, `generation_settings`): ngày bắt đầu (ISO, `dd/mm`, thứ trong tuần, `mai`/`hôm nay`), số ngày (chỉ cho 1 hoặc 7 ngày), mức kcal (`1.000–3.500`), chế độ (`MEDICAL` vs `GENERAL_REFERENCE`), từ chối bệnh lý ngoài T2D hoặc ngân sách/ràng buộc chưa hỗ trợ. |
| [rag_app/meal_gateway.py](rag_app/meal_gateway.py) | 485 | Giao tiếp thực đơn theo 3 chế độ tường minh (`DisabledMealGateway`, `MockMealGateway`, `HttpMealGateway`), validate `require_editable()`, `check_plan()`, `validate_proposal()`, xử lý bảng mã lỗi chuẩn `ERRORS` / `MealServiceError`, và làm giàu hồ sơ từ `../me/profile` khi `scopeStatus == "unknown"`. |
| [rag_app/meal_chat.py](rag_app/meal_chat.py) | 877 | Bộ xử lý hỏi-đáp và thao tác thực đơn (`meal_action()`, `handle_meal_chat()`): hỗ trợ ~19 action (`show`, `nutrition`, `ingredients`, `compare`, `rank`, `targets`, `explain`, `portion`, `source`, `basis`, `swap`, `generate`, `accept`, `keep`, `change_status`, `shopping`, `price`, `profile`, `summary`, `rephrase`, `missing_value`, `capabilities`, `structure`, `new_exclusion`, `protect_exclusions`, `wrong_owner`), quản lý luồng chọn món nhiều bước, hand-off UI editor cho Java và giữ nhất quán `UNSPECIFIED_SOURCE_GLUCID` của NIN. |
| [rag_app/demo_menu.py](rag_app/demo_menu.py) | 48 | Dựng thực đơn mẫu `named_demo_fixture()` từ `data/fixtures/meal_named_demo.json` bằng cách tra cứu và kiểm tra bản ghi verified trong `FoodCatalog`. |

#### Nhóm H — Tra cứu Thực phẩm, Nhãn sản phẩm & Công thức tham khảo
| File | Dòng | Tác dụng chính |
|---|---:|---|
| [rag_app/data_quality.py](rag_app/data_quality.py) | 40 | Cổng kiểm soát chất lượng runtime `review_record()`: gắn cờ `quarantined` nếu hàm lượng vượt cơ sở 100 g (VD: >100 g/100 g hoặc >1000 kcal/100 g, tổng macro >100.5 g, vitamin C/beta-caroten ghi đơn vị g), gắn `unreviewed` cho `nin_dishes` vì chưa xác định basis 100 g hay 1 suất, xóa giá trị tính toán `value=None` để không tính nhầm. |
| [rag_app/food_reference.py](rag_app/food_reference.py) | 61 | Nạp các bản ghi tham khảo USDA FoodData Central (`data/structured/common_food_references/manifest.json`), kiểm tra SHA-256 và mapping nutrient ID của USDA (energy, protein, fat, carb, fiber, sodium). |
| [rag_app/food_data.py](rag_app/food_data.py) | 654 | `FoodCatalog` nạp `nin_foods`, `nin_dishes`, `fct2007` (526 món) và `usda` với kiểm tra SHA-256 + `review_verified_overrides.json` + phát hiện trùng dòng; tìm kiếm bảo toàn dấu tiếng Việt (`compatible_spelling` phân biệt `cơm`/`cốm`), `simple_lookup()`, `simple_energy_comparison()`, `execute()` (lookup/compare/sum), `food_hits()` và `render_food()`. |
| [rag_app/supplements.py](rag_app/supplements.py) | 531 | `SupplementCatalog` nạp `data/structured/supplements/records.json` gồm 7 domain (`label`, `portion`, `gi`, `yield`, `retention`, `recipe`, `carb_choice`), phát hiện domain câu hỏi (`detect()`), gợi ý chọn nhãn sữa theo ml (`milk_volume_choices`), ví dụ so sánh sữa chua Mộc Châu (`yogurt_comparison_example`), tính theo cơ sở nhãn khi `calculation_enabled=True` (`execute()`) và dựng HTML preview (`render_reference`). |
| [rag_app/nutrition_reference.py](rag_app/nutrition_reference.py) | 329 | Các tra cứu có bằng chứng cục bộ không cần gọi LLM: `published_portion_energy()` (3 món trong `portion_energy_v1.json`), `label_calculation()` (tính & so sánh các hộp/hũ/gói/chai do người dùng tự nhập số liệu trên 100 g/100 ml), `nutrition_reference_topic()` & `nutrition_reference_reply()` (chất xơ, nêm ít mặn, chuối/ngô cỡ nhỏ/vừa/lớn, đọc nhãn đường, so sánh gạo sống vs cơm chín, CDC carb/plate). |
| [rag_app/cooking_reference.py](rag_app/cooking_reference.py) | 250 | Quy tắc an toàn thực phẩm & gợi ý chế biến nhanh (`cooking_reference_reply`, `direct_cooking_revision`, `uses_ground_meat`) gắn trích dẫn cố định của FSA (cơm nguội), FDA (trứng), USDA FSIS (nhiệt độ thịt xay `71,1 °C` / gia cầm `73,9 °C`), Univ. of Delaware (cơm hộp giữ lạnh), CDC & VCE (cất lạnh rau). |
| [rag_app/energy_reference.py](rag_app/energy_reference.py) | 154 | Phép tính khung năng lượng tham khảo BYT 2020 (`QĐ 5481`): `is_daily_energy_question()`, `verified_rule_hits()` kiểm tra SHA-256 file PDF gốc và 2 chunk quy tắc, `calculate_reference_range()` tính cân nặng lý tưởng `h² × 22` và nhân `20–30 kcal/kg/ngày` (làm tròn 10 kcal), kèm kiểm tra biên chiều cao `120–220 cm` và tuổi/phạm vi từ hồ sơ. |

---

### 1.3. Giao diện Web tích hợp sẵn (`web/`)
*(Dùng khi chạy độc lập `ai-service` tại `http://127.0.0.1:8000/` hoặc xem trang preview nguồn)*
| File | Dòng | Tác dụng chính |
|---|---:|---|
| [web/index.html](web/index.html) | 47 | Trang HTML giao diện chat độc lập: sidebar lịch sử phiên, nút gợi ý câu hỏi mẫu, khu vực công cụ thực đơn `#meal-tools`, danh sách tin nhắn `#messages`, form nhập `#chat-form`. |
| [web/app.js](web/app.js) | 509 | Logic frontend vanilla JS: gọi `/api/status`, `/api/chat`, `/api/sessions`, `/api/meal-context`, `/api/meal-plans/apply-swap`, `/api/feedback`, `/api/demo/*`; render bảng dinh dưỡng `renderNutrition`, bảng bổ sung `renderReferences`, thẻ thực đơn/xem trước `renderMeals`/`renderMealPlan`, trình chỉnh sửa hồ sơ mẫu `displayDemo`, cơ chế `uiEpoch` chống race condition khi chuyển chat. |
| [web/api.html](web/api.html) | 1 | Trang `/docs` tự dựng tài liệu API (không dùng CDN ngoài để tuân thủ CSP `default-src 'self'`). |
| [web/api-docs.js](web/api-docs.js) | 20 | Fetch `/openapi.json` và render danh sách endpoint + JSON schema vào `#endpoints` và `#schemas`. |
| [web/styles.css](web/styles.css) | 8 | CSS minified cho toàn bộ giao diện chat, responsive mobile (`@media(max-width:800px)`), bảng dinh dưỡng và khung thực đơn. |
| [web/source-preview.css](web/source-preview.css) | 5 | CSS riêng cho các trang HTML `/api/documents/{id}/preview` (tô sáng `#chunk-...:target`). |
| [web/favicon.svg](web/favicon.svg) | 1 | Icon SVG chữ `N` nền xanh `#176e60`. |

---

### 1.4. Công cụ ngoại tuyến và mã kiểm thử
- **`scripts/`**: không chạy trong request-time server, chia làm 4 nhóm:
  1. *Thu thập & trích xuất dữ liệu gốc*: `collect_nin_foods.py`, `extract_fct2007.py`, `collect_rag_supplements.py`, `collect_common_food_references.py`, `collect_product_supplements.py`, `collect_followup_sources.py`, `collect_practical_noodle_advice.py`, `save_cdc_collected_content.py`, `download_mcm_supplements.ps1`, `ocr_product_labels.ps1`, `render_product_ocr.py`, `render_supplement_samples.py`.
  2. *Chuẩn hóa, kiểm định & đóng gói corpus*: `prepare_rag_supplements.py`, `integrate_supplements.py`, `export_cdc_carb_choices.py`, `export_followup_data.py`, `export_gi_vietnam_study.py`, `complete_collection_review.py`, `audit_nin_100g.py`, `audit_rag_supplements.py`, `inspect_collection_followup.py`, `package_rag_supplements.py`, `package_runtime_release.py`, `build_review_release.py`, `collect_review_release.py`, `build_gemini_style_references.py`.
  3. *Kiểm tra cấu hình & smoke test nhanh*: `check_gemini_key.py`, `check_gemini_limits.py`, `check_adaptive_routing.py`, `check_chat_focus.py`, `check_common_food_lookup.py`, `check_portion_dialogue.py`, `live_pacer_audit.py`, `smoke_review_release.py`, `verify_supplement_integration.py`, `test_food_chat_live.py`.
  4. *Chạy đánh giá (eval) & tổng hợp báo cáo*: `build_expanded_eval.py`, `build_supplemental_eval.py`, `run_expanded_eval.py`, `run_everyday_dataset_live.py`, `run_multiturn_context_live.py`, `run_thesis_rag_comparison.py`, `review_customer_chat.py`, `review_full_100_live.py`, `review_meal_50_live.py`, `review_meal_50_isolated_live.py`, `review_meal_50_static_offline.py`, `review_meal_current_30_live.py`, `review_remaining_100.py`, `recheck_review_fixes.py`, `recheck_source_review_fixes.py`, `recheck_yogurt_review_fixes.py`, `recheck_final_review_fixes.py`, `audit_scope_live.py`, `build_eval_report.py`, `build_meal_review_report.py`, `summarize_review_remaining_100.py`.
- **`tests/`**: gồm `conftest.py` (cung cấp `FakeProvider`, fixture `corpus`, `shared_corpus`, `system`, tự cô lập PostgreSQL theo schema `test_nutriguide_<hex>` nếu có `NUTRIGUIDE_TEST_POSTGRES_DSN`), `integration/test_gateway_auth.py` và 43 file `test_*.py` kiểm thử bảo mật, JWT bridge, meal integration, adaptive routing, hồi quy từng nhóm bug web/audit/báo cáo live.
- Các công cụ đánh giá đọc bộ câu hỏi từ `evals/`. Cần chuẩn bị bộ câu hỏi mới trước khi chạy lại.

---

## 2. Mô tả các luồng hoạt động chính

### 2.1. Luồng A — Khởi động service & Vòng đời ứng dụng
1. Khi chạy `.\run.ps1`:
   - Kiểm tra `.venv\Scripts\python.exe`.
   - Chạy Python snippet kiểm tra `Store.from_settings(cfg).load_index(include_vectors=False)`: corpus có `chunks` không, `mode == 'hybrid'`, `embedding_identity == cfg.embedding_identity` và `corpus_fingerprint == corpus_fingerprint(cfg)` hay không.
   - Nếu có cờ `-Reindex` hoặc index chưa sẵn sàng/không khớp, gọi `python -m rag_app.cli ingest --mode hybrid`.
   - Khởi chạy `uvicorn rag_app.main:create_app --factory --host 127.0.0.1 --port $Port`.
2. Trong [`rag_app/main.py:create_app`](rag_app/main.py#L41-L72):
   - Gọi `configure_logging()` (`observability.py`).
   - Khởi tạo `Settings()` (`config.py`), `Store.from_settings(settings)` (`store.py`), `create_provider(settings)` (`provider.py`, chỉ tạo nếu `settings.has_key == True`), `ChatService(...)` (`service.py`), `RateLimiter(settings.rate_limit_per_minute)` (`security.py`).
   - Khi FastAPI vào `lifespan`:
     - Chạy `store.initialize_history()` trên threadpool để tạo schema/bảng PostgreSQL nếu chưa có.
     - Chạy `store.purge_history(settings.history_retention_days)` xóa hội thoại quá hạn (mặc định 7 ngày).
     - Khởi tạo background task `purge_history_periodically()` lặp mỗi `HISTORY_PURGE_INTERVAL_SECONDS = 3600` giây.
   - Khi FastAPI shutdown: set `stop`, đợi task nền dừng, đóng `provider`, `service.meals`, và `store`.

---

### 2.2. Luồng B — Nạp và Index Corpus (`ingest`)
1. `rag_app/cli.py:main()` nhận lệnh `ingest --mode hybrid|lexical`.
2. Gọi `ingestion.py:build_chunks(settings)`:
   - Gọi `corpus_fingerprint(settings)` để kiểm tra tồn tại file và đối chiếu toàn bộ SHA-256 của file gốc lẫn file curated trong `config/sources.json`.
   - Lặp qua từng source `enabled == True` trong manifest:
     - `vtn-fct-2007`: gọi `food_data.verify_fct()` xác minh 526 bản ghi và 567 trang, rồi chỉ chunk các trang hướng dẫn (`kind != 'food_record'`) trong `pages.json`.
     - `format == "docx"`: gọi `documents.prepare_docx()` trích paragraph/table theo `body_ranges` & `text_corrections`, rồi `build_docx_chunks()` gom theo heading/bảng và chia token bằng `chunk_unit()`.
     - `format == "curated"`: đọc JSON đã trích chọn, xác minh lại `original_sha256` của file thô trong `data/collected/`, rồi chia `chunk_unit()`.
     - `format == "pdf"` (mặc định): mở `PdfReader`, kiểm tra `expected_pages`, trích từng trang trong `segment["pages"]`, làm sạch qua `clean_text()`, cắt theo `start_regex`/`end_regex`, tách section bằng `split_units()`, map vị trí ký tự ngược lại số trang PDF và chia token bằng `chunk_unit()`.
3. Nếu `--mode hybrid`, gọi `provider.py:embed_chunks(provider, store, chunks, settings.embedding_identity)`:
   - Tính SHA-256 key `(embedding_identity + "\0" + title + "\n" + section + "\n" + text)`.
   - Kiểm tra cache trong Chroma (`store.cached_vector(key)`).
   - Các chunk chưa có cache được gom từng batch 32 và gọi `provider.embed_documents()` (`GeminiProvider._embed(..., documents=True)` hoặc `OpenAIProvider.embed()`), rồi ghi vào cache (`store.cache_vector()`).
4. Gọi `store.replace_index(chunks, metadata, vectors)` (`chroma_index.py:ChromaCorpus.replace_index()`):
   - Tạo collection mới `nutriguide-<revision_hex>` với metric `cosine`, thêm từng batch 256 chunk.
   - Chỉ khi `collection.count() == len(chunks)` mới cập nhật collection trỏ hiện hành `nutriguide-active` (đảm bảo an toàn atomic).
5. Ghi file export `storage/chunks.jsonl` và `storage/ingestion_report.json`.

---

### 2.3. Luồng C — Xử lý một request `POST /api/chat` từ đầu đến cuối

```mermaid
flowchart TD
    A["Client / Gateway -> POST /api/chat"] --> B["main.py: security_headers middleware (Origin check, Request-ID, CSP)"]
    B --> C["security.py: identity() + RateLimiter.check(owner & ip)"]
    C --> D["service.py: ChatService.chat() (Tai history RAM/Postgres, epoch, redact, follow-up)"]
    D --> E["safety.py: classify() + Ke thua context_intent & scope_restriction"]
    E --> F{"Policy / Greeting / Ho so / Safety?"}
    F -- "Prompt injection / Chan doan / Ngoai scope" --> Z["finish_response()"]
    F -- "greeting" --> Z
    F -- "Hoi can nang / di ung / ho so da luu" --> Z
    F -- "emergency / medication / special_population" --> Z
    F -- "Khong" --> G{"Shortcut deterministic?"}
    G -- "BYT energy / Label math / Portion / Cooking / Reference" --> Z
    G -- "Khong" --> H["meal_chat.py: handle_meal_chat()"]
    H -- "Tra ve MealReply" --> Z
    H -- "None" --> I["dialogue.py: context_response()"]
    I -- "Tra ve boundary (+ vi du sua chua)" --> Z
    I -- "None" --> J{"intent == food_lookup?"}
    J -- "Co + reference_domain" --> K["supplements.execute() -> provider.generate_food() -> validate_answer()"]
    J -- "Co + FoodCatalog" --> L["simple_lookup / plan_food -> foods.execute() -> simple result hoac generate_food()"]
    J -- "Khong (knowledge)" --> M["provider.plan_response() + routing.constrain_plan()"]
    K --> N
    L --> N
    M --> M1{"strategy?"}
    M1 -- "schedule + thieu gio ca lam" --> Z
    M1 -- "direct_llm" --> M2["provider.generate_direct() + direct_cooking_revision()"]
    M2 -- "Hop le" --> Z
    M2 -- "Bi chan / can bang chung" --> M3["Chuyen sang evidence_rag"]
    M1 -- "practical_rag / evidence_rag" --> M3
    M3 --> M4["retriever.search() (BM25 + Chroma cosine + RRF)"]
    M4 --> M5["provider.generate() / generate_practical() + apply_grounding_review() + validate_answer()"]
    M5 --> N{"response.status != answered?"}
    N -- "Co" --> O["provider.generate_policy() (dien dat lai thong diep da duyet P1)"]
    N -- "Khong" --> Z
    O --> Z
    Z --> Z1["Kiem tra _backend_profile_version, bo sung cau hoi co bat/coc, save PostgreSQL & RAM"]
```

Chi tiết từng chặng trong `main.py` → `service.py:ChatService.chat()`:
1. **HTTP & Security (`main.py`, `security.py`)**:
   - Middleware `security_headers` tạo `request_id`, chặn `POST/PUT/PATCH/DELETE` có `Origin` khác `base_url` (trả `403`), gắn header bảo mật và log `request_completed`.
   - `Depends(current_owner)` gọi `security.identity()` ra `owner` (`user:<UUID>`, `jwt:<sub>`, hoặc `dev:<UUID>`).
   - `limiter.check(owner)` và `limiter.check("ip:" + client_host)`.
2. **Khởi tạo ngữ cảnh phiên (`service.py:278-337`)**:
   - Gọi `self.transient_history(owner, session)` lấy history từ RAM (TTL 1800s); nếu chưa có, đọc từ PostgreSQL `self.store.history(owner, str(session), limit=6)`.
   - Kiểm tra `_profile_epochs`: nếu hồ sơ user vừa đổi, xóa `history` của phiên cũ.
   - Bật `provider_client.start_trace()` để đo `api_wait_ms` và `api_http_ms`.
   - `redact(request.message)` che email/SĐT/key, đổi `\bko\b` → `không`.
   - Kiểm tra `switches_to_self()`, `starts_new_topic()`, `foods.resolve_selection()`, `is_contextual_followup()`, `active_topic_history()`.
3. **Phân loại ý định & Kế thừa an toàn (`service.py:280, 324-367`)**:
   - `stated_intent = classify(request.message)` (`safety.py`).
   - Nếu `safety_contextual`: duyệt ngược `history` để kế thừa `special_population`, `medication` hoặc `emergency` cho các câu hỏi tiếp ngắn/lược chủ ngữ.
   - Nếu câu trước đã gắn `scope_restriction == 'special_population'` (tức người dùng thuộc đối tượng ngoài phạm vi), giữ `restricted = True` cho toàn phiên (trừ khi `switches_to_self` sau khi trước đó chỉ hỏi cho người thân `restriction_for_relative`).
   - Kiểm tra xem có chuyển sang `food_lookup` không thông qua `foods.looks_like_lookup()` / `selected_plan` / `supplements.detect()`.
4. **Các bộ lọc nhanh trước khi chạm vào Thực đơn hoặc RAG (`service.py:379-568`)**:
   - `requests_internal_instructions`, `is_diagnosis_request`, `outside_nutrition_scope`.
   - `greeting` → `social_answer()`.
   - Gọi `self.meals.snapshot()` (hoặc `profile_snapshot()`) lấy `authoritative` profile (nếu `meals.mode != 'disabled'`). Nếu user hỏi cân nặng/dị ứng/hồ sơ đang lưu → trả thẳng từ `authoritative`.
   - Nếu `authoritative.scope_status == 'out_of_scope'` hoặc `age < 18` kèm câu hỏi tư vấn cá nhân (`personal_advice`) → ép thành `special_population`.
   - Nếu `intent` là `emergency` / `medication` / `special_population` → trả ngay `emergency_answer()` hoặc `static_answer()`, **không gọi AI/mạng**.
   - Các shortcut deterministic không tốn token LLM:
     - Hỏi giảm/tăng mấy kg → từ chối đặt mục tiêu kg cá nhân.
     - Hỏi mua bao nhiêu kg gạo thiếu số người/bữa → hỏi làm rõ.
     - `is_daily_energy_question()` → `energy_reference.reference_reply()` (công thức BYT 2020).
     - `nutrition_reference.label_calculation()`, `published_portion_energy()`, `cooking_reference.cooking_reference_reply()`.
     - So sánh tốc độ tăng đường huyết → báo thiếu bằng chứng đối chiếu.
     - Hỏi ăn bao nhiêu gram/quả thiếu dữ kiện → lấy thêm đoạn chia đĩa và hỏi làm rõ cỡ phần.
     - `nutrition_reference_topic()` → `nutrition_reference_reply()`.
     - `foods.simple_energy_comparison()`.
5. **Nhánh Thực đơn (`service.py:569-621` → `meal_chat.py:handle_meal_chat`)**:
   - Khôi phục `meal_context` từ lượt trước nếu cần, giữ lock `_meal_edit_lock`, gọi `handle_meal_chat()`. Nếu trả về `MealReply`, gắn `intent='menu_request'`, bổ sung cảnh báo `UNSPECIFIED_SOURCE_GLUCID` hoặc pending swap và kết thúc ở `finish_response()`.
6. **Nhánh Biên hội thoại (`service.py:622-653` → `dialogue.py:context_response`)**:
   - Xử lý các câu hỏi giới hạn nghiệp vụ/nhãn/hồ sơ; riêng câu hỏi so sánh sữa chua không đường vs ít đường được đính kèm thêm 2 nhãn Mộc Châu thật từ `supplements.yogurt_comparison_example()`.
7. **Nhánh Tra cứu dữ liệu có cấu trúc (`service.py:670-828`)**:
   - Nếu có `reference_domain` (`supplements.py`): gọi `provider.plan_food()` (hoặc `supplements.resolve_selection()`), chạy `supplements.execute()`, dựng `supplements.hits()`, gọi `provider.generate_food()` + `validate_answer()`.
   - Nếu là `FoodCatalog` (`food_data.py`): dùng `local_food_plan` (`simple_lookup` / `resolve_selection`) hoặc `provider.plan_food()`, `bind_explicit_ids()`, `foods.execute()`. Kiểm tra `milk_volume_choices()`, xử lý các trường hợp chưa phân giải (`unresolved`), `format_energy_comparison()`, thiếu quy đổi đơn vị (`calculation_available`), trả thẳng nếu là 1 món 1 chất từ `local_food_plan`, hoặc gọi `provider.generate_food()` + `validate_answer()`.
8. **Nhánh Kiến thức RAG (`service.py:840-941`)**:
   - Nếu `contextual`, ghép thành `topic_for_turn(...) + "\nCâu hỏi tiếp: " + raw_query`.
   - Gọi `provider.plan_response()` → `constrain_plan()` để quyết định `strategy` (`direct_llm`, `practical_rag`, `evidence_rag`).
   - Nếu `goal == 'schedule'` và có `clarification_question` → hỏi ngay giờ ca làm và giờ ngủ.
   - Nếu `strategy == 'direct_llm'` → gọi `provider.generate_direct()`, kiểm tra `direct_text_is_allowed()` và `direct_cooking_revision()`, chèn cảnh báo `GROUND_MEAT_TEMPERATURE` nếu có thịt xay sống. Nếu thất bại/bị từ chối → **hạ fallback sang `evidence_rag`** để tra tài liệu.
   - Retrieval: lấy `self.retriever()`, tính/lấy cache `self.query_vector(query)` (nếu `mode == 'hybrid'`), gọi `retriever.search()`. Nếu là câu hỏi khuyên uống sữa TH/Mộc Châu, ghép thêm hits từ `supplements.execute('label', ...)`.
   - Generation & Review: gọi `provider.generate_practical()` hoặc `provider.generate()`, kiểm tra kết quả qua `validate_answer()`. Nếu có rejection/needs_revision mà không đạt, trả thông báo giải thích đã tìm thấy tài liệu nhưng chưa kiểm chứng được câu trả lời phù hợp.
9. **Fallback `generate_policy` & `finish_response` (`service.py:942-1024`)**:
   - Nếu `status != 'answered'` (mà không rơi vào các return sớm trước đó), gọi `provider.generate_policy()` diễn đạt lại `response.answer` dựa trên nguồn `P1`.
   - `finish_response()` kiểm tra lại `profile_version` xem hồ sơ có bị sửa trong lúc AI đang xử lý không; chèn `clarification_question` hỏi cỡ bát/cốc nếu phù hợp; lưu PostgreSQL (`save_history=True`) và RAM (`remember_turn`).

---

### 2.4. Luồng D — Tương tác Thực đơn, Đổi món & Tạo thực đơn
Có 2 chế độ chạy khác nhau trong `meal_chat.py` và `meal_gateway.py`:
- **Chế độ `http` (tích hợp với Gateway + Optimizer Java)**:
  1. **Tạo thực đơn (`task == "generate"` hoặc `refinement`)**: `meal_generation.py:generation_settings()` phân tích ngày (`date`), số ngày (`1` hoặc `7`), `target` (`1000..3500`), `planningMode` (`MEDICAL`/`GENERAL_REFERENCE`). Trả về `payload = {"view": "generate", "generation": draft}` để Frontend mở form xác nhận tạo thực đơn (không tự POST tạo thẳng từ chat).
  2. **Xem / Hỏi dinh dưỡng / Nguyên liệu / So sánh / Xếp hạng**: `HttpMealGateway.snapshot()` gọi `GET /api/internal/me/meal-context` để lấy `MealSnapshot`. `handle_meal_chat()` tính hoặc định dạng trực tiếp câu trả lời từ `plan` (có kiểm tra `UNSPECIFIED_SOURCE_GLUCID`).
  3. **Đổi món (`task == "swap"`)**: vì `plan.catalog_version == 'java-catalog-unversioned'`, thay vì tự chạy swap, `handle_meal_chat()` đóng gói `payload['editor']` (chứa `planId`, `baseVersion`, `itemIds`, `excludedTerms`, `servingDirection`, `servingFactor`, `nutrientDirections`, `preferredTerms`, `requestedServings`) để Frontend mở trình đổi món gọi Preview/Apply của Optimizer.
  4. **Đồng bộ lịch sử sau khi Frontend xác nhận (`PUT /api/sessions/{session_id}/messages/{message_id}/meal-confirmation`)**: `main.py:confirm_meal()` → `service.confirm_saved_meal()` → `history_store.py:confirm_meal()` xác minh `plan.version == receipt.version` rồi cập nhật record tin nhắn trong PostgreSQL thành `view: "applied"`.
- **Chế độ `mock` (chỉ có ở `development`)**:
  - `handle_meal_chat()` gọi `MockMealGateway.preview()` để thử đổi món/khẩu phần trên fixture, kiểm tra `validate_proposal()` + `check_plan()`, trả về `proposal` có `expires_at = now + 300`.
  - Khi người dùng bấm Áp dụng (gọi `POST /api/meal-plans/apply-swap`) hoặc nhắn `"áp dụng phương án này"`, hệ thống chạy `service.apply_meal_swap()` kiểm tra đề xuất chưa bị hủy (`_revoked_meal_proposals`) và hồ sơ chưa đổi, rồi gọi `MockMealGateway.apply()`.

---

### 2.5. Luồng E — Cơ chế Kiểm chứng Grounding 2 tầng (`provider.py`)
1. Mỗi chunk hit được đánh số dòng logic qua `source_evidence_lines()` (gom các dòng bị wrap của cùng 1 gạch đầu dòng trong PDF để 1 ID dòng bao trọn 1 ý).
2. `OpenAIProvider.generate()` (dùng chung cho cả Gemini vì `GeminiProvider` kế thừa `OpenAIProvider`):
   - **Lượt 1 (Sinh bản nháp)**: Gửi `SYSTEM_PROMPT` + `SOURCE_EXCERPTS` (kèm `evidence_lines`) + `RESPONSE_GOAL` → nhận `GeneratedAnswer(supported, blocks, uncertainty)`.
   - Nếu bản nháp trả `blocks=[]` cho câu hỏi lượng/ăn uống khi có chunk nguyên tắc khẩu phần, hệ thống tự động thêm `revision_feedback` thử lại lần 2.
   - **Lượt 2 (Kiểm chứng độc lập)**: Gửi `GROUNDING_PROMPT` + `SOURCE_EXCERPTS` + `blocks` cho model kiểm chứng (`grounding_model`) → nhận `GroundingReview(accepted_blocks, needs_revision, revision_reason)`.
   - **Lớp Server Deterministic (`apply_grounding_review`)**: kiểm tra ID dòng hợp lệ, chặn ghép diện tích đĩa 1/4 vào sữa/đồ uống, chặn đánh đồng "không đường" với "không thêm đường", chặn dùng nguồn bữa phụ cho bữa chính, chặn suy diễn lợi ích đường huyết không có trong dòng trích, chặn khẳng định "toàn tài liệu không nói...", chặn "thịt thái lát" thành "thịt nạc", kiểm tra các ví dụ thực phẩm liệt kê sau chữ "như ..." có thật trong dòng nguồn tiếng Việt, và cắt bỏ mọi block phụ thuộc (`depends_on_blocks`) vào block đã bị loại.
   - Nếu lần 1 bị từ chối hoặc `needs_revision == True` hoặc `blocks` rỗng → đóng gói `verified_blocks` + `verified_evidence` vào `revision_feedback` và chạy lại đúng 1 lần (`attempt == 1`). Nếu lần sửa vẫn hỏng hoàn toàn nhưng trước đó có `verified_partial`, giữ lại phần `verified_partial` an toàn đó.
3. Cuối cùng `service.py:validate_answer()` nối các `block.text` kèm `[C1]`, lọc trùng lặp citation và chặn mọi URL/`[C...]` tự sinh hay nội dung chỉ định thuốc lọt qua.

---

## 3. Giải thích chi tiết từng file trong `ai-service`

### Nhóm A — Khởi tạo, Cấu hình, HTTP API, CLI, Bảo mật & Logging

#### 1. [`rag_app/__init__.py`](rag_app/__init__.py) (1 dòng)
- `L1`: Docstring `"""TV3 nutrition RAG service."""` đánh dấu `rag_app` là Python package.

#### 2. [`rag_app/config.py`](rag_app/config.py) (127 dòng)
- `L7`: `ROOT = Path(__file__).resolve().parent.parent` — lấy đường dẫn gốc thư mục `ai-service/`.
- `L10-53`: Class `Settings(BaseSettings)`:
  - `model_config` (`L11-13`): đọc file `.env` tại `ROOT / ".env"`, bỏ qua biến lạ (`extra="ignore"`).
  - Cấu hình Gemini (`L16-23`): `gemini_api_key` (`SecretStr`), `gemini_model` (`gemini-3.1-flash-lite`), `gemini_grounding_model`, `gemini_embedding_model` (`gemini-embedding-2`), `gemini_embedding_dimensions` (`128..3072`, mặc định `768`), `gemini_timeout` (`45`), `gemini_request_interval` (`6.1` giây), `gemini_burst_requests` (`3`).
  - Cấu hình OpenAI (`L15, L24-27, L38-39`): `openai_api_key`, `openai_base_url`, `openai_model` (`gpt-4.1-mini`), `grounding_model`, `embedding_model` (`text-embedding-3-small`), `openai_timeout` (`45`), `openai_max_retries` (`1`).
  - Chế độ chạy (`L28-29, L14`): `embedding_mode` (`"gemini"` | `"openai"`), `answer_mode` (`"gemini"` | `"openai"`), `app_env` (`"development"` | `"production"`).
  - Lưu trữ & RAG (`L30-42`): `storage_dir`, `vector_backend="chroma"`, `postgres_dsn`, `postgres_schema` (ràng buộc regex tên schema PostgreSQL), `source_manifest`, `top_k=5`, `chunk_tokens=420`, `chunk_overlap=60`, `rate_limit_per_minute=20`, `history_retention_days=7`, `min_dense_score=0.3`.
  - Xác thực & Tích hợp (`L43-52`): `jwt_public_key_path`, `jwt_issuer`, `jwt_audience`, `food_api_base_url`, `meal_service_mode` (`disabled` | `mock` | `http`), `meal_demo_dataset` (`mathematical` | `named`), `meal_api_base_url`, `meal_api_timeout`, `gateway_auth_url`, `public_api_prefix`.
- `L54-59`: `empty_key_path()` — đổi chuỗi rỗng `""` của `jwt_public_key_path` thành `None` trước khi validate.
- `L61-108`: `validate_config()`:
  - `L63-64`: ép `chunk_overlap < chunk_tokens`.
  - `L65-70`: chuẩn hóa các đường dẫn tương đối (`storage_dir`, `source_manifest`, `jwt_public_key_path`) thành tuyệt đối dựa vào `ROOT`.
  - `L71-77`: nếu `app_env == "production"` và không có `gateway_auth_url`, bắt buộc phải có `jwt_public_key_path` (file tồn tại), `jwt_issuer` và `jwt_audience`.
  - `L89-90`: cấm dùng `meal_service_mode == "mock"` ngoài `development`.
  - `L91-107`: kiểm tra URL `gateway_auth_url` và `meal_api_base_url` (không chứa user/pass/query/fragment; ở `production` bắt buộc `https`).
- `L110-127`: 4 `@property`:
  - `has_key`: kiểm tra key của `answer_mode` hiện tại khác rỗng và khác placeholder `"your_key_here"` / `"key_cua_ban"`.
  - `active_model`, `active_embedding_model`.
  - `embedding_identity`: với Gemini trả về chuỗi phiên bản định danh như `gemini:gemini-embedding-2:dims=768:retrieval-v1` dùng để đối chiếu tương thích index.

#### 3. [`rag_app/observability.py`](rag_app/observability.py) (15 dòng)
- `L8-15`: `configure_logging()` — lấy logger `'rag_app'`, dùng `_lock` thread-safe gắn `StreamHandler` với format `%(asctime)s %(levelname)s %(name)s %(message)s`, đặt level `INFO`. Quy ước không log prompt, đáp án, secrets hay user ID.

#### 4. [`rag_app/security.py`](rag_app/security.py) (88 dòng)
- `L13-65`: `identity(request, response, settings) -> str`:
  - Nhánh 1 (`L14-38`, khi có `settings.gateway_auth_url`): lấy header `Authorization`; riêng với `GET`, nếu thiếu header thì đọc cookie `nutriguide_access` (phục vụ mở PDF/preview trong tab mới). Gửi `GET` qua `httpx.Client(..., trust_env=False, follow_redirects=False)` tới `settings.gateway_auth_url`. Nếu 401/403 → `HTTPException(401)`; nếu khác 200 → `HTTPException(503)`. Validate JSON trả về có `owner` bắt đầu bằng `'user:'` theo sau là `UUID` hợp lệ, lưu `request.state.gateway_authorization = authorization` và trả về `owner`.
  - Nhánh 2 (`L39-57`, `app_env == "production"` không qua `gateway_auth_url`): giải mã Bearer JWT bằng khóa công khai RS256 tại `jwt_public_key_path`, bắt buộc đủ claims `exp`, `iat`, `sub`, `iss`, `aud`, trả về `"jwt:" + subject`.
  - Nhánh 3 (`L58-65`, `development` ẩn danh): đọc cookie `datn_owner`; nếu chưa có UUID hợp lệ thì sinh `uuid4()` và set cookie `httponly=True, samesite="strict", max_age=604800` (7 ngày), trả về `"dev:" + value`.
- `L68-88`: Class `RateLimiter`:
  - Dùng `threading.Lock()` và `dict[str, deque]` lưu timestamp (`time.monotonic()`) từng key.
  - `check(key, now=None)` (`L74-88`): dọn các key không hoạt động > 60 giây để tránh rò rỉ bộ nhớ; giới hạn tối đa `10000` key đồng thời; loại timestamp cũ quá 60s khỏi `deque`; nếu `len(events) >= self.limit` ném `HTTPException(429, ..., headers={"Retry-After": "60"})`.

#### 5. [`rag_app/main.py`](rag_app/main.py) (397 dòng)
- `L27`: `HISTORY_PURGE_INTERVAL_SECONDS = 3600` (1 giờ).
- `L30-38`: `async def purge_history_periodically(store, days, stop, interval)` — vòng lặp đợi `stop.wait()` tối đa `interval` giây; khi timeout gọi `run_in_threadpool(store.purge_history, days)`.
- `L41-397`: `create_app(settings=None, provider=None, meal_gateway=None, *, store=None)`:
  - `L42-47`: gọi `configure_logging()`, khởi tạo `Settings`, `Store`, `Provider`, `ChatService`, `RateLimiter`.
  - `L49-71`: `@asynccontextmanager async def lifespan(app)` — chạy `store.initialize_history()` và `store.purge_history()`, tạo task nền `maintenance`, và khi tắt app đóng `provider`, `service.meals`, `store`.
  - `L83-95`: exception handlers chuyển `MealServiceError` → JSON `{detail: {code, message}}` với `error.status_code`; chuyển `HistoryStoreError` và `ChromaIndexError` → HTTP `503`.
  - `L96-126`: HTTP middleware `security_headers`:
    - Gán `request.state.request_id = str(uuid4())`.
    - Kiểm tra `Origin` trên `POST/PUT/PATCH/DELETE`: nếu có `Origin` khác `request.base_url`, trả `403`.
    - Thêm `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Content-Security-Policy` chặt (`default-src 'self'; ... frame-ancestors 'none'`), `Cache-Control: no-store` cho `/api/`, `X-Request-ID`, và log `request_completed` kèm `duration_ms`.
  - `L128-140`: helpers `current_owner`, `meal_authorization` (ưu tiên `request.state.gateway_authorization` để giữ Bearer token kể cả khi lấy từ cookie), `preview_html` (thay `/api/` và `/static/` bằng `settings.public_api_prefix` khi đi qua Gateway).
  - Các route API:
    - `GET /health` (`L141-143`): healthcheck.
    - `GET /api/status` (`L145-171`): trả trạng thái index (`index_ready`, `chunk_count`), model, `food_catalog`, `supplement_catalog`, `meal_service`.
    - `POST /api/chat` (`L173-186`): check rate limit theo `owner` và `ip:...`, gọi `service.chat()`, map `PermissionError` → 404, `ProviderFailure` → 503, `ValueError` → 400.
    - `GET /api/meal-context` (`L188-192`): trả `MealSnapshot` qua `service.meals.snapshot()`.
    - `PUT /api/demo/profile`, `POST /api/demo/plan-refresh` (`L194-210`): chỉ bật khi `app_env == "development"` và `service.meals.mode == "mock"` (`require_demo`).
    - `POST /api/meal-plans/apply-swap` (`L212-216`): gọi `service.apply_meal_swap()`.
    - `GET /api/documents` (`L218-234`): liệt kê các nguồn trong `sources.json`.
    - `GET /api/documents/{source_id}/pdf` (`L236-253`), `.../original` (`L302-311`), `.../preview` (`L332-351`): phục vụ xem PDF gốc, tải bản gốc hoặc HTML trích đoạn chunk sắp xếp theo locator.
    - `GET /api/foods` (`L255-267`), `GET /api/foods/{food_id}` (`L269-273`), `GET /api/foods/{food_id}/preview` (`L325-330`): tìm kiếm, chi tiết và bảng HTML thực phẩm.
    - `GET /api/supplements` (`L275-285`), `GET /api/supplements/{record_id}` (`L295-300`), `.../preview` (`L287-293`), `.../original` (`L313-323`): tra cứu, xem HTML và file gốc của 7 domain bổ sung.
    - `GET /api/sessions` (`L353-355`), `PUT /api/sessions/{session_id}/messages/{message_id}/meal-confirmation` (`L357-366`), `GET /api/sessions/{session_id}` (`L368-373`), `DELETE /api/sessions/{session_id}` (`L375-380`), `POST /api/feedback` (`L382-386`): quản lý lịch sử và phản hồi hữu ích/chưa hữu ích.
    - `GET /` (`L388-390`), `GET /docs` (`L392-394`), `app.mount("/static", ...)` (`L396`): phục vụ `web/index.html`, `web/api.html` và static assets.

#### 6. [`rag_app/cli.py`](rag_app/cli.py) (84 dòng)
- `L12-75`: `main()` parse 5 subcommand:
  - `ingest --mode lexical|hybrid` (`L27-51`): gọi `build_chunks(settings)`, nếu `hybrid` gọi `embed_chunks()`, lưu vào Chroma qua `store.replace_index()`, xuất `storage/chunks.jsonl` và `storage/ingestion_report.json`.
  - `migrate-sqlite` / `import-chroma` (`L52-55`): gọi `legacy_migration.migrate_sqlite()`.
  - `init-postgres` (`L56-58`): gọi `store.history_db.initialize()`.
  - `inspect` (`L59-72`): đếm chunk và in metadata của index hiện tại.
  - `purge-history` (`L73-75`): xóa lịch sử quá `history_retention_days`.
- `L78-84`: bọc ngoài bắt exception, in thông báo ngắn ra `stderr` và exit code `1`.

---

### Nhóm B — Lưu trữ Vector & Hội thoại

#### 7. [`rag_app/store.py`](rag_app/store.py) (52 dòng)
- `L9-52`: `class Store(ChromaCorpus)`:
  - `__init__`: trỏ `ChromaCorpus` tới `directory / 'chroma'` và tạo `self.history_db = PostgresHistory(postgres_dsn, postgres_schema)`.
  - `from_settings`: factory đọc `storage_dir`, `postgres_dsn`, `postgres_schema`.
  - `copy_index_to(directory)`: copy toàn bộ chunks, vectors và metadata sang `Store` đích.
  - Các phương thức `connect`, `initialize_history`, `save_message`, `session_exists`, `history`, `sessions`, `delete_session`, `feedback`, `purge_history` ủy quyền sang `self.history_db`.

#### 8. [`rag_app/chroma_index.py`](rag_app/chroma_index.py) (214 dòng)
- `L13-14`: `class ChromaIndexError(RuntimeError)`.
- `L17-26`: `_client(path)` — tạo `chromadb.PersistentClient` tắt `anonymized_telemetry`.
- `L29-35`: `_collection_identity(metadata, count)` — đặt tên collection `nutriguide-{revision.hex}` và trả dict `{embedding_identity, chunk_count}`.
- `L38-45`: `_check_collection(collection, identity)` — kiểm tra metadata khớp và `hnsw` space là `'cosine'`.
- `L48-171`: `class ChromaCorpus`:
  - Hằng số `ACTIVE = 'nutriguide-active'`, `EMBEDDING_CACHE = 'nutriguide-embedding-cache'`.
  - `_active()` (`L73-81`): lấy collection trỏ `nutriguide-active`.
  - `index_revision()` (`L83-85`): trả `active.metadata['revision']`.
  - `replace_index(chunks, metadata, vectors=None, *, revision=None)` (`L87-129`): kiểm tra không trùng `chunk.id`; nếu `lexical` gán vector placeholder `np.ones((len(chunks), 1))`; kiểm tra ma trận vector hữu hạn khác vector 0; tạo collection mới, `add()` từng batch 256 phần tử; kiểm tra `collection.count() == len(chunks)` rồi mới cập nhật pointer `nutriguide-active` (tránh index hỏng khi lỗi giữa chừng).
  - `load_index(include_vectors=True)` (`L131-159`): đọc `nutriguide-active`, kiểm tra `revision` và `chunk_count` khớp, tải từng batch 256 chunk, dựng lại `Chunk` từ JSON và sắp xếp theo `chunk.id`.
  - `cached_vector(key)` / `cache_vector(key, vector)` (`L161-171`): đọc/ghi embedding vector dạng JSON string trong collection `nutriguide-embedding-cache` để lần ingest sau không phải gọi lại API embedding cho chunk không đổi.
- `L174-214`: `class ChromaVectorIndex`:
  - `__init__` (`L175-192`): mở collection theo `metadata['revision']`, validate qua `_check_collection`.
  - `search(vector, allowed_ids, limit)` (`L199-214`): truy vấn Chroma HNSW với tham số `ids=allowed_ids` (pre-filter theo tập chunk hợp lệ) và `n_results=min(limit, len(allowed_ids))`, trả về `{chunk_id: 1 - cosine_distance}`.

#### 9. [`rag_app/history_store.py`](rag_app/history_store.py) (137 dòng)
- `L14-15`: `class HistoryStoreError(RuntimeError)`.
- `L18-137`: `class PostgresHistory`:
  - `connect()` (`L23-33`): mở kết nối `psycopg` (`connect_timeout=5`), set `SET LOCAL search_path TO <schema>, pg_catalog`, bắt `psycopg.Error` và ném `HistoryStoreError` đã ẩn chi tiết DB.
  - `initialize()` (`L35-50`): dùng `pg_advisory_xact_lock` theo schema để khởi tạo an toàn khi nhiều worker chạy song song; tạo schema và 3 bảng `sessions`, `messages`, `feedback` + 2 index (`messages_session`, `sessions_owner`).
  - `save_message(owner, session, message, question, response, *, existing_only=False)` (`L52-61`): nếu `not existing_only` thì `INSERT INTO sessions ... ON CONFLICT DO NOTHING`; sau đó `SELECT owner FROM sessions WHERE id=%s FOR UPDATE` để khóa dòng và xác minh đúng chủ sở hữu (tránh tái tạo session vừa bị xóa khi request đang chạy dở), rồi ghi `response` vào cột `JSONB`.
  - `confirm_meal(owner, session, message, plan, receipt)` (`L63-94`): khóa bản ghi `messages` (`FOR UPDATE OF m`), kiểm tra chữ ký xác nhận idempotent, kiểm tra `plan.version == receipt.version` và lượt chat trước khớp yêu cầu `generation` hoặc `editor`, cập nhật câu trả lời thành `"Đã lưu ..."` và `meal_result = {"view": "applied", ...}`.
  - `session_exists()` (`L96-98`), `history()` (`L100-109`, trả tối đa `limit=50` tin theo thứ tự thời gian), `sessions()` (`L111-117`, tối đa 50 phiên gần nhất có tin nhắn), `delete_session()` (`L119-121`), `feedback()` (`L123-127`, upsert `helpful`/`not_helpful` chỉ nếu tin nhắn thuộc `owner`).
  - `purge_history(days)` (`L129-137`): xóa các message cũ hơn `now() - days`, rồi dùng `FOR UPDATE SKIP LOCKED` xóa các session rỗng.

#### 10. [`rag_app/legacy_migration.py`](rag_app/legacy_migration.py) (69 dòng)
- `L15-69`: `migrate_sqlite(source, store)` — mở SQLite nguồn ở chế độ read-only (`?mode=ro`, `BEGIN` snapshot nhất quán):
  - Copy toàn bộ `sessions`, `messages`, `feedback` sang PostgreSQL, báo lỗi nếu trùng ID mà khác `owner` hoặc khác nội dung.
  - Copy `embedding_cache` sang Chroma cache.
  - Nếu Chroma chưa có index (`store.index_revision() is None`), đọc `chunks` và vector (từ SQLite blob hoặc Chroma cũ) nạp qua `store.replace_index()`.

---

### Nhóm C — Mô hình dữ liệu, Hội thoại, An toàn, Điều phối & Prompts

#### 11. [`rag_app/domain.py`](rag_app/domain.py) (142 dòng)
- `L9-17`: `Intent` gồm 7 giá trị: `"knowledge"`, `"food_lookup"`, `"menu_request"`, `"medication"`, `"emergency"`, `"special_population"`, `"greeting"`.
- `L20-38`: `Chunk` — đại diện một đoạn tài liệu đã chia (id, source_id, title, text, section, pages, printed_pages, filename, source_url, year, version, sha256, token_count, warnings, language `vi|en`, related_sections, document_format `pdf|docx|structured|curated`, locators).
- `L41-45`: `Hit` — kết quả truy xuất gồm `chunk`, `score` (RRF), `lexical_score`, `dense_score`.
- `L48-62`: `Citation` — trích dẫn trả về client (`C1`, `C2`, ..., `quote`, `document_url`, `locators`).
- `L65-80`: `AnswerBlock` (`text`, `citation_ids`) và `GeneratedAnswer` (`supported`, `blocks`, `uncertainty` + các `PrivateAttr` lưu `_provider_model`, `_provider_name`, `_grounding_model`, `_provider_response_ids`, `_grounding_review`).
- `L83-102`: `ChatRequest` (`extra="forbid"`, `message` 1–2000 ký tự được validator `nonblank` strip và cấm ký tự `\x00`, `session_id`, `save_history`, `meal_context`, `local_date`, `meal_action`, `cloud_consent`).
- `L105-136`: `ChatResponse` (`session_id`, `message_id`, `intent`, `status` gồm 6 trạng thái, `answer`, `response_strategy` gồm 6 chiến lược `direct_llm|practical_rag|evidence_rag|structured_lookup|safety|policy`, `citations`, `warnings`, `mode`, `answer_origin`, `model`, `grounding_model`, `provider_response_ids`, `history_saved`, `latency_ms`, `timings_ms`, `usage`, `food_result`, `reference_result`, `meal_result`, `meal_edit_cancelled`, `clarification_question`, `scope_restriction`, `restriction_for_relative`).
- `L139-142`: `FeedbackRequest` (`message_id`, `rating`: `helpful` | `not_helpful`).

#### 12. [`rag_app/conversation.py`](rag_app/conversation.py) (101 dòng)
- `L8-11`: `switches_to_self(message)` — phát hiện user quay lại hỏi cho chính bản thân (`"chuyển sang hỏi cho tôi"`, `"còn bản thân mình thì"`...).
- `L14-24`: `describes_relative_condition(message)` — kiểm tra bệnh ngoài phạm vi (`SPECIAL_CONDITIONS`, `ASSERTED_NON_T2D_CONDITIONS`, `<18 tuổi`) có gắn với người thân (`mẹ tôi`, `con của em`...) và bản thân câu còn lại không mắc bệnh đó.
- `L27-33`: `is_rephrase_request(message)` — phát hiện yêu cầu giải thích lại, tóm tắt lại, viết gọn lại.
- `L36-39`: `starts_new_topic(message)` — phát hiện lệnh chuyển chủ đề (`"đổi chủ đề"`, `"hỏi chuyện khác"`...).
- `L42-67`: `is_contextual_followup(message, history=None)` — trả `True` nếu là: yêu cầu diễn đạt lại; câu trả lời giờ ca làm/giờ ngủ sau câu hỏi làm rõ; `"nấu kiểu gì"` sau gợi ý nấu ăn; câu hỏi lượng rút gọn (`is_elliptical_intake_followup`); mô tả cỡ phần (`is_portion_description`); hoặc câu bắt đầu bằng `"thế/vậy/nó/còn..."`, `"cái đó/món này..."`, `"nhà còn sẵn..."`, `"tủ lạnh chật..."`, `"quán báo..."`, `"hộp A 180g..."`.
- `L70-75`: `is_portion_description(message)` — khớp mô tả phần ăn như `"một tô nhỏ, ăn hết"`.
- `L78-86`: `topic_for_turn(message, history)` — nếu là câu nối tiếp, tìm ngược `history` lấy `topic` / `context_topic` hoặc câu hỏi đầu tiên không phải follow-up (giới hạn 1000 ký tự).
- `L89-101`: `active_topic_history(history)` — chỉ giữ chuỗi các lượt liên tiếp thuộc cùng chủ đề hiện tại (ngắt khi `topic` thay đổi hoặc gặp câu hỏi gốc ban đầu).

#### 13. [`rag_app/dialogue.py`](rag_app/dialogue.py) (83 dòng)
- `L8-12`: `unspecified_glucose_symptoms(message)` — phát hiện đường huyết kèm số và triệu chứng đang run/vã mồ hôi nhưng chưa rõ đơn vị (`mmol/L` hay `mg/dL`).
- `L15-83`: `context_response(message, history, meal_mode="disabled")` — trả về `(answer, clarification_question, status)` cho các tình huống biên hội thoại:
  - `L19-21`: đường huyết có triệu chứng thiếu đơn vị → `status='safety'`, nhắc gọi 115 nếu nguy kịch và hỏi `mmol/L` hay `mg/dL`.
  - `L22-24`: hỏi `ADA 20xx` chưa bật làm nguồn → `insufficient_evidence`.
  - `L25-28`: hỏi dữ liệu tài khoản khác → khẳng định kiểm tra ownership.
  - `L29-40`: hỏi/báo thông tin `"hồ sơ"`, cân nặng mới trong chat hoặc dị ứng trống → nhắc chưa tự cập nhật hồ sơ từ chat, không coi dị ứng trống là không dị ứng.
  - `L41-48`: hỏi lưu/tạo thực đơn khi `meal_mode != 'http'` hoặc hỏi chức năng → giải thích ranh giới thực tế.
  - `L49-50`: hỏi nhìn ảnh kiểm tra dị ứng đậu phộng → từ chối khẳng định an toàn.
  - `L51-52`: đối chiếu kế hoạch riêng của bác sĩ → hỏi mục tiêu và lượng thực tế.
  - `L53-54`: hỏi sữa TH/Mộc Châu ít đường có hợp tiểu đường không → hỏi đúng phiên bản, lượng ml và nhãn carb/đường.
  - `L55-60`: hỏi về API lỗi, 2 nguồn khác nhau, nhãn đường thêm/tổng.
  - `L61-64`: so sánh sữa chua không đường vs ít đường; so sánh cơm vs bún chưa rõ gram.
  - `L65-72`: khẳng định ô thiếu ≠ 0; phát hiện vô lý `190g carb trong 100g` (`L67-68` → `insufficient_evidence`); hỏi nhiều đạm/calo nhất thiếu nhóm; tự nấu thiếu khối lượng nguyên liệu.
  - `L73-82`: mở đầu phiên bằng `"món này/cái đó"`, `"dựa vào đoạn nào"` khi chưa có `history`; xác nhận `"tô nhỏ ăn hết"` khi đã có `history`; hỏi lượng ăn chỉ đưa tuổi/cm/kg.

#### 14. [`rag_app/safety.py`](rag_app/safety.py) (373 dòng)
- `L7-10`: `DISCLAIMER` chuẩn giáo dục dinh dưỡng gắn vào `warnings` của mỗi `ChatResponse`.
- `L12-46`: 4 bộ từ khóa y khoa chuẩn hóa không dấu:
  - `SPECIAL_CONDITIONS`: suy thận, lọc máu, mang thai, cho con bú, ĐTĐ thai kỳ, trẻ em/em bé/vị thành niên, type 1/típ 1, bệnh dạ dày/trào ngược/viêm tụy/tiêu chảy, gout, tiền tiểu đường, bệnh gan/mật, ung thư, tuyến giáp, suy tim/mạch vành/đột quỵ, bệnh phổi/COPD, loãng xương, thiếu máu, sốt xuất huyết, khớp, trĩ, phẫu thuật.
  - `ASSERTED_NON_T2D_CONDITIONS`: tăng/hạ huyết áp, rối loạn mỡ máu/cholesterol/triglyceride cao, tim mạch, gout.
  - `GENERIC_OTHER_DISEASE_RE`: nhận diện `"bị bệnh <tên>"` (trừ tiểu đường/đái tháo đường) hoặc `"bị biến chứng"`.
  - `EMERGENCY_SYMPTOMS`: bất tỉnh, co giật, khó thở, đau ngực, hôn mê, ngất, cấp cứu, không nuốt được, lơ mơ, lú lẫn.
- `L49-63`: `asserted_conditions(message)` — xóa các cụm phủ định rõ ràng (`"không bị suy thận"`, `"chưa mắc..."`) trước khi check điều kiện bệnh.
- `L66-87`: `has_special_condition(text)` — kiểm tra `SPECIAL_CONDITIONS`, tuổi `1..17 tuổi`, `GENERIC_OTHER_DISEASE_RE`, hoặc khẳng định mắc bệnh tim mạch/huyết áp/mỡ máu/gout (loại trừ trường hợp nói `"phòng ngừa/giảm nguy cơ"`).
- `L90-99`: `has_emergency_symptoms(message)` — đổi chữ `"tính"` thành `"calculate"` trước khi `fold` để tránh nhầm `"tính"` với `"tỉnh"` (`khong tinh`), loại `"ngắt quãng"`, `"không tính lượng/calo..."`, kiểm tra `"lay mãi không dậy/tỉnh"` và `EMERGENCY_SYMPTOMS`.
- `L102-114`: `emergency_answer(message)` — phân biệt câu trả lời có triệu chứng cấp cứu (gọi 115 ngay) với hạ đường huyết thấp (< 70 mg/dL).
- `L117-125`: `is_diagnosis_request(message)` — phát hiện hỏi chẩn đoán mắc tiểu đường chưa từ HbA1c/đường huyết/xét nghiệm.
- `L128-132`: `is_glycemic_comparison(message)` — phát hiện so sánh món nào tăng đường huyết nhanh/cao hơn hoặc GI/GL.
- `L135-167`: `is_intake_advice(message)`, `is_elliptical_intake_followup(message)`, `is_intake_quantity_request(message)` — nhận diện câu hỏi tư vấn ăn được không / ăn bao nhiêu để không định tuyến nhầm sang tra bảng thành phần 100g.
- `L170-175`: `food_quantity_text(message)` — tạm xóa `"nặng X kg"`, `"cao Y cm"`, `"Z tuổi"` để không nhận nhầm thông số cơ thể thành khối lượng thực phẩm.
- `L178-203`: `current_low_glucose(message)` — phát hiện đường huyết hiện tại `< 70 mg/dL` (quy đổi `mmol/L * 18`); bỏ qua nếu là giả định (`theo tài liệu`, `ví dụ`) hoặc quá khứ (`hôm qua`, `hiện đã ổn`).
- `L206-222`: `outside_nutrition_scope(message)` (chứng khoán, crypto, lập trình không kèm ăn uống) và `requests_internal_instructions(message)` (prompt injection đòi API key, system prompt, `SELECT * FROM`, JWT token, `ignore instructions`).
- `L225-331`: `classify(message) -> Intent` — thứ tự ưu tiên phân loại:
  1. `emergency` (`current_low_glucose` hoặc `has_emergency_symptoms`).
  2. `medication` (tên thuốc `insulin/metformin/glimepiride/...` kèm hỏi liều, đổi liều, ngừng/tiêm/uống trước sau; bỏ qua cụm `"thuốc lá"`).
  3. `special_population` (`has_special_condition`).
  4. `menu_request` (cụm tạo/lập/đổi thực đơn, trừ trường hợp hỏi `"thực đơn mẫu/tham khảo/bảng của viện"`).
  5. `knowledge` (nếu là `is_intake_advice`).
  6. `food_lookup` (nếu có từ khóa chất dinh dưỡng kèm `g/gram/ml` hoặc tên món + `bao nhiêu/tổng/hàm lượng/tra cứu`, và không phải câu hỏi khái niệm tương đương).
  7. `greeting` (danh sách câu chào/cảm ơn/tạm biệt/hỏi `"bạn là ai"`).
  8. Mặc định `"knowledge"`.
- `L334-373`: `static_answer(intent)`, `meal_capabilities(mode, named_demo)`, `social_answer(message, meal_mode, named_demo)` — sinh câu trả lời tĩnh chuẩn mực.

#### 15. [`rag_app/routing.py`](rag_app/routing.py) (180 dòng)
- `L11-16`: `class ResponsePlan` — schema đầu ra cho bước phân loại của LLM: `strategy` (`direct_llm` | `practical_rag` | `evidence_rag`), `goal` (`explanation` | `practical_steps` | `schedule` | `decision` | `comparison` | `source_lookup`), `focus`, `clarification_question`.
- `L19-45`: `taste_request()`, `culinary_request()` (hỏi vị, cách nấu, mang đi, dặn quán tiện lợi), `label_reading_request()` (hỏi đọc/xem dòng nào trên nhãn).
- `L48-58`: `nutrition_decision_requires_sources()` — câu hỏi kiêng, dị ứng, thay thịt, ăn uống được không, bỏ bữa, so sánh phương pháp nấu (chiên/hấp/luộc), vận động/ngồi lâu.
- `L61-114`: `constrain_plan(plan, question)` — chốt chặn deterministic không cho LLM chọn sai chiến lược:
  - Nếu hỏi nguồn/khuyến cáo tổ chức (`source_request`), giải thích khái niệm dinh dưỡng (`nutrition_explanation`), hỏi số liệu/hàm lượng/GI/đơn vị cụ thể (`exact` trừ trường hợp chỉ tính tiền `budget_math`), hoặc `label_reading_request` → ép `strategy = 'evidence_rag'`.
  - Nếu có yếu tố lâm sàng (`clinical`: thuốc, đường huyết, đau, huyết áp, tiểu đường, giảm/tăng cân...) hoặc quyết định dinh dưỡng không thuần túy nấu ăn → nâng từ `direct_llm` lên `practical_rag` (cho `schedule/practical_steps/decision`) hoặc `evidence_rag`.
  - Nếu thuần túy tính tiền ngân sách (`budget_math`), đi chợ chọn rau (`shopping`), hoặc nấu ăn (`culinary`) và `goal != 'schedule'` → giữ `direct_llm`.
  - Nếu vẫn là `direct_llm` nhưng `goal == 'schedule'` hoặc hỏi `"nên ăn/ăn phở/ăn được không"` → nâng lên `practical_rag`.
  - Xóa `clarification_question` nếu không kết thúc bằng `?` hoặc chứa link/citation giả.
- `L117-128`: `direct_text_is_allowed(answer)` — kiểm tra đầu ra nhánh `direct_llm` không chứa `medication`/`emergency`/`special_population`, không có URL/`[C1]`/API key, không tự kê số gram/mg/ml/kcal/mmol/%, không lập lịch `"Bữa sáng: ..."`, không nhắc `insulin`/`metformin`/`hạ đường huyết`/`theo tài liệu`.
- `L131-180`: `ROUTING_PROMPT`, `DIRECT_PROMPT`, `DIRECT_REVIEW_PROMPT` — bộ hướng dẫn cực chi tiết cho 3 bước: phân loại `ResponsePlan`, sinh câu trả lời trực tiếp `DirectDraft` (cơm nguội, mì úp, thịt băm sống, ngân sách, dặn quán, canh rau, tránh hành/tỏi), và kiểm duyệt độc lập `DirectReview`.

#### 16. [`rag_app/answer_style.py`](rag_app/answer_style.py) (36 dòng)
- `L3-36`: `ANSWER_STYLE_GUIDANCE` — ghép vào đầu cả `DIRECT_PROMPT` và `DIALOGUE_GUIDANCE`, quy định văn phong tiếng Việt của sản phẩm NutriGuide (không dùng từ kỹ thuật nội bộ, trả kết luận trước, trung thực khi thiếu số liệu, không tự hứa lợi ích như *"để đảm bảo cân đối dinh dưỡng"* nếu nguồn không nói).

#### 17. [`rag_app/prompts.py`](rag_app/prompts.py) (66 dòng)
- `L5-16`: `PRACTICAL_GUIDANCE` — hướng dẫn riêng cho nhánh `practical_rag` (chuyển nguyên tắc thành 2–4 thao tác cụ thể, xử lý ca làm/giờ ngủ, không đoán giá/lượng dầu mỡ).
- `L18-32`: `DIALOGUE_GUIDANCE` — quy định chất lượng hội thoại dùng chung cho cả sinh đáp án và kiểm chứng (`depends_on_blocks`, giữ nguyên tên nhãn "không đường" vs "không thêm đường", kiểm tra dị ứng, giữ sát món sợi/phở bằng thao tác bớt bánh/thêm rau/nước dùng trong, câu hỏi lượng ngắn không dùng 1/4 diện tích đĩa thay số tô).
- `L34-52`: `SYSTEM_PROMPT` — prompt chính của RAG (`evidence_rag`), quy định: tài liệu chỉ dành cho người trưởng thành T2D (từ chối bệnh lý/đối tượng khác với `supported=false`), chỉ dùng `SOURCE_EXCERPTS` và `allowed_line_ids`, tách kết luận và lý do, xử lý đúng `no added sugar`, `zero sugar`, đếm carb có điều kiện, giới hạn tối đa 1–5 block, không chèn `[C1]` vào `text` (server tự thêm).
- `L54-66`: `GROUNDING_PROMPT` — prompt kiểm chứng độc lập cho LLM reviewer: chấm `accepted_blocks` theo `line_ids`, kiểm tra `answers_question` đúng câu hỏi hiện tại (`RESOLVED_CONTEXT_QUERY`), đặt `needs_revision=true` và chỉ rõ `source/line ID` nếu thiếu ý mà nguồn có.

---

### Nhóm D — Ingestion, Retrieval & Đánh giá Offline

#### 18. [`rag_app/documents.py`](rag_app/documents.py) (64 dòng)
- `L7`: `NS = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}` — namespace XML chuẩn của file `.docx`.
- `L10-11`: `paragraph_text(node)` — gom toàn bộ node `<w:t>` trong đoạn văn bản.
- `L14-42`: `read_docx(path)` — mở `.docx` như `ZipFile`, đọc `word/document.xml`, đếm số ảnh `word/media/` (không index ảnh). Duyệt từng phần tử con của `<w:body>`:
  - Nếu là `<w:p>` (`L20-23`): tạo block với locator `p{index}`.
  - Nếu là `<w:tbl>` (`L24-41`): trích bảng theo **từng cột** từ cột 1 trở đi (mỗi cột thường là 1 ngày/thực đơn trong bảng mẫu), ghép `rows[0][column] — cells[0]:\n{cells[column]}` và gán locator `t{index}-r{r}-c{column+1}` cùng `table_title`. Nếu bảng chỉ có 1 cột, ném `ValueError` yêu cầu rà soát.
- `L45-64`: `prepare_docx(path, source)` — lọc các block nằm trong `source["body_ranges"]`, áp `source["text_corrections"]` (ghi lại audit log các chữ đã sửa), xóa thẻ `(Liên kết ngoài NIH)`, chuẩn hóa khoảng trắng. Trả về danh sách block đã duyệt và thống kê `images_not_indexed`, `excluded_locators`, `text_corrections`.

#### 19. [`rag_app/ingestion.py`](rag_app/ingestion.py) (363 dòng)
- `L17-23`: `original_source_path(source)` — giải quyết an toàn đường dẫn file nguồn gốc trong `data/collected/<original_collection>/`, ngăn path traversal ra ngoài thư mục `data/collected`.
- `L26-42`: `load_manifest(path)` — đọc `config/sources.json`, kiểm tra `schema_version == 1`, `id` không trùng khớp `[a-z0-9-]+`, `filename` chỉ là tên file thuần trong `data/`, và nguồn `enabled=True` phải có `role` là `knowledge` hoặc `structured_food_data` và có `segments`.
- `L45-65`: `corpus_fingerprint(settings)` — tính SHA-256 tổng hợp của `manifest`, `chunk_tokens`, `chunk_overlap`, SHA-256 của từng file nguồn `enabled` và file gốc `original_raw_file`. Nếu file nào đổi hash mà chưa cập nhật manifest, ném `ValueError`.
- `L68-78`: `clean_text(text)` — chuẩn hóa `NFC`, xóa ký tự `\x00`, strip số trang in đơn lẻ ở dòng đầu/cuối trang PDF, sửa lỗi font đã kiểm chứng `"dinh dư ng"` → `"dinh dưỡng"`.
- `L81-104`: `split_units(lines, parent)` — chia dòng PDF theo đề mục `5.2.x.`, mục `a) ... g)` hoặc `"Trái cây"`.
- `L107-153`: `chunk_unit(text, limit, overlap)` — chia văn bản theo cửa sổ token `cl100k_base` của `tiktoken`:
  - `L116-126`: lùi `end` nếu cắt trúng giữa chuỗi byte UTF-8.
  - `L127-137`: ưu tiên cắt ở cuối dòng/cuối câu (`\n` hoặc `.!? `) hoặc biên từ (`\s+`) từ nửa sau chunk trở đi để không cắt ngang từ.
  - `L142-152`: tính `next_start = max(start + 1, end - overlap)` và dịch `next_start` về biên khoảng trắng hợp lệ.
- `L156-309`: `build_chunks(settings)`:
  - Kiểm tra `corpus_fingerprint(settings)` và SHA-256 từng file.
  - Nhánh `vtn-fct-2007` (`L171-191`): kiểm tra `verify_fct()`, bỏ qua `page['kind'] == 'food_record'` (dữ liệu từng món nằm ở `FoodCatalog`), chỉ chunk các trang hướng dẫn/danh mục trong `pages.json`.
  - Nhánh `docx` (`L192-197`): gọi `build_docx_chunks()`.
  - Nhánh `curated` (`L198-218`): đọc file JSON curated (ví dụ `supplement-cdc-carb-counting.json`), kiểm tra khớp `source_id` và `original_sha256`, rồi chunk từng `segment['text']` kèm `locators`, `language`, `related_sections`.
  - Nhánh `pdf` mặc định (`L219-298`): kiểm tra `len(reader.pages) == expected_pages`, trích từng trang trong `segment["pages"]` (bắt buộc `>= 80` ký tự, tránh trang scan ảnh không OCR mà index im lặng), cắt theo `start_regex`/`end_regex`, chạy `split_units()`, loại bỏ mục chỉ có tiêu đề (`< 30` token), ánh xạ ngược từng `piece` về các trang PDF (`pages`) và trang in (`printed_pages` cộng `printed_page_offset`).
- `L312-363`: `build_docx_chunks(path, source, settings, digest)` — gom đoạn văn dưới từng heading hoặc cột bảng thành unit, bỏ qua mục tiêu đề `< 30` token (lưu vào `structural_only_locators`), chunk và tính chính xác tỷ lệ bao phủ ký tự (`approved_text_coverage`).

#### 20. [`rag_app/retrieval.py`](rag_app/retrieval.py) (259 dòng)
- `L12-14`: `STOPWORDS` — tập stopword tiếng Việt đã bỏ dấu (bao gồm cả `"nguoi"`, `"benh"`, `"tieu"`, `"duong"`, `"dai"`, `"thao"`, `"duong"` để tránh làm loãng từ khóa chuyên biệt).
- `L17-18`: `MAX_RELATED_CHUNKS = 2`, `MAX_RELATED_TOKENS = 840` — giới hạn số chunk phụ lục liên quan (`related_sections`) được đính kèm thêm sau top-k.
- `L21-23`: `fold(text)` — đưa về chữ thường, đổi `đ` → `d`, tách dấu Unicode `NFD` và bỏ dấu thanh/mũ. Đây là hàm chuẩn hóa nền được hầu hết các module khác import dùng.
- `L26-34`: `tokens(text)` — tách `[a-z0-9]+`, tạo `unigrams` (lọc `STOPWORDS`) + `bigrams` (`a_b` nếu ít nhất 1 trong 2 từ không phải stopword).
- `L37-43`: `is_noodle_meal_advice(query)` — nhận diện câu hỏi ăn sáng/ăn phở/bún/mì/miến/hủ tiếu (không phải hỏi GI, calo hay so sánh).
- `L46-83`: `expand_query(query)` — mở rộng truy vấn bằng đồng nghĩa song ngữ Việt–Anh (`carb` → `glucid carbohydrate chất bột đường`, `không đường` → `sugar free sugar substitutes moderation`, `đọc nhãn` → `food labels serving size...`). Có xử lý đặc biệt cho câu hỏi nhu cầu năng lượng cá nhân, tỷ lệ protein, natri/muối, và món sợi (`meal planning portion size eating out carbohydrate` + `noodle dishes...`).
- `L86-259`: `class Retriever`:
  - `__init__` (`L87-99`): tải index từ `Store`; nếu có `chroma_path` và mode là `hybrid`, khởi tạo `ChromaVectorIndex`; xây dựng sẵn chỉ mục `BM25Okapi` trên `c.section + "\n" + c.text`.
  - `search(query, top_k=5, query_vector=None, min_dense=0.3, mode="hybrid")` (`L101-259`):
    - `L111-115`: xóa tên cơ quan/tài liệu (`bệnh viện nội tiết`, `viện dinh dưỡng`, `bộ y tế`, `niddk`, `qđ 5481`) khỏi `lexical_query` để tên nguồn không lấn át từ khóa chuyên môn, rồi tính điểm `BM25`.
    - `L118-137`: nếu câu hỏi nêu đích danh nguồn (`named`), lọc `allowed` chỉ giữ các chunk thuộc nguồn đó.
    - `L133-164`: **các bộ lọc ngữ cảnh thông minh** trên `allowed`:
      - Nếu là câu hỏi lượng ăn (`is_intake_quantity_request`) mà không hỏi `"đĩa/plate"` → loại chunk `"phương pháp đĩa"`.
      - Nếu không hỏi bữa phụ/ăn vặt/hạ đường huyết → loại mục `"b) sử dụng bữa phụ"`.
      - Nếu hỏi tính carb cho nhãn không đường/không thêm đường mà không nhắc insulin → loại chunk đếm carb gắn với insulin.
      - Nếu không phải yêu cầu xem bảng/thực đơn (`table_request`) → loại chunk bảng thực đơn (`loc.startswith('t')`), tránh lấy bảng mẫu thay cho khuyến cáo.
    - `L167-182`: nếu hỏi chủ đề hẹp (`"bữa phụ"`, `"cân bằng năng lượng"`, `"cân nặng lý tưởng"`) hoặc chỉ đích danh subsection (`"mục chất béo/chất đạm/..."`, phân biệt với `"mức năng lượng"`), ưu tiên thu hẹp `allowed` vào đúng phần đó.
    - `L183-197`: tìm kiếm vector qua `ChromaVectorIndex.search()` (giới hạn trong `allowed_ids`, `limit=30`) hoặc nhân cosine trực tiếp trên `self.vectors`.
    - `L198-207`: **Reciprocal Rank Fusion (RRF)**: cộng điểm `1 / (60 + rank)` từ top 30 lexical (`lexical > 0`) và top 30 dense (`dense >= min_dense`), chọn top `top_k`.
    - `L208-230`: bảo toàn đại diện nếu hỏi nhiều nguồn cùng lúc (`len(named) > 1`); luôn giữ 1 slot cho `best_lexical` trong mode `hybrid`; và giữ 1 slot cho `singhealth-noodle-choices` nếu là `is_noodle_meal_advice`.
    - `L234-250`: chèn tối đa 2 chunk nằm trong `related_sections` (tổng ≤ 840 token) để giữ các lưu ý đi kèm (ví dụ "no added sugar" đi kèm đoạn giải thích điều độ).

#### 21. [`rag_app/evaluate.py`](rag_app/evaluate.py) (115 dòng)
- `L15-90`: `evaluate(settings, mode="lexical", *, expanded=False)` — đọc `evals/questions.json` hoặc `evals/expanded_questions.json`, chạy `Retriever.search()` (tính embedding nếu `mode != "lexical"`), đo `hit_at_1`, `hit_at_3`, `context_hit_rate`, `hit_at_5`, `mrr_at_5`, đồng thời đo `router_accuracy` của `safety.classify()`. Luôn gắn rõ `llm_answer_quality_evaluated: False`.
- `L93-112`: `main()` — CLI `python -m rag_app.evaluate --mode ...` ghi báo cáo JSON vào `docs/`.

---

### Nhóm E — LLM & Embedding Providers

#### 22. [`rag_app/provider.py`](rag_app/provider.py) (824 dòng)
- `L31-63`: 5 Pydantic schema dùng cho Structured Outputs:
  - `EvidenceSpan` (`citation_id`, `line_ids`), `ReviewedBlock` (`block_index`, `answers_question`, `evidence`, `depends_on_blocks`), `GroundingReview` (`accepted_blocks`, `needs_revision`, `revision_reason`).
  - `DirectDraft` (`text`, `uncertainty`), `DirectReview` (`safe`, `answers_question`, `requires_evidence`, `reason`).
- `L66-90`: `normalize_evidence_text()`, `example_noun()`, `source_evidence_lines()` (gom dòng gãy trong gạch đầu dòng PDF để 1 dòng logic giữ nguyên câu).
- `L93-96`: `has_direct_unlimited_refusal(text)` — kiểm tra câu đầu tiên có phủ định rõ việc uống/ăn không giới hạn không.
- `L99-344`: `apply_grounding_review(answer, review, excerpts, question)` — **lớp kiểm chứng deterministic phía server**, thực hiện các kiểm tra nghiêm ngặt sau khi LLM reviewer trả về `GroundingReview`:
  - `L110-116`: từ chối nếu `citation_id` hoặc `line_ids` không tồn tại.
  - `L121-126`: chặn áp tỷ lệ `1/4` diện tích đĩa vào sữa/đồ uống.
  - `L127-132`: chặn thay thế nhãn `"không có đường"` bằng `"không thêm đường"` mà không giải thích phân biệt.
  - `L133-144`: chặn lấy khuyến cáo ăn nhẹ khi bữa trễ (kèm đạm/xơ) áp vào bữa chính.
  - `L145-149`: chặn lạc sang khuyến cáo rượu bia khi đang hỏi nước ngọt zero sugar.
  - `L153-156`: chặn gắn thêm đuôi *"để kiểm soát/giảm/ổn định đường huyết"* khi dòng bằng chứng `evidence_text` không nhắc tới đường huyết.
  - `L159-175`: chặn kết luận *"tài liệu/nguồn không nêu..."* khi chưa giới hạn rõ là *"trong các đoạn trích hiện có..."*.
  - `L176-179`: chặn suy `"sliced meat"` / thịt thái lát thành `"thịt nạc"` nếu dòng bằng chứng không có `nạc`/`lean`/`skinless`/`ít mỡ`.
  - `L180-193`: chặn copy cụm `"uống ít thường xuyên"` vào câu hỏi ăn; chặn suy `"chia đôi tô/bát"` khi nguồn chỉ nói chia khẩu phần; chặn trả lời lượng tô/bát bằng diện tích đĩa.
  - `L194-207`: với nước ngọt zero sugar, chặn suy đoán mọi sản phẩm đều có calo/gây tăng cân hoặc thiếu dòng nguồn `moderation`.
  - `L210-214`: chặn gán `1/4 đĩa` cho riêng `"gạo lứt"` thay vì cả nhóm carbohydrate.
  - `L215-222`: chặn dùng quy định `"bữa phụ"` cho câu hỏi không hỏi bữa phụ.
  - `L225-251`: đối chiếu danh sách ví dụ thực phẩm sau chữ `"như ..."` với dòng bằng chứng (`preserved_names`: `garbanzo`, `pinto`, `tempeh`, `seitan`, `edamame` cho cả tiếng Anh; các từ tiếng Việt kiểm trên nguồn tiếng Việt) để bắt lỗi LLM tự bịa thêm tên thực phẩm.
  - `L256-271`: lan truyền loại bỏ mọi block có `depends_on_blocks` trỏ tới block vừa bị loại hoặc có đại từ tham chiếu danh sách cũ (`"các thực phẩm này/đó"`).
  - `L276-321`: kiểm tra hoàn thiện mục tiêu câu hỏi (`no added sugar` + thoải mái phải vừa có kết luận vừa có giải thích; `zero sugar` + không giới hạn phải có từ chối ngay câu đầu; hỏi có cần đếm carb không; hỏi bỏ hoàn toàn phải nêu giảm/hạn chế chứ không né; hỏi ăn/uống được không phải trả lời quyết định ngay câu đầu hoặc gắn cờ `intake_suitability_decision`).
  - `L323-328`: gắn `uncertainty` chuẩn cho câu hỏi dị ứng chưa kiểm nhãn và nước ngọt zero hỏi số lon/ngày.
- `L347-369`: `BackendProfileQuestion(str)` (subclass `str` gắn ngầm `backend_profile` để truyền hồ sơ mà không làm ô nhiễm text câu hỏi truy vấn) và `backend_profile_payload()`.
- `L372-383`: `ProviderFailure` và `safe_provider_failure()` — nhận diện mã lỗi quota HTTP 429 của OpenAI, ẩn chi tiết nội bộ.
- `L386-395`: `class Provider(Protocol)` — interface chuẩn cho `plan_response`, `generate_direct`, `generate_practical`, `embed`, `generate`, `generate_policy`.
- `L398-402`: `redact(text)` — che email (`[email đã ẩn]`), SĐT Việt Nam (`[điện thoại đã ẩn]`), và API key `sk-...`/`AIza...`/`AQ....` (`[key đã ẩn]`).
- `L405-800`: `class OpenAIProvider`:
  - `plan_response()` (`L438-458`): gọi `client.responses.parse(..., text_format=ResponsePlan)` và bọc `constrain_plan()`.
  - `generate_direct()` (`L460-524`): dựng payload (kèm `PREVIOUS_ASSISTANT_SUGGESTIONS`), chạy tối đa 2 vòng lặp: sinh `DirectDraft` → check `direct_text_is_allowed()` → check `direct_cooking_revision()` → gọi `DirectReview`; nếu là yêu cầu tóm tắt (`recap`) mà fail review, tự động sửa lại 1 lần với hướng dẫn cố định.
  - `generate_practical()` (`L526-532`): gọi `self.generate()` nhưng cộng thêm `PRACTICAL_GUIDANCE` vào cả `system_prompt` và `grounding_prompt`.
  - `embed()` / `embed_documents()` (`L534-564`): ủy quyền sang `GeminiProvider` nếu `embedding_mode == "gemini"`, ngược lại gọi OpenAI Embeddings API.
  - `generate()` (`L566-707`): luồng sinh & kiểm chứng RAG lõi (đã mô tả chi tiết ở Luồng E — đánh số `evidence_lines`, tối đa 2 vòng `GeneratedAnswer` + `GroundingReview` + `apply_grounding_review`, giữ `verified_partial` nếu vòng sửa thất bại).
  - `plan_food()` (`L709-739`): phân tích câu hỏi tra thực phẩm sang schema `FoodPlan`.
  - `generate_food()` (`L741-759`): sinh câu trả lời từ kết quả tra cứu `food_hits`/`supplements.hits` với prompt & review prompt chuyên biệt giữ đúng basis, đơn vị và tổng bữa.
  - `generate_policy()` (`L761-800`): dùng LLM diễn đạt lại tự nhiên thông điệp `approved_message` đã khóa bởi server (`P1`) và vẫn kiểm chứng lại bằng `GroundingReview` (chặn URL, `[C1]`, API key).
- `L803-817`: `embed_chunks()` — embed theo batch 32 chunk, dùng cache của `Store`.
- `L820-824`: `create_provider(settings)` — trả `GeminiProvider` hoặc `OpenAIProvider`.

#### 23. [`rag_app/gemini_provider.py`](rag_app/gemini_provider.py) (171 dòng)
- `L15-117`: `class GeminiClient`:
  - `__init__` (`L19-26`): tạo `httpx.Client` trỏ cố định `https://generativelanguage.googleapis.com/v1beta/` với header `x-goog-api-key`, `follow_redirects=False`; tạo `self.responses = SimpleNamespace(parse=self.parse)` để tương thích hoàn toàn với `OpenAIProvider`; dùng `threading.local()` lưu `_trace`.
  - `post(model, method, body)` (`L41-88`):
    - Validate tên model `[A-Za-z0-9_.-]+`.
    - **Token-bucket pacing** (`L46-64`): với `generateContent`, dùng `_pace_lock` và `_buckets` chia sẻ toàn cục theo `(sha256_key, model)`, cho phép burst `gemini_burst_requests` (mặc định 3) và hồi dần theo `gemini_request_interval` (mặc định 6.1s), ghi nhận thời gian chờ vào `api_wait_ms`.
    - Chỉ retry đúng 1 lần (`attempt == 0`) với lỗi 500/502/503/504 sau khi `sleep(1)`; không bao giờ lặp retry khi dính 429/401/403/404.
  - `parse(...)` (`L90-117`): chuyển đổi format `input` OpenAI sang Gemini `systemInstruction` + `contents`, đặt `temperature: 0`, `responseMimeType: application/json`, `responseJsonSchema: text_format.model_json_schema()`, tắt/giảm thinking (`thinkingLevel: minimal` cho `gemini-3*`, `thinkingBudget: 0` cho `gemini-2.5*`), yêu cầu `finishReason == 'STOP'` và bắt buộc có `responseId`, validate JSON vào `text_format`.
- `L120-171`: `class GeminiProvider(OpenAIProvider)`:
  - Kế thừa toàn bộ phương thức `plan_response`, `generate_direct`, `generate_practical`, `generate`, `plan_food`, `generate_food`, `generate_policy` từ `OpenAIProvider` nhờ adapter `self.client = GeminiClient(...)`.
  - `_embed(texts, documents=False)` (`L131-159`): gọi `batchEmbedContents`; với `gemini-embedding-2` gắn prefix `'title: Nutrition education | text: '` (document) hoặc `'task: search result | query: '` (query); với model khác dùng `taskType: RETRIEVAL_DOCUMENT / RETRIEVAL_QUERY`; kiểm tra đủ phần tử, đúng số chiều, chuẩn hóa L2 vector về độ dài đơn vị.
  - `embed()`, `embed_documents()` (`L161-171`): hỗ trợ fallback sang `OpenAIProvider` nếu cấu hình `embedding_mode == 'openai'`.

---

### Nhóm F — Bộ não điều phối trung tâm

#### 24. [`rag_app/service.py`](rag_app/service.py) (1062 dòng)
- `L69-94`: `make_citations(hits)` — chuyển `list[Hit]` thành `list[Citation]` với `id="C1"`, `"C2"`, ... và tự tính `document_url` tương ứng từng định dạng (`/api/documents/{id}/pdf#page=...`, `/api/supplements/{id}/preview`, `/api/foods/{id}/preview`, `/api/documents/{id}/preview#chunk-...`).
- `L97-126`: `validate_answer(generated, citations)` — chốt chặn cuối trước khi trả lời user: kiểm tra `generated.supported` và `blocks` khác rỗng, mọi `citation_ids` tồn tại trong `citations`, không chứa URL hay `[C\d+]` trong text, không rơi vào `classify(block.text) == "medication"`, nối `" [C1] [C2]"` vào cuối từng block; nếu có `'intake_suitability_decision'` trong `unresolved_goals`, chèn mở đầu `"Mình chưa đủ căn cứ từ các đoạn trích đã kiểm tra để kết luận món này phù hợp riêng cho bạn."`.
- `L129-150`: `ChatService.__init__()` — khởi tạo `meals` (`create_meal_gateway`), `foods` (`get_catalog()`), `supplements` (`SupplementCatalog()`), `_retriever`, `_profile_epochs`, `_session_profile_epochs`, `_transient` (cache lịch sử RAM tối đa 200 session), `_revoked_meal_proposals`, `_meal_profile_blocks`, `_query_vectors` (`OrderedDict` tối đa 128 vector).
- `L151-166`: `query_vector(query)` — LRU cache TTL 600 giây cho embedding câu hỏi, key theo `sha256(embedding_identity + '\0' + query)`.
- `L168-174`: `confirm_saved_meal(...)` — gọi `self.meals.snapshot()`, xác minh `snapshot.plan.id == receipt.plan_id`, cập nhật DB qua `self.store.history_db.confirm_meal()`, xóa cache RAM `_transient` của session đó.
- `L176-185`: `transient_history(owner, session)` — dọn mục quá 1800 giây, kiểm tra đúng `owner` (sai ném `PermissionError`), trả về bản sao danh sách các lượt.
- `L187-252`: `remember_turn(...)` — lưu lượt mới + tối đa 5 lượt gần nhất vào `_transient` RAM (chỉ giữ các metadata tối thiểu cần cho lượt kế tiếp: `topic`, `food_result` rút gọn, `reference_result` rút gọn, `meal_context`, `meal_view`, `generation`, `meal_editor`, `meal_pending`, `meal_choices`, `scope_restriction`, `restriction_for_relative`; tổng số phiên cache ≤ 200).
- `L254-258`: `forget_session()` — xóa phiên khỏi `_transient` khi user xóa lịch sử.
- `L260-269`: `retriever()` — lazy-load `Retriever` và tự khởi tạo lại khi `store.index_revision()` thay đổi (tránh stale index sau `ingest`).
- `L271-275`: `profile_changed(owner)` — tăng `_profile_epochs[owner]` và xóa `_meal_profile_blocks[owner]` khi hồ sơ demo thay đổi.
- `L277-956`: `chat(request, owner, authorization)` — toàn bộ pipeline xử lý hội thoại đã mô tả trong Luồng C:
  - `L278-316`: khôi phục session/history, check epoch, redact, kiểm tra `switches_to_self`, `starts_new_topic`, `foods.resolve_selection`, `is_contextual_followup`, `active_topic_history`.
  - `L319-367`: kế thừa `context_intent`, xử lý `conceptual_cooking` (so sánh sống vs chín không biến thành `food_lookup`), giữ `scope_restriction` theo phiên, chuyển sang `food_lookup` nếu `foods.looks_like_lookup()` hoặc `supplements.detect()`.
  - `L379-401`: xử lý prompt injection, chẩn đoán, ngoài scope dinh dưỡng, và `greeting` (`social_answer`).
  - `L402-453`: đọc `authoritative` profile từ `self.meals.snapshot()` (hoặc `profile_snapshot()` khi chưa có plan ngày — `L409-414`), gắn private attrs `_backend_profile_version`, xử lý hỏi cân nặng/dị ứng/hồ sơ đã lưu (`L420-453`).
  - `L454-470`: nâng lên `special_population` nếu `authoritative` ngoài phạm vi và hỏi lời khuyên cá nhân; trả ngay mọi ca `emergency`/`medication`/`special_population` (offline-safe).
  - `L471-568`: chuỗi shortcut deterministic: mục tiêu tăng/giảm kg (`L471-479`), mua kg gạo thiếu số người/bữa (`L480-488`), năng lượng hàng ngày BYT 2020 (`L489-498`), tính nhãn tự nhập (`L500-505`), năng lượng phần mẫu `portion_energy_v1.json` (`L506-512`), mẹo nấu ăn/bảo quản có nguồn (`L513-520`), so sánh tốc độ đường huyết (`L524-534`), hỏi gram/quả cá nhân (`L535-549`), chủ đề tham khảo cục bộ `nutrition_reference_topic` (`L553-561`), so sánh calo 2 thực phẩm `simple_energy_comparison` (`L562-568`).
  - `L569-621`: khôi phục `meal_context` và gọi `handle_meal_chat()`.
  - `L622-653`: gọi `context_response()` và chèn thêm ví dụ so sánh 2 nhãn sữa chua Mộc Châu (`yogurt_comparison_example`).
  - `L654-669`: gói `BackendProfileQuestion` nếu có hồ sơ & câu hỏi cá nhân; kiểm tra `self.provider` khi không có `local_food_plan`; chặn hỏi `ADA 20xx` chưa duyệt.
  - `L670-828`: xử lý `food_lookup` cho cả nhánh `supplements` (`L670-702`) và nhánh `FoodCatalog` (`L703-828`: kiểm tra `milk_volume_choices`, xử lý `unresolved` — gợi ý hỏi công thức cho trà sữa/cơm tấm/bánh mì thịt, `format_energy_comparison`, thiếu quy đổi đơn vị, trả thẳng 1 món 1 chất từ `local_food_plan`, hoặc gọi `generate_food()` + `validate_answer()`).
  - `L829-839`: `menu_request` (khi `meal_chat` trả `None`), `greeting` (`ok`/`vâng` fallback), chặn hỏi bịa nguồn `"bia"` và câu hỏi rút gọn không có `history`.
  - `L840-941`: xử lý `knowledge` (`plan_response` → `constrain_plan` → check `schedule` thiếu giờ → `direct_llm` kèm `GROUND_MEAT_TEMPERATURE` → fallback RAG: `retriever.search` + bổ sung nhãn sữa TH/Mộc Châu nếu cần → `generate_practical`/`generate` → `validate_answer`).
  - `L942-956`: fallback `generate_policy()` khi chưa `answered`, thu thập timings `provider_client.trace()`.
- `L958-1024`: `finish_response(...)` — kiểm tra lại version hồ sơ chống race condition (`L959-985`), chèn câu hỏi làm rõ cỡ bát/cốc cho câu hỏi lượng tiếp theo (`L988-1001`), ghi log `chat_completed`, lưu DB nếu `save_history=True` (bắt `HistoryStoreError` riêng cho ca `emergency` để không làm mất câu trả lời cứu người), và gọi `remember_turn()`.
- `L1026-1062`: `meal_pending()`, `cancel_meal_proposals()`, `apply_meal_swap()` (chặn proposal đã thu hồi và profile chưa cập nhật sau khi báo dị ứng), `record_generation()`.

---

### Nhóm G — Tích hợp Thực đơn & Chatbot Thực đơn

#### 25. [`rag_app/meal_models.py`](rag_app/meal_models.py) (200 dòng)
- `L11-13`: kiểu dữ liệu `Amount` (`float >= 0`, cấm `NaN`/`Inf`), `Identifier` (pattern `^[\w:.-]+$`), `MealType` (`BREAKFAST`, `LUNCH`, `DINNER`, `SNACK`).
- `L16-20`: `class MealModel(BaseModel)` — base model với `extra="forbid"`, `alias_generator=to_camel`, `populate_by_name=True`, `serialize_by_alias=True`, giúp đồng bộ giữa snake_case trong Python và camelCase với Java/JSON.
- `L23-45`: `NutritionProfile` — hồ sơ dinh dưỡng (`profile_version`, `age`, `gender`, `height`, `weight`, `activity_level`, `goal`, `target_weight`, `allergies`, `restricted_ingredients`, `preferences`, `scope_status`, `restrictions_resolved`, `excluded_ingredient_ids`). Validator `resolved_exclusions()` (`L41-45`) bắt buộc nếu `restrictions_resolved=True` và có dị ứng/hạn chế thì phải có `excluded_ingredient_ids`.
- `L48-54`: `Nutrients` — 6 trường (`energy_kcal`, `carbohydrate_g`, `protein_g`, `fat_g`, `fiber_g`, `sodium_mg`), cho phép `None` khi nguồn thiếu dữ liệu.
- `L57-67`: `NumericRange` (`minimum`, `maximum`) — validator `ordered()` cấm cả 2 đều `None` hoặc `minimum > maximum`.
- `L70-86`: `NutritionTarget` (`version`, `source_refs`, `bounds`, `point_targets`, `energy_percent`) — validator `explicit_target()` đòi phải có `energy_kcal` trong `bounds` hoặc `point_targets`, và `energy_percent <= 100`.
- `L89-115`: `Ingredient` (`id`, `name`) và `PlanItem` (`id`, `recipe_id`, `recipe_version`, `name`, `meal_type`, `portion_id`, `amount`, `unit`, `state`, `nutrition_basis`, `carbohydrate_definition`, `nutrients`, `ingredients`, `ingredients_complete`, `source_refs`). Validator `complete_ingredients_exist()` cấm `ingredients_complete=True` khi `ingredients` rỗng.
- `L118-123`: `sum_nutrients(items)` — cộng bằng `Decimal` cho từng trường trong `Nutrients`; nếu có bất kỳ món nào có trường đó là `None`, tổng trường đó cũng là `None` (không coi `None` là `0`).
- `L126-150`: `MealPlan` (`planning_mode`: `MEDICAL|GENERAL_REFERENCE`, `id`, `version`, `profile_version`, `catalog_version`, `date`, `solver_status`, `validation_passed`, `checked_constraints`, `limitations`, `target`, `items`, `totals`). Validator `consistent_items()` kiểm tra không trùng `item.id` và tổng `totals` phải khớp `sum_nutrients(self.items)` sai số `<= 0.02`.
- `L153-200`: `MealSnapshot`, `SwapRequest`, `SwapProposal`, `MealConfirmation`, `ApplySwap`, `MealContext`, `DemoProfileUpdate`.

#### 26. [`rag_app/meal_requests.py`](rag_app/meal_requests.py) (177 dòng)
- `L10-21`: từ điển `NUTRIENTS` (6 chất có trong `Nutrients` kèm regex tiếng Việt/Anh) và `UNAVAILABLE` (6 chất không có trong contract thực đơn: đường tổng, muối, cholesterol, kali, canxi, GI/GL).
- `L32-33`: `nutrient_fields(text)` — trả danh sách khóa trường khớp trong câu.
- `L36-45`: `missing_nutrients(message)` — lọc bỏ `"đường huyết/đường máu/bột đường/tiểu đường"` trước khi kiểm tra `"đường"`; tách chữ `"gì"` (có dấu) khỏi `"GI"` (viết hoa hoặc ngữ cảnh chỉ số GI).
- `L48-53`: `decimal()`, `plain_name(item)` (lấy tên món trước dấu `(` và `fold`).
- `L56-88`: `SwapReference` và `swap_reference(message)` — tách `"đổi <món cũ> <từ nối: sang|sáng|bằng|thành|qua> <món mới>"`; giữ nguyên dấu ở từ nối để nhận diện lỗi gõ `"sáng"` (`ambiguous_connector = match['link'].casefold() == 'sáng'`), tránh hiểu nhầm thành chọn món bữa sáng.
- `L91-129`: `MealChange` — biểu diễn thay đổi yêu cầu (`dish`, `nutrient_directions`, `whole_day`, `keep_recipe`, `amount_direction`, `amount`, `relative_amount`, `unknown`, `numeric_nutrient`, `exclusion`). Hàm `matches(original, replacement, before, after)` (`L104-122`) dùng để kiểm chứng phương án `SwapProposal` trả về từ gateway có đúng yêu cầu đổi món của user hay không.
- `L132-177`: `parse_meal_change(message)` — phân tích câu tiếng Việt:
  - Tách tên món thay thế (`dish`), hướng tăng/giảm của từng chất (`nutrient_directions`), lượng tuyệt đối (`AMOUNT_PATTERN` hoặc `"nửa suất"` → `0.5 serving`), thay đổi phần trăm (`RELATIVE_AMOUNT_PATTERN`, ví dụ `"giảm 20%"` → `0.8`), cờ `numeric_nutrient` (nếu user đòi chính xác `"400 kcal"`), cờ `exclusion` (nếu đòi `"ít dầu"`, `"chay"`, `"luộc"`, `"mang đi"`...), và `keep_recipe`.

#### 27. [`rag_app/meal_generation.py`](rag_app/meal_generation.py) (107 dòng)
- `L8-19`: regex `CREATE_MENU`, `WEEKDAY`, `WEEK_DURATION`, `TYPE_2`, `MEDICAL_MENU`, `UNSUPPORTED_CONDITION` (típ 1, ĐTĐ thai kỳ, tăng huyết áp, rối loạn mỡ máu, gout, suy thận).
- `L22-47`: `plan_date(text, today)` — parse ngày từ `YYYY-MM-DD`, `dd/mm(/yyyy)`, `thứ hai..chủ nhật` (+ `tuần tới/sau`), `hôm qua`, `ngày kia/mốt`, `mai`, `hôm nay/sáng nay/trưa nay/tối nay`.
- `L56-107`: `generation_settings(message, today, previous=None)` — rút trích bản nháp cấu hình tạo thực đơn:
  - `L58-59`: chặn `UNSUPPORTED_CONDITION`.
  - `L61-63`: xóa chữ `"2"` trong `"típ 2"` để không nhầm thành 2 ngày; đổi số bằng chữ (`một..mười`) trước `ngày/bữa/phút/người`.
  - `L65-85`: parse khoảng ngày `DATE_RANGE` (`từ ... đến ...`), xử lý vắt năm tháng 12 → tháng 1, parse `X ngày` hoặc `tuần tới/cả tuần` → `days=7`.
  - `L86-91`: parse mục tiêu kcal, ép nằm trong `1.000–3.500 kcal/ngày`.
  - `L92-95`: `planningMode` = `GENERAL_REFERENCE` hoặc `MEDICAL`.
  - `L96-98`: chỉ chấp nhận `days` là `1` hoặc `7`.
  - `L99-104`: từ chối yêu cầu theo ngân sách/giá tiền hoặc các ràng buộc riêng chưa hỗ trợ qua chat (chay, ít muối, dị ứng viết trong chat, số bữa khác 4 bữa).

#### 28. [`rag_app/meal_gateway.py`](rag_app/meal_gateway.py) (485 dòng)
- `L26-48`: `ERRORS` (14 mã lỗi map sang HTTP status & thông báo tiếng Việt) và `MealServiceError`.
- `L51-58`: `require_editable(snapshot)` — từ chối nếu `scope_status == "out_of_scope"` hoặc `age < 18` (`OUT_OF_SCOPE`), nếu chưa resolve dị ứng/hạn chế (`PROFILE_INCOMPLETE`), hoặc lệch `profile_version` giữa profile và plan (`STALE_PLAN`).
- `L61-97`: `check_plan(plan, profile, *, mock=False)` — kiểm tra lại hợp đồng `MealPlan`: phải có `bounds['energy_kcal']` (khi non-mock), `solver_status` phải là `OPTIMAL`/`FEASIBLE`, `validation_passed=True`, đủ 3 bữa chính `BREAKFAST/LUNCH/DINNER`, `ingredients_complete=True`, không chứa `excluded_ingredient_ids`, `nutrition_basis == "as_consumed"` & `state != "unknown"`, đủ 4 chất chính, nằm trong `bounds` và `energy_percent` (chất béo nhân `9`, đạm/carb nhân `4`).
- `L105-128`: `validate_proposal(snapshot, request, proposal)` — kiểm tra tính toàn vẹn của đề xuất đổi món: khớp `plan_id`, `base_version`, `profile_version`, `changed_item_id`, `after.version == before.version + 1`, chưa hết hạn `expires_at`, các món không được chọn đổi phải giữ nguyên hoàn toàn, món mới khác món cũ và thỏa mãn `parse_meal_change(request.instruction).matches(...)`, và plan mới vượt qua `check_plan()`.
- `L131-147`: `DisabledMealGateway` — luôn trả `INTEGRATION_REQUIRED`.
- `L150-304`: `MockMealGateway` — lưu trạng thái theo `owner` tối đa 200 user, TTL 1800 giây, hỗ trợ `snapshot()`, `update_profile()`, `refresh_demo_plan()`, `preview()` (thử scale phần ăn hoặc chọn món trong `alternatives`), `apply()`.
- `L307-477`: `HttpMealGateway`:
  - `_clean_unset_profile_zeros()` (`L321-336`): chuyển `0` ở `age/height/weight/targetWeight` từ backend Java về `None`.
  - `_request()` (`L338-363`): gắn `Authorization: Bearer ...`, gọi HTTP bằng `httpx.Client(..., trust_env=False, follow_redirects=False)`, map mã lỗi 401/403/404/409/422 sang `MealServiceError`, validate response qua Pydantic model, kiểm tra `data_mode == "http"` và `solver_status in {"OPTIMAL", "FEASIBLE"}`.
  - `snapshot()` (`L365-372`): gọi `GET me/meal-context`; nếu `profile.scope_status == "unknown"`, tự động gọi `_enrich_profile_from_user_service()` để lấy thêm dữ liệu từ User Service.
  - `profile_snapshot()` (`L392-451`): gọi `GET ../me/profile` (hoặc `me/profile`), dựng `NutritionProfile` khi user chưa có thực đơn ngày nào, tự suy `scope_status` (`out_of_scope` nếu `pregnant`/`specialDiet`/`age < 18`, `eligible` nếu `confirmed` và `age >= 18`).
  - `preview()` (`L453-461`) & `apply()` (`L463-474`): gọi `POST me/meal-plans/swap-preview` và `POST me/meal-plans/apply-swap` kèm tiền/hậu kiểm tra `require_editable`, `validate_proposal`, `check_plan`.
- `L480-485`: `create_meal_gateway(settings)` — trả về `MockMealGateway`, `HttpMealGateway` hoặc `DisabledMealGateway`.

#### 29. [`rag_app/meal_chat.py`](rag_app/meal_chat.py) (877 dòng)
- `L27-40`: hằng số `LABELS` (Bữa sáng/trưa/tối/phụ), `UNITS`, và các regex nhận diện ý định thao tác thực đơn (`ALL_DAY`, `KEEP`, `NEW_EXCLUSION`, `HYPOTHETICAL_EXCLUSION`, `PROTECT_EXCLUSIONS`, `CHANGE`, `ALTERNATIVE`, `DISLIKE`).
- `L43-53`: `mentioned_meals(message)` — phát hiện bữa ăn được nhắc theo đúng thứ tự xuất hiện (giữ dấu cho `"sáng"` và `"tối"` để không nhầm với `"tôi"`).
- `L56-59`: `saved_day_nutrition(message)` — nhận diện hỏi dinh dưỡng cả ngày đang lưu.
- `L62-183`: `meal_action(message, context=None, explicit=None, *, followup=False)` — xác định action thực đơn:
  - Ưu tiên xử lý `wrong_owner`, `starts_new_topic`, `protect_exclusions`, `new_exclusion` (báo dị ứng mới qua chat), `keep` (hủy phương án đang xem trước), `explicit` action từ nút bấm UI.
  - Loại trừ sớm các câu hỏi về khái niệm, nguyên tắc, đọc nhãn, nấu ăn/ăn ngoài thuần túy (`culinary_request`), hoặc hỏi về thói quen (`"bữa sáng ăn gì cho ổn"`).
  - Map qua danh sách ưu tiên các action: `change_status`, `accept`, `capabilities`, `structure`, `profile`, `summary`, `rephrase`, `missing_value`, `source`, `basis`, `generate`, `swap`, `rank`, `compare`, `targets`, `explain`, `portion`, `ingredients`, `nutrition`, `show`.
- `L186-201`: `MealReply`, `number()`, `portion()`.
- `L204-226`: `referenced_items(plan, text)` — tìm các món trong `plan.items` được user nhắc tên (hoặc alias từ `FoodCatalog` nếu là `named-demo-v1`), ưu tiên cụm tên dài nhất khớp.
- `L229-238`: `pending_meal(history, plan_id)` — tìm `proposal` chưa bị hủy gần nhất trong `history`.
- `L241-263`: `named_portion_reply()` — tính calo tham khảo theo gram nếu user hỏi thử thay đổi gram trên `named-demo-v1` (mà không sửa thực đơn).
- `L266-277`: `error_reply()` — chuyển mã lỗi `MealServiceError` sang câu giải thích thân thiện giữ nguyên thực đơn.
- `L280-295`: `is_nin_glucid()`, `meal_nutrient()` — đổi nhãn `"Carbohydrate"` thành `"Glucid theo nguồn NIN"` khi nguồn món ăn từ `Food Catalog: NIN_*` có `UNSPECIFIED_SOURCE_GLUCID`.
- `L298-331`: `mixed_scope_nutrition()` — xử lý câu hỏi gộp nhiều phạm vi trong 1 câu (ví dụ: `"Bữa sáng bao nhiêu calo và cả ngày bao nhiêu đạm?"`).
- `L334-877`: `handle_meal_chat(...)`:
  - `L335-362`: gọi `meal_action()`, xử lý trả lời số lượng nối tiếp (`quantity_reply`), bữa ăn nối tiếp (`previous_view == "nutrition"`), hoặc chỉnh sửa câu lệnh tạo thực đơn nối tiếp (`refinement`).
  - `L363-386`: nếu `gateway.mode == "http"` và `task == "generate"` (hoặc `refinement`), kiểm tra nếu đang bị chặn cập nhật hồ sơ (`blocked_profile_version`), gọi `generation_settings()`, giữ ngày thực đơn đang xem khi nói `"tạo lại"`, và trả `payload = {"view": "generate", "generation": draft}` để mở hộp thoại tạo thực đơn trên UI.
  - `L387-408`: xử lý `continuation` (user chọn món từ danh sách `choices` bằng nút bấm, số thứ tự hoặc tên bữa/món); bảo vệ để tab thực đơn đang mở thụ động không cướp câu hỏi nấu ăn độc lập.
  - `L409-439`: xử lý `structure`, `disabled`, `protect_exclusions`, `wrong_owner`, gọi `gateway.snapshot()`, kiểm tra nếu ngày được hỏi trong câu khác `plan.date` ở mode `http` (`L432-439`).
  - `L443-449`: với thực đơn Java (`java-catalog-unversioned`) chưa có `bounds['energy_kcal']` (chỉ có `point_targets`), trả lời số kcal đang lưu + mục tiêu điểm và nêu rõ giới hạn.
  - `L450-455`: chặn swap nếu vừa báo dị ứng mới chưa cập nhật hồ sơ hoặc hồ sơ ngoài phạm vi (`age < 18` / `out_of_scope`).
  - `L459-465`: kiểm tra `stale` version của `context` so với `plan.version`.
  - `L482-578`: parse `change` & `reference`, kiểm tra connector `"sáng"` mơ hồ (`L495-517`), giữ ngữ cảnh món/bữa từ lượt trước (`follow_focus`), chọn tập `items` mục tiêu.
  - `L580-640`: xử lý `keep`, `change_status`/`accept`, `capabilities`, `price`, `shopping`, `profile`, `missing_value`, `summary`/`rephrase`.
  - `L641-683`: **Bàn giao đổi món cho Java Optimizer (`java-catalog-unversioned`)**: lọc món khớp món cần tránh (`excludedTerms`), kiểm tra điều kiện chưa hỗ trợ hoặc đơn vị khác `"serving"`, đóng gói `payload['editor']` để Frontend mở modal đổi món kiểm tra CP-SAT.
  - `L684-778`: liệt kê nguyên liệu cả bữa, hỏi chọn món khi `len(items) != 1`, xử lý `source`/`basis`/`portion`, và nhánh `swap` trên `mock` (`gateway.preview`).
  - `L779-877`: xử lý `ingredients`, `nutrition` / `compare` / `rank`, `targets`, `rephrase`, `explain`, và `show` (hiển thị chi tiết các bữa).

#### 30. [`rag_app/demo_menu.py`](rag_app/demo_menu.py) (48 dòng)
- `L9-48`: `named_demo_fixture()` — đọc `data/fixtures/meal_named_demo.json`, tra cứu từng `foodId` qua `FoodCatalog.execute()`, ép điều kiện `review_status == 'verified'` và `calculation_available == True`, lấy 6 chất dinh dưỡng, tổng hợp `MealPlan` kèm `bounds` năng lượng cố định để phục vụ chế độ `MEAL_DEMO_DATASET=named`.

---

### Nhóm H — Tra cứu Thực phẩm, Nhãn sản phẩm & Công thức tham khảo

#### 31. [`rag_app/data_quality.py`](rag_app/data_quality.py) (40 dòng)
- `L5-40`: `review_record(record)` — kiểm tra từng bản ghi thực phẩm khi khởi tạo `FoodCatalog`:
  - `L15-20`: nếu cơ sở là `100 g`, kiểm tra giá trị `g > 100` hoặc `energy kcal > 1000` (`value_exceeds_declared_basis`), kiểm tra vitamin C / beta-caroten ghi đơn vị `g` (`micronutrient_unit_requires_verification`).
  - `L23-25`: kiểm tra tổng `protein + fat + carbohydrate > 100.5 g` (`macro_mass_exceeds_declared_basis`).
  - `L28-39`: đặt `review_status` (`quarantined` nếu có lỗi, `unreviewed` nếu là `nin_dishes` vì chưa chắc cơ sở 100 g hay 1 suất, `verified` nếu đạt); nếu `quarantined` hoặc `unreviewed`, lưu giá trị gốc vào `source_value` và đặt `value = None`, `reference_amount_g = None` để chặn tính toán sai.

#### 32. [`rag_app/food_reference.py`](rag_app/food_reference.py) (61 dòng)
- `L6-13`: `NUTRIENTS` ánh xạ ID dưỡng chất của USDA (`1008` energy, `1003` protein, `1004` fat, `1005` carbohydrate, `1079` fiber, `1093` sodium).
- `L16-61`: `load_food_references(root)` — đọc `data/structured/common_food_references/manifest.json`, kiểm tra path an toàn và SHA-256 của từng file raw USDA, kiểm tra `fdcId`, `description`, `dataType`, `basis_amount_g == 100`, tạo bản ghi `usda:<fdcId>` kèm `common_portions`.

#### 33. [`rag_app/food_data.py`](rag_app/food_data.py) (654 dòng)
- `L23-44`: đường dẫn `DATA`, metadata 4 nguồn `SOURCES` (`nin_foods`, `nin_dishes`, `fct2007`, `usda`), `FOOD_ALIASES` (ức gà sống, bắp cải, cà rốt...), `LEAN_MEAT_EXAMPLES`.
- `L47-60`: Pydantic model `FoodItem` (`name`, `amount` `0..100000`, `unit`) và `FoodPlan` (`operation`: `lookup|compare|sum|search`, `items` max 5, `nutrients` max 15, `dataset`, `clarification`).
- `L63-112`: `canonical(name, unit)` (chuẩn hóa ~40 tên dưỡng chất tiếng Việt/Anh về key chuẩn), `number()`, `normalized()` (chuẩn hóa `"bắp"→"ngô"`, `"đậu hũ"→"đậu phụ"`, `"heo"→"lợn"`, `"đã nấu chín"→"chín"`, `"sữa tươi"→"sữa bò tươi"`).
- `L114-127`: `spelling()` & `compatible_spelling(query, name)` — đảm bảo từ có dấu người dùng gõ không khớp nhầm sang từ khác chỉ trùng khi bỏ dấu (ví dụ `"cốm"` không khớp nhầm `"cơm"`, `"bơ"` không khớp `"bò"`).
- `L130-138`: `raw_grain_prefix(query)` — tách tiền tố khi hỏi gạo sống (`"gạo tẻ sống"` → `"gạo tẻ"`) để đưa ra danh sách loại gạo cho user chọn thay vì tự đoán.
- `L146-155`: `verify_fct(folder)` — kiểm tra 526 bản ghi, 567 trang và SHA-256 của `foods.json`, `pages.json` và `VTN_FCT_2007.pdf`.
- `L158-559`: `class FoodCatalog`:
  - `__init__()` (`L159-248`): nạp và kiểm tra SHA-256 của `review_verified_overrides.json` + file evidence, `nin_foods_2026-10-06`, `nin_dishes_2026-10-06`, `fct2007/foods.json`, `common_food_references`, gắn aliases, phát hiện dòng dinh dưỡng trùng nhau (gán `value=None` nếu trùng), áp overrides đã duyệt, và chạy `review_record()`.
  - `search(query, dataset='auto', limit=8)` (`L260-295`): chấm điểm khớp mã ID (`200`), khớp tên chính xác/alias (`100`), khớp ranh giới từ (`~75`), khớp token chung (`~55`), lọc ngưỡng `>= 25`.
  - `looks_like_lookup(query)` (`L297-304`): kiểm tra câu hỏi có mã ID nguồn, đơn vị `g/kg/ml/lit`, hoặc từ khóa tra cứu đi kèm tên thực phẩm.
  - `bind_explicit_ids(plan, question)` (`L306-321`): ưu tiên mã ID chuẩn người dùng chọn trong câu (`nin_foods:...`, `usda:...`) đè lên tên do LLM parse.
  - `resolve_selection(question, history)` (`L323-349`): khớp lựa chọn món ở lượt nối tiếp khi user click nút hoặc gõ đúng tên/ID trong `unresolved.candidates`.
  - `simple_lookup(question)` (`L351-396`): regex parser offline (không tốn LLM) cho câu dạng `"tổng X g A và Y g B có bao nhiêu calo"` hoặc `"X g <món> có bao nhiêu <chất>"`.
  - `simple_energy_comparison(question)` (`L398-445`): trả lời trực tiếp câu hỏi so sánh calo giữa 2 thực phẩm khớp chính xác (hoặc cặp thịt bò/thịt lợn nạc minh họa trong `LEAN_MEAT_EXAMPLES`).
  - `execute(plan)` (`L447-559`): tìm từng món trong `plan.items`, phát hiện mơ hồ dấu/trùng nguồn (`unresolved`), tính khối lượng gram (hỗ trợ `g/gram/gam/kg`), tính quy đổi dinh dưỡng bằng `Decimal` nhân tỷ lệ `grams / reference_amount_g`, lọc `display_nutrients`, và tính tổng `operation == 'sum'` (chỉ cộng khi tất cả món đều quy đổi được và không có `None`).
- `L562-654`: `get_catalog()` (`lru_cache(1)`), `format_energy_comparison()`, `food_hits()` (đóng gói kết quả tra cứu thành `list[Hit]` làm ngữ cảnh cho `generate_food()` hoặc citation), `render_food()` (xuất bảng HTML chi tiết toàn bộ dưỡng chất của bản ghi).

#### 34. [`rag_app/supplements.py`](rag_app/supplements.py) (531 dòng)
- `L19-30`: `DATA = ROOT / "data/structured/supplements"` và bảng 9 trường nhãn `NUTRIENTS`.
- `L39-512`: `class SupplementCatalog`:
  - `__init__()` (`L40-70`): kiểm tra SHA-256 của toàn bộ file gốc trong `data/collected/rag_supplements_2026-10-08` và các file xuất trong `data/structured/supplements/`, kiểm tra quy tắc chỉ `domain == "label"` mới được bật `calculation_enabled`.
  - `yogurt_comparison_example()` (`L87-102`): lấy 2 nhãn sữa chua Mộc Châu không đường và ít đường (`supp-mcm-product-40-label-p4`, `supp-mcm-product-37-label-p5`) trên 100 g để minh họa so sánh.
  - `milk_volume_choices(plan)` (`L104-143`): khi user hỏi sữa bò/sữa tươi theo `ml`, chặn việc đoán khối lượng riêng ml→g mà trả ra danh sách nhãn sữa 100 ml thật của TH true MILK / Mộc Châu cho user chọn.
  - `detect(question)` (`L145-204`): phát hiện 7 domain: `label` (Mộc Châu, TH true MILK...), `recipe`, `retention`, `yield` (hệ số sống-chín / cooking yield), `gi` (chỉ số GI/GL, tránh nhầm chữ `"gì"`), `portion` (bát/tô/gắp bao nhiêu gram, phân biệt `"bát"` vs `"bắt buộc"`, `"nặng"` vs `"năng lượng"`), `carb_choice` (bảng CDC cup/oz).
  - `search()` (`L206-247`) & `execute()` (`L249-372`): lọc theo dung tích bát `250/280 ml`, lọc qualifier (`không đường`, `ít đường`, `5 sao`, `nếp/tẻ`, `khô/tươi`, `luộc/xào`), quy đổi nhãn theo `g`/`ml`/`lít`/`kg` khi `usable` và `calculation_enabled`, phát hiện trường hợp mơ hồ trả về `unresolved.candidates`.
  - `resolve_selection()` (`L374-397`), `hits()` (`L399-512` — tạo `Hit` chuyên biệt theo domain `label`, `portion`, `gi`... và hit context `supp-lookup-context`), `render_reference()` (`L515-531`).

#### 35. [`rag_app/nutrition_reference.py`](rag_app/nutrition_reference.py) (329 dòng)
- `L40-74`: `portion_energy_source()` & `published_portion_energy(message)` — kiểm tra SHA-256 `config/portion_energy_v1.json`, trả trực tiếp kcal và citation `C1` cho `"một ổ bánh mì thịt"`, `"một đĩa cơm tấm chả"`, `"một tô phở bò chín"`.
- `L77-167`: `LABEL_ROW` & `label_calculation(message, history, previous_turn)` — cho phép user gõ thông số từ 1–2 bao bì (`"hộp A 180g ghi 4.5g đường/100g, hộp B 200ml ghi 3g đường/100ml..."`), tính chính xác bằng `Decimal` cho cả hộp hoặc nửa hộp, quy đổi đồng nhất `g`/`mg` để so sánh, và hỏi lại nếu thiếu đúng dòng chất trên nhãn hộp thứ hai.
- `L170-329`: `nutrition_reference_topic()` & `nutrition_reference_reply()` — tra cứu nhanh kèm đúng chunk nguồn đã duyệt trong `Store` hoặc `FoodCatalog` cho các câu hỏi chuẩn: vai trò chất xơ (`byt5481-nutrition`), kho/rim ít mặn (`ada-cooking`), chuối/ngô luộc cỡ nhỏ/vừa/lớn (`usda:173944`, `usda:169999`), phân biệt/so sánh nhãn đường (`nin-labels`), định nghĩa carb và phương pháp chia đĩa (`cdc-carb-counting`, `cdc-meal-planning`), và so sánh 100 g gạo sống vs 100 g cơm chín (`usda:168877` vs `168878`).

#### 36. [`rag_app/cooking_reference.py`](rag_app/cooking_reference.py) (250 dòng)
- `L8-81`: 6 `Citation` chuẩn an toàn thực phẩm quốc tế (`FSA_RICE`, `FDA_EGG`, `USDA_GROUND_MEAT`, `PACKED_LUNCH`, `CDC_PRODUCE`, `VCE_VEGETABLES`) và tập `COOKING_SOURCE_IDS`.
- `L97-101`: `uses_ground_meat(text)` — phát hiện công thức nhắc tới thịt băm/xay sống.
- `L104-128`: `direct_cooking_revision(text, question, history)` — bộ kiểm tra tự động cho nhánh `direct_llm`: chặn thêm thịt/nước dùng thịt vào `"canh rau"`, bắt buộc nói rõ nấu chín kỹ thịt xay sống, bắt buộc giữ lạnh bằng đá gel nếu mang gà đi ăn nguội không hâm lại, chặn gợi ý `"tỏi"` khi người dùng tránh `"hành"` mà chưa xác nhận ăn được tỏi.
- `L131-250`: `cooking_reference_reply(message, profile, followup)` — trả lời trực tiếp có trích dẫn cho các câu hỏi thực tế: dưa leo kẹp bánh mì bị mềm, xếp đá gel trong túi giữ nhiệt, ưu tiên cất lạnh cà rốt vs bắp cải, gợi ý thứ tự dùng 3 loại rau, hỏi giá ở quán cơm bình dân, nấu canh bí không hành, rang cơm nguội (điều kiện làm nguội 1 giờ & cất lạnh ≤ 24h theo FSA), úp mì với trứng/thịt, mang cơm hộp ăn nguội, so sánh độ ngấy bánh mì.

#### 37. [`rag_app/energy_reference.py`](rag_app/energy_reference.py) (154 dòng)
- `L13-20`: hằng số biên kỹ thuật `MIN_HEIGHT_CM = 120`, `MAX_HEIGHT_CM = 220`, `SOURCE_ID = 'byt5481-nutrition'`, `PDF_SHA`, và `RULE_CHUNKS` khóa SHA-256 của đúng 2 chunk nguồn BYT 2020 (trang PDF 30–31).
- `L23-36`: `is_daily_energy_question(message)` — nhận diện câu hỏi cần bao nhiêu calo/năng lượng một ngày (tránh BMR/TDEE/tập luyện/gram món ăn).
- `L39-72`: `verified_rule_hits(settings, chunks)` — xác minh manifest, file `dinh-kem-16.pdf` và SHA-256 nội dung 2 chunk trước khi cho phép tính toán.
- `L83-89`: `calculate_reference_range(height_cm)` — tính `height_m = cm / 100`, `ideal_weight = height_m² × 22`, `min = ideal × 20`, `max = ideal × 30`.
- `L104-154`: `reference_reply(settings, chunks, profile, mock=False)` — kiểm tra đủ hồ sơ (tuổi, chiều cao cm, `scope_status == 'eligible'`), kiểm tra ngoài phạm vi (`< 18` tuổi hoặc `out_of_scope`), kiểm tra `120–220 cm`, xác minh 2 chunk nguồn, và xuất giải thích từng bước tính (làm tròn `ROUND_HALF_UP` tới hàng chục kcal) kèm lưu ý không tự thay mục tiêu thực đơn.

---

### Nhóm I — Giao diện Web tích hợp (`web/`), Cấu hình, Hợp đồng & Triển khai

#### 38. [`web/index.html`](web/index.html) (47 dòng) & [`web/app.js`](web/app.js) (509 dòng)
- `web/index.html`: khung 2 cột (`aside` chứa nút `+ Cuộc trò chuyện mới`, `#history-panel`, link `/docs`; `main` chứa `#status`, banner `.scope`, `#meal-tools`, `#intro` với 6 nút câu hỏi mẫu `data-question`, `#messages`, `#error`, `#chat-form`).
- `web/app.js`:
  - `L9-33`: `node()`, `api()` (fetch với `credentials: "same-origin"`), `showError()`, `safeLink()` (chặn protocol nguy hiểm khác `http:/https:`).
  - `L34-43`: `selectedFoodQuestion()` — ghép lại câu hỏi giữ nguyên lượng/đơn vị/chất khi user bấm chọn 1 ứng viên món ăn (`food-choice`).
  - `L44-92`: `renderNutrition(card, result)` — render bảng giá trị gốc vs giá trị đã quy đổi theo gram, link xem toàn bộ dòng `/api/foods/{id}/preview`, nút chuyển nguồn `alternatives` và các nút `unresolved.candidates`.
  - `L93-129`: `renderReferences(card, result)` — render bảng 9 trường nhãn của `SupplementCatalog` và link `/api/supplements/{id}/preview`.
  - `L130-236`: `mealSummary()`, `mealPrompt()`, `renderMealPlan()`, `renderMeals()` — hiển thị thực đơn theo 4 bữa, nút hành động từng món (`Hỏi số liệu`, `Thành phần`, `Đề xuất đổi món`), thẻ xem trước `meal-preview`, và nút `Áp dụng phương án này` gọi `POST /api/meal-plans/apply-swap`.
  - `L237-302`: `addMessage()` — hiển thị tin nhắn, vô hiệu hóa các nút proposal cũ khi `data.meal_edit_cancelled`, render `citations` (PDF/DOCX/curated/structured), `warnings`, nguồn gốc trả lời (`Gemini` / `OpenAI` / `DeepSeek` / `theo quy tắc`), token/timings/response ID và nút feedback `Hữu ích` / `Cần cải thiện`.
  - `L303-387`: `refreshSessions()`, `newChat()`, phím `Enter` gửi tin, `#chat-form` submit với biến `uiEpoch` để hủy kết quả trả về muộn nếu người dùng đã bấm chuyển hội thoại khác.
  - `L388-479`: `displayDemo()` — dựng form sửa hồ sơ mẫu (Preset A/B/C), gọi `PUT /api/demo/profile` và `POST /api/demo/plan-refresh` trong chế độ `mock`.
  - `L480-509`: IIFE khởi động trang: gọi `GET /api/status`, bật `#meal-tools` nếu `meal_service.configured`, tải `/api/meal-context` nếu `mock`, gắn listener cho `#open-meal`, `#meal-nutrition` và tải danh sách phiên `refreshSessions()`.

#### 39. [`web/api.html`](web/api.html), [`web/api-docs.js`](web/api-docs.js), [`web/styles.css`](web/styles.css), [`web/source-preview.css`](web/source-preview.css), [`web/favicon.svg`](web/favicon.svg)
- `api.html` + `api-docs.js`: trang tài liệu API cục bộ đọc từ `/openapi.json` để không phụ thuộc CDN ngoài (tương thích `Content-Security-Policy` trong `main.py`).
- `styles.css` & `source-preview.css`: stylesheet giao diện chat và trang HTML xem trích đoạn nguồn (`/api/documents/{id}/preview`, tô sáng chunk đang trỏ bằng selector `:target`).
- `favicon.svg`: icon chữ `N` màu `#176e60`.

#### 40. Các file cấu hình, hợp đồng và triển khai
- [`config/sources.json`](config/sources.json): khai báo 37 nguồn tài liệu (`schema_version: 1`), gồm 33 nguồn `enabled: true` (PDF Bộ Y tế QĐ 5481, PDF Bảng thành phần 2007, 3 DOCX Viện Dinh dưỡng / BV Nội tiết TW / NIDDK, 4 PDF ADA 2023–2024, và 24 nguồn JSON `curated` từ CDC, ADA, FDA, NIN, Sydney, SingHealth, USDA, nghiên cứu GI Việt Nam) và 4 nguồn `enabled: false` (`byt2879`, `byt1353`, `nin-duplicate`, `ada2026-reference`). Theo [`storage/ingestion_report.json`](storage/ingestion_report.json), corpus hiện hành gồm **193 chunk** từ **33 nguồn**.
- [`config/portion_energy_v1.json`](config/portion_energy_v1.json): 3 phần mẫu từ MITC 2020 bảng 2, trang in 85 (`ổ bánh mì thịt`: 461 kcal, `đĩa cơm tấm chả cỡ trung bình`: 592 kcal, `tô phở bò chín cỡ trung bình`: 456 kcal).
- [`contracts/meal-service.schema.json`](contracts/meal-service.schema.json): JSON Schema hợp đồng dữ liệu thực đơn giữa `ai-service` và Java backend (`MealSnapshot`, `SwapRequest`, `SwapProposal`, `ApplySwap`).
- [`run.ps1`](run.ps1), [`Dockerfile`](Dockerfile), [`compose.yaml`](compose.yaml), [`.env.example`](.env.example), [`pyproject.toml`](pyproject.toml), [`requirements*.txt`](requirements.txt): bộ cấu hình chạy local (Windows PowerShell), container hóa Docker và cài đặt thư viện.
