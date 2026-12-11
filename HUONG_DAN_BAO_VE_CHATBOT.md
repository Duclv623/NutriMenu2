# Hiểu và bảo vệ Chatbot Service của Nutri3

Chatbot trong ứng dụng có tên **NutriGuide**. Người dùng gõ câu hỏi trên web. Phần Python hiểu câu hỏi, chọn cách trả lời và gửi kết quả về. Với thực đơn của người dùng, Python đọc dữ liệu từ hệ thống Java. Khi người dùng yêu cầu tạo hoặc đổi thực đơn thật, giao diện gọi bộ lập thực đơn Java để xử lý và lưu.

Tài liệu dựa trên mã nguồn hiện có trong workspace. Phạm vi gồm `ai-service`, giao diện chat React, các điểm nối sang Java và công cụ kiểm thử liên quan. Các ví dụ là đường đi để đọc code. Kết quả thực tế còn phụ thuộc vào câu hỏi, cấu hình, dữ liệu đã nạp và hồ sơ của tài khoản.

**Muốn đọc code Python theo từng dòng?** Bắt đầu ở [phần chú giải](#doc-tung-dong-python) hoặc mở thẳng [`ChatService.chat()` ở dòng 299](GIAI_THICH_PYTHON_CHATBOT/02-dieu-phoi-chat.md#service-l299).

## 1. Những file chính cần biết trước

| File | Tác dụng nói dễ hiểu |
| --- | --- |
| [ChatPage.tsx](frontend/src/features/chatbot/pages/ChatPage.tsx) | Màn hình chat. Nhận câu người dùng gõ, hiện chữ trả về, mở lịch sử, hiển thị nguồn và điều khiển các bước liên quan đến thực đơn. |
| [chatService.ts](frontend/src/features/chatbot/services/chatService.ts) | Gửi yêu cầu từ giao diện sang Python qua Gateway. Đọc chữ về theo từng phần hoặc đọc kết quả JSON đầy đủ. |
| [application.yml của Gateway](BackendNutriMenu/gateway/src/main/resources/application.yml#L52) | Bảng chỉ đường của API. Chuyển đường dẫn công khai `/api/chatbot/...` sang `/api/...` trên Python. |
| [main.py](ai-service/rag_app/main.py) | Cửa vào của Python. Mở các API chat, lịch sử, xem nguồn, thực đơn và phản hồi. |
| [service.py](ai-service/rag_app/service.py) | Bộ điều phối. Xem lịch sử, nhận dạng loại câu hỏi, chọn tra bảng, đọc thực đơn, dùng tài liệu hay trả lời bằng quy tắc. |
| [safety.py](ai-service/rag_app/safety.py) · [routing.py](ai-service/rag_app/routing.py) | `safety.py` phát hiện các trường hợp cần xử lý thận trọng và phân loại câu. `routing.py` giới hạn cách trả lời mà mô hình được dùng. |
| [retrieval.py](ai-service/rag_app/retrieval.py) · [chroma_index.py](ai-service/rag_app/chroma_index.py) | Tìm các đoạn tài liệu phù hợp. ChromaDB lưu đoạn tài liệu và các vector dùng để tìm theo ý nghĩa. |
| [provider.py](ai-service/rag_app/provider.py) · [gemini_provider.py](ai-service/rag_app/gemini_provider.py) · [prompts.py](ai-service/rag_app/prompts.py) | Chuẩn bị yêu cầu gửi mô hình, lấy bản nháp, kiểm chứng theo nguồn và lọc phần chưa đủ căn cứ. |
| [food_data.py](ai-service/rag_app/food_data.py) · [supplements.py](ai-service/rag_app/supplements.py) | Tra dữ liệu theo bản ghi, ví dụ tên thực phẩm, khối lượng, thành phần hoặc thông tin trên nhãn. |
| [meal_chat.py](ai-service/rag_app/meal_chat.py) · [meal_generation.py](ai-service/rag_app/meal_generation.py) · [meal_gateway.py](ai-service/rag_app/meal_gateway.py) | Hiểu yêu cầu về thực đơn, phân tích ngày và mục tiêu, đọc dữ liệu qua API Java hoặc trả thông tin để giao diện thao tác tiếp. |
| [history_store.py](ai-service/rag_app/history_store.py) · [security.py](ai-service/rag_app/security.py) | Lưu lịch sử trên PostgreSQL và xác định tài khoản được phép truy cập dữ liệu. |

### Từ vựng đủ để đọc tài liệu

| Từ | Hiểu đơn giản |
| --- | --- |
| Frontend / backend | Frontend là trang người dùng bấm và nhìn thấy. Backend là chương trình phía máy chủ xử lý công việc. |
| API / endpoint | API là cách hai chương trình trao đổi. Endpoint là địa chỉ của một thao tác cụ thể, ví dụ `POST /api/chat` để gửi câu hỏi. |
| Hàm / lớp | Hàm là một việc có tên, ví dụ `send()` gửi tin nhắn. Lớp gom dữ liệu và các việc liên quan, ví dụ `ChatService` quản lý xử lý câu hỏi. |
| JSON / NDJSON | JSON biểu diễn dữ liệu bằng các trường có tên. NDJSON gửi nhiều bản JSON độc lập, mỗi bản một dòng. |
| Intent / strategy | `intent` là nhóm nội dung câu hỏi. `response_strategy` là cách hệ thống xử lý, ví dụ câu thuộc nhóm kiến thức có thể cần tra nguồn hoặc trả lời trực tiếp. |
| LLM / prompt | LLM là mô hình ngôn ngữ như Gemini hoặc OpenAI. Prompt là hướng dẫn kèm dữ liệu được gửi vào mô hình. |
| Corpus / chunk / embedding | Corpus là bộ tài liệu đã chuẩn bị. Chunk là một đoạn tài liệu. Embedding biến câu hoặc đoạn thành dãy số để so sánh độ gần về ý nghĩa. |
| RAG / grounding | RAG là tìm tài liệu trước rồi đưa vào cho mô hình viết câu trả lời. Grounding là đối chiếu câu trả lời với phần tài liệu được phép dùng. |
| JWT / owner | JWT là vé đăng nhập máy chủ có thể kiểm tra. `owner` là định danh sở hữu hội thoại mà backend lấy sau xác thực. |
| Session / snapshot / version | Session là một cuộc chat. Snapshot là dữ liệu hồ sơ và thực đơn đọc tại một thời điểm. Version giúp kiểm tra xem thực đơn đã thay đổi từ lần đọc trước hay chưa. |

```mermaid
flowchart LR
    U[Người dùng] --> F[ChatPage trên React]
    F --> G[Java Gateway]
    G --> P[FastAPI và ChatService]
    P --> C[ChromaDB và kho nguồn]
    P --> L[Gemini hoặc OpenAI]
    P --> H[PostgreSQL lưu hội thoại]
    P --> I[User Service xác minh tài khoản]
    P -->|Đọc thực đơn| G
    G --> O[Meal Optimizer Java]
    O --> D[Kho món và dữ liệu thực đơn]
```

## 2. Những luồng hoạt động chính

### 2.1. Mở chat, gửi câu hỏi và nhận kết quả

1. `AppRouter.tsx` dựng `ChatHost` theo tài khoản. `ChatHost()` giữ `ChatPage` khi đổi giữa cửa sổ nhỏ và trang chat đầy đủ. Khóa `key={user.id}` giúp đổi tài khoản sẽ dựng một trạng thái chat mới.
2. `ChatPage.send()` chặn tin rỗng hoặc lượt gửi trùng khi đang chờ, thêm tin của người dùng vào màn hình và gọi `rag.chat()` trong `chatService.ts`. Dữ liệu gửi gồm `message`, `session_id`, `save_history`, `local_date` và `meal_context` nếu có thực đơn đang chọn.
3. `lib/api.ts → request()` gắn JWT dạng `Authorization: Bearer ...`. Gateway chuyển `POST /api/chatbot/chat/stream` thành `POST /api/chat/stream` trên Python. `main.py → current_owner() → security.identity()` lấy danh tính đã xác minh. `check_chat_rate()` kiểm giới hạn theo tài khoản và IP.
4. `main.py → answer_chat() → ChatService.chat()` chọn nhánh xử lý theo câu hỏi và ngữ cảnh. `ChatService.finish_response()` chuẩn bị nội dung cuối, cập nhật lịch sử theo lựa chọn và trả `ChatResponse`.
5. `readChatStream()` ghép các mẩu dữ liệu thành dòng NDJSON. `delta` làm chữ xuất hiện dần. `result` đưa nội dung chính thức, nguồn, cảnh báo và thông tin thực đơn lên giao diện. `start` báo bắt đầu, `heartbeat` báo kết nối còn hoạt động, `error` báo lỗi bên trong luồng.

**Nếu cần chỉ code ngay**, mở [send()](frontend/src/features/chatbot/pages/ChatPage.tsx#L392), rồi [rag.chat()](frontend/src/features/chatbot/services/chatService.ts#L85), [chat_stream()](ai-service/rag_app/main.py#L197) và [ChatService.chat()](ai-service/rag_app/service.py#L299).

**Trường hợp lỗi và dừng.** `rag.chat()` chỉ thử API JSON `/chat` khi endpoint stream trả HTTP `404` hoặc `405` ở lớp HTTP. Lỗi `404` được phát thành sự kiện trong stream hoặc luồng bị đứt giữa chừng sẽ đi vào xử lý lỗi. `stopWaiting()` hủy kết nối phía trình duyệt, khôi phục ô nhập và làm vô hiệu phản hồi cũ bằng số thứ tự lượt gửi. Python đặt cờ dừng khi luồng đóng và kiểm tra cờ ở các điểm xử lý. Nếu lệnh tạo thực đơn đã được gửi sang Java, cần đối chiếu dữ liệu đã lưu trước khi kết luận thao tác bị hủy.

### 2.2. Chọn cách trả lời câu hỏi

`ChatService.chat()` đọc tối đa sáu lượt gần đây để lấy ngữ cảnh. `conversation.py` nhận ra câu hỏi nối tiếp như “Còn loại đó thì sao?” và dấu hiệu đổi chủ đề. `chat_language.py` chọn tiếng Việt hoặc tiếng Anh; câu ngắn mơ hồ có thể kế thừa ngôn ngữ các lượt trước.

| Người dùng hỏi về | Đường đi thường gặp |
| --- | --- |
| Chào hỏi, vấn đề ngoài phạm vi, yêu cầu chẩn đoán hoặc hỏi về thuốc | `classify()` và các hàm kiểm tra trong `safety.py` → nhánh quy tắc trong `ChatService.chat()` → câu trả lời có sẵn phù hợp. |
| Một số phép tra đơn giản, ví dụ đổi lượng theo nhãn người dùng đã nhập | `label_calculation()` hoặc hàm tra cục bộ khác → Python tính từ dữ liệu đầu vào rồi định dạng kết quả. |
| Số liệu có trong bảng thực phẩm | `FoodCatalog.simple_lookup()` hoặc `provider.plan_food()` → `FoodCatalog.execute()` → `food_hits()` và tùy trường hợp `generate_food()`. |
| Món đã có trong kế hoạch của tôi | `handle_meal_chat()` → `HttpMealGateway.snapshot()` → Meal Optimizer → số liệu của thực đơn đã lưu. |
| Mẹo phổ thông như nghĩ món từ nguyên liệu đang có | `provider.plan_response()` → `constrain_plan()` → `generate_direct()` → `direct_text_is_allowed()` kiểm tra trước khi trả lời. |
| Câu cần đối chiếu tài liệu chuyên môn hoặc áp dụng nguyên tắc dinh dưỡng | `provider.plan_response()` → `constrain_plan()` → `Retriever.search()` → mô hình viết và kiểm chứng theo nguồn. |

Đây là các đường đi để định hướng khi đọc. Trong `chat()`, nhiều nhánh trả kết quả sớm bằng `return self.finish_response(...)`, nên một câu có thể hoàn thành trước khi chạy các nhánh phía dưới.

### 2.3. Tra tài liệu và trả lời có nguồn bằng RAG

1. `provider.plan_response()` đề xuất cách trả lời. `routing.constrain_plan()` áp quy tắc phía server. Ví dụ, nếu nội dung đòi hỏi bằng chứng, server có thể chuyển đề xuất trả lời trực tiếp sang `evidence_rag`. `practical_rag` cũng tra nguồn và thêm hướng dẫn để biến nguyên tắc thành gợi ý có thể thực hiện.
2. `ChatService.retriever()` mở index hiện hành. Với index `hybrid`, `query_vector()` lấy embedding câu hỏi từ provider và có cache ngắn hạn. Code kiểm `embedding_identity` để tránh dùng vector câu hỏi thuộc cấu hình khác index.
3. `Retriever.search()` chuẩn hóa chữ, mở rộng từ đồng nghĩa và lọc nguồn phù hợp. BM25 xếp hạng theo từ/cụm từ, còn tìm kiếm vector xếp theo độ gần về ý nghĩa. Reciprocal Rank Fusion (RRF) cộng điểm theo vị trí của đoạn trong hai bảng xếp hạng. Kết quả lấy nhóm `top_k` (mặc định 5), có thể thêm tối đa hai đoạn bổ sung đã khai báo quan hệ trong phạm vi giới hạn token.
4. `OpenAIProvider.generate()` đưa câu hỏi và đoạn nguồn vào prompt để viết bản nháp theo từng khối. `review_answer()` kiểm từng khối. `apply_grounding_review()` đối chiếu mã nguồn và đoạn bằng chứng, áp thêm quy tắc phía server. Gemini dùng cùng phần xử lý này qua `GeminiProvider`.
5. `service.validate_answer()` kiểm khối trả lời và mã trích dẫn được phép. `make_citations()` tạo dữ liệu nguồn để giao diện hiện tên tài liệu, đoạn xem trước và đường dẫn. Nếu bằng chứng thiếu hoặc không chứng minh được kết luận, server trả nội dung giới hạn theo nhánh xử lý.

**Vì sao có thể hiện chữ trước kết quả cuối?** Trong nhánh review có hỗ trợ stream, `CompletedReviewItems.add()` tách từng đối tượng JSON đã đầy đủ trong `accepted_blocks`. `review_answer()` chỉ phát phần đầu liên tục đã qua kiểm tra server. `ReplyStream.prefix()` chỉ nối phần chữ mới khớp với tiền tố đã gửi. Kết quả cuối `result` vẫn là bản mà UI dùng để hiển thị nguồn và ghi nhận lượt chat. Nhiều nhánh chỉ phát nội dung khi `finish_response()` hoàn tất câu trả lời.

Điểm mở code [nhánh kiến thức trong ChatService](ai-service/rag_app/service.py#L884), [xếp hạng](ai-service/rag_app/retrieval.py#L101), [review_answer()](ai-service/rag_app/provider.py#L440) và [validate_answer()](ai-service/rag_app/service.py#L107).

### 2.4. Tra thành phần thực phẩm hoặc nhãn sản phẩm

- **Tra bảng thực phẩm.** Với câu có đủ tên, lượng và chất cần tra, `FoodCatalog.simple_lookup()` có thể tự lập yêu cầu. Công việc khó hơn dùng `provider.plan_food()` để biến câu chữ thành `FoodPlan`. `FoodCatalog.execute()` ghép bản ghi, kiểm đơn vị và tính số từ bảng. Ví dụ với cơ sở 100 g, nếu giá trị là `X` và lượng yêu cầu là 150 g thì phép quy đổi có dạng `X × 150 / 100`. `food_hits()` chuyển bản ghi đã dùng thành nguồn trích dẫn. Một bản ghi chưa xác minh cơ sở hoặc sai đơn vị sẽ bị chặn tính, hoặc hệ thống hỏi người dùng chọn đúng bản ghi.
- **Tra nhãn và nguồn bổ sung.** `SupplementCatalog.detect()` nhận dạng nhóm như nhãn sản phẩm hoặc khẩu phần. `execute()` tìm bản ghi và tính ở các trường được phép; `resolve_selection()` xử lý lượt người dùng chọn tiếp một sản phẩm. Với phép tính từ số liệu do người dùng tự nhập, `nutrition_reference.label_calculation()` xử lý riêng và có thể hỏi thêm đơn vị hoặc lượng còn thiếu.
- **Đọc nguồn.** Giao diện mở chi tiết từ `citations` và dùng `ragDocumentUrl()` đổi địa chỉ nội bộ sang Gateway. `main.py → document_preview()` và các endpoint nguồn phục vụ đoạn HTML, PDF hoặc bản ghi tương ứng. Kho nguồn của chatbot có đường dẫn `/api/chatbot/foods/...`. Danh mục món của ứng dụng chính đi qua `/api/foods/...` tới Food Catalog Java.

Điểm mở code [nhánh tra bảng](ai-service/rag_app/service.py#L745), [FoodCatalog.execute()](ai-service/rag_app/food_data.py#L447) và [SupplementCatalog.execute()](ai-service/rag_app/supplements.py#L249).

### 2.5. Đọc dinh dưỡng hoặc món trong một thực đơn đã lưu

Ví dụ khi đã có thực đơn, người dùng hỏi “Bữa tối hôm nay có bao nhiêu kcal?”. `ChatPage` gửi thực đơn đang chọn nếu có. `meal_chat.meal_action()` nhận diện thao tác đọc dinh dưỡng. `handle_meal_chat()` xác định ngày, bữa và món. `HttpMealGateway.snapshot()` gọi `GET /api/internal/me/meal-context` qua Gateway, chuyển JWT và kiểm dữ liệu trả về theo `MealSnapshot`. Java chạy `MealPlanController.context()` và `PersonalMealPlanService.snapshot()` để đọc kế hoạch thuộc tài khoản, rồi `MealPlanMapper.snapshot()` đóng gói dữ liệu cho Python.

Python chọn đúng các món thuộc phần được hỏi, tính hoặc đọc tổng theo dữ liệu thực đơn, rồi trả `meal_result` kèm `context`, `selectedItemIds` và `nutrientKeys` khi phù hợp. `ChatPage` có thể chuyển sang ngày mà backend đã trả. `ChatMealDishes` dựng thẻ món theo bữa. Khi câu hỏi chung không gắn với thực đơn, việc đang chọn một kế hoạch trên giao diện chưa đủ để ép câu hỏi vào nhánh thực đơn.

Điểm mở code [handle_meal_chat()](ai-service/rag_app/meal_chat.py#L415), [HttpMealGateway.snapshot()](ai-service/rag_app/meal_gateway.py#L365) và [endpoint Java](BackendNutriMenu/mealoptimizerservice/src/main/java/com/example/mealoptimizerservice/controller/MealPlanController.java#L95).

### 2.6. Tạo thực đơn ngay trong chat

1. Người dùng nhắn rõ, ví dụ “Tạo thực đơn ngày mai”. Frontend gửi `inline_meal_generation: true` và ngày hiện tại của trình duyệt trong `local_date`.
2. `handle_meal_chat()` gọi `generation_settings()` để đọc ngày, số ngày, mục tiêu kcal và chế độ. Mã hiện hỗ trợ một ngày hoặc bảy ngày liên tiếp. Mục tiêu kcal nếu nhập phải nằm trong khoảng 1.000–3.500 kcal/ngày theo giới hạn chương trình. Yêu cầu chưa rõ hoặc chứa ràng buộc chưa hỗ trợ có thể nhận câu hỏi lại. Cách viết “gợi ý thực đơn” có thể dẫn tới hướng dẫn nhắn lệnh tạo rõ ràng.
3. Nếu trả `meal_result.generation` kèm `autoCreate`, `ChatPage.send()` gọi `createMeal()`. Hàm lấy hồ sơ, gọi `mealProfileIssue()` để kiểm tra điều kiện trên UI rồi gửi hồ sơ theo phiên bản qua `mealPlanService.generateFromChat()`.
4. `generateFromChat()` gọi `/api/meal-plans/tools/users/me/meal-plans/generate-daily` hoặc `/generate-weekly` dưới cùng tiền tố. Chuỗi Java là `MealPlanToolsController.daily()/weekly()` → `MealPlanToolsService.daily()/weekly()` → `MealOptimizerService.generateOptimalDailyMealPlan()/generateWeeklyMealPlans()`. Java kiểm hồ sơ, đọc danh mục món, chạy bộ tối ưu và lưu phương án có kết quả phù hợp.
5. `ChatPage.generationSaved()` hiển thị ngày đã tạo hoặc kết quả từng ngày. `finishMeal()` cập nhật tin nhắn tương ứng. `syncReceipt()` gọi endpoint `meal-confirmation`; `ChatService.confirm_saved_meal()` đọc lại dữ liệu thật để xác nhận mã và phiên bản kế hoạch trước khi cập nhật nội dung chat. Nếu Java đã lưu nhưng đồng bộ biên nhận lỗi, UI có trạng thái thử đồng bộ lại. Khi tạo bị lỗi mạng hoặc xung đột, UI tải lại danh sách phù hợp để kiểm xem ngày đó đã có thực đơn hay chưa.

**Chi tiết dễ bị hỏi.** Python nhận diện `planningMode` và React gửi trường này trong query. Hai endpoint `daily()` và `weekly()` hiện chỉ nhận `profileVersion` từ query. `MealPlanToolsService.configure()` bật cấu hình kết hợp típ 2 ở phía Java. Vì vậy, trong luồng tạo từ chat hiện tại, chọn từ “phổ thông” trong câu chỉ thay đổi thiết lập được Python nhận diện và React gửi. Việc đổi chế độ chạy bộ tối ưu cần được nối thêm ở Java.

Điểm mở code [generation_settings()](ai-service/rag_app/meal_generation.py#L60), [autoCreate](ai-service/rag_app/meal_chat.py#L447), [createMeal()](frontend/src/features/chatbot/pages/ChatPage.tsx#L575), [generateFromChat()](frontend/src/features/meals/services/mealPlanService.ts#L20) và [configure() trong Java](BackendNutriMenu/mealoptimizerservice/src/main/java/com/example/mealoptimizerservice/service/MealPlanToolsService.java#L48).

### 2.7. Đổi món hoặc chỉnh khẩu phần

1. Với câu “Đổi món bữa tối” hoặc yêu cầu cụ thể hơn, `meal_requests.parse_meal_change()` đọc hướng đổi, lượng hoặc tiêu chí. `handle_meal_chat()` gắn yêu cầu vào thực đơn từ backend. Nếu còn nhiều món phù hợp, Python trả `choices` để người dùng chọn. Khi nhận một `<itemId, action>`, UI gửi lại lựa chọn cùng ngữ cảnh chat.
2. Với dữ liệu thực đơn Java hiện tại, Python trả `editor` có thực đơn, phiên bản và điều kiện liên quan. `ChatPage.openEditor()` kiểm lại mã và phiên bản trước khi mở `MealChangeModal`. Modal cho chọn món và số suất, rồi `checkPreview()` gọi `mealPlanService.previewSwap()` tới `POST /api/meal-plans/{id}/swap-preview`.
3. Người dùng bấm **Áp dụng thay đổi** sau khi đã xem trước. `MealChangeModal.apply()` gọi `mealPlanService.swap()` tới `POST /api/meal-plans/{id}/swap`. `MealPlanController.preview()/apply()` gọi `PersonalMealPlanService.change()` và `CheckedMealChangeService.preview()/apply()`. Java kiểm quyền, phiên bản, điều kiện đổi và chữ ký xem trước trước khi lưu.
4. `ChatPage.changeSaved()` cập nhật câu trả lời và gửi biên nhận qua cùng luồng `finishMeal() → syncReceipt()` ở trên. Trong đường đi này, chữ “đồng ý” trong tin nhắn chỉ dẫn người dùng sang bước áp dụng trên giao diện.

Trong mã còn có đường `proposal` với mã, thời hạn và phiên bản gốc, dùng cho mock hoặc hợp đồng có đủ dữ liệu kiểm tra. Phần đó đi qua `pending_meal()`, `validate_proposal()`, `ChatService.apply_meal_swap()` và `/api/meal-plans/apply-swap` của Python. Khi trình bày ứng dụng Java hiện tại, hãy mở nhánh `editor` trước.

Điểm mở code [tạo editor](ai-service/rag_app/meal_chat.py#L831), [mở editor trên UI](frontend/src/features/chatbot/pages/ChatPage.tsx#L527), [xem trước](frontend/src/features/meals/components/MealChangeModal.tsx#L106) và [ghi thay đổi phía Java](BackendNutriMenu/mealoptimizerservice/src/main/java/com/example/mealoptimizerservice/service/CheckedMealChangeService.java#L57).

### 2.8. Lưu, mở lại, xóa và đánh giá hội thoại

- **Lưu.** `finish_response()` gọi `Store.save_message()` khi `save_history=true`. `PostgresHistory.save_message()` kiểm chủ phiên và ghi câu hỏi đã qua `redact()` cùng dữ liệu phản hồi. Các API lịch sử lấy `owner` từ xác thực. `session_id` xác định cuộc hội thoại và `message_id` xác định lượt trả lời cụ thể.
- **Tắt lưu.** `remember_turn()` giữ ngữ cảnh gọn trong RAM phía Python, gồm lượt mới và tối đa năm lượt trước. `transient_history()` loại phiên không hoạt động trong 30 phút. Nhờ vậy người dùng vẫn hỏi nối tiếp trong lúc chat. Các cuộc hội thoại chưa lưu không xuất hiện từ API danh sách lịch sử PostgreSQL.
- **Mở lại.** `ChatPage` tải danh sách bằng `rag.sessions()`. `open()` dùng `loadConversation()` để tải chi tiết và chuyển mỗi lượt thành hai tin nhắn, một của người dùng và một của chatbot.
- **Xóa.** `ChatPage.remove()` → `rag.deleteSession()` → `main.delete_history()` → `PostgresHistory.delete_session()`. Điều kiện xóa gồm cả ID phiên và chủ sở hữu. Ràng buộc `ON DELETE CASCADE` dọn các tin nhắn và đánh giá liên quan; `forget_session()` dọn ngữ cảnh tạm. Tác vụ nền dọn lịch sử quá hạn, mặc định bảy ngày, có thể chỉnh bằng cấu hình.
- **Đánh giá.** `ChatPage.feedback()` gửi `message_id` và `helpful` hoặc `not_helpful` cho lượt đã lưu. `PostgresHistory.feedback()` kiểm chủ sở hữu rồi thêm hoặc cập nhật điểm đánh giá của tin đó.

Điểm mở code [lưu và ghi nhớ](ai-service/rag_app/service.py#L1054), [API quản lý phiên](ai-service/rag_app/main.py#L417) và [câu lệnh PostgreSQL](ai-service/rag_app/history_store.py#L70).

### 2.9. Chuẩn bị tài liệu trước khi người dùng hỏi

`config/sources.json` là danh sách nguồn đã cấu hình, kèm định dạng, phạm vi cần trích và checksum. Lệnh `python -m rag_app.cli ingest --mode hybrid`, chạy từ `ai-service`, gọi `ingestion.build_chunks()`. Mã đọc nguồn theo kiểu dữ liệu, ví dụ dùng `documents.prepare_docx()` cho Word, làm sạch text, chia đoạn với phần chồng lấn và gắn vị trí nguồn.

`provider.embed_chunks()` tận dụng cache rồi tính embedding cho các đoạn còn thiếu. `ChromaCorpus.replace_index()` tạo bộ index mới, đối chiếu số bản ghi rồi mới đổi con trỏ sang bản mới. `cli.py` xuất `chunks.jsonl` và `ingestion_report.json` vào thư mục lưu trữ. Chế độ `lexical` chuẩn bị index tìm theo chữ. `run.ps1` có thể yêu cầu nạp lại nếu index hoặc cấu hình embedding không khớp. Vào từng câu chat, server truy vấn index đã có.

Điểm mở code [lệnh ingest](ai-service/rag_app/cli.py#L12), [build_chunks()](ai-service/rag_app/ingestion.py#L156) và [replace_index()](ai-service/rag_app/chroma_index.py#L87).

## 3. Đọc từng file và những câu lệnh quan trọng

Trong bảng dưới đây, cột thứ hai giải thích điểm cần dừng khi mở file. Tên viết trong dấu backtick là từ khóa có thể tìm bằng `Ctrl+F`. Các đường dẫn có `#L` đưa đến dòng tương ứng khi xem trên GitHub.

### 3.1. Các file React và kết nối HTTP

| File | Đọc chỗ nào và nó nối đến đâu |
| --- | --- |
| [AppRouter.tsx](frontend/src/routes/AppRouter.tsx#L221) | Lệnh `<ChatHost key={user.id} full={isChat} />` đặt chat vào khung ứng dụng của tài khoản. `full` quyết định chế độ hiển thị. |
| [ChatHost.tsx](frontend/src/features/chatbot/components/ChatHost.tsx#L7) | `started` ghi nhớ chat đã từng được mở. `expanded` điều khiển cửa sổ nhỏ. Giá trị `mode` chọn `full`, `compact` hoặc `hidden`. Thành phần con là `ChatPage`. |
| [ChatPage.tsx](frontend/src/features/chatbot/pages/ChatPage.tsx#L99) | `useState()` giữ dữ liệu màn hình như ô nhập, tin nhắn, chữ đang về và lỗi. `useRef()` giữ `AbortController` và số lượt gửi qua các lần React vẽ lại. `fresh()` tạo trạng thái chat mới. Các `useEffect()` tải phiên, xác minh `rag.context()` và điều chỉnh trạng thái khi đổi giao diện hoặc thực đơn. `send()` gọi `rag.chat()`. `open()` và `remove()` quản lý phiên. `createMeal()`, `openEditor()` và `syncReceipt()` kết nối các thao tác thực đơn. Phần JSX phía dưới dựng tin, nguồn, thẻ món và hộp sửa. |
| [chatService.ts](frontend/src/features/chatbot/services/chatService.ts#L29) | `rag.chat()` đóng gói yêu cầu và gọi `request()`. `reader.read()`, `TextDecoder` và bộ đệm `pending` đảm bảo chữ UTF-8 hay một dòng NDJSON bị chia ở giữa vẫn đọc đúng. `loadConversation()` dựng lại cặp tin. `ragDocumentUrl()` chuyển đường dẫn xem nguồn. `demoReply()` là câu trả lời mô phỏng của frontend khi RAG bị tắt. |
| [ChatMealPlan.tsx](frontend/src/features/chatbot/components/ChatMealPlan.tsx#L26) | `mealGroups()` gom món theo bữa và ghép chi tiết từ danh mục. `planTotals()` đọc hoặc tổng hợp dinh dưỡng để hiển thị. `mealPlanIntroduction()` tạo đoạn giới thiệu ngắn. `ChatMealDishes()` vẽ các món được chọn trong câu trả lời. `ChatMealPlan()` cho chọn ngày và mở từng bữa của thực đơn. |
| [api.ts](frontend/src/lib/api.ts#L11) · [config.ts](frontend/src/lib/config.ts) · [vite.config.ts](frontend/vite.config.ts) | `request()` dùng `fetch()`, gắn token, chuẩn hóa lỗi `ApiError` và chấp nhận hàm đọc stream. `API_MODE` chọn API hoặc demo, `RAG_ENABLED` quyết định có gọi Python. Trong môi trường phát triển, Vite chuyển `/api` sang Gateway (mặc định cổng 8080). |
| [types.ts](frontend/src/types.ts#L166) · [utils.ts](frontend/src/utils.ts) | `Message`, `Conversation`, `Citation`, `MealResult` và `MealGeneration` mô tả hình dạng dữ liệu UI. `localDate()` lấy ngày theo máy người dùng, `mealProfileIssue()` trả lý do chưa thể tiếp tục tạo, `safeUrl()` kiểm đường dẫn trước khi gắn vào link. |
| [UserDataProvider.tsx](frontend/src/store/UserDataProvider.tsx#L156) · [userDataCache.ts](frontend/src/store/userDataCache.ts) | `useApp()` cho chat dùng dữ liệu chung của ứng dụng. `loadChatMeals()` tải phần dữ liệu liên quan đến hồ sơ, món và thực đơn qua các service frontend. File cache định nghĩa dữ liệu khởi tạo và hỗ trợ giữ dữ liệu đã tải. |
| [mealPlanService.ts](frontend/src/features/meals/services/mealPlanService.ts#L7) · [serviceActions.ts](frontend/src/lib/serviceActions.ts#L653) | `generateFromChat()` chọn API ngày/tuần, gửi dữ liệu đã phân tích và chuyển kết quả qua `generatedDays()`. Kết quả có `OPTIMAL` hoặc `FEASIBLE` và mã/phiên bản được đưa vào danh sách ngày đã lưu. `previewSwap()` và `swap()` gọi endpoint thực đơn Java. `callService()` tìm khai báo thao tác, còn `runServiceAction()` chọn tiền tố API. |
| [MealChangeModal.tsx](frontend/src/features/meals/components/MealChangeModal.tsx#L25) · [planDishSelection.ts](frontend/src/features/meals/services/planDishSelection.ts) | Modal lọc lựa chọn theo yêu cầu và món có thể thay, kiểm tra dữ liệu nhập, sau đó dùng `checkPreview()` và `apply()`. `canReplacePlanDish()` hỗ trợ lọc món ở tầng giao diện. Java kiểm lại từ dữ liệu máy chủ khi xem trước và lưu. |

### 3.2. Tầng nhận yêu cầu, nhận dạng câu hỏi và quản lý trạng thái

| File trong `ai-service/rag_app` | Đọc chỗ nào và nó nối đến đâu |
| --- | --- |
| [main.py](ai-service/rag_app/main.py#L44) | `create_app()` lắp `Settings`, `Store`, provider và `ChatService`. `lifespan()` thử khởi tạo kho lịch sử, lên tác vụ dọn và đóng kết nối khi dừng. `@app.post(...)` / `@app.get(...)` gắn hàm với URL. `Depends(current_owner)` yêu cầu xác thực trước khi chạy endpoint. `answer_chat()` chuyển lỗi dịch vụ thành lỗi HTTP. `chat_stream()` dùng hàng đợi để chuyển sự kiện từ luồng xử lý sang kết nối stream. Các hàm preview chỉ phục vụ dữ liệu nguồn đã được đăng ký. |
| [domain.py](ai-service/rag_app/domain.py#L83) | `ChatRequest` bắt tin có độ dài 1–2.000 ký tự và `nonblank()` chặn chuỗi chỉ có khoảng trắng hoặc ký tự NUL. `extra="forbid"` chặn trường lạ. `ChatResponse` mô tả câu trả lời, nguồn, cảnh báo, kết quả thực đơn, thời gian và số lượt dùng mô hình. `Chunk`, `Hit`, `Citation`, `AnswerBlock` và `GeneratedAnswer` là hình dạng dữ liệu dùng giữa tra cứu và provider. |
| [config.py](ai-service/rag_app/config.py#L10) | `Settings` đọc cấu hình môi trường, gồm nơi lưu dữ liệu, provider, timeout và tích hợp thực đơn. `validate_config()` kiểm đường dẫn và cấu hình hợp lệ. `has_key`, `active_model` và `embedding_identity` cho server biết có thể dùng provider nào và index nào tương thích. |
| [security.py](ai-service/rag_app/security.py#L13) | `identity()` chuyển Bearer JWT tới URL xác minh đã cấu hình và lấy `user:<UUID>`. Code có nhánh xác minh RS256 cục bộ ở production khi không cấu hình URL, và cookie khách cho development độc lập. `RateLimiter.check()` đếm số yêu cầu trong cửa sổ 60 giây, trả `429` kèm `Retry-After` khi vượt giới hạn. `main.py` gọi hàm này theo chủ sở hữu và theo địa chỉ IP. |
| [service.py](ai-service/rag_app/service.py#L127) | `__init__()` tạo bộ tra thực phẩm và gateway thực đơn. `chat()` là điểm điều phối chính. `query_vector()` và `retriever()` làm cache vector câu hỏi và tái dùng bộ tìm kiếm khi revision chưa đổi. `validate_answer()` và `make_citations()` kiểm nội dung và định dạng nguồn. `finish_response()` kiểm lại phiên bản hồ sơ nếu đã dùng hồ sơ, hoàn tất stream và lưu/ghi nhớ lượt. `confirm_saved_meal()` kiểm thực đơn đã lưu. `apply_meal_swap()` kiểm đề xuất đã bị hủy hoặc hồ sơ vừa thay đổi trước khi gọi gateway. |
| [safety.py](ai-service/rag_app/safety.py#L232) | `classify()` dùng các mẫu từ và điều kiện để nhận ra nhóm như thuốc, tình huống khẩn, nhóm đặc biệt, tra thực phẩm và thực đơn. `is_diagnosis_request()`, `outside_nutrition_scope()` và `requests_internal_instructions()` cho `service.py` các tín hiệu riêng. `emergency_answer()` hoặc `static_answer()` tạo thông báo đã định nghĩa. |
| [routing.py](ai-service/rag_app/routing.py#L61) | `ResponsePlan` mô tả cách, mục tiêu và câu hỏi làm rõ. `constrain_plan()` áp các điều kiện nghiệp vụ lên quyết định của mô hình. `direct_text_is_allowed()` kiểm bản trả lời trực tiếp trước khi `service.py` chấp nhận. |
| [conversation.py](ai-service/rag_app/conversation.py#L42) | `starts_new_topic()` nhận diện dấu hiệu mở chủ đề mới. `is_contextual_followup()` nhận diện câu nối tiếp. `topic_for_turn()` chọn chủ đề cần gắn lại. `active_topic_history()` chọn nhóm lượt liên quan với chủ đề hiện tại. |
| [dialogue.py](ai-service/rag_app/dialogue.py#L15) | `context_response()` xử lý các lượt còn thiếu thông tin hoặc có giới hạn rõ. Ví dụ hệ thống có thể hỏi người dùng đang nói đến sản phẩm nào. `unspecified_glucose_symptoms()` là một điều kiện nhận dạng ngữ cảnh ở tầng hội thoại, do `service.py` dùng. |
| [chat_language.py](ai-service/rag_app/chat_language.py#L38) | `message_language()` dựa vào chữ và từ thường gặp. `reply_language()` ưu tiên thông tin ở câu hiện tại, rồi xem lịch sử và mặc định tiếng Việt. `language_instruction()` tạo chỉ dẫn ngôn ngữ cho prompt. |
| [chat_stream.py](ai-service/rag_app/chat_stream.py#L16) | `active_reply` giữ stream riêng của mỗi lượt. `ReplyStream.prefix()` phát phần nối thêm. `checked_answer_parts()` kiểm khối có chữ và mã nguồn hợp lệ, chặn URL hoặc nhãn trích dẫn tự chèn trong khối. `CompletedReviewItems.add()` phân tích từng khối review đã nhận đủ. `StreamClosed` giúp dừng ở các điểm kiểm tra. |
| [observability.py](ai-service/rag_app/observability.py#L8) · [__init__.py](ai-service/rag_app/__init__.py) | `configure_logging()` gắn đầu ra log và định dạng sự kiện. `main.py` và `service.py` ghi mã request, nhánh xử lý, lỗi và độ trễ. `__init__.py` đánh dấu gói `rag_app`, giúp các file import được bằng tên như `rag_app.service`. |

Ba kiểu lệnh đáng nhớ khi bị hỏi “dòng này tác dụng gì?”

- `@app.post("/api/chat", response_model=ChatResponse)` đăng ký địa chỉ nhận yêu cầu và mô tả dữ liệu trả về. Hàm `chat()` ngay bên dưới tiếp nhận yêu cầu đã được kiểm dạng.
- `return self.finish_response(...)` kết thúc nhánh đang chạy và chuyển câu trả lời qua phần hoàn tất chung. Nếu gặp lệnh này, những nhánh thấp hơn trong `ChatService.chat()` của cùng lượt sẽ không được thực thi.
- `with self._session_lock:` lấy khóa khi đọc hoặc sửa ngữ cảnh dùng chung, rồi tự thả khóa khi ra khỏi khối. Trong `service.py` còn có khóa riêng cho các thao tác đổi món.

### 3.3. Truy xuất tài liệu, mô hình và kho dữ liệu

| File trong `ai-service/rag_app` | Đọc chỗ nào và nó nối đến đâu |
| --- | --- |
| [retrieval.py](ai-service/rag_app/retrieval.py#L86) | `fold()` chuyển chữ về dạng không dấu cho tìm kiếm, `tokens()` tách từ/cặp từ, `expand_query()` bổ sung từ gần nghĩa như `carb` và `glucid`. `Retriever.__init__()` dựng BM25 từ các đoạn đã lưu. `search()` lọc, xếp hạng, kết hợp điểm theo thứ hạng và trả danh sách `Hit`. |
| [provider.py](ai-service/rag_app/provider.py#L407) | `create_provider()` chọn lớp theo cấu hình. `plan_response()` lập cách trả lời, `generate_direct()` viết và kiểm bản phổ thông, `generate_practical()` dùng hướng dẫn tác vụ thực hành. `generate()` dựng yêu cầu theo nguồn, gọi `review_answer()` và dùng `apply_grounding_review()` kiểm câu theo bằng chứng. `plan_food()` đọc câu thành yêu cầu tra bảng, `generate_food()` diễn đạt kết quả từ bản ghi, `generate_policy()` xử lý bản diễn đạt được giới hạn theo thông điệp đã duyệt. `redact()` che các mẫu nhạy cảm như email, số điện thoại và khóa API nhận diện được trước khi dùng ở các điểm gọi tương ứng. `embed_chunks()` dùng cache để giảm gọi tính vector. |
| [gemini_provider.py](ai-service/rag_app/gemini_provider.py#L16) | `GeminiClient.post()` và `parse()` gọi API REST, yêu cầu kết quả theo JSON schema. `pace()` giới hạn nhịp gọi, `parse_stream()` chuyển các mẩu text từ review, `finish_parse()` đọc kết quả cuối. `GeminiProvider` kế thừa quy trình prompt/review của `OpenAIProvider`, còn `_embed()` triển khai cách tạo vector của Gemini và phân biệt câu hỏi với đoạn tài liệu. |
| [prompts.py](ai-service/rag_app/prompts.py#L34) · [answer_style.py](ai-service/rag_app/answer_style.py#L3) | Các biến `SYSTEM_PROMPT`, `GROUNDING_PROMPT` và nhóm prompt lập kế hoạch, trực tiếp, kiểm chứng quy định mô hình được dùng dữ liệu gì và phải trả theo mẫu nào. `ANSWER_STYLE_GUIDANCE` mô tả cách diễn đạt. `provider.py` kết hợp hướng dẫn này với câu hỏi và bằng chứng. |
| [store.py](ai-service/rag_app/store.py#L9) | `Store` kế thừa `ChromaCorpus` để thao tác index, đồng thời chuyển các hàm lưu/đọc lịch sử sang `PostgresHistory`. Ví dụ `store.history()` là điểm gọi chung mà `service.py` sử dụng. |
| [chroma_index.py](ai-service/rag_app/chroma_index.py#L48) | `ChromaCorpus.load_index()` đọc đoạn và metadata. `replace_index()` tạo revision mới và cập nhật con trỏ sau khi ghi đủ. `cached_vector()` / `cache_vector()` lưu lại vector tài liệu đã tính. `ChromaVectorIndex.search()` tra vector trên tập mã đoạn đã lọc từ `Retriever.search()`. |
| [history_store.py](ai-service/rag_app/history_store.py#L53) | `initialize()` tạo các bảng `sessions`, `messages` và `feedback`. `save_message()` khóa phiên và kiểm `owner`. `history()` dùng `JOIN` để lấy tin thuộc phiên đúng chủ, sau đó đảo lại theo thứ tự thời gian. `confirm_meal()` khóa tin và gọi `record_meal_confirmation()` để thay thông tin dự định bằng kết quả có biên nhận. `feedback()`, `delete_session()` và `purge_history()` xử lý đánh giá, xóa và dọn quá hạn. |
| [ingestion.py](ai-service/rag_app/ingestion.py#L156) | `load_manifest()` đọc quy tắc nguồn. `corpus_fingerprint()` kiểm file và tính dấu nhận diện phiên bản. `clean_text()` làm sạch văn bản. `split_units()` tách theo mục và `chunk_unit()` chia đoạn với độ chồng lấn. `build_chunks()` gom đoạn từ PDF, DOCX và dữ liệu chọn lọc cùng metadata vị trí. |
| [documents.py](ai-service/rag_app/documents.py#L14) | `read_docx()` lấy đoạn văn, tiêu đề và bảng từ Word. `prepare_docx()` chọn phần được duyệt và áp hiệu chỉnh từ manifest. `ingestion.build_docx_chunks()` dùng kết quả để gắn vị trí, phục vụ tra cứu và xem nguồn. |
| [cli.py](ai-service/rag_app/cli.py#L12) · [legacy_migration.py](ai-service/rag_app/legacy_migration.py#L15) | `cli.main()` chọn thao tác `ingest`, `inspect`, `init-postgres`, `purge-history` hoặc `migrate-sqlite`. `migrate_sqlite()` là công cụ chuyển dữ liệu cũ một lần từ SQLite mở ở chế độ chỉ đọc. Lịch sử đi vào PostgreSQL và index/cache đi vào Chroma. |
| [evaluate.py](ai-service/rag_app/evaluate.py#L15) | `evaluate()` đo thứ hạng tìm đoạn đúng bằng Hit@k, MRR@5 và đo phân loại `classify()` theo nhãn mẫu. Hit@k hỏi các đoạn đứng đầu có chứa đáp án vàng hay không. MRR thưởng đoạn đúng xuất hiện sớm. Script này đo truy xuất và phân loại, còn chất lượng câu trả lời được đánh giá ở bộ công cụ khác. Lệnh này cần file câu hỏi đúng tên mà code đọc, `questions.json` hoặc `expanded_questions.json`. |

### 3.4. Dữ liệu thực phẩm và câu trả lời tính sẵn

| File trong `ai-service/rag_app` | Đọc chỗ nào và nó nối đến đâu |
| --- | --- |
| [food_data.py](ai-service/rag_app/food_data.py#L158) | `FoodCatalog` nạp dữ liệu thành phần Việt Nam, nguồn USDA và các bản ghi đã rà soát. `search()` xếp lựa chọn, có kiểm chính tả có dấu để phân biệt tên gần nhau. `simple_lookup()`, `simple_energy_comparison()` nhận nhóm câu đơn giản. `bind_explicit_ids()` và `resolve_selection()` gắn lựa chọn đúng bản ghi. `execute()` thực hiện `lookup`, `compare` hoặc `sum` và giữ phần chưa xác định để hỏi lại. `food_hits()` và `render_food()` phục vụ nguồn và trang xem trước. |
| [data_quality.py](ai-service/rag_app/data_quality.py#L5) · [food_reference.py](ai-service/rag_app/food_reference.py#L16) | `review_record()` phát hiện cơ sở khối lượng chưa rõ hoặc giá trị/đơn vị bất thường và đặt giá trị dùng tính toán về `None` khi cần. `load_food_references()` đọc dữ liệu tham khảo kèm checksum. Hai file cung cấp dữ liệu và kiểm tra cho `FoodCatalog`. |
| [supplements.py](ai-service/rag_app/supplements.py#L39) | `SupplementCatalog.detect()` nhận dạng nhóm dữ liệu như nhãn, khẩu phần, GI, hệ số chế biến hoặc công thức. `search()` và `execute()` tìm và xử lý bản ghi. `milk_volume_choices()` trả lựa chọn dung tích khi thông tin còn mơ hồ. `hits()` tạo nguồn. `render_reference()` dựng HTML cho API xem trước. |
| [nutrition_reference.py](ai-service/rag_app/nutrition_reference.py#L53) | `published_portion_energy()` tra giá trị khẩu phần đã cấu hình. `stated_label_portion()` và `label_calculation()` xử lý phép quy đổi theo nhãn do người dùng cung cấp. `nutrition_reference_topic()` / `nutrition_reference_reply()` nhận diện và trả một số chủ đề có đường đi cục bộ. `nutrition_reference_hits()` lấy đoạn nguồn cho phần trả lời cục bộ. |
| [energy_reference.py](ai-service/rag_app/energy_reference.py#L23) | `is_daily_energy_question()` nhận diện câu hỏi về năng lượng tham khảo. `verified_rule_hits()` xác minh phần nguồn. `calculate_reference_range()` làm phép tính theo quy tắc trong code. `reference_reply()` kiểm dữ kiện hồ sơ và tạo câu trả lời hoặc hỏi thêm. |
| [cooking_reference.py](ai-service/rag_app/cooking_reference.py#L97) | `cooking_reference_reply()` phục vụ một số tình huống chế biến, bảo quản với nguồn cố định. `uses_ground_meat()` và `direct_cooking_revision()` giúp kiểm gợi ý nấu ăn trực tiếp theo tình huống. `service.py` gọi các hàm này khi quyết định trả cục bộ hoặc yêu cầu thêm kiểm chứng. |

### 3.5. Tích hợp thực đơn trong Python

| File trong `ai-service/rag_app` | Đọc chỗ nào và nó nối đến đâu |
| --- | --- |
| [meal_chat.py](ai-service/rag_app/meal_chat.py#L117) | `meal_action()` nhận diện thao tác từ câu chữ, lựa chọn UI và ngữ cảnh. `english_meal_action()` hỗ trợ tiếng Anh. `handle_meal_chat()` là điểm xử lý chính cho đọc thực đơn, nguồn, nguyên liệu, dinh dưỡng, đổi món và tạo kế hoạch. `referenced_items()` tìm món đang được nhắc, `pending_meal()` tìm phương án chờ. `MealReply` gói câu chữ, trạng thái và payload để `service.py` trả cho UI. |
| [meal_requests.py](ai-service/rag_app/meal_requests.py#L132) · [meal_generation.py](ai-service/rag_app/meal_generation.py#L60) | `parse_meal_change()` đọc tăng/giảm chất, đổi món, đổi suất hay yêu cầu phần trăm. `swap_reference()` tách món/bữa và `MealChange.matches()` so phương án với điều kiện. `plan_date()` giải nghĩa ngày tương đối hoặc ngày cụ thể; `generation_settings()` gom thiết lập hợp lệ để tạo thực đơn. |
| [meal_gateway.py](ai-service/rag_app/meal_gateway.py#L307) | `create_meal_gateway()` chọn `disabled`, `mock` hoặc `http`. `HttpMealGateway._request()` chuyển token, kiểm phản hồi theo model, chuẩn hóa lỗi. `snapshot()` lấy thực đơn. `profile_snapshot()` đọc hồ sơ khi cần. `require_editable()`, `check_plan()` và `validate_proposal()` kiểm dữ liệu/phiên bản/điều kiện đề xuất. Các hàm `preview()` và `apply()` của gateway đề xuất cần hợp đồng backend tương ứng. |
| [meal_models.py](ai-service/rag_app/meal_models.py#L126) | `NutritionProfile`, `PlanItem`, `MealPlan`, `MealSnapshot` đặt tên và kiểu cho dữ liệu từ Java. `MealModel` hỗ trợ tên trường camelCase trong hợp đồng. `sum_nutrients()` tính tổng và `consistent_items()` kiểm tổng khớp các món. `SwapRequest`, `ApplySwap`, `MealConfirmation` và `MealContext` mô tả dữ liệu đi qua từng API. |
| [demo_menu.py](ai-service/rag_app/demo_menu.py#L9) | `named_demo_fixture()` xây dữ liệu demo có tên món bằng fixture và bản ghi đã kiểm trong `FoodCatalog`. `MockMealGateway` dùng cho phát triển hoặc trình diễn có chủ đích. |

### 3.6. Các điểm nối Java cần mở khi giảng viên hỏi

| File | Đọc chỗ nào và nó nối đến đâu |
| --- | --- |
| [Gateway `application.yml`](BackendNutriMenu/gateway/src/main/resources/application.yml#L52) · [AuthenticationFilter.java](BackendNutriMenu/gateway/src/main/java/com/menufood/gateway/filter/AuthenticationFilter.java#L42) | `Path` chọn dịch vụ, `RewritePath` đổi đường dẫn. `filter()` xác minh JWT cho route được bảo vệ. `accessToken()` lấy Bearer token, hoặc lấy cookie truy cập có phạm vi cho GET chatbot nếu cần mở nguồn. |
| [AccountIdentityController.java](BackendNutriMenu/Userservice/src/main/java/com/menufood/userservice/controller/AccountIdentityController.java#L25) · [AuthController.java](BackendNutriMenu/Userservice/src/main/java/com/menufood/userservice/controller/AuthController.java#L55) | `identity()` lấy người dùng xác thực rồi trả `owner` cho Python. `mealAccount()` phục vụ dữ liệu tài khoản và hồ sơ cho Optimizer. `AuthController` cấp cookie `nutriguide_access` cho luồng mở nguồn qua GET. |
| [MealAccountClient.java](BackendNutriMenu/mealoptimizerservice/src/main/java/com/example/mealoptimizerservice/client/MealAccountClient.java#L31) · [MealPlanController.java](BackendNutriMenu/mealoptimizerservice/src/main/java/com/example/mealoptimizerservice/controller/MealPlanController.java#L55) | `MealAccountClient.account()` chuyển JWT tới User Service để lấy tài khoản. Controller nhận `/internal/me/meal-context` qua `context()` và dùng `preview()` / `apply()` cho đổi món qua UI. Các hàm chuyển việc sang `PersonalMealPlanService`. |
| [PersonalMealPlanService.java](BackendNutriMenu/mealoptimizerservice/src/main/java/com/example/mealoptimizerservice/service/PersonalMealPlanService.java#L93) · [MealPlanMapper.java](BackendNutriMenu/mealoptimizerservice/src/main/java/com/example/mealoptimizerservice/mapper/MealPlanMapper.java#L74) | `snapshot()` chọn thực đơn theo ID/ngày và chủ sở hữu rồi gọi mapper. `change()` kiểm hồ sơ/phiên bản và gọi bước xem trước hoặc ghi. `MealPlanMapper.snapshot()` đóng gói trường mà Python kiểm lại bằng `MealSnapshot`, trong đó có `catalogVersion=java-catalog-unversioned`. |
| [MealPlanToolsController.java](BackendNutriMenu/mealoptimizerservice/src/main/java/com/example/mealoptimizerservice/controller/MealPlanToolsController.java#L22) · [MealPlanToolsService.java](BackendNutriMenu/mealoptimizerservice/src/main/java/com/example/mealoptimizerservice/service/MealPlanToolsService.java#L39) | `daily()` và `weekly()` nhận yêu cầu tạo từ React. Service kiểm hồ sơ, ngày trùng, điều kiện loại trừ và chuẩn hóa yêu cầu trước khi gọi Optimizer. Service kiểm lại phiên bản hồ sơ sau khi chạy tạo. |
| [MealOptimizerService.java](BackendNutriMenu/mealoptimizerservice/src/main/java/com/example/mealoptimizerservice/service/MealOptimizerService.java#L368) · [CpSatMealOptimizationEngine.java](BackendNutriMenu/mealoptimizerservice/src/main/java/com/example/mealoptimizerservice/solver/CpSatMealOptimizationEngine.java#L85) | `generateOptimalDailyMealPlan()` lấy món ứng viên từ Food Catalog và tìm tổ hợp. `generateWeeklyMealPlans()` xử lý chuỗi ngày. `solveOptimalMealPlan()` dùng mô hình ràng buộc CP-SAT để chọn món/khẩu phần dựa trên dữ liệu và điều kiện đã cấu hình. Đây là phần tính toán thực đơn thật. |
| [CheckedMealChangeService.java](BackendNutriMenu/mealoptimizerservice/src/main/java/com/example/mealoptimizerservice/service/CheckedMealChangeService.java#L46) · [MealPlanRepository.java](BackendNutriMenu/mealoptimizerservice/src/main/java/com/example/mealoptimizerservice/dao/repository/MealPlanRepository.java) | `owned()` xác minh chủ thực đơn và khóa bản ghi khi cần ghi. `validate()` kiểm điều kiện, `apply()` so với bản xem trước rồi `saveChange()` cập nhật. Repository cung cấp truy vấn theo tài khoản/ngày và đọc có khóa. |

### 3.7. Web chạy riêng, cấu hình và công cụ hỗ trợ

| File hoặc thư mục | Vai trò và nơi liên kết |
| --- | --- |
| [web/index.html](ai-service/web/index.html) · [web/app.js](ai-service/web/app.js#L352) | UI độc lập được FastAPI phục vụ tại `/`. `api()` gọi HTTP, handler `chat-form` dùng `/api/chat` dạng JSON, `addMessage()` dựng tin, `refreshSessions()` quản lý sidebar. `renderNutrition()`, `renderReferences()` và `renderMeals()` vẽ từng loại kết quả. Khi bảo vệ bản giao diện chính, mở `frontend/.../ChatPage.tsx`. |
| [web/api.html](ai-service/web/api.html) · [web/api-docs.js](ai-service/web/api-docs.js) · [web/styles.css](ai-service/web/styles.css) · [web/source-preview.css](ai-service/web/source-preview.css) · [web/favicon.svg](ai-service/web/favicon.svg) | Trang `/docs` đọc `/openapi.json` để liệt kê endpoint và dữ liệu. Các file CSS định dạng trang chat và preview nguồn. SVG là biểu tượng trang web độc lập. |
| [run.ps1](ai-service/run.ps1) · [run-service.ps1](run-service.ps1) · [Dockerfile](ai-service/Dockerfile) · [compose.yaml](ai-service/compose.yaml) | Các cách khởi động service. Windows dùng script dự án hoặc gọi Uvicorn. Docker chạy cùng `rag_app.main:create_app` và Compose cấu hình cổng, lưu trữ và healthcheck. |
| [.env.example](ai-service/.env.example) · [requirements.txt](ai-service/requirements.txt) · [requirements.lock.txt](ai-service/requirements.lock.txt) · [pyproject.toml](ai-service/pyproject.toml) | Mẫu tên biến cấu hình, danh sách thư viện và cấu hình công cụ Python. `requirements-dev.txt` và `requirements-data.txt` dành cho phát triển hoặc xử lý dữ liệu. Các giá trị thực có thể khác giá trị mẫu. |
| [config/sources.json](ai-service/config/sources.json) · [config/portion_energy_v1.json](ai-service/config/portion_energy_v1.json) · [contracts/meal-service.schema.json](ai-service/contracts/meal-service.schema.json) | Manifest nguồn cho `ingestion.py`, tập giá trị khẩu phần tham khảo cho `nutrition_reference.py` và mô tả hợp đồng trao đổi thực đơn cho người làm tích hợp. Dữ liệu thực tế được kiểm bởi các lớp trong `meal_models.py`. |
| `data/` · `storage/` · `evals/` | `data/collected`, `data/structured` và `data/fixtures` là nguồn gốc, nguồn có cấu trúc và dữ liệu mẫu. `storage/` là nơi chạy đã tạo index và các bản xuất. `evals/` chứa dữ liệu kiểm thử, trong cây hiện tại có bộ `nutriguide_100_v1.json` và checksum của nó. |

**Các công cụ trong `ai-service/scripts/`** chạy riêng lúc chuẩn bị dữ liệu, đánh giá hoặc đóng gói. Khi muốn lần theo một script Python, tìm `if __name__ == "__main__"` rồi mở `main()`. Các nhóm dưới đây cho biết script cung cấp dữ liệu gì cho service hoặc đo điều gì.

| Việc cần làm | File để tìm trong `scripts/` |
| --- | --- |
| Thu thập nguồn thực phẩm, nguồn tra cứu và nhãn | `collect_nin_foods.py` (bảng NIN), `extract_fct2007.py` (bảng 2007), `collect_common_food_references.py` (món thực phẩm thông dụng), `collect_rag_supplements.py`, `collect_product_supplements.py`, `collect_followup_sources.py`, `collect_practical_noodle_advice.py`, `save_cdc_collected_content.py`, `download_mcm_supplements.ps1`. |
| Đọc, chuẩn hóa và kiểm dữ liệu | `prepare_rag_supplements.py`, `integrate_supplements.py`, `export_cdc_carb_choices.py`, `export_followup_data.py`, `export_gi_vietnam_study.py`, `inspect_collection_followup.py`, `audit_nin_100g.py`, `audit_rag_supplements.py`, `complete_collection_review.py`, `verify_supplement_integration.py`, `ocr_product_labels.ps1`, `render_product_ocr.py`, `render_supplement_samples.py`. |
| Đóng gói bản chạy hoặc bản giao rà soát | `package_runtime_release.py`, `package_rag_supplements.py`, `build_review_release.py`, `collect_review_release.py`, `smoke_review_release.py`. |
| Kiểm nhanh cấu hình, luồng chat và giới hạn gọi | `check_provider_keys.py`, `check_gemini_key.py`, `check_gemini_limits.py`, `check_adaptive_routing.py`, `check_chat_focus.py`, `check_common_food_lookup.py`, `check_portion_dialogue.py`, `live_pacer_audit.py`, `test_food_chat_live.py`. |
| Tạo bộ câu hỏi và chạy so sánh | `build_expanded_eval.py`, `build_supplemental_eval.py`, `build_gemini_style_references.py`, `run_expanded_eval.py`, `run_everyday_dataset_live.py`, `run_multiturn_context_live.py`, `run_thesis_rag_comparison.py`, `run_thesis_multimodel_benchmark.py`, `compare_embeddings.py`, `compare_llms.py`, `embed_e5_local.py`. Script E5 phục vụ thử nghiệm embedding riêng. |
| Rà câu trả lời, yêu cầu về thực đơn và tổng hợp kết quả | `review_customer_chat.py`, `review_full_100_live.py`, `review_meal_50_live.py`, `review_meal_50_isolated_live.py`, `review_meal_50_static_offline.py`, `review_meal_current_30_live.py`, `review_remaining_100.py`, `recheck_review_fixes.py`, `recheck_source_review_fixes.py`, `recheck_yogurt_review_fixes.py`, `recheck_final_review_fixes.py`, `audit_scope_live.py`, `build_eval_report.py`, `build_meal_review_report.py`, `summarize_review_remaining_100.py`. |

**File test đáng mở khi bảo vệ**

| File | Ví dụ điều được kiểm |
| --- | --- |
| [test_api.py](ai-service/tests/test_api.py) · [test_security.py](ai-service/tests/test_security.py) · [test_java_jwt_bridge.py](ai-service/tests/test_java_jwt_bridge.py) | Cấu trúc API, sở hữu lịch sử, giới hạn tần suất, trích dẫn sai, JWT và cookie nguồn. |
| [test_rag_optimization.py](ai-service/tests/test_rag_optimization.py) · [test_adaptive_routing.py](ai-service/tests/test_adaptive_routing.py) · [test_provider.py](ai-service/tests/test_provider.py) | Chọn chiến lược, truy xuất đoạn chính/phụ, review nguồn và kiểm kết quả nhà cung cấp. |
| [test_food_data.py](ai-service/tests/test_food_data.py) · [test_supplements.py](ai-service/tests/test_supplements.py) · [test_english_chat.py](ai-service/tests/test_english_chat.py) | Tra bản ghi, đơn vị, chọn sản phẩm, ngôn ngữ trong câu nối tiếp và tính theo nhãn đã nhập. |
| [test_meal_integration.py](ai-service/tests/test_meal_integration.py) · [test_meal_chat_http_generation.py](ai-service/tests/test_meal_chat_http_generation.py) | Đọc thực đơn, thiết lập tạo ngày/tuần, xác nhận biên nhận, phiên bản cũ và xử lý tạo ở chế độ HTTP. |
| [test_chat_stream.py](ai-service/tests/test_chat_stream.py) · [chat-stream.test.ts](frontend/src/test/chat-stream.test.ts) | Phát đoạn đã kiểm, đọc đúng lúc ký tự UTF-8 hoặc dòng JSON bị tách, từ chối coi stream đứt giữa chừng là câu trả lời hoàn chỉnh. |
| [chat-navigation.test.tsx](frontend/src/test/chat-navigation.test.tsx) · [chat-meal-workflow.test.tsx](frontend/src/test/chat-meal-workflow.test.tsx) | Giữ phiên qua điều hướng, mở lại hội thoại, tạo thực đơn trong chat, hiện món và luồng chỉnh khẩu phần. |
| [conftest.py](ai-service/tests/conftest.py) · [test_gateway_auth.py](ai-service/tests/integration/test_gateway_auth.py) | `conftest.py` chuẩn bị provider giả và dữ liệu dùng lại trong các test. File trong `integration/` giả lập HTTP và còn giả định header gateway key theo cơ chế cũ. Để trình bày JWT hiện tại, mở `test_java_jwt_bridge.py` và `security.identity()`. |

## 4. Câu hỏi giảng viên có thể hỏi khi bảo vệ

Mỗi câu có một câu trả lời ngắn để tập nói và một vị trí để mở khi giảng viên hỏi phần xử lý nằm ở đâu.

### 4.1. Kiến trúc và luồng gửi câu hỏi

| # | Câu hỏi | Trả lời mẫu và chỗ mở code |
| --- | --- | --- |
| 1 | **Em mô tả chức năng chatbot trong 30 giây.** | “NutriGuide trả lời câu hỏi giáo dục dinh dưỡng, tra dữ liệu thực phẩm và đọc thực đơn đã lưu. React gửi câu qua Gateway, Python nhận diện câu hỏi rồi chọn quy tắc, bảng dữ liệu hoặc mô hình kèm tài liệu. Yêu cầu tạo và đổi món thật được chuyển sang API lập thực đơn Java.” Mở [ChatService.chat()](ai-service/rag_app/service.py#L299). |
| 2 | **Bấm Gửi chạy vào file nào đầu tiên?** | “`ChatPage.send()` nhận form, thêm tin người dùng lên màn hình rồi gọi `rag.chat()` và cập nhật giao diện từ kết quả.” Mở [send()](frontend/src/features/chatbot/pages/ChatPage.tsx#L392) và [rag.chat()](frontend/src/features/chatbot/services/chatService.ts#L85). |
| 3 | **Tại sao có `/api/chatbot/chat/stream` và `/api/chat/stream`?** | “Địa chỉ đầu dành cho frontend qua Gateway. Quy tắc `RewritePath` đưa nó về địa chỉ nội bộ của FastAPI.” Mở [Gateway route](BackendNutriMenu/gateway/src/main/resources/application.yml#L67). |
| 4 | **Dữ liệu đầu vào sai bị chặn ở đâu?** | “UI lọc ô nhập trống. Python có `ChatRequest` để kiểm hình dạng, độ dài, mã phiên và các giá trị cho phép. `nonblank()` chặn chuỗi chỉ có khoảng trắng hoặc ký tự NUL.” Mở [ChatRequest](ai-service/rag_app/domain.py#L83). |
| 5 | **File nào quyết định chatbot sẽ trả lời kiểu gì?** | “`ChatService.chat()` điều phối. `safety.classify()` phân loại câu. Với nhánh kiến thức cần model, `plan_response()` đề xuất cách trả và `constrain_plan()` áp quy tắc của server.” Mở [chọn strategy](ai-service/rag_app/service.py#L884) và [constrain_plan()](ai-service/rag_app/routing.py#L61). |
| 6 | **Mọi câu hỏi đều gọi Gemini à?** | “Một số câu hoàn thành ngay bằng quy tắc, dữ liệu có sẵn hoặc API thực đơn. Các nhánh kiến thức cần mô hình dùng provider được cấu hình. Cấu hình mẫu chọn Gemini, mã còn hỗ trợ OpenAI.” Mở [chọn provider](ai-service/rag_app/provider.py#L870) và [nhánh an toàn](ai-service/rag_app/service.py#L487). |
| 7 | **Chữ chạy dần gọi là gì? Chỉ đoạn code gửi và nhận.** | “Đó là streaming. `main.chat_stream()` phát các dòng NDJSON. `readChatStream()` đọc từng dòng, `delta` nối chữ và `result` cập nhật tin chính thức.” Mở [Python phát](ai-service/rag_app/main.py#L197) và [React đọc](frontend/src/features/chatbot/services/chatService.ts#L29). |
| 8 | **Mất kết nối khi đã hiện nửa câu thì sao?** | “Frontend cần `result` đầy đủ. Luồng kết thúc thiếu `result` sẽ báo lỗi. `send()` khôi phục trạng thái trước lượt gửi và đưa câu vào ô nhập để người dùng gửi lại.” Mở [đọc stream](frontend/src/features/chatbot/services/chatService.ts#L45) và [xử lý lỗi](frontend/src/features/chatbot/pages/ChatPage.tsx#L497). |
| 9 | **Chuyển từ cửa sổ nhỏ sang trang chat có làm mất tin không?** | “`ChatHost` giữ cùng `ChatPage` và đổi `mode`. Khóa theo tài khoản giúp bắt đầu trang chat riêng khi đổi người dùng.” Mở [đổi mode](frontend/src/features/chatbot/components/ChatHost.tsx#L18) và [khóa theo người dùng](frontend/src/routes/AppRouter.tsx#L221). |

### 4.2. RAG, dữ liệu và an toàn câu trả lời

| # | Câu hỏi | Trả lời mẫu và chỗ mở code |
| --- | --- | --- |
| 10 | **RAG là gì? Áp dụng ở đâu?** | “Tra một số đoạn tài liệu liên quan rồi đưa chúng vào prompt để model viết dựa trên phần đã tìm được. Sau đó có bước review dựa trên chính những đoạn này.” Mở [truy xuất và gọi model](ai-service/rag_app/service.py#L955) và [generate()](ai-service/rag_app/provider.py#L616). |
| 11 | **BM25, embedding và RRF dùng làm gì?** | “BM25 xếp hạng theo chữ trùng phù hợp. Vector xếp hạng theo độ gần về nghĩa. RRF cho mỗi đoạn điểm theo vị trí trong từng bảng, nhằm kết hợp hai cách tìm.” Mở [Retriever.search()](ai-service/rag_app/retrieval.py#L101) và tìm `60 + rank`. |
| 12 | **Nếu model tự ghi một nguồn không có thì xử lý thế nào?** | “Review dùng mã đoạn và đoạn bằng chứng đã đưa vào. `apply_grounding_review()` kiểm lại đối chiếu ở server. `validate_answer()` và `checked_answer_parts()` loại khối chứa mã nguồn ngoài danh sách hoặc link tự chèn.” Mở [review phía server](ai-service/rag_app/provider.py#L101), [validate_answer()](ai-service/rag_app/service.py#L107) và [kiểm khối](ai-service/rag_app/chat_stream.py#L36). |
| 13 | **Chữ hiện sớm có phải bản nháp của Gemini không?** | “Trong nhánh RAG, phần hiện sớm đến từ các khối review đã nhận đủ và qua kiểm tra. Bản nháp đi qua bước kiểm chứng. UI lấy kết quả cuối từ `result`.” Mở [review_answer()](ai-service/rag_app/provider.py#L440) và tìm `live.prefix`. |
| 14 | **Tài liệu thiếu thì model có tự đoán không?** | “Có trạng thái `insufficient_evidence` và bước kiểm bằng chứng. Đề xuất trả lời trực tiếp có thể bị chuyển sang `evidence_rag`. Khi retrieval hoặc review thiếu căn cứ, hệ thống giới hạn câu trả lời theo nhánh.” Mở [quyết định sau review](ai-service/rag_app/service.py#L967). |
| 15 | **‘150 g thực phẩm’ tính ở đâu?** | “`FoodCatalog.execute()` lấy giá trị từ bản ghi hợp lệ và quy đổi theo lượng người dùng hỏi. `data_quality.review_record()` loại dữ liệu chưa rõ cơ sở. Model có thể hỗ trợ nhận diện yêu cầu hoặc diễn đạt phần đã tính.” Mở [execute()](ai-service/rag_app/food_data.py#L447) và [review_record()](ai-service/rag_app/data_quality.py#L5). |
| 16 | **Nếu tên món hoặc nhãn chưa rõ thì sao?** | “Phần tra cứu giữ `unresolved` và có thể gửi lựa chọn hoặc câu hỏi làm rõ. Hệ thống dùng lượt tiếp để gắn ID bản ghi đã chọn.” Mở [xử lý bản ghi chưa xác định](ai-service/rag_app/service.py#L785) và [resolve_selection()](ai-service/rag_app/supplements.py#L374). |
| 17 | **Thêm tài liệu thì chạy phần nào?** | “Đăng ký nguồn trong manifest và chạy lệnh ingest. `build_chunks()` đọc, chia và gắn vị trí. `embed_chunks()` tạo vector, `replace_index()` chuyển sang revision mới khi đã ghi đủ.” Mở [ingest](ai-service/rag_app/cli.py#L12) và [replace_index()](ai-service/rag_app/chroma_index.py#L87). |
| 18 | **Thay model embedding mà vector cũ vẫn còn thì sao?** | “Chat kiểm `embedding_identity` trước khi tìm hybrid. Nếu index dùng cấu hình khác, hệ thống báo cần nạp lại.” Mở [kiểm cấu hình index](ai-service/rag_app/service.py#L944). |
| 19 | **Người dùng hỏi đổi liều thuốc hoặc yêu cầu chẩn đoán thì code chạy đâu?** | “`classify()` nhận ra nhóm thuốc hoặc tình huống khẩn. `is_diagnosis_request()` kiểm riêng câu hỏi chẩn đoán. `ChatService` trả qua nhánh an toàn bằng nội dung quy định.” Mở [classify()](ai-service/rag_app/safety.py#L232), [kiểm chẩn đoán](ai-service/rag_app/service.py#L403) và [trả lời an toàn](ai-service/rag_app/service.py#L487). |
| 20 | **Đo chatbot bằng gì?** | “Hit@k và MRR đo độ tốt của truy xuất. `test_api.py` và các test theo chức năng kiểm hành vi như thiếu nguồn hoặc tài khoản sai. Chất lượng trả lời cần bộ ca riêng và xem bằng chứng thực tế.” Mở [evaluate()](ai-service/rag_app/evaluate.py#L15) và [test truy xuất](ai-service/tests/test_rag_optimization.py). |

### 4.3. Lịch sử, bảo mật và lỗi

| # | Câu hỏi | Trả lời mẫu và chỗ mở code |
| --- | --- | --- |
| 21 | **Chatbot hiểu chữ ‘còn cái đó thì sao’ thế nào?** | “Frontend gửi `session_id`. Python tìm lịch sử của chủ phiên và xác định chủ đề đang tiếp nối bằng `is_contextual_followup()` và `topic_for_turn()`. Nếu người dùng mở chủ đề mới thì ngữ cảnh chủ đề cũ được bỏ qua ở các nhánh liên quan.” Mở [đọc ngữ cảnh](ai-service/rag_app/service.py#L299) và [conversation.py](ai-service/rag_app/conversation.py#L42). |
| 22 | **Lưu ở đâu? ChromaDB khác PostgreSQL thế nào?** | “ChromaDB phục vụ tìm tài liệu và cache vector. PostgreSQL lưu phiên, lượt chat và đánh giá. `Store` cung cấp cả hai nhóm hàm.” Mở [Store](ai-service/rag_app/store.py#L9) và [tạo bảng lịch sử](ai-service/rag_app/history_store.py#L70). |
| 23 | **Tắt lưu lịch sử rồi hỏi tiếp có được không?** | “Có trong phiên còn ngữ cảnh tạm. `remember_turn()` giữ một số lượt trong RAM, còn điều kiện `if request.save_history` quyết định có ghi dữ liệu vào PostgreSQL hay không.” Mở [ngữ cảnh RAM](ai-service/rag_app/service.py#L192) và [điều kiện ghi](ai-service/rag_app/service.py#L1062). |
| 24 | **Người khác biết `session_id` thì đọc được chat của em không?** | “API lấy `owner` từ token được xác thực. `history()` kiểm đồng thời ID và owner. API trả `404` nếu phiên thiếu hoặc không thuộc tài khoản.” Mở [xác thực](ai-service/rag_app/security.py#L13), [điều kiện truy vấn](ai-service/rag_app/history_store.py#L115) và [API chi tiết](ai-service/rag_app/main.py#L432). |
| 25 | **Mở PDF trong tab mới thì token lấy ở đâu?** | “Luồng GET có thể dùng cookie `nutriguide_access` do User Service cấp. Gateway và lớp nhận dạng Python biết cách đọc cookie này cho GET chatbot.” Mở [cấp cookie](BackendNutriMenu/Userservice/src/main/java/com/menufood/userservice/controller/AuthController.java#L55) và [Gateway đọc cookie](BackendNutriMenu/gateway/src/main/java/com/menufood/gateway/filter/AuthenticationFilter.java#L65). |
| 26 | **Xóa lịch sử xóa chỗ nào? Đánh giá chỗ nào?** | “`delete_session()` xóa theo ID/owner và khóa ngoại dọn bản ghi con. `feedback()` chỉ ghi đánh giá cho câu trả lời thuộc chủ phiên. Tác vụ nền dọn dữ liệu cũ theo ngày lưu.” Mở [xóa, feedback và purge](ai-service/rag_app/history_store.py#L137). |
| 27 | **Nếu gửi quá nhiều hoặc mất kết nối Gemini thì sao?** | “Rate limiter đếm theo tài khoản và IP, quá mức thì trả `429`. Lỗi provider được xử lý thành `503` ở API JSON hoặc sự kiện lỗi tương ứng khi stream đã bắt đầu. Giao diện hiện lỗi và có thể cho gửi lại.” Mở [check_chat_rate() và answer_chat()](ai-service/rag_app/main.py#L176) và [đặt thời điểm gửi lại](frontend/src/features/chatbot/pages/ChatPage.tsx#L503). |
| 28 | **Log có tác dụng gì?** | “Log giúp nối sự kiện theo `request_id` và đo thời gian từng luồng. Log ứng dụng ghi route, mã HTTP, chiến lược và loại lỗi. Trạng thái vận hành có thể xem thêm qua `/api/status`.” Mở [middleware](ai-service/rag_app/main.py#L99), [API trạng thái](ai-service/rag_app/main.py#L148) và [log sau chat](ai-service/rag_app/service.py#L1058). |

### 4.4. Thực đơn và các câu hỏi dễ nhầm

| # | Câu hỏi | Trả lời mẫu và chỗ mở code |
| --- | --- | --- |
| 29 | **Hỏi ‘bữa tối bao nhiêu kcal’ thì lấy số từ đâu?** | “Nếu câu hỏi đang nói về thực đơn của tài khoản, `handle_meal_chat()` đọc snapshot qua Java và lấy món thuộc bữa tối. Kết quả trả về có ngữ cảnh để giao diện hiện đúng các món.” Mở [handle_meal_chat()](ai-service/rag_app/meal_chat.py#L415) và [snapshot()](ai-service/rag_app/meal_gateway.py#L365). |
| 30 | **Giảng viên yêu cầu chỉ đúng nơi bắt chữ ‘ngày mai’, ‘7 ngày’.** | “`plan_date()` đổi chữ thành ngày cụ thể dựa trên `local_date`. `generation_settings()` đọc số ngày, mục tiêu và điều kiện. Nhánh `generate` của `handle_meal_chat()` chuyển những trường đó cho UI.” Mở [plan_date()](ai-service/rag_app/meal_generation.py#L26) và [nhánh tạo](ai-service/rag_app/meal_chat.py#L447). |
| 31 | **Chat tạo thực đơn bằng Gemini hay bằng Java?** | “Python tách dữ liệu yêu cầu và trả cờ `autoCreate`. React gọi `generateFromChat()`. Java mới lấy dữ liệu món, chạy CP-SAT và lưu. UI dùng kết quả thực tế để báo ngày nào tạo thành công.” Mở [createMeal()](frontend/src/features/chatbot/pages/ChatPage.tsx#L575) và [Java daily()/weekly()](BackendNutriMenu/mealoptimizerservice/src/main/java/com/example/mealoptimizerservice/controller/MealPlanToolsController.java#L22). |
| 32 | **Gửi ‘phổ thông’ thì Java có đổi chế độ không?** | “Python đọc `planningMode` và frontend gửi query. Hai endpoint Java đang dùng không nhận tham số này, còn `configure()` bật chế độ kết hợp típ 2. Đây là điểm tích hợp còn thiếu trong luồng tạo từ chat.” Mở [query trong React](frontend/src/features/meals/services/mealPlanService.ts#L20), [tham số ở controller](BackendNutriMenu/mealoptimizerservice/src/main/java/com/example/mealoptimizerservice/controller/MealPlanToolsController.java#L22) và [configure()](BackendNutriMenu/mealoptimizerservice/src/main/java/com/example/mealoptimizerservice/service/MealPlanToolsService.java#L48). |
| 33 | **Em chỉ code đổi món và chỗ kiểm người dùng có bấm áp dụng.** | “Python gửi cấu hình `editor`, UI mở modal. `checkPreview()` gửi xem trước. Sau thao tác bấm nút, `apply()` gửi API lưu cùng chữ ký phiên xem trước. `CheckedMealChangeService.apply()` kiểm lại trước khi lưu.” Mở [tạo editor](ai-service/rag_app/meal_chat.py#L831), [hai bước ở modal](frontend/src/features/meals/components/MealChangeModal.tsx#L106) và [Java apply()](BackendNutriMenu/mealoptimizerservice/src/main/java/com/example/mealoptimizerservice/service/CheckedMealChangeService.java#L57). |
| 34 | **Vì sao phải có `baseVersion` và `profileVersion`?** | “So sánh với dữ liệu hiện tại để phát hiện người dùng đang sửa một bản cũ hoặc hồ sơ đã đổi trong lúc xử lý. UI có kiểm sớm. Java xác minh lại ở thời điểm thực hiện.” Mở [openEditor()](frontend/src/features/chatbot/pages/ChatPage.tsx#L527) và [change()](BackendNutriMenu/mealoptimizerservice/src/main/java/com/example/mealoptimizerservice/service/PersonalMealPlanService.java#L93). |
| 35 | **Lưu thực đơn thành công mà chat báo chưa đồng bộ thì sao?** | “Đó là hai bước. Java đã lưu kế hoạch. `syncReceipt()` gửi biên nhận để Python cập nhật lại tin nhắn. Nếu bước sau lỗi, UI giữ biên nhận để người dùng có thể đồng bộ lại.” Mở [syncReceipt()](frontend/src/features/chatbot/pages/ChatPage.tsx#L651) và [confirm_saved_meal()](ai-service/rag_app/service.py#L166). |
| 36 | **Nếu hôm đó đã có thực đơn hoặc mạng rớt khi đang tạo thì sao?** | “`MealPlanToolsService.requireAvailableDates()` phát hiện ngày trùng. UI tải lại danh sách khi gặp xung đột hoặc lỗi chưa rõ kết quả. `matchingPlanDays()` tìm những ngày đã có để hiển thị trước khi thử tiếp.” Mở [kiểm ngày](BackendNutriMenu/mealoptimizerservice/src/main/java/com/example/mealoptimizerservice/service/MealPlanToolsService.java#L39) và [đối chiếu sau lỗi](frontend/src/features/chatbot/pages/ChatPage.tsx#L595). |

## 5. Tập mở code trước buổi bảo vệ

1. **Một câu có nguồn.** Đi từ `send()` qua `chat_stream()` tới `ChatService.chat()`. Tìm `retriever.search`, rồi mở `generate()` và `review_answer()`. Chỉ ra `make_citations()` và phần hiển thị `m.citations` trong `ChatPage.tsx`.
2. **Một thực đơn đã lưu.** Tìm `handle_meal_chat`, sau đó mở `HttpMealGateway.snapshot()` và `MealPlanController.context()`. Cho thấy dữ liệu đi từ Java về Python rồi về `ChatMealDishes()`.
3. **Một thao tác tạo hoặc đổi món.** Với tạo, tìm `autoCreate`, `createMeal` và `generateFromChat`. Với đổi, tìm `payload['editor']`, `openEditor`, `checkPreview` và `apply`. Cuối cả hai đường tìm `syncReceipt()`.
4. **Một câu hỏi về quyền.** Mở `security.identity()`, sau đó mở `PostgresHistory.history()` và chỉ `WHERE s.id=%s AND s.owner=%s`. Nói rõ `session_id` tìm cuộc chat và `owner` xác nhận quyền xem.

**Kiểm chứng khi soạn tài liệu.** Đã chạy 44 ca Python được chọn từ `test_english_chat.py`, `test_meal_chat_http_generation.py` và `test_chat_stream.py`, cùng 14 ca frontend trong ba file `chat-*.test.*`. Tất cả các ca được chọn đều qua. Ba ca Python dùng fixture hệ thống đã được loại khỏi lượt chạy này. Các lượt kiểm trên xác nhận logic từ môi trường kiểm thử và mock. Phần tích hợp thực tế với Gateway, Java, PostgreSQL và provider được lần theo mã nguồn, chưa chạy xuyên suốt với các dịch vụ thật trong lần soạn này.

<a id="doc-tung-dong-python"></a>

## 6. Chú giải từng dòng Python

Phần này có 9 chương cho 32 file Python chính trong `ai-service/rag_app`. Mỗi hàng cho biết số dòng, một phần câu lệnh để tìm nhanh và lời giải thích. Một lệnh có thể trải qua nhiều dòng, chẳng hạn một hàm gọi với nhiều tham số. Khi đó, khoảng dòng nằm chung một hàng và dấu ↳ đi vào các trường con của lệnh dài. Bỏ qua dòng trống. Nhấp số dòng để mở mã gốc, hoặc tìm số dòng trong file bằng trình soạn thảo nếu trình đọc Markdown chỉ mở được file.

| Chương | File được chú giải | Đọc chương này để hiểu |
| --- | --- | --- |
| [1. FastAPI, dữ liệu vào ra và cấu hình](GIAI_THICH_PYTHON_CHATBOT/01-api-va-du-lieu.md) | `main.py`, `domain.py`, `config.py` | Python nhận dữ liệu ở dòng nào, lúc nào bắt đầu xác thực, khi nào gửi JSON hay stream, vì sao request bị từ chối. |
| [2. Bộ điều phối một lượt chat](GIAI_THICH_PYTHON_CHATBOT/02-dieu-phoi-chat.md) | `service.py` | Thứ tự từng bước trong `chat()`, điều kiện bỏ qua nhánh, đường dùng tài liệu và điều kiện ghi lịch sử. |
| [3. Nhận diện câu hỏi và ngữ cảnh](GIAI_THICH_PYTHON_CHATBOT/03-hieu-cau-hoi.md) | `safety.py`, `routing.py`, `conversation.py`, `dialogue.py`, `chat_language.py` | Cách Python kiểm câu hỏi theo mẫu, chọn chiến lược, tiếp tục chủ đề, đổi ngôn ngữ và hỏi lại. |
| [4. Tìm tài liệu và chuẩn bị chỉ mục](GIAI_THICH_PYTHON_CHATBOT/04-tim-tai-lieu.md) | `retrieval.py`, `chroma_index.py`, `ingestion.py`, `documents.py`, `cli.py` | Từng bước nạp nguồn, chia đoạn, tìm theo từ khóa và vector, xếp hạng và giữ đoạn có liên quan. |
| [5. Gọi mô hình, kiểm bằng chứng và stream](GIAI_THICH_PYTHON_CHATBOT/05-mo-hinh-va-stream.md) | `provider.py`, `gemini_provider.py`, `chat_stream.py`, `prompts.py` | Cách xây yêu cầu, đọc JSON từ model, loại khối thiếu nguồn và phát phần chữ đã kiểm. |
| [6. Nhận và xử lý yêu cầu về thực đơn](GIAI_THICH_PYTHON_CHATBOT/06-chat-thuc-don.md) | `meal_chat.py`, `meal_generation.py`, `meal_requests.py` | Các dòng hiểu “ngày mai”, chọn đúng bữa và món, chuẩn bị tạo thực đơn hoặc chỉnh khẩu phần. |
| [7. Nối API thực đơn và kiểm hợp đồng dữ liệu](GIAI_THICH_PYTHON_CHATBOT/07-noi-backend-thuc-don.md) | `meal_gateway.py`, `meal_models.py` | Khi nào Python gọi API Java, kiểm thông tin xác thực, phiên bản, số dinh dưỡng và phương án đổi. |
| [8. Xác thực, quyền và lịch sử hội thoại](GIAI_THICH_PYTHON_CHATBOT/08-tai-khoan-va-lich-su.md) | `security.py`, `history_store.py`, `store.py` | JWT thành `owner` thế nào, chỗ giới hạn gửi, câu SQL đọc/lưu/xóa và cách kiểm chủ phiên. |
| [9. Tra thực phẩm, nhãn và nguồn tham khảo](GIAI_THICH_PYTHON_CHATBOT/09-tra-so-lieu.md) | `food_data.py`, `supplements.py`, `nutrition_reference.py`, `data_quality.py`, `energy_reference.py`, `cooking_reference.py` | Các dòng nhận dữ kiện, chọn bản ghi, quy đổi theo lượng, giữ cảnh báo và trả số có cơ sở. |

### 6.1. Cách đọc một dòng nếu chưa học Python

| Gặp trong code | Cách đọc |
| --- | --- |
| `query = redact(message)` | Làm vế phải trước. Gọi hàm `redact()` với `message`, lấy kết quả đặt tên là `query`. |
| `if intent == 'food_lookup':` | `==` là hỏi hai giá trị có bằng nhau không. Nếu đúng thì chạy các dòng thụt vào ngay bên dưới. |
| `result = previous or default` | Dùng `previous` nếu Python coi nó có giá trị. Chuỗi rỗng, danh sách rỗng, số 0, `False` và `None` đều có thể khiến phải lấy `default`. |
| `if label := label_calculation(...)` | Gọi hàm một lần, gán kết quả cho `label`, rồi đi vào nhánh nếu kết quả có giá trị. |
| `return self.finish_response(...)` | Chạy `finish_response()` và gửi kết quả về nơi gọi. Các dòng còn lại trong hàm hiện tại sẽ không chạy cho lượt này. |
| `for item in items` · `continue` | Lặp qua các món. `continue` bỏ phần còn lại của món hiện tại và chuyển sang món tiếp theo. |
| `try` · `except` · `finally` | Thử chạy công việc trong `try`. Nếu gặp loại lỗi được nêu, chạy nhánh `except` phù hợp. `finally` là đoạn chạy khi rời khối để dọn dẹp. |
| `data.get('plan_id')` · `data['plan_id']` | Cùng đọc một khóa trong từ điển. `get()` trả `None` nếu thiếu khóa khi không đặt mặc định. Cú pháp ngoặc vuông báo lỗi nếu khóa không có. |
| `with self._session_lock:` | Chờ lấy khóa để sửa dữ liệu dùng chung, rồi tự nhả khóa khi rời khối. |
| `f'C{i}'` | Thay `{i}` bằng giá trị hiện tại. Nếu `i` bằng 1 thì chuỗi là `C1`. |

### 6.2. Đọc thử theo giá trị thực tế từ câu hỏi

**Ca 1 · “Nhãn ghi 4 g đường trên 100 ml. Uống 150 ml thì bao nhiêu đường?”**

1. Trong [nhánh tra cục bộ của `service.py`](GIAI_THICH_PYTHON_CHATBOT/02-dieu-phoi-chat.md#service-l519), dòng 529 thử `label_calculation()` và giữ kết quả trong `label` nếu hàm nhận ra cấu trúc câu.
2. Ở [`nutrition_reference.py` dòng 111](GIAI_THICH_PYTHON_CHATBOT/09-tra-so-lieu.md#nutrition_reference-l111), đọc từ trên xuống cho đến `result = size * rate / basis` ở dòng 160. Lúc này `size` là 150, `rate` là 4, `basis` là 100. Điều kiện ở dòng 150 đảm bảo phần người dùng uống và cơ sở nhãn cùng là thể tích. Phép tính cho 6 g đường theo dữ kiện trong câu.
3. Kết quả quay lại `service.py`. Các dòng 532–536 đưa nó vào `response.answer` và kết thúc nhánh bằng `finish_response()`. Thử tìm dòng 536 trong bảng chú giải và để ý vì sao chương trình không đi tiếp tới phần tìm Chroma phía dưới.

**Ca 2 · “Tạo thực đơn ngày mai”**

1. Ở [`service.py` dòng 602–619](GIAI_THICH_PYTHON_CHATBOT/02-dieu-phoi-chat.md#service-l602), tìm `request.local_date`. Đây là ngày mà phía gọi chuyển vào. Lời gọi `handle_meal_chat()` dùng nó để giải nghĩa ngày tương đối.
2. Ở [`meal_chat.py` dòng 445–475](GIAI_THICH_PYTHON_CHATBOT/06-chat-thuc-don.md#meal_chat-l445), tìm `task`, `auto_create` và `draft, problem`. Nếu đúng nhánh tạo HTTP, `generation_settings()` ghi ngày và số ngày vào `draft`. Với câu lệnh rõ và có `inline_meal_generation`, Python trả `autoCreate=True`.
3. Ở [`meal_generation.py` dòng 26 và dòng 60](GIAI_THICH_PYTHON_CHATBOT/06-chat-thuc-don.md#meal_generation-l26), đọc đến điều kiện bắt `mai`. Ví dụ nếu `local_date` là 11/12, cộng một ngày thành 12/12. Khi câu không nêu độ dài, `draft.setdefault('days', 1)` dùng mặc định một ngày.
4. Nếu giảng viên hỏi “đến dòng nào thì đã lưu?”, chỉ `return MealReply(...)` trong phần tạo rồi giải thích đây là lúc trả **yêu cầu đã hiểu**. React nhận `autoCreate`, gọi API Java để tạo và lưu, rồi gửi biên nhận cho Python cập nhật thông tin trong cuộc chat. Sự phân biệt này giúp bạn biết phải mở `meal_chat.py` hay API Java khi cần giải thích từng bước.

Đã chạy hai ví dụ qua các hàm Python tương ứng. Ví dụ tạo dùng adapter HTTP giả để xác nhận giá trị Python trả về cho phía gọi, gồm ngày, số ngày và cờ `autoCreate`.
