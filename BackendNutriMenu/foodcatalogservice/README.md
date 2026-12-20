# Danh mục món và sở thích người dùng

## Dữ liệu khởi tạo

Khi `CATALOG_SEED_ENABLED=true` (mặc định), dịch vụ nạp [danh mục NutriMenu](src/main/resources/catalog/food-catalog-vi-qa.json) từ hai bảng Excel. Bộ hiện tại có 554 nguyên liệu, 690 món thuộc 6 nhóm, 3.122 liên kết và 1.781 [bước nấu](src/main/resources/catalog/cooking-guides.json). Các liên kết dùng mã VFC đầy đủ. Khẩu phần, nhãn, bữa ăn và số liệu dinh dưỡng lấy từ Excel. Dịch vụ tự sinh ID và chuẩn hóa tên món.

Khi tạo `DishSolverDto`, dịch vụ nhân từng giá trị dinh dưỡng mỗi suất với 10 và làm tròn thành số nguyên theo `HALF_UP`. Khi khởi động, [script nâng cấp](src/main/resources/db/retire-scaled-nutrients.sql) xóa 8 cột `*_scaled_x10` cũ của bảng `dishes`. Các giá trị gốc và các trường X10 trong API vẫn được giữ nguyên. Khi nâng cấp, dừng các tiến trình Food Catalog phiên bản cũ dùng chung database trước khi chạy phiên bản mới.

Cả 690 món mang nhãn `estimate` trong [phân loại](src/main/resources/catalog/approved-dishes.json) để bộ gợi ý xét các giá trị ước tính. Bản Excel gốc giữ nguyên `lookup`. Hệ thống giữ `type2ReferenceEligible=false` theo dữ liệu nguồn. Nhãn dị ứng chưa được xác minh. Người dùng cần kiểm tra từng sản phẩm và nguy cơ tiếp xúc chéo.

Để tạo lại JSON, đặt `ingredients.xlsx` và `dishes.xlsx` trong thư mục `Nguyên liệu` ở gốc dự án, cài `openpyxl` và chạy `python scripts/build_workbook_catalog.py` từ thư mục dịch vụ. Script giữ các hệ số chế biến dùng cho công thức cá nhân. Khi khởi động lại, dịch vụ giữ các bản ghi trùng mã và thay đổi của quản trị viên. Muốn thay toàn bộ bộ dữ liệu trên một hệ thống khác, hãy dùng cơ sở dữ liệu trống và bảo đảm lịch sử thực đơn tương ứng với danh mục mới. Hai nguồn cũ chỉ còn trong dữ liệu kiểm thử.

[Tài liệu luồng xử lý](docs/luong-xu-ly-api.html) mô tả các API thư viện, sở thích, quản trị và lập thực đơn. `GET /api/foods/{id}` có thêm chế độ `historical=true` cho lịch sử thực đơn.

## Ảnh minh họa món ăn

Mỗi mã trong danh mục 690 món có một ảnh WebP tại [static/food-images](src/main/resources/static/food-images). Cột `dishes.image_url` lưu đường dẫn như `/api/food-images/NM_ST_001.webp`. Gateway chuyển yêu cầu GET hoặc HEAD đến `/food-images/NM_ST_001.webp` của Food Catalog. Frontend dùng `imageUrl` từ API. Đường dẫn và tên nguồn ảnh trong `imageSourceUrl` và `imageCredit` lấy từ [danh sách nguồn](src/main/resources/catalog/dish-photos.json). Ảnh chỉ minh họa món, khẩu phần và nguyên liệu có thể khác công thức NutriMenu.

Khi `CATALOG_SEED_ENABLED=true`, lần khởi động tiếp theo điền đường dẫn còn trống cho công thức chung trùng mã và tên trong bộ Excel. Dịch vụ giữ nguyên URL đã nhập và công thức cá nhân. Không cần xóa database. Nếu tắt nạp dữ liệu, bước điền này cũng tắt.

Dockerfile hiện tại đóng gói ảnh vào JAR. Khi đổi ảnh, thay file theo mã, cập nhật nguồn, rồi build lại Food Catalog. Khi triển khai lần đầu, cập nhật cả Gateway và frontend, chuyển tiếp `/api` đến Gateway và đặt `FOOD_CATALOG_URL` theo tên dịch vụ trong mạng Docker. Đặt `GATEWAY_HOST=0.0.0.0` để các container khác kết nối được. Không cần volume cho bộ ảnh tĩnh này.

