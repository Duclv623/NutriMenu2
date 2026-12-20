# Mã nguồn NutriGuide — hướng dẫn trình bày đồ án

## 1. Kiến trúc và các điểm vào

Frontend React gọi `/api/chatbot/…` qua Spring Cloud Gateway. Gateway và User
Service xác thực JWT. AI Service đọc hồ sơ, thực đơn thật từ các dịch vụ Java,
đọc nguồn dinh dưỡng đã duyệt và sử dụng mô hình AI khi cần tổng hợp câu trả lời.
ChromaDB lưu chỉ mục tài liệu và PostgreSQL lưu danh mục nguồn, lịch sử hội thoại.

| Thành phần | File cần mở |
|---|---|
| HTTP API, middleware, stream và trang trích dẫn | [rag_app/main.py](rag_app/main.py) |
| Khởi tạo cấu hình | [rag_app/config.py](rag_app/config.py) |
| Xác thực, cookie nguồn, giới hạn tần suất | [rag_app/security.py](rag_app/security.py) |
| Điều phối hội thoại | [rag_app/service.py](rag_app/service.py) |
| Pipeline chuẩn bị dữ liệu và chỉ mục | [rag_app/cli.py](rag_app/cli.py), [rag_app/ingestion.py](rag_app/ingestion.py) |
| Cấu hình tài liệu nguồn | [config/sources.json](config/sources.json) |

Chạy service theo [README](README.md). Các endpoint chính là `POST /api/chat` và
`POST /api/chat/stream`. `GET /openapi.json` cung cấp schema HTTP và các kiểu dữ liệu.
`GET /health` và `GET /api/status` dùng để kiểm tra vận hành.

## 2. Luồng xử lý câu hỏi

1. `main.py` xác thực chủ hội thoại, kiểm tra giới hạn yêu cầu và gọi
   `ChatService.chat()`.
2. `service.py` đọc lịch sử thuộc tài khoản, làm rõ chủ đề và áp dụng các điều kiện an toàn.
3. `safety.py` và `routing.py` nhận diện câu hỏi cấp cứu, thuốc, nhóm ngoài phạm vi,
   hội thoại thông thường, kiến thức, thực phẩm và thao tác thực đơn.
4. Câu hỏi thực phẩm có dữ liệu định lượng được xử lý qua các bộ tra cứu.
   Câu hỏi thực đơn lấy trạng thái hồ sơ và thực đơn từ Java.
5. Câu hỏi kiến thức cần nguồn sẽ truy xuất đoạn tài liệu phù hợp. Mô hình tổng hợp
   câu trả lời kèm trích dẫn và kiểm tra bằng chứng trước khi xuất bản.
6. Câu trả lời trả về Frontend có nội dung, trạng thái, trích dẫn và số liệu cần thiết.
   Hội thoại lưu theo `owner` khi người dùng bật lưu lịch sử.

| Module | Vai trò |
|---|---|
| `domain.py` | Kiểu request, response, citation và thông tin sử dụng mô hình |
| `conversation.py`, `dialogue.py` | Quản lý ngữ cảnh và câu hỏi làm rõ |
| `safety.py` | Nhận diện và xử lý ranh giới an toàn |
| `routing.py` | Chọn chiến lược trả lời và phân loại yêu cầu |
| `prompts.py` | Chỉ dẫn cho mô hình |
| `answer_style.py`, `chat_language.py` | Cách diễn đạt câu trả lời và ngôn ngữ |
| `chat_stream.py` | Phát sự kiện stream, hủy và xử lý bản nháp |
| `observability.py` | Logging vận hành |

## 3. RAG và các mô hình

### Xây dựng corpus

`document_catalog.py` đọc và đồng bộ danh mục tài liệu đã duyệt.
`documents.py` và `ingestion.py` trích đoạn từ các tài liệu và bảng dữ liệu, giữ
metadata vị trí nguồn và mã băm. Lệnh `python -m rag_app.cli ingest --mode dense`
chuẩn bị embedding và lưu chỉ mục thông qua `store.py` cùng `chroma_index.py`.

### Truy xuất và kiểm chứng

- [retrieval.py](rag_app/retrieval.py) chuẩn hóa truy vấn và truy xuất theo cosine
  similarity. BM25 được sử dụng khi embedding truy vấn không khả dụng.
- [provider.py](rag_app/provider.py) định nghĩa lớp gọi OpenAI, hợp đồng trả lời và
  các cấu trúc kiểm chứng bằng chứng.
- [gemini_provider.py](rag_app/gemini_provider.py) triển khai Gemini cho embedding,
  sinh nội dung và kiểm chứng.
- [failover.py](rag_app/failover.py) điều phối mô hình sinh, chuyển sang OpenAI khi
  Gemini gặp lỗi khả dụng. Chỉ mục embedding vẫn sử dụng đúng danh tính mô hình.
- [circuit_breaker.py](rag_app/circuit_breaker.py) quản lý trạng thái lỗi, thời gian
  thử lại và phục hồi của nhà cung cấp.

