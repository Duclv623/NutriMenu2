# Danh mục món cho thực đơn V1

## Khung bữa ăn

`mealSlots` và `validMealSlots` dùng `BREAKFAST`, `LUNCH`, `SNACK`, `DINNER`. Để lọc bữa phụ, gửi `slot=SNACK` hoặc `"requiredMealSlots":["SNACK"]`. Yêu cầu cũ dùng `MORNING_SNACK` hay `AFTERNOON_SNACK` vẫn được chấp nhận. Kết quả chỉ trả một nhãn `SNACK`.

Khi khởi động, [bước chuyển đổi PostgreSQL](src/main/resources/db/merge-snack.sql) gộp hai nhãn trên cùng một món trước khi nạp danh mục, kể cả khi tắt nạp dữ liệu mẫu. Mã món, công thức và dữ liệu dinh dưỡng được giữ nguyên.

## Điều kiện chọn món

`GET /api/foods` và `GET /api/foods/{id}` trả `catalogUse` và `type2PlanEligible`. Món thuộc danh sách `type2` vẫn được tra cứu khi thiếu dữ liệu. Chỉ món có `type2PlanEligible: true` mới được xem xét để tạo hoặc đổi món. Bộ lọc tài khoản có thể loại thêm món.

Ứng viên phải có năng lượng dương, glucid, protein, lipid, chất xơ, natri, cholesterol và GI, GL theo cùng khẩu phần. Chấp nhận các số 0 có căn cứ. Loại giá trị âm, trường khuyết, GI trên 50, GI không áp dụng và GL chưa có căn cứ. Dữ liệu NIN dùng `missingFields` để phân biệt số 0 thật với giá trị lưu thay trường trống. Bằng chứng đường huyết cần trạng thái `COMPARABLE_PUBLISHED_GI`, GI tham chiếu và `screeningGl`. Với công thức nhóm, hai giá trị phải khớp số liệu trên món.

Khi hồ sơ có dị ứng hoặc loại trừ theo tên nguyên liệu, chỉ xét công thức nhóm có thông tin nguyên liệu. Món không thích bị loại, món yêu thích được ưu tiên. Danh mục và các chỉ số dinh dưỡng cũ được giữ để tra cứu và bổ sung.

Kiểm thử `Type2CatalogTest` nạp hai bộ dữ liệu đóng gói vào bộ nhớ và đối chiếu danh sách đủ điều kiện với dữ liệu gửi [Meal Optimizer](../mealoptimizerservice/README.md). Có thể dùng `scripts/check_team_plans.py` để kiểm tra riêng hai dịch vụ đóng gói với PostgreSQL cục bộ. Script tạo và dọn hai cơ sở dữ liệu tạm có tên ngẫu nhiên.