Đối chiếu điều kiện sử dụng ảnh của từng nguồn trước khi phát hành công khai. Nếu cần thay bằng ảnh tự chụp, giữ nguyên tên file và cập nhật thông tin ghi nguồn tương ứng.

## Quản trị dữ liệu nguồn

Trong **Quản trị dinh dưỡng → Danh mục món ăn**, chọn **Sao chép** để mở công thức. Giao diện tải món chung qua `GET /api/admin/catalog/admin/dishes/{id}`, kể cả món đã ẩn hoặc tạm tắt. Công thức cá nhân trả 404. Chưa có dữ liệu nào được ghi khi mở hoặc đóng biểu mẫu.

Nhập mã mới, kiểm tra khối lượng sống của một khẩu phần, các bước nấu và bữa ăn rồi chọn **Lưu bản sao**. Nếu món gốc dùng cả bữa sáng và trưa/tối, chọn lại một bữa hoặc cặp trưa và tối. `POST /api/admin/catalog/admin/dishes` tạo món chung ở chế độ `lookup` với ID riêng. Dinh dưỡng và nhãn tự động được tính lại nên có thể khác món nguồn. Bản sao không kế thừa chứng cứ GI, trạng thái duyệt hoặc các dấu sở thích của món gốc.

| Dữ liệu | Quy tắc |
|---|---|
| Món có `recipeLocked=true` | Thay công thức bằng PUT trả 409. Vẫn quản lý được trạng thái, phân loại, điểm phổ biến, quy tắc khẩu phần và nhãn qua các API riêng. |
| Nguyên liệu có `sourceLocked=true` | Sửa hoặc xóa trả 409. Nhập hàng loạt ghi lỗi theo dòng trong `errors`, các dòng hợp lệ vẫn lưu được. Có thể dùng nguyên liệu đủ dữ liệu trong công thức mới. |
| Tính lại theo nguyên liệu | `affectedDishesCount` và `updatedDishCodes` chỉ tính món đã cập nhật. `skippedDishesCount` và `skippedDishCodes` cho biết các món nguồn được giữ nguyên. |
| Hệ số chế biến | Lưu lại cùng cách nấu và cùng ID nguyên liệu hoặc cùng nhóm nếu không có ID sẽ cập nhật dòng hiện tại. Nếu đã trùng, hệ thống dùng dòng có ID lớn nhất và giữ các dòng cũ. |

<a id="chuyen-doi"></a>
## Chuyển ứng dụng sang API thư viện

Các đường dẫn người dùng v1 và các cách gọi trùng để thêm yêu thích đã ngừng hoạt động. Đăng nhập và gọi qua Gateway với `Authorization: Bearer <token>`.

Mọi đường dẫn trong bảng đều bắt đầu sau `/api`.

| Thao tác | Đường dẫn đã bỏ | Cách gọi hiện tại |
|---|---|---|
| Tìm món | `GET /v1/dishes` | `GET /foods/search` |
| Xem chi tiết | `GET /v1/dishes/{id}` | `GET /foods/{id}` |
| Tính khẩu phần | `GET /v1/dishes/{id}/calculate-serving` | `GET /foods/tools/dishes/{id}/calculate-serving` |
| So sánh | `GET /v1/dishes/compare` | `GET /foods/tools/dishes/compare` |
| Đọc sở thích | `GET /v1/users/me/food-preferences`, `GET /me/favorites` | `GET /foods/preferences` |
| Thêm yêu thích | `POST /v1/users/me/dishes/{id}/favorite`, `POST /me/favorites/{id}`, `PUT` hoặc `POST /foods/tools/users/me/dishes/{id}/favorite` | `PUT /me/favorites/{id}` |
| Bỏ yêu thích | `DELETE /v1/users/me/dishes/{id}/favorite` | `DELETE /me/favorites/{id}` |
| Đánh dấu không thích | `POST /v1/users/me/dishes/{id}/dislike` | `POST /foods/tools/users/me/dishes/{id}/dislike` |
| Bỏ đánh dấu không thích | — | `DELETE /foods/tools/users/me/dishes/{id}/dislike` |
| Tạo công thức riêng | `POST /v1/users/me/custom-dishes` | `POST /foods/tools/users/me/custom-dishes` |