Trích dẫn được tạo trong `service.py`. Các liên kết mở bản PDF, đoạn nguồn hoặc
bản ghi dinh dưỡng qua `main.py`, `food_data.py` và `supplements.py`. CSS dùng chung
nằm ở [static/source-preview.css](static/source-preview.css). Frontend chatbot là
ứng dụng React trong `frontend/src/features/chatbot/` của dự án.

## 4. Tra cứu dinh dưỡng và thực đơn thật

| Module | Vai trò |
|---|---|
| `food_data.py`, `food_reference.py`, `data_quality.py` | Tra cứu, kiểm tra dữ liệu và tính theo lượng người dùng |
| `supplements.py` | Các bảng nguồn bổ sung như nhãn, khẩu phần, GI và hệ số chế biến |
| `nutrition_reference.py`, `energy_reference.py`, `cooking_reference.py` | Các phép tính và hướng dẫn tham khảo có nguồn |
| `catalog_lookup.py` | Tra cứu danh mục món ăn NutriMenu qua Gateway |
| `meal_models.py` | Hợp đồng hồ sơ, thực đơn, dinh dưỡng và yêu cầu đổi món |
| `meal_gateway.py` | HTTP adapter đọc dữ liệu Java và kiểm tra trạng thái thực đơn |
| `meal_requests.py` | Phân tích yêu cầu đổi món, khẩu phần, điều chỉnh dinh dưỡng |
| `meal_chat.py`, `meal_help.py` | Phản hồi về thực đơn hiện tại và hướng dẫn thao tác |
| `meal_generation.py` | Xử lý ý định tạo thực đơn và cấu trúc yêu cầu chuyển đến Frontend |

Thực đơn và phương án đổi món thuộc backend Java. Frontend gọi các API tạo,
xem trước và xác nhận đổi món của Meal Optimizer. AI Service đọc lại kết quả và
có API xác nhận thực đơn vào lịch sử hội thoại. Hợp đồng dữ liệu Java–Python được
mô tả trong [contracts/meal-service.schema.json](contracts/meal-service.schema.json).

## 5. Dữ liệu và lịch sử PostgreSQL

- `store.py` kết nối các thành phần lưu trữ của ứng dụng.
- `chroma_index.py` quản lý chỉ mục vector và cache embedding.
- `history_store.py` lưu hội thoại theo tài khoản, truy xuất theo phiên, xác nhận
  thực đơn đã lưu và xóa hội thoại hết hạn.
- `document_catalog.py` quản lý danh mục nguồn được duyệt trong PostgreSQL.
- `config/`, `data/sources/pdf/`, `data/sources/docx/`, `data/sources/curated/`,
  `data/structured/`, `data/collected/` chứa danh mục, tài liệu đã duyệt, bảng dữ
  liệu chuẩn hóa và nguồn gốc phục vụ tra cứu, kiểm chứng và tái tạo corpus.
  `rag_app/source_paths.py` phân giải tên file từ danh mục sang thư mục vật lý.

## 6. Đánh giá Chương 3

Bộ dữ liệu chính nằm tại [evals/v2_thesis/](evals/v2_thesis/README.md). Tập câu hỏi
được cố định bằng `MANIFEST.sha256`, cùng ảnh chụp corpus và metadata tương ứng.
Mã chạy các phép đo nằm trong [scripts/eval_v2/](scripts/eval_v2/run.py).

| File | Chỉ số và chức năng |
|---|---|
| `eval_v2/datasets.py` | Kiểm tra dữ liệu, nguồn và giá trị chuẩn |
| `eval_v2/phases_core.py` | Định tuyến, an toàn, retrieval, generation và tra cứu thực phẩm |
| `eval_v2/phase_integration.py` | Tích hợp qua Gateway, lịch sử và thực đơn thật |
| `eval_v2/summarize.py` | Tổng hợp kết quả và thống kê thời gian |
| `eval_v2/common.py` | Tải dữ liệu cố định, tiện ích đo và cấu hình đánh giá |
| `embed_e5_local.py` | Embedding E5 chạy cục bộ để so sánh với OpenAI và Gemini |
| `eval_support.py`, `fixtures/` | Bộ mô phỏng quyết định dùng trong đánh giá và kiểm thử ngoại tuyến |

Các lệnh chạy được ghi trong [hướng dẫn V2](evals/v2_thesis/README.md). Kết quả đánh
giá hiện có được lưu trong `docs/thesis_eval_v2/`. Các bảng câu hỏi, kết quả đo,
file báo cáo và mô hình đã dùng phải được giữ để giải trình Chương 3.

Các công cụ đối chiếu trước V2 vẫn còn gồm `evaluate_retrieval.py`,
`run_expanded_eval.py`, `run_thesis_multimodel_benchmark.py` và
`run_thesis_rag_comparison.py`. `benchmark_settings.py` cung cấp khóa và mô hình
Groq riêng cho thử nghiệm đa mô hình. Script đánh giá được chạy độc lập với server.

`tests/` chứa kiểm thử tự động về API, an toàn, xác thực, RAG, dữ liệu, lịch sử,
streaming, chuyển đổi nhà cung cấp và tích hợp thực đơn. Dùng PostgreSQL kiểm thử
riêng theo [README](README.md).
