# Tạo thực đơn đái tháo đường típ 2 V1

Các quy tắc này dùng cho mục đích tham khảo và cần chuyên gia dinh dưỡng thẩm định trước khi sử dụng lâm sàng.

## Lưu khẩu phần

Mỗi dòng thực đơn lưu số nửa suất trong `serving_scaled_x2`. API tính `servingMultiplier` bằng cách chia số này cho 2. Ví dụ, giá trị 3 tương ứng với 1,5 suất. Các số liệu dinh dưỡng đã chốt khi lưu thực đơn được giữ nguyên.

Khi khởi động, [script nâng cấp](src/main/resources/db/retire-serving-multiplier.sql) kiểm tra dữ liệu cũ trước khi bỏ cột `serving_multiplier`. Nếu thiếu số nửa suất hoặc hai giá trị không khớp, dịch vụ dừng nâng cấp và giữ cột cũ để có thể đối chiếu dữ liệu. Khi nâng cấp, dừng các tiến trình Meal Optimizer phiên bản cũ dùng chung database trước khi chạy phiên bản mới.

## Tạo từ hồ sơ

Gửi Bearer token và JSON đến `POST /api/meal-plans/generate`.

```json
{"date":"2030-01-01","days":7,"profileVersion":3}
```

`date` là ngày đầu, `days` mặc định 1 và chỉ chấp nhận 1 hoặc 7. `profileVersion` là phiên bản hồ sơ hiện tại từ [User Service](../Userservice/README.md). Nếu chỉ định `includeDishId`, món phải hợp lệ và xuất hiện trong ngày đầu.

Máy chủ đọc `weightEnergy.targetKcal` sau khi kiểm tra xác nhận, tuổi, tình trạng sức khỏe và phiên bản hồ sơ. Luồng điều phối khóa tài khoản bằng khóa giao dịch PostgreSQL, đọc lịch một lần, chuẩn bị dữ liệu, kiểm tra kết quả và ghi cả tuần trong một giao dịch. Không lưu ngày nào nếu một ngày thất bại, lịch bị trùng hoặc hồ sơ thay đổi trong lúc xử lý.

| HTTP | Ý nghĩa |
|---|---|
| 400 | Sai thời lượng, thiếu trường bắt buộc hoặc gửi thêm thông số như calo, dinh dưỡng hay chế độ tạo |
| 409 | Ngày đã có thực đơn, hồ sơ hoặc thực đơn thay đổi, chữ ký xem trước không còn khớp |
| 422 | Hồ sơ ngoài phạm vi, không nhận diện được điều kiện loại trừ, thiếu nhóm món hợp lệ hoặc không có phương án thỏa các giới hạn |
| 500 | Mô hình tính thực đơn không hợp lệ |
| 503 | Dịch vụ phụ thuộc hoặc bộ giải tạm thời không sẵn sàng, hoặc hết thời gian tìm lời giải |

Khi thiếu nhóm món, trường `message` liệt kê các nhóm còn thiếu sau khi lọc. Bữa sáng có một suất món tổng hợp (`COMPOSITE_DISH`) và có thể thêm một món ăn kèm từ nhóm `SNACK` với 0,5 hoặc 1 suất theo quy tắc của món. Bộ giải cân đối cả ngày khi chọn món ăn kèm. Khi các phương án có điểm bằng nhau, bộ giải ưu tiên bữa sáng chỉ có món tổng hợp.

Món ăn kèm được lưu ở `BREAKFAST`. Năng lượng và các chất dinh dưỡng của món này được tính một lần trong tổng bữa sáng, từ đó tính vào tổng ngày. Bữa phụ riêng vẫn có đúng một món khác, theo khẩu phần trong danh mục (hiện là 0,5, 1 hoặc 1,5 suất). Khi đổi món, món tổng hợp và món ăn kèm phải giữ đúng nhóm và mức khẩu phần cho phép của từng nhóm.

Trưa và tối mỗi bữa có một món tinh bột, một món đạm, một món rau và tối đa một món canh. Chỉ món tinh bột được lặp trong ngày. Món đạm, món tổng hợp và canh phải cách nhau ít nhất ba ngày theo lịch. Quy tắc áp dụng khi tạo ngày, tạo tuần và đổi món, kể cả ở hai đầu tuần. Chỉ tính các dòng thuộc danh mục hiện tại có trạng thái PLANNED, COMPLETED hoặc MODIFIED. Món SKIPPED và dữ liệu cũ thiếu dấu hiệu catalogDish được bỏ qua. Những mã món này chỉ dùng khi kiểm tra lịch và được tách khỏi danh sách kiêng ăn.

`GET /api/meal-plans/generation-options?profileVersion=3&date=2030-01-01` trả danh sách ID có thể chọn. Bỏ ngày để dùng bộ lọc hồ sơ như trước. Thêm `&details=true` cùng ngày để nhận `{ids, conflicts}`, trong đó `conflicts` ánh xạ mã món sang ngày trùng đầu tiên theo ISO. Máy chủ luôn kiểm tra lại khi tạo.