- Khi tìm kiếm, đổi `slot` thành `meal`, `giLevel` thành `gi`. Kết quả gồm `content`, `total` và `roles`. Trang đầu là 0, mặc định 12 món. Bộ lọc áp dụng trước khi nhóm món chung cùng tên. Dùng `GET /api/foods` nếu cần toàn bộ danh sách để tra cứu theo ID.
- Đọc sở thích một lần để lấy cả hai mảng ID dạng chuỗi, ví dụ `{"favorites":["12"],"disliked":["34"]}`. Dùng `preference=favorite` hoặc `preference=dislike` khi cần tìm món theo trang. Các thao tác ghi sở thích trả 204. Chọn yêu thích thay thế không thích và ngược lại. Mỗi lệnh `DELETE` chỉ gỡ trạng thái tương ứng của tài khoản hiện tại.
- Tính khẩu phần mặc định dùng `multiplier=1.0`.
- Khi gửi món cho bộ giải, `basePreferenceScore` là điểm phổ biến gốc. Trường `preference` có giá trị `FAVORITE`, `DISLIKE` hoặc trống. Optimizer xử lý điểm sở thích. Dị ứng và món kiêng trong hồ sơ vẫn được lọc bắt buộc.
- Tạo công thức trả 200 cùng chi tiết món. Chỉ chủ sở hữu được xem, sửa và lưu trữ công thức cá nhân. Đánh dấu yêu thích hoặc không thích cho công thức cá nhân trả 422. Các dấu cũ trên công thức cá nhân được bỏ qua khi đọc và lọc sở thích.

## Khung bữa ăn

`mealSlots` và `validMealSlots` dùng `BREAKFAST`, `LUNCH`, `SNACK`, `DINNER`. Để lọc bữa phụ, dùng `GET /api/foods/search?meal=snack` hoặc gửi `"requiredMealSlots":["SNACK"]` cho bộ lập thực đơn. Hai tên cũ `MORNING_SNACK` và `AFTERNOON_SNACK` vẫn được chấp nhận. Kết quả chỉ trả một nhãn `SNACK`.

Khi khởi động, [bước chuyển đổi PostgreSQL](src/main/resources/db/merge-snack.sql) gộp hai nhãn trên cùng một món trước khi nạp danh mục, kể cả khi tắt nạp dữ liệu mẫu. Mã món, công thức và dữ liệu dinh dưỡng được giữ nguyên.

## Nâng cấp dữ liệu dinh dưỡng

Khi khởi động, [retire-nutrients.sql](src/main/resources/db/retire-nutrients.sql) xóa các cột chất béo bão hòa, kali và purin khỏi `ingredients` và `dishes`, cùng các nhãn tương ứng. Nếu cần lưu số liệu cũ, hãy sao lưu trước khi khởi động bản mới. Chất béo tổng, cholesterol, các nhãn dị ứng và định lượng công thức được giữ nguyên.

## Điều kiện chọn món

`GET /api/foods` và `GET /api/foods/{id}` trả `catalogUse` và `type2PlanEligible`. Nhãn `estimate` cho phép xét món theo dữ liệu ước tính, `lookup` chỉ dùng để tra cứu và `reserve` ẩn món. Nhãn `type2` dành riêng cho các công thức đã duyệt với GI tham chiếu công bố. Trường `type2PlanEligible` cho biết món qua bước lọc ban đầu để tạo hoặc đổi món.

Bộ gợi ý yêu cầu năng lượng dương, Carbs, đạm, chất béo, chất xơ, natri, cholesterol, GI và GL cùng khẩu phần. Với `estimate`, món phải có nguyên liệu, 0 ≤ GI ≤ 55 và GL không âm. GI dương cần trạng thái `REFERENCE_ESTIMATE`, `WEIGHTED_ESTIMATE` hoặc `PROXY_ESTIMATE`. GI 0 cần GL 0 và hai trường nguồn `status=NOT_APPLICABLE`, `zeroIsCode=true`. Giao diện xếp các món này vào nhóm GI thấp và ghi rõ GI 0 là giá trị quy ước. GI thiếu vẫn thuộc nhóm chưa có dữ liệu.

Trong 690 món từ bảng tính, 508 món qua bộ lọc ban đầu, gồm trứng gà luộc, trứng vịt luộc và trứng cút luộc có GI 0. Hồ sơ, dị ứng, nguyên liệu loại trừ, khung bữa và các giới hạn trong ngày vẫn có thể loại thêm món.

`CatalogSearchTest` kiểm tra việc nạp lại trên PostgreSQL. Sau khi đóng gói Food Catalog và Meal Optimizer, chạy `python scripts/check_team_plans.py` với Java 21, `psycopg`, `requests` và PostgreSQL cục bộ để kiểm tra các hồ sơ giả lập. Script tự tạo và dọn hai cơ sở dữ liệu tạm.
