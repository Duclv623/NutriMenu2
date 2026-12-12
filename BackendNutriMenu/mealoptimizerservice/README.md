# Tạo thực đơn đái tháo đường típ 2 V1

Các quy tắc này dùng cho mục đích tham khảo và cần chuyên gia dinh dưỡng thẩm định trước khi sử dụng lâm sàng.

## Tạo từ hồ sơ

Gửi Bearer token và JSON đến `POST /api/meal-plans/generate`.

```json
{"date":"2030-01-01","days":7,"profileVersion":3}
```

`date` là ngày đầu, `days` mặc định 1 và chỉ chấp nhận 1 hoặc 7. `profileVersion` là phiên bản hồ sơ hiện tại từ [User Service](../Userservice/README.md). Nếu chỉ định `includeDishId`, món phải hợp lệ và xuất hiện trong ngày đầu.

Máy chủ đọc `weightEnergy.targetKcal` sau khi kiểm tra xác nhận, tuổi, tình trạng sức khỏe và phiên bản hồ sơ. Các ngày được giải liên tiếp trong một giao dịch. Không lưu ngày nào nếu một ngày thất bại, lịch bị trùng hoặc hồ sơ thay đổi trong lúc xử lý.

| HTTP | Ý nghĩa |
|---|---|
| 400 | Sai thời lượng, thiếu trường bắt buộc hoặc gửi thêm thông số như calo, dinh dưỡng hay chế độ tạo |
| 409 | Ngày đã có thực đơn, hồ sơ hoặc thực đơn thay đổi, chữ ký xem trước không còn khớp |
| 422 | Hồ sơ ngoài phạm vi, không nhận diện được điều kiện loại trừ, thiếu nhóm món hợp lệ hoặc không có phương án thỏa các giới hạn |
| 503 | Dịch vụ phụ thuộc hoặc bộ giải tạm thời không sẵn sàng |

Khi thiếu nhóm món, trường `message` liệt kê các nhóm còn thiếu sau khi áp dụng bộ lọc. Mỗi bữa chính có tinh bột, đạm và rau. Một ngày cần ít nhất một món tinh bột, ba món đạm khác nhau, ba món rau khác nhau và một món phụ. Trong tuần, các món đạm, món tổng hợp và canh được loại trừ trong hai ngày kế tiếp.

## Điều kiện chung khi tạo và đổi

Mỗi ngày có ba bữa chính và một bữa phụ duy nhất. Mẫu `STANDARD_4_MEALS` dùng `BREAKFAST` 30%, `LUNCH` 30%, `SNACK` 10% và `DINNER` 30%. Đây là mục tiêu phân bổ năng lượng. Bữa phụ gồm một món có vai trò `SNACK`, không ấn định buổi sáng hay chiều. API cá nhân vẫn trả `"meal":"snack"`.

[Bước chuyển đổi PostgreSQL](src/main/resources/db/merge-snack.sql) chạy khi khởi động, trước khi đọc dữ liệu. Nếu một thực đơn cũ có cả hai bữa phụ, từng món vẫn giữ ID, khẩu phần, số liệu dinh dưỡng và trạng thái đã ăn. Chỉ các dòng cấu hình bữa phụ trùng trong cùng mẫu được gộp.

- [Food Catalog](../foodcatalogservice/README.md) xác thực dữ liệu theo khẩu phần. Bộ giải kiểm tra lại các chỉ số bắt buộc. GI ≤ 50 cho từng món, GL ≤ 80/ngày, natri < 2.400 mg/ngày, cholesterol < 300 mg/ngày. Năng lượng trong khoảng 90–110% mục tiêu.
- Mục tiêu mềm theo năng lượng ngày gồm glucid 50–60% (ưu tiên 55%), protein 15–20% (17,5%), lipid 20–30% (27,5%). Ưu tiên 20–25 g chất xơ và 100–200 g trái cây GI thấp khi có định lượng.
- `POST /api/meal-plans/{id}/swap-preview` nhận `baseVersion`, `profileVersion`, `itemId`, `dishId` và `servingMultiplier` theo bước nửa suất. `POST /api/meal-plans/{id}/swap` nhận thêm `previewSignature` lấy từ `changeSignature`. Máy chủ kiểm tra lại toàn bộ ngày, giữ cố định các món còn lại.
- `GET /api/meal-plans` vẫn đọc thực đơn cũ theo tài khoản. Đánh giá, danh sách mua sắm, khóa món, nhật ký đã ăn và thống kê vẫn dùng dữ liệu đã lưu.

## Quản trị

Đường dẫn công khai qua Gateway `/api/admin/optimizer/admin/optimizer/**` yêu cầu vai trò ADMIN. Giữ các chức năng cấu hình trọng số, mẫu bữa, nhật ký, dry-run, benchmark và chẩn đoán. Chỉ cấp quyền truy cập nội bộ đến cổng riêng của service. API người dùng cũ dưới `/api/v1/users/me/meal-plans` đã ngừng phục vụ.