Khi đổi món, có thể giữ nguyên ID để chỉnh khẩu phần kể cả khi món đã trùng từ trước. Không được đưa vào một món mới bị trùng. Chữ ký xem trước bao gồm ngày thực đơn, chính sách năng lượng và các ngày cùng mã món cần tránh theo thứ tự ổn định. Nếu lịch liên quan thay đổi, hãy xem trước lại sau HTTP 409.

### Thời gian tạo thực đơn

| Yêu cầu | Thời gian tìm phương án của CP-SAT | Thời gian chờ mỗi ngày, gồm xếp hàng và dựng mô hình |
|---|---|---|
| 1 ngày | Tối đa 3 giây | 5 giây |
| 7 ngày | Từ 0,7 giây khi đủ tốt, thông thường 3 giây, tối đa 8 giây | 10 giây |

Mặc định dùng `PARALLEL_EARLY_STOP`. Cấu hình `weekly.strategy` trong [application.yaml](src/main/resources/application.yaml) có thể ghi đè qua biến môi trường `WEEKLY_STRATEGY`.

| Giá trị | Thứ tự giải | Dừng khi đạt tiêu chí từ 700 ms |
|---|---|---|
| SEQUENTIAL | Ngày 1 đến 7, chia thời gian còn lại cho số ngày chưa giải | Không |
| PARALLEL | Đợt 1 gồm 1, 4, 7. Đợt 2 gồm 2, 5. Đợt 3 gồm 3, 6 | Không |
| PARALLEL_EARLY_STOP | Cùng ba đợt như PARALLEL | Có |

Dịch vụ dùng một danh mục chung và loại trừ theo lịch đã lưu lẫn kết quả tạm của những đợt trước. Mỗi ngày chạy một mô hình riêng. Từ `early-ms` (700), CP-SAT có thể dừng khi tổng kcal đã làm tròn từng khẩu phần lệch tối đa 1%, cả ba tỷ lệ C/P/L và tỷ lệ năng lượng từng bữa đều trong khoảng ưu tiên và không có món không thích ngoài món được chỉ định. Sau `normal-ms` (3.000), bộ giải trả nghiệm tốt nhất hiện có hoặc dừng khi tìm được nghiệm đầu tiên. Nghiệm tối ưu hoặc kết luận vô nghiệm có thể đến sớm hơn. Trần tìm kiếm `search-ms` là 8.000 và trần chờ `task-ms` là 10.000, gồm cả xếp hàng.

Cả tuần dùng chung `budget-ms` (15.000) tính từ lúc bắt đầu giải, gồm cả thời gian xếp hàng và thử lại. Nếu đợt sau thiếu nhóm món hoặc vô nghiệm, dịch vụ bỏ kết quả tạm và thử ghép tuần tự tối đa một lần trong phần thời gian còn lại. Lỗi mô hình, hết giờ hoặc món bắt buộc không hợp lệ sẽ dừng ngay. Thời gian HTTP bao gồm cả đọc hồ sơ, danh mục và giao dịch. Xem [kết quả kiểm thử tuần](docs/kiem-thu-tao-tuan.md).

Nếu hết thời gian ở một ngày, phản hồi HTTP 503 ghi rõ ngày và vị trí trong tuần. Dịch vụ giữ nguyên biên ±3% cùng các điều kiện dinh dưỡng và hoàn tác cả tuần.

## Điều kiện chung khi tạo và đổi

[Kiểm thử ba mốc trên kho 508 món](docs/kiem-thu-3-moc-nang-luong.md) ghi lại hai lượt tạo ngày, tạo tuần và đổi từng bữa phụ.

[Kết quả kiểm thử ngày 14/12/2026 với 442 món và bảy mức năng lượng](docs/kiem-thu-nang-luong.md) gồm thời gian tạo ngày và tuần, sai lệch từng mức và số lượt xuất hiện món không thích.

[EnergyBand](src/main/java/com/example/mealoptimizerservice/entity/enums/EnergyBand.java) chọn mẫu theo mục tiêu kcal nguyên của hồ sơ. Thực đơn lưu mã mẫu để khi đổi món vẫn giữ đúng lịch bữa ban đầu.

| Kcal/ngày | Số bữa | Bữa phụ | C | P | L | Sáng | Trưa, tối mỗi bữa |
|---|---:|---|---|---|---|---|---|
| 1.200–1.800 | 4 | Chiều | 50–60% | 15–20% | 20–30% | 18–30% | 28–38% |
| 1.801–2.500 | 5 | Sáng, chiều | 40–50% | 20–25% | 30–40% | 18–25% | 25–35% |
| 2.501–3.500 | 6 | Sáng, chiều, tối | 30–40% | 20–25% | 35–45% | 15–25% | 20–30% |

Mỗi bữa phụ ưu tiên 7–14% năng lượng ngày và có đúng một món từ kho `SNACK`. Các tỷ lệ trên là mục tiêu mềm theo tổng kcal thực tế của ngày. Bộ giải tính thêm độ lệch theo gam so với các điểm C/P/L lần lượt là 55/17,5/27,5%, 45/22,5/32,5% và 35/22,5/42,5% của kcal mục tiêu. Hệ số đổi ra năng lượng tương ứng là 4, 4 và 9 kcal/g. API quản trị trả `preferredEnergyShare` chỉ đọc. Trường `calorieRatioPct` được giữ để tương thích với mẫu cũ.

