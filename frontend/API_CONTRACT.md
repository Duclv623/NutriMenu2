# Frontend integration contract

Frontend calls Java Gateway on /api. Authentication uses User Service CSRF + JWT;
frontend adapts fullName and the wrapped login response. Profile, catalog and meal-plan screens use separate domain endpoints. Gateway verifies the JWT before forwarding protected requests.
RAG uses /api/chatbot/* -> chatbot /api/*. See ../BackendNutriMenu/gateway/README.md.
Favorite removal is supported. Arbitrary savePlan and overwrite-regeneration are not.

## Personal plan, profile and catalog fields

| JSON field | Type | Unit | Nullability and meaning |
|---|---|---|---|
| energyKcal | number | kcal | Required in UI nutrition. Energy per catalog serving or per complete plan item. |
| netCarbG | number | g | Display as Carbs. Personal recipes use net Carbs. For NIN dishes the value follows the source, which may leave total vs. net unspecified. |
| mainMealCarbsLimitG, snackCarbsLimitG | integer or null | g | Main meal and snack limits recorded on historical plans. |
| totalCarbG | number | g | Catalog detail only. Total carbohydrate, separate from netCarbG. |
| proteinG, fatG, fiberG | number | g | Required in UI nutrition. |
| sodiumMg | number | mg | Required in UI nutrition. |
| dishId | string | identifier | Required on plan items and swap requests. References the catalog dish. |
| servingMultiplier | number | standard servings | Required. Swap accepts 0.5 to 3 in steps of 0.5. Item nutrition already includes this factor. |
| locked | boolean | none | Required. Whether this item is locked. |
| activityLevel | string | enum | sedentary, light, moderate, active, very_active. Empty string for an unset profile. |
| goal | string | enum | `lose`, `maintain` or `gain`. |
| weightPace | string | enum | `GRADUAL`, `MODERATE` (default) or `STRONG`. Applies until the target weight is reached. |
| weightEnergy | object or null | kcal/day | Calculated by User Service. Contains `bmrKcal`, `maintenanceKcal` and `targetKcal` when an estimate is available. |
| excludedFoods | string[] | user terms | Profile response uses an array. Terms may identify dishes or ingredients. |
| meal | string | enum | breakfast, lunch, dinner, snack in the personal plan. |
| profileVersion | integer | revision | Required. Profile revision used to generate the plan. |
| version, baseVersion | integer | revision | Personal plan revision and the revision supplied for edits, respectively. |

The chatbot snapshot uses its existing Python contract. Its carbohydrateG receives netCarbG and its recipeId receives dishId.

## Quy ước

- API mặc định `/api`, proxy dev tới gateway 8080. Frontend không gọi thẳng RAG 8000 hoặc Java.
- JSON UTF-8, camelCase; enum theo `src/types.ts`.
- Các nhóm hợp lệ của `mealSlots` là [BREAKFAST], [SNACK], [LUNCH], [DINNER] và [LUNCH, DINNER]. Backend nhận MORNING_SNACK và AFTERNOON_SNACK từ yêu cầu cũ, trả SNACK và giao diện chỉ hiển thị một “Bữa phụ”. Bộ lọc, tạo thực đơn và đổi món cùng dùng phân bữa đã lưu ở Catalog.
- Xác thực qua cookie HttpOnly hoặc bearer JWT do backend cấp. Không dùng danh tính demo để xác thực server.
- Đơn vị dinh dưỡng: `energyKcal` kcal, `netCarbG/proteinG/fatG/fiberG` g, `sodiumMg` mg. `Food.nutrition` cho **một khẩu phần công thức**. Không trộn số liệu trên 100g với số liệu mỗi phần.
- `Food.ingredients[].grams` là gram cho một khẩu phần. `PlanItem.servingMultiplier` là hệ số phần; gram và dinh dưỡng nhân cùng hệ số này. Phải chuẩn hóa trạng thái sống/chín trên backend. Schema UI hiện chỉ dùng dữ liệu đã đủ, không thay giá trị thiếu bằng 0.
- Lỗi `{ "message": "..." }`, hoặc `{ "detail": "..." }` / `{ "detail": { "code": "...", "message": "..." } }`.
- 401 hết phiên; 403 không có quyền; 409 xung đột phiên bản; 422 không hợp lệ; 429 quá hạn mức; 503 dịch vụ chưa sẵn sàng.
- Frontend chờ 90 giây khi tạo thực đơn, dùng công cụ thực đơn, trò chuyện hoặc gọi API quản trị. Các yêu cầu khác có thời hạn 30 giây.

## Gateway

| Method | Path | Dữ liệu / kết quả |
|---|---|---|
| POST | `/auth/login` | `{email,password}` → `{user,accessToken?}` |
| POST | `/auth/register` | `{name,email,password}` → `{user,accessToken?}` |
| POST | `/auth/logout` | Hủy phiên server, 204 |
| GET | `/me/profile` | Profile kèm `mealProfileIssue` (rỗng nếu hồ sơ đủ điều kiện) và `weightEnergy` |
| POST | `/me/profile/preview` | Gửi ngày sinh, giới tính, số đo, mục tiêu, mức vận động và tình trạng sức khỏe. Trả `{bmi, options: [{pace, energy, days}]}` mà không ghi hồ sơ. |
| GET | `/foods/search` | Tìm theo trang. Tham số preference nhận all, favorite, dislike hoặc personal cho công thức của chính tài khoản. Tham số sort nhận name, energyKcal (tăng dần) hoặc energyKcalDesc (giảm dần). Món thiếu năng lượng nằm cuối khi sắp theo năng lượng. |
| GET | `/foods`, `/foods/:id` | Catalog dishes with recipe and nutritional details |
| GET | `/foods/:id?historical=true` | Đọc món trong lịch sử thực đơn, kể cả công thức đã xóa mềm của chính tài khoản |
| GET | `/foods/tools/ingredients?keyword=...` | Up to 30 ingredients supported by the recipe calculator, with `id` and `nameVi` |
| POST | `/foods/tools/users/me/custom-dishes/preview` | Estimate nutrients for one serving without persisting |
| POST | `/foods/tools/users/me/custom-dishes` | Create a personal recipe for the authenticated owner |
| PUT | `/foods/tools/users/me/custom-dishes/:id` | Replace an owned recipe and recalculate nutrition |
| DELETE | `/foods/tools/users/me/custom-dishes/:id` | Archive an owned recipe and remove its preference, 204 |
| GET | `/foods/preferences` | Trả về hai mảng ID dạng chuỗi `favorites` và `disliked`, bỏ qua dấu đã lưu trên công thức cá nhân. |
| POST | `/foods/tools/users/me/dishes/:dishId/dislike` | Đánh dấu không thích, thay thế yêu thích nếu có. Trả 204 khi thành công, 422 với công thức cá nhân của người dùng. |
| DELETE | `/foods/tools/users/me/dishes/:dishId/dislike` | Gỡ đánh dấu không thích của tài khoản hiện tại, giữ nguyên yêu thích nếu có. Trả 204 kể cả khi đã gỡ. |
| GET | `/foods/tools/dishes/:dishId/calculate-serving` | Tính khẩu phần với `multiplier` từ 0,25 đến 4, mặc định 1. |
| GET | `/foods/tools/dishes/compare?dish1=…&dish2=…` | So sánh hai món người dùng có quyền xem. Năng lượng nằm trong `dish1.energyKcal` và `dish2.energyKcal`. Khẩu phần dùng `caloriesKcal`. |
| GET | `/admin/catalog/admin/dishes`, `/admin/catalog/admin/dishes/:id` | Danh sách và chi tiết món chung cho quản trị. `recipeLocked` chặn sửa công thức nguồn. |
| POST, PUT | `/admin/catalog/admin/dishes`, `/admin/catalog/admin/dishes/:id` | Sao chép bằng POST với mã mới, sửa bản sao bằng PUT. Gửi `recipeItems` theo một khẩu phần và `preparationSteps` theo thứ tự. Mã trùng hoặc sửa món nguồn trả 409. |
| GET | `/admin/catalog/admin/ingredients` | Nguyên liệu có `sourceLocked` chỉ cho tra cứu và dùng trong công thức. Sửa hoặc xóa trả 409. |
| POST | `/admin/catalog/admin/ingredients/:id/recalculate-affected-dishes` | Tính lại các món cho phép sửa. Trả số lượng và mã món đã tính lại, kèm `skippedDishesCount` và `skippedDishCodes` cho món nguồn. |
| GET | `/me/shopping-list`, `/me/check-ins` | Account-specific lists |
| GET | `/meal-plans`, `/meal-plans/capabilities` | Owned plans with item completion status, or available operations |
| PUT | `/me/profile` | `Profile` → `Profile` có version mới; kiểm tra version hiện tại |
| GET | `/meal-plans/generation-options?profileVersion=…&date=YYYY-MM-DD` | Mảng ID món đã lọc theo hồ sơ và hai ngày trước, hai ngày sau. Bỏ ngày để chỉ lọc theo hồ sơ. Khi gửi ngày kèm `details=true`, nhận `{ids: string[], conflicts: Record<string, string>, repeats: Record<string, RepeatConfirmation>}`. `conflicts` giữ ngày trùng đầu tiên theo mã món. |
| POST | `/meal-plans/:id/replacement-options` | `{baseVersion,profileVersion,itemId?,intent}` → các lựa chọn kèm `itemId`, `dishId`, `portions`, `amount`, `nutrition`, `energyByPortion`, `favorite`, `disliked` và `repeat` nếu cần xác nhận. Món trùng xếp sau các món khác. Trong mỗi nhóm ưu tiên món yêu thích rồi đến món bình thường và cuối cùng là món không thích. Bỏ `itemId` để xem các vị trí có thể thay. Vẫn phải xem trước và xác nhận trước khi lưu. |
| GET | `/meal-plans/trends?toDate=…&days=7` | Tổng dinh dưỡng theo ngày, số ngày đã ghi nhận, trung bình và các tín hiệu cho biểu đồ. Hỗ trợ 7, 14 hoặc 30 ngày. |
| GET | `/meal-plans/shopping-list?fromDate=…&toDate=…&includeCompleted=false` | 1–7 ngày, tùy chọn `planId`. Bắt buộc gửi `includeCompleted` bằng `false` để bỏ qua món đã ăn hoặc `true` để tính cả món đã ăn. Thiếu tham số này trả HTTP 400. Kết quả gồm nhóm nguyên liệu, lượng cần mua, trạng thái đã mua, nguyên liệu có sẵn và cảnh báo. |
| POST | `/meal-plans/generate` | `{date,days?,profileVersion,includeDishId?,repeatConfirmation?}` → `Plan[]` |
| POST | `/meal-plans/:id/swap-preview` | `{baseVersion,itemId,dishId,servingMultiplier,profileVersion,intent?,repeatConfirmation?}` → `Plan` có `changeSignature`, `validationPassed`. Chưa lưu. |
| POST | `/meal-plans/:id/swap` | `{baseVersion,itemId,dishId,servingMultiplier,profileVersion,previewSignature,intent?,repeatConfirmation?}` → `Plan` đã kiểm tra lại |
| DELETE | `/meal-plans/:id` | 204 |
| PATCH | `/meal-plans/:id/items/:itemId/lock` | `{baseVersion,locked}` → Plan từ Optimizer |
| PUT/DELETE | `/me/favorites/:dishId` | PUT đánh dấu yêu thích và thay thế không thích nếu có, trả 422 với công thức cá nhân của người dùng. DELETE chỉ gỡ yêu thích. Cả hai trả 204 khi thành công. |
| PUT | `/me/meal-logs` | `{key,completed}`; key UI là `planId:itemId` |
| PUT | `/me/shopping-list` | `{checkedIds:string[]}` lưu các phần đã mua theo món và định lượng bằng khóa `planId:buy2:fingerprint`. Vẫn đọc khóa cũ theo thực đơn. |
| GET | `/me/pantry` | `{key:string,name:string}[]` theo tài khoản, mặc định rỗng |
| PUT | `/me/pantry/{key}` | `{name:string}` lưu nguyên liệu có sẵn, trả 204 |
| DELETE | `/me/pantry/{key}` | Bỏ dấu có sẵn, trả 204 |
| POST | `/me/check-ins` | `CheckIn` → `CheckIn` |
| DELETE | `/me/check-ins/:id` | 204 |

Frontend nạp tài nguyên theo từng trang. Khi mở thực đơn cũ, frontend lấy thêm chi tiết của các món đã rời danh mục hoạt động.

Tạo thực đơn từ ngày ISO `date` cho `days` bằng 1 (mặc định) hoặc 7 ngày liên tiếp. Nếu gửi `includeDishId`, món phải có trong ngày đầu. Máy chủ đọc `weightEnergy.targetKcal` do User Service tính theo hồ sơ đã xác nhận, gồm mức vận động, mục tiêu và tốc độ thay đổi cân nặng. Bộ tối ưu áp dụng mẫu bốn bữa cho đái tháo đường típ 2 và các bộ lọc của hồ sơ. Máy chủ từ chối trường nhập mục tiêu dinh dưỡng thủ công và số ngày khác (400), ngày trùng hoặc phiên bản hồ sơ cũ (409), hồ sơ chưa đủ điều kiện hoặc không có phương án phù hợp (422). Toàn bộ khoảng ngày được lưu trong một giao dịch.

### Xác nhận ăn lại

`RepeatConfirmation` có dạng `{date: string, dishId: string, occurrences: {date: string, completed: boolean}[]}`. Các ngày dùng định dạng ISO. Chỉ ghi “Đã ăn” khi `completed=true`. Món có lịch nhưng chưa ghi nhận dùng nhãn “Có trong thực đơn”. Món đã bỏ qua không tham gia kiểm tra trùng hoặc tính dinh dưỡng khi đổi món khác.

Với món đạm, món kết hợp và canh, mặc định tránh trùng hai ngày trước và sau. Sau khi người dùng chọn “Vẫn chọn món này”, gửi lại nguyên đối tượng từ `repeats[dishId]` hoặc `option.repeat` vào `repeatConfirmation`. Khi tạo tuần chỉ áp dụng cho món chỉ định ở ngày đầu. Khi đổi món phải gửi cùng xác nhận lúc xem trước và lúc lưu. Giữ nguyên món để đổi khẩu phần không cần xác nhận lại. Máy chủ vẫn kiểm tra hồ sơ, nguyên liệu loại trừ và dinh dưỡng. Thiếu xác nhận khi chọn món trùng trả 422. Nếu lịch thay đổi hoặc xác nhận sai, trả 409 để tải lại phương án và xác nhận lại.

## Công thức của tôi

Xem trước, tạo và sửa dùng chung các trường `nameVi`, `dishRole`, `cookingMethod`, `mealSlots`, `householdUnitLabel`, `recipeServings` (số nguyên dương, mặc định 1) và `recipeItems`. Có thể gửi thêm `imageUrl` (HTTP hoặc HTTPS) và `preparationSteps` (mảng các bước theo thứ tự).

Mỗi dòng nguyên liệu gồm `ingredientId` duy nhất, `mainIngredient` và `rawWeightG` là số gam sống cho **cả món**. Nhập từ 0,1 g với tối đa hai chữ số thập phân. Khối lượng mỗi nguyên liệu sau khi chia phần nằm trong khoảng 0,01 đến 9.999,99 g.

Khi lấy món, `recipeBreakdown[].ingredientGroup` là mã `IngredientGroup` của từng nguyên liệu. Trang đi chợ dùng mã này để phân nhóm và làm tròn sau khi cộng dồn. `primaryIngredientGroup` chỉ mô tả nhóm chính của món.

Máy chủ tự sinh mã món và trả về `catalogUse: "personal"`. Dinh dưỡng ước tính và `recipeBreakdown[].rawWeightG` tính cho **một khẩu phần**. Khi sửa, lấy định lượng gốc từ `recipeBreakdown[].recipeWeightG`. Công thức cũ dùng một khẩu phần và định lượng gốc bằng `rawWeightG`. Chỉ dùng các bước có `preparationGuideKind: "personal_recipe"` để điền vào biểu mẫu. Công thức cá nhân không tham gia tạo thực đơn tự động.

Ứng dụng gọi [API thư viện món và sở thích](../BackendNutriMenu/foodcatalogservice/README.md#chuyen-doi) qua Gateway với Bearer token. Máy chủ xác định chủ công thức và sở thích từ token đăng nhập. Chỉ gửi `X-User-Id` sẽ không cấp quyền truy cập dữ liệu cá nhân. Khi người dùng thay đổi sở thích, frontend cập nhật cả hai danh sách trong cùng bộ nhớ đệm của tài khoản.

Ở chế độ API, Meal Optimizer trả `summary` cho từng thực đơn, kể cả kết quả xem trước đổi món. `planned` và `byMeal` tổng hợp các món chưa bị bỏ qua. `recorded` chỉ gồm món đã ăn và bằng `null` nếu chưa ghi nhận. Chỉ số bị thiếu vẫn là `null`. `items[].nutrition`, `items[].cholesterolMg` và `items[].glycemicLoad` đã tính theo khẩu phần. FE chỉ tính từ danh mục mẫu khi chạy chế độ demo và không tự chuyển sang demo nếu API gặp lỗi.

Hai trường cấp thực đơn `actualCholesterolMg` (mg) và `actualTotalGl` (tải lượng đường huyết) là tổng cả ngày. Khi xem trước đổi món, hai giá trị này đã tính theo phương án mới và có thể là `null` nếu thiếu dữ liệu.

## Một phần tử trong mảng kết quả tạo thực đơn

Với `COMBINED_TYPE2`, máy chủ trả phiên bản và biên năng lượng của từng ngày, kể cả khi xem trước hoặc đổi món. Phiên bản 2 dùng ±3%. Thực đơn cũ đủ điều kiện đổi dùng phiên bản 1 với ±10%. Bốn trường này có thể trống ở các chế độ khác. Chỉ gửi thông tin tạo thực đơn như trước. Mục tiêu và phiên bản do máy chủ quyết định.

```json
{
  "id": "plan-123",
  "date": "2026-11-10",
  "profileVersion": 3,
  "version": 1,
  "dataMode": "api",
  "planningMode": "COMBINED_TYPE2",
  "solverStatus": "FEASIBLE",
  "target": 1800,
  "energyPolicyVersion": 2,
  "energyTolerancePct": 3,
  "minEnergyKcal": 1746,
  "maxEnergyKcal": 1854,
  "actualCholesterolMg": 42,
  "actualTotalGl": 8.5,
  "createdAt": "2026-11-10T12:00:00Z",
  "notes": [],
  "items": [{
    "id": "10", "dishId": "42", "meal": "breakfast", "servingMultiplier": 1, "locked": false, "completed": false,
    "glycemicLoad": 8.5, "cholesterolMg": 42,
    "nutrition": { "energyKcal": 320, "netCarbG": 30, "proteinG": 15, "fatG": 12, "fiberG": null, "sodiumMg": 200 }
  }],
  "summary": {
    "planned": { "energyKcal": 320, "netCarbG": 30, "proteinG": 15, "fatG": 12, "fiberG": null, "sodiumMg": 200 },
    "byMeal": { "breakfast": { "energyKcal": 320, "netCarbG": 30, "proteinG": 15, "fatG": 12, "fiberG": null, "sodiumMg": 200 } },
    "recorded": null, "recordedCount": 0, "itemCount": 1
  }
}
```

Ví dụ chỉ minh họa cấu trúc; target không phải khuyến nghị. `INFEASIBLE`, `UNKNOWN`, `MODEL_INVALID` có thể trả `items: []` và lý do trong `notes`. UI không hiển thị chúng như thực đơn dùng được. `NOT_RUN` dành cho fixture. `OPTIMAL`/`FEASIBLE` chỉ được dùng khi backend thật trả về sau kiểm tra. Mọi dishId trong plan phải có trong danh sách món đã tải; thiếu món phải báo lỗi thay vì coi dinh dưỡng bằng 0.

Schema hiện có của chatbot dùng `MealSnapshot` khác schema UI này: `energyKcal`, `carbohydrateG`, `mealType=BREAKFAST`, `amount`, `unit`, phiên bản catalog và nguồn. Backend/adapter phải ánh xạ rõ đơn vị, trường và ID; **không gán nguyên JSON MealSnapshot vào Plan của UI**. Hợp đồng chatbot gốc: `../ai-service/contracts/meal-service.schema.json`.

## RAG đã có

Prefix RAG của frontend là `/api/chatbot`, qua gateway tới FastAPI `http://127.0.0.1:8000/api`. Phiên được gateway xác thực; chatbot dùng API nội bộ xác minh owner và đọc MealSnapshot.

| Method | Path | Mục đích |
|---|---|---|
| GET | `/status` | Kiểm tra chỉ mục, provider và kết nối thực đơn |
| GET | `/meal-context` | Hồ sơ/thực đơn theo danh tính backend |
| POST | `/chat` | `{message,session_id?,save_history:true,meal_context?:{plan_id}}` |
| DELETE | `/sessions/:id` | Xóa hội thoại theo owner |
| GET | `/sessions` | Danh sách hội thoại đã lưu thuộc owner |
| GET | `/sessions/:id` | Các lượt `{id,question,response,created_at,rating,rating_reason}` của hội thoại |
| PUT | `/sessions/:id/messages/:messageId/feedback` | Lưu, thay hoặc bỏ đánh giá của chủ hội thoại. Thành công trả về 204. |
| GET | `/documents/:id/...` | Xem tài liệu qua URL trả trong citation |

Chat lớn và chat nhỏ tự động yêu cầu lưu mọi lượt hỏi đáp, bao gồm khi streaming chuyển sang `/chat`. Giao diện chỉ đưa lượt trả lời vào lịch sử đã lưu sau khi server xác nhận `history_saved: true`; nếu server báo chưa lưu được, cảnh báo vẫn hiển thị.

Đánh giá dùng `{"rating":"helpful"}`, `{"rating":"not_helpful","reason":"off_topic"}` hoặc `{"rating":null}` để bỏ đánh giá. Chỉ `not_helpful` yêu cầu một lý do trong `inaccurate`, `off_topic`, `incomplete`, `unclear`, `sources`, `slow`. Gửi đánh giá không tạo lượt chat và không gọi mô hình.

Khi người dùng chọn **Trả lời lại**, `POST /chat/stream` hoặc `POST /chat` gửi câu hỏi gốc cùng `session_id`, `regenerate_of` (ID câu trả lời đã lưu) và `inline_meal_generation: false`. Không gửi `meal_action`. Máy chủ kiểm tra quyền sở hữu, nội dung câu hỏi và loại lượt chat. Câu trả lời mới có ID riêng. Giữ lại đánh giá trên câu trả lời cũ.

Response chat giữ snake_case như chatbot hiện tại: `session_id,message_id,answer,citations,warnings`. Adapter ánh xạ về kiểu UI, giữ session để hỏi tiếp. Chỉ gửi plan_id từ backend thật; không gửi id fixture. Citation được render bằng text React, không chèn HTML tùy ý; chỉ mở URL http/https. Khi lưu chat bật, server còn áp dụng retention và owner của riêng chatbot.

## Khôi phục và gia hạn phiên

Sau đăng nhập, frontend lưu Access Token và tài khoản trong `sessionStorage`, chỉ lưu `nutriguide.sid` trong `localStorage`. Trình duyệt giữ Refresh Token trong cookie HttpOnly giới hạn ở `/api/auth/refresh`.

Khi mở lại trình duyệt có mã phiên hoặc khi một yêu cầu có JWT trả 401, frontend gọi `GET /api/auth/csrf` rồi gửi `POST /api/auth/refresh` với cookie, header CSRF và `X-Session-Id`. Phản hồi thành công chứa `data.accessToken` và `data.user`, đồng thời thay cookie. Hạn phiên mặc định là 7 ngày tính từ lúc đăng nhập. Frontend chỉ thử lại yêu cầu gốc một lần.

Khi khôi phục gặp lỗi mạng, người dùng có thể thử lại. Nếu phiên bị từ chối, ứng dụng xóa mã phiên tương ứng và hiển thị trang đăng nhập. Đăng xuất và đổi mật khẩu cũng xóa thông tin phiên trên trình duyệt.

## Chi tiết hợp đồng hiện đang dùng cho đổi món và chatbot

Plan.version là version Optimizer + 1; profileVersion vẫn từ User Service và metadata gắn lúc tạo. Preview trả `changeSignature` và `validationPassed`; apply nhận `previewSignature`. Chỉ phía server quyết định tính hợp lệ. Năng lượng/macro là mục tiêu mềm của solver, không được hiểu validationPassed là đạt đúng từng gram hoặc đã được thẩm định y khoa. Plan cũ thiếu policy bị 409 yêu cầu tạo lại. Xem schema upgrade và hướng dẫn restart trong gateway/README.md.

Food có `role`, `servingRules: {min,max,step}` theo số suất, `steps` và `preparationGuideKind`. Giá trị method_based là gợi ý từ nguyên liệu/phương pháp, không phải công thức hoàn chỉnh đã kiểm chứng. Không có thời gian nấu thì minutes=null.

`GET /api/chatbot/meal-context?plan_id=...` xuất `{dataMode:"http", profile, plan}`. `dataMode` camelCase khác trường Python nội bộ `data_mode`. Frontend chỉ cho hỏi thực đơn thật khi mode=http và plan.id trùng lựa chọn; không dùng data mock để vượt qua lỗi kết nối.
## Handoff từ chat sang bảng chỉnh sửa

`meal_result.editor` có `{planId,baseVersion,itemIds,instruction,excludedTerms?,preferredTerms?,requestedServings?}`. `preferredTerms` lọc tên món thay thế theo yêu cầu, giữ dấu để phân biệt cá và cà; không tự chọn hoặc lưu món. Không dùng trường này như một proposal đã được solver kiểm tra. Client phải khớp đúng plan/version, chọn catalog item/khẩu phần và dùng `/swap-preview` rồi `/swap` với previewSignature như luồng Meal Planner. Không gọi endpoint apply-swap cũ cho thẻ editor này. `meal_edit_cancelled=true` hủy thẻ/proposal cũ trên UI. Các cảnh báo vẫn được giữ trong phần Lưu ý có thể mở rộng.

Request chat hỗ trợ AbortSignal; hủy chờ không giữ trạng thái busy hoặc cho phản hồi cũ ghi đè hội thoại mới. Lỗi 429 giữ Retry-After để hiển thị thời gian gửi lại. Kiểm tra meal-context có bucket rate limit riêng với câu hỏi.
