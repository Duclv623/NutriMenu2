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
| 500 | Mô hình tính thực đơn không hợp lệ |
| 503 | Dịch vụ phụ thuộc hoặc bộ giải tạm thời không sẵn sàng, hoặc hết thời gian tìm lời giải |

Khi thiếu nhóm món, trường `message` liệt kê các nhóm còn thiếu sau khi lọc. Sáng có một món tổng hợp. Trưa và tối mỗi bữa có một món tinh bột, một món đạm, một món rau và tối đa một món canh. Chỉ món tinh bột được lặp trong ngày. Khi tạo tuần, các món đạm, món tổng hợp và canh được loại trừ trong hai ngày kế tiếp.

### Thời gian tạo thực đơn

| Yêu cầu | Thời gian tìm phương án của CP-SAT | Thời gian chờ mỗi ngày, gồm xếp hàng và dựng mô hình |
|---|---|---|
| 1 ngày | Tối đa 3 giây | 5 giây |
| 7 ngày | 3 giây thông thường, tối đa 8 giây nếu chưa có phương án | 10 giây |

Khi tạo tuần, dịch vụ lấy danh sách món phù hợp với hồ sơ một lần rồi lọc lại theo hai ngày trước mỗi lần giải. Sau 3 giây, nếu chưa tìm được phương án hợp lệ, CP-SAT tiếp tục cùng lượt tìm kiếm và dừng ngay khi có phương án đầu tiên. Thời gian xếp hàng dài có thể làm giảm thời gian tìm kiếm còn lại. Tổng thời gian chờ bộ giải của bảy ngày tối đa 70 giây. Giao diện chờ toàn bộ yêu cầu tối đa 90 giây.

Nếu hết thời gian ở một ngày, phản hồi HTTP 503 ghi rõ ngày và vị trí trong tuần. Dịch vụ giữ nguyên biên ±3% cùng các điều kiện dinh dưỡng và hoàn tác cả tuần.

## Điều kiện chung khi tạo và đổi

[Kết quả kiểm thử với 442 món và bảy mức năng lượng](docs/kiem-thu-nang-luong.md) gồm thời gian tạo ngày và tuần, sai lệch từng mức và số lượt xuất hiện món không thích.

Mỗi ngày có ba bữa chính và một bữa phụ gồm đúng một món `SNACK`. Thực đơn cá nhân mới dùng khoảng ưu tiên theo tổng kcal thực tế của ngày. Sáng 18–30%, trưa và tối mỗi bữa 28–38%, phụ 7–14%. Chỉ phần nằm ngoài khoảng bị trừ điểm. API quản trị trả `preferredEnergyShare` chỉ đọc. Trường `calorieRatioPct` được giữ để tương thích với mẫu cũ.

Phiên bản 2 yêu cầu từng ngày đạt 97–103% mục tiêu. Cận dưới dùng tổng chưa làm tròn, cận trên dùng tổng sau khi làm tròn từng khẩu phần đến 0,01 kcal. Cả tuần chỉ được ghi khi đủ bảy ngày hợp lệ. Khi đổi món, danh sách lựa chọn, xem trước và xác nhận đều theo phiên bản lưu cùng thực đơn. Bản cũ có `energy_policy_version` trống được đọc là phiên bản 1 với biên ±10%. Môi trường tắt tự cập nhật schema cần chạy [nâng cấp PostgreSQL](schema/20261214_energy_policy.sql) trước khi chạy phiên bản mới.

Mỗi lần một món được chọn, bộ giải lấy điểm phổ biến cộng nhiễu từ −18 đến 18, áp sàn 10, sau đó cộng 150 cho yêu thích hoặc trừ 300 cho không thích. Trọng số sở thích mặc định là 12. Người dùng vẫn có thể chỉ định món không thích đủ điều kiện. Danh sách đổi món đặt chúng sau các lựa chọn khác.

[Bước chuyển đổi PostgreSQL](src/main/resources/db/merge-snack.sql) chạy khi khởi động, trước khi đọc dữ liệu. Nếu một thực đơn cũ có cả hai bữa phụ, từng món vẫn giữ ID, khẩu phần, số liệu dinh dưỡng và trạng thái đã ăn. Chỉ các dòng cấu hình bữa phụ trùng trong cùng mẫu được gộp.

[retire-nutrients.sql](src/main/resources/db/retire-nutrients.sql) gỡ ba nhãn cũ về chất béo bão hòa, kali và purin khỏi `meal_plan_contraindications` trước khi đọc thực đơn. Các nhãn dị ứng và dữ liệu khẩu phần được giữ nguyên.

- [Food Catalog](../foodcatalogservice/README.md) cung cấp công thức `estimate` từ Excel. GI và GL ước tính theo khẩu phần. Bộ gợi ý loại GI 0 (không áp dụng), kiểm tra nhãn dị ứng của món và nguyên liệu, đồng thời áp dụng các mục loại trừ trong hồ sơ. Bộ giải kiểm tra lại các chỉ số bắt buộc. GI ≤ 50 cho từng món, GL ≤ 80/ngày, natri < 2.400 mg/ngày, cholesterol < 300 mg/ngày.
- Mục tiêu mềm theo năng lượng ngày gồm Carbs 50–60% (ưu tiên 55%), protein 15–20% (17,5%), lipid 20–30% (27,5%). Ưu tiên 20–25 g chất xơ và 100–200 g trái cây GI thấp khi có định lượng.
- `POST /api/meal-plans/{id}/swap-preview` nhận `baseVersion`, `profileVersion`, `itemId`, `dishId` và `servingMultiplier` theo bước nửa suất. `POST /api/meal-plans/{id}/swap` nhận thêm `previewSignature` lấy từ `changeSignature`. Máy chủ kiểm tra lại toàn bộ ngày, giữ cố định các món còn lại.
- `GET /api/meal-plans` vẫn đọc thực đơn cũ theo tài khoản. Đánh giá, danh sách mua sắm, khóa món, nhật ký đã ăn và thống kê vẫn dùng dữ liệu đã lưu.

## Quản trị

Đường dẫn công khai qua Gateway `/api/admin/optimizer/admin/optimizer/**` yêu cầu vai trò ADMIN. Giữ các chức năng cấu hình trọng số, mẫu bữa, nhật ký, dry-run, benchmark và chẩn đoán. Chỉ cấp quyền truy cập nội bộ đến cổng riêng của service. API người dùng cũ dưới `/api/v1/users/me/meal-plans` đã ngừng phục vụ.