Ba mẫu `STANDARD_4_MEALS`, `STANDARD_5_MEALS` và `STANDARD_6_MEALS` dùng chung cấu hình trọng số mặc định. Khi khởi tạo mới, cấu hình A đặt wE = 30, wC = 180, wP = 45, wX = 30 và wS = 50. Quản trị viên có thể sửa trọng số. Dịch vụ giữ nguyên cấu hình đã lưu khi khởi động lại.

Phiên bản 2 yêu cầu từng ngày đạt 97–103% mục tiêu. Cận dưới dùng tổng chưa làm tròn, cận trên dùng tổng sau khi làm tròn từng khẩu phần đến 0,01 kcal. Cả tuần chỉ được ghi khi đủ bảy ngày hợp lệ. Khi đổi món, danh sách lựa chọn, xem trước và xác nhận đều theo phiên bản lưu cùng thực đơn. Bản cũ có `energy_policy_version` trống được đọc là phiên bản 1 với biên ±10%. Môi trường tắt tự cập nhật schema cần chạy [nâng cấp PostgreSQL](schema/20261214_energy_policy.sql) trước khi chạy phiên bản mới.

Mỗi lần một món được chọn, bộ giải lấy điểm phổ biến cộng nhiễu từ −18 đến 18, áp sàn 10, sau đó cộng 150 cho yêu thích hoặc trừ 300 cho không thích. Người dùng vẫn có thể chỉ định món không thích đủ điều kiện. Danh sách đổi món đặt chúng sau các lựa chọn khác.

[Bước chuyển đổi PostgreSQL](src/main/resources/db/merge-snack.sql) chạy khi khởi động, trước khi đọc dữ liệu. Chỉ dịch vụ tối ưu cập nhật ràng buộc mã bữa để lưu `MORNING_SNACK`, `AFTERNOON_SNACK` và `EVENING_SNACK`. Mã cũ `SNACK` được chuyển thành `AFTERNOON_SNACK`, giữ nguyên ID và khẩu phần. Danh mục món vẫn dùng mã chung `SNACK`.

[retire-nutrients.sql](src/main/resources/db/retire-nutrients.sql) gỡ ba nhãn cũ về chất béo bão hòa, kali và purin khỏi `meal_plan_contraindications` trước khi đọc thực đơn. Các nhãn dị ứng và dữ liệu khẩu phần được giữ nguyên.

- [Food Catalog](../foodcatalogservice/README.md) cung cấp công thức `estimate` từ Excel. Trong 508 món qua bộ lọc ban đầu có 3 món trứng luộc mang giá trị quy ước GI 0 và GL 0. Bộ gợi ý kiểm tra nhãn dị ứng của món và nguyên liệu, đồng thời áp dụng các mục loại trừ trong hồ sơ. Bộ giải kiểm tra lại các chỉ số bắt buộc. GI ≤ 55 cho từng món, GL ≤ 80/ngày, natri < 2.000 mg/ngày, cholesterol < 300 mg/ngày. Ngưỡng natri này cũng áp dụng cho ngày đã lưu khi người dùng đổi món hoặc khẩu phần.

Mô phỏng quản trị mặc định dùng GI ≤ 55 và natri dưới 2.000 mg/ngày. Quản trị viên có thể hạ giới hạn GI hoặc nhập ngưỡng natri khác. Với PostgreSQL đã triển khai, chạy lại [tập lệnh cập nhật schema](schema/20261121_checked_meal_changes.sql) để cập nhật giá trị mặc định của hai cột `max_gi_allowed` và `max_daily_sodium_mg`. Thực đơn đã lưu vẫn giữ ngưỡng GI riêng khi đổi món hoặc khẩu phần.

- Ngoài các mục tiêu mềm theo mốc năng lượng, bộ giải ưu tiên 20–30 g chất xơ và 100–200 g trái cây GI thấp khi có định lượng.
- `POST /api/meal-plans/{id}/swap-preview` nhận `baseVersion`, `profileVersion`, `itemId`, `dishId` và `servingMultiplier` theo bước nửa suất. `POST /api/meal-plans/{id}/swap` nhận thêm `previewSignature` lấy từ `changeSignature`. Máy chủ kiểm tra lại toàn bộ ngày, giữ cố định các món còn lại.
- `GET /api/meal-plans` vẫn đọc thực đơn cũ theo tài khoản. Đánh giá, danh sách mua sắm, khóa món, nhật ký đã ăn và thống kê vẫn dùng dữ liệu đã lưu.

## Quản trị

Đường dẫn công khai qua Gateway `/api/admin/optimizer/admin/optimizer/**` yêu cầu vai trò ADMIN. Giữ các chức năng cấu hình trọng số, mẫu bữa, nhật ký, dry-run, benchmark và chẩn đoán. Chỉ cấp quyền truy cập nội bộ đến cổng riêng của service. API người dùng cũ dưới `/api/v1/users/me/meal-plans` đã ngừng phục vụ.
